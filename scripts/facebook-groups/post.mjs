#!/usr/bin/env node
// Joins the approved Facebook groups from groups.json and publishes a NieboCross post in each.
//
// Runs in its own Chrome profile (./.chrome-profile). On the first run you log in to Facebook
// yourself in the window that opens; the script never types a password.
//
// Usage:
//   node post.mjs --dry-run            open each group, fill in the post, publish nothing, save nothing
//   node post.mjs                      join and publish, with pauses and a daily cap
//   node post.mjs --only <groupId>     handle a single approved group that is not done yet
//   node post.mjs --confirm            wait for Enter in the terminal before each publish
//   node post.mjs --limit 5            cap for this run (never above the daily cap)
//   node post.mjs --retry-manual       recheck groups marked needs-manual-join after you joined them by hand
//   node post.mjs --status             print the state of every group and exit
//   node post.mjs --state <file>       use another state file, e.g. to continue a campaign from campaigns/
//   node post.mjs --image <file>       image attached to every post (default: posts/voucher.png, if present)
//
// A group is joined on one run and posted in on a later run (at least JOIN_TO_POST_HOURS apart).
// Progress is kept in state.json, so a run can be stopped with Ctrl+C and started again.
// Uncertain outcomes after clicking Publish become "needs-check" and are never retried
// automatically: check those groups by hand.
// The script does not save the post link: open the group and hover the post timestamp to get it.

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const GROUPS_FILE = path.join(DIR, 'groups.json');
const STATE_FILE = path.resolve(DIR, optionEarly('--state') ?? 'state.json');
const POSTS_DIR = path.join(DIR, 'posts');
const PROFILE_DIR = path.join(DIR, '.chrome-profile');
const SHOTS_DIR = path.join(DIR, 'screenshots');
const DEFAULT_IMAGE = path.join(POSTS_DIR, 'voucher.png');

// Read before the helpers below exist, because STATE_FILE is needed at the top.
function optionEarly(name) {
  const i = process.argv.indexOf(name);
  return i < 0 ? null : process.argv[i + 1];
}

// Joins and publishes together, per local calendar day. On 23.12.2026 we made 40 actions
// (16 joins, 24 posts) with 8-20 minute pauses and Facebook showed no warning.
const DAILY_CAP = 30;
const JOIN_TO_POST_HOURS = 3;
const BLOCK_COOLDOWN_HOURS = 24;
// Variants used for groups without their own "variant" in groups.json.
const ROTATION = [1, 2, 3];

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
function option(name, fallback) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const value = args[i + 1];
  if (!value || value.startsWith('--')) fail(`${name} needs a value`);
  return value;
}
function positiveNumber(name, fallback) {
  const n = Number(option(name, String(fallback)));
  if (!Number.isFinite(n) || n <= 0) fail(`${name} must be a positive number`);
  return n;
}
function fail(message) {
  console.error(message);
  process.exit(1);
}

const DRY_RUN = flag('--dry-run');
const CONFIRM = flag('--confirm');
const RETRY_MANUAL = flag('--retry-manual');
const ONLY = option('--only', null);
const LIMIT = Math.min(DAILY_CAP, Math.floor(positiveNumber('--limit', DAILY_CAP)));
// Pause between groups, in minutes. Random within the range so the pattern is less regular.
const PAUSE_MIN = positiveNumber('--pause-min', 8);
const PAUSE_MAX = Math.max(PAUSE_MIN, positiveNumber('--pause-max', 20));
const IMAGE = option('--image', fs.existsSync(DEFAULT_IMAGE) ? DEFAULT_IMAGE : null);
if (IMAGE && !fs.existsSync(IMAGE)) fail(`Image not found: ${IMAGE}`);

// Final states: the script never touches these groups again.
// "publishing" is written just before the Publish click, so a crash there never leads to a second post.
const DONE = new Set(['posted', 'post-pending-approval', 'post-declined', 'skipped', 'publishing', 'needs-check']);
if (!RETRY_MANUAL) DONE.add('needs-manual-join');

const loadJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (min, max) => min + Math.random() * (max - min);
const log = (...m) => console.log(new Date().toLocaleTimeString('pl-PL'), ...m);
const localDate = (d = new Date()) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' });
const normalize = (s) => s.replace(/\s+/g, '');
const errorText = (err) => String(err?.message ?? err).split('\n')[0];

const groups = loadJson(GROUPS_FILE, []);
const state = loadJson(STATE_FILE, { groups: {}, actions: [] });
const posts = Object.fromEntries(
  fs
    .readdirSync(POSTS_DIR)
    .filter((f) => /^\d+\.txt$/.test(f))
    .map((f) => [Number(f.replace('.txt', '')), fs.readFileSync(path.join(POSTS_DIR, f), 'utf8').trim()]),
);

function variantFor(group) {
  if (group.variant) return group.variant;
  return ROTATION[groups.indexOf(group) % ROTATION.length];
}

for (const g of groups.filter((x) => x.approved)) {
  if (!posts[variantFor(g)]) fail(`Missing posts/${variantFor(g)}.txt for group ${g.name}`);
}

// Write to a temp file and rename, so a kill during the write never leaves a broken state.json.
function writeState() {
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
  fs.renameSync(tmp, STATE_FILE);
}

function saveGroup(group, data) {
  if (DRY_RUN) return;
  state.groups[group.id] = { ...state.groups[group.id], ...data, name: group.name, at: new Date().toISOString() };
  writeState();
}

// Recorded before the click, so a crash right after it still counts towards the daily cap.
function recordAction(group, type) {
  if (DRY_RUN) return;
  state.actions.push({ date: localDate(), type, group: group.id, at: new Date().toISOString() });
  writeState();
}

const actionsToday = () => state.actions.filter((a) => a.date === localDate()).length;

if (flag('--status')) {
  for (const g of groups) {
    const s = state.groups[g.id];
    console.log(`${g.approved ? '✓' : ' '} ${(s?.status || '-').padEnd(24)} ${g.name}${s?.note ? `  (${s.note})` : ''}`);
  }
  console.log(`\nActions today: ${actionsToday()} / ${DAILY_CAP}`);
  if (state.blockedAt) console.log(`Facebook block warning seen at ${state.blockedAt}`);
  process.exit(0);
}

if (!DRY_RUN && state.blockedAt && Date.now() - Date.parse(state.blockedAt) < BLOCK_COOLDOWN_HOURS * 3600_000) {
  fail(`Facebook showed a block warning at ${state.blockedAt}. Wait ${BLOCK_COOLDOWN_HOURS} h before the next run.`);
}

const todo = groups.filter((g) => g.approved && !DONE.has(state.groups[g.id]?.status) && (!ONLY || g.id === ONLY));
if (!todo.length) {
  log('Nothing to do. Check groups.json (approved: true) or run with --status.');
  process.exit(0);
}

const budget = DRY_RUN ? todo.length : Math.min(LIMIT, DAILY_CAP - actionsToday());
if (budget <= 0) {
  log(`Daily cap reached (${actionsToday()} actions today). Run again tomorrow.`);
  process.exit(0);
}

// Ctrl+C stops the run at once. Readline exists only with --confirm, because it would swallow Ctrl+C.
const onSigint = () => {
  console.log('\nStopped.');
  process.exit(130);
};
process.on('SIGINT', onSigint);
const rl = CONFIRM ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
rl?.on('SIGINT', onSigint);
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const context = await chromium.launchPersistentContext(PROFILE_DIR, {
  channel: 'chrome',
  headless: false,
  locale: 'pl-PL',
  viewport: { width: 1280, height: 900 },
});
const page = context.pages()[0] || (await context.newPage());

// Polish and English labels, since Facebook's UI language follows the account settings.
const RE = {
  join: /^(Dołącz do grupy|Join group)$/i,
  cancelRequest: /^(Anuluj prośbę|Cancel request)$/i,
  composer: /^(Napisz coś|Write something|Utwórz post publiczny|Create a public post)/i,
  publish: /^(Opublikuj|Post)$/i,
  discard: /^(Odrzuć|Discard|Opuść|Leave)$/i,
  joinDialog: /pytani|odpowie|zasad|regulamin|question|answer|rules/i,
  block: /tymczasowo zablokowan|You're Temporarily Blocked|We limit how often|Ograniczamy częstotliwość|Nie możesz teraz publikować|You can't post right now|wbrew naszym standardom|goes against our Community Standards|oznaczon\S* jako spam|marked as spam/i,
  pending: /oczekuje na zatwierdzenie|czeka na zatwierdzenie|zostanie sprawdzony przez administrator|przesłany do administrator|pending approval|submitted to (the )?(group )?admins/i,
};

const main = () => page.locator('div[role="main"]').first();
const dialogs = () => page.locator('div[role="dialog"]');
const dialog = () => dialogs().last();
const visible = (locator) => locator.first().isVisible().catch(() => false);

const loggedIn = async () => (await context.cookies('https://www.facebook.com')).some((c) => c.name === 'c_user');

async function ensureLoggedIn() {
  await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded' });
  await sleep(3000);
  if (await loggedIn()) return;
  // Wait (up to 15 min) until you have logged in yourself in the Chrome window that opened.
  log('Log in to Facebook in the Chrome window that opened. Waiting up to 15 minutes...');
  const deadline = Date.now() + 15 * 60_000;
  while (Date.now() < deadline) {
    await sleep(5000);
    try {
      if (await loggedIn()) {
        log('Logged in.');
        await sleep(3000);
        return;
      }
    } catch {
      // The page may be navigating while you log in.
    }
  }
  throw new Error('Not logged in within 15 minutes.');
}

async function shot(group, label) {
  const file = path.join(SHOTS_DIR, `${group.id}-${label}.png`);
  await page.screenshot({ path: file }).catch(() => {});
  return file;
}

// The Join button of this group sits in its header at the top of the page. Join buttons of
// suggested or shared groups further down the feed must not count.
async function headerButton(name) {
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  const buttons = main().getByRole('button', { name });
  const count = await buttons.count().catch(() => 0);
  for (let i = 0; i < count; i++) {
    const b = buttons.nth(i);
    const box = await b.boundingBox().catch(() => null);
    if (box && box.y < 700 && (await b.isVisible().catch(() => false))) return b;
  }
  return null;
}

async function membership() {
  // The composer first: a member's feed can contain "Join" buttons of other groups.
  if (await visible(main().getByRole('button', { name: RE.composer }))) return 'member';
  if (await visible(main().getByText(RE.composer))) return 'member';
  if (await headerButton(RE.cancelRequest)) return 'requested';
  if (await headerButton(RE.join)) return 'not-member';
  return 'unknown';
}

async function closeComposer() {
  await page.keyboard.press('Escape').catch(() => {});
  const discard = page.getByRole('button', { name: RE.discard }).first();
  if (await discard.isVisible({ timeout: 3000 }).catch(() => false)) await discard.click();
  await sleep(1500);
}

async function join(group) {
  if (DRY_RUN) return { status: 'dry-run', note: 'Not a member: dry run stops before Join' };

  const button = await headerButton(RE.join);
  if (!button) return { status: 'error', note: 'Join button disappeared' };
  const dialogsBefore = await dialogs().count();
  recordAction(group, 'join');
  saveGroup(group, { joinClickedAt: new Date().toISOString() });
  await button.click();
  await sleep(rand(3000, 5000));

  // A new dialog with questions or rules after clicking Join. The script does not answer
  // questions or accept rules for you: it leaves the group for a manual step.
  if ((await dialogs().count()) > dialogsBefore) {
    const text = (await dialog().innerText().catch(() => '')).replace(/\s+/g, ' ');
    if (RE.joinDialog.test(text)) {
      await shot(group, 'join-dialog');
      await page.keyboard.press('Escape').catch(() => {});
      return { status: 'needs-manual-join', note: `Join dialog: ${text.slice(0, 200)}` };
    }
  }

  await sleep(2000);
  const m = await membership();
  if (m === 'member') return { status: 'joined', joinedAt: new Date().toISOString(), note: `Post on a run in ${JOIN_TO_POST_HOURS} h or later` };
  if (m === 'requested') return { status: 'join-requested', note: 'Waiting for admin approval' };
  await shot(group, 'join-unknown');
  return { status: 'error', note: 'Membership unclear after Join, see screenshots/' };
}

async function publish(group, text) {
  const composerButton = main().getByRole('button', { name: RE.composer }).first();
  if (await composerButton.isVisible().catch(() => false)) await composerButton.click();
  else await main().getByText(RE.composer).first().click();

  const box = dialog().locator('div[contenteditable="true"][role="textbox"]').first();
  await box.waitFor({ state: 'visible', timeout: 15000 });
  await box.click();
  // Clear a draft that Facebook may have kept from an earlier run.
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.press('Backspace');
  await sleep(rand(800, 1500));
  // insertText keeps emoji and line breaks intact, unlike keyboard.type.
  await page.keyboard.insertText(text);
  // Time for Facebook to build the link preview.
  await sleep(rand(5000, 8000));

  if (IMAGE) {
    // The hidden file input behind "Zdjęcie/film". Clicking the button would open the system file picker.
    await dialog().locator('input[type="file"]').first().setInputFiles(IMAGE);
    await sleep(rand(4000, 6000));
    const images = await dialog()
      .locator('img')
      .evaluateAll((imgs) => imgs.filter((img) => img.naturalWidth > 300).length)
      .catch(() => 0);
    if (images !== 1) {
      await shot(group, 'image-mismatch');
      await closeComposer();
      return { status: 'error', note: `Expected 1 attached image, found ${images}, nothing published` };
    }
  }

  // The box must hold exactly the post text. This is what rules out a doubled or mixed post,
  // for example when Facebook restores an old draft after the box was cleared.
  const inBox = await box.innerText().catch(() => '');
  if (normalize(inBox) !== normalize(text)) {
    await shot(group, 'text-mismatch');
    await closeComposer();
    return { status: 'error', note: 'Composer text differs from the post text, nothing published' };
  }

  if (DRY_RUN) {
    const file = await shot(group, 'dry-run');
    await closeComposer();
    return { status: 'dry-run', note: `Post filled in, not published. Screenshot: ${file}` };
  }
  if (CONFIRM) {
    const answer = await rl.question(`  Publish in "${group.name}"? [Enter = yes, s = skip] `);
    if (answer.trim().toLowerCase() === 's') {
      await closeComposer();
      return { status: 'skipped', note: 'Skipped at confirmation' };
    }
  }

  // From here on, any doubt about the outcome is final ("needs-check"), never retried.
  saveGroup(group, { status: 'publishing', note: 'Publish clicked, outcome not recorded yet' });
  recordAction(group, 'publish');
  try {
    await dialog().getByRole('button', { name: RE.publish }).last().click();
    await sleep(rand(6000, 9000));
    await shot(group, 'after-publish');
    const pageText = await page.locator('body').innerText().catch(() => '');
    if (RE.block.test(pageText)) {
      return { status: 'needs-check', note: 'Facebook showed a block warning after Publish', blocked: true };
    }
    if (RE.pending.test(pageText)) return { status: 'post-pending-approval', note: 'Post waits for admin approval' };
    if (await visible(dialog().locator('div[contenteditable="true"][role="textbox"]'))) {
      return { status: 'needs-check', note: 'Composer still open after Publish, check the group by hand' };
    }
    return { status: 'posted', note: 'Published. Add postUrl by hand from the post timestamp' };
  } catch (err) {
    return { status: 'needs-check', note: `After Publish click: ${errorText(err)}` };
  }
}

async function handle(group, text) {
  await page.goto(group.url, { waitUntil: 'domcontentloaded' });
  await sleep(rand(4000, 7000));
  const stored = state.groups[group.id] || {};

  const m = await membership();
  log(`  membership: ${m}`);
  if (m === 'requested') return { status: 'join-requested', note: 'Waiting for admin approval' };
  if (m === 'unknown') {
    await shot(group, 'unknown');
    return { status: 'error', note: 'Neither Join nor the composer found, see screenshots/' };
  }
  if (m === 'not-member') {
    // Joined or asked before, and not a member now: declined or removed. Never ask again.
    if (stored.joinClickedAt) return { status: 'needs-check', note: 'Joined or requested before, not a member now' };
    return join(group);
  }

  // Member. If the script clicked Join earlier, wait JOIN_TO_POST_HOURS from the moment membership was seen.
  if (!DRY_RUN && stored.joinClickedAt && !stored.joinedAt) {
    return { status: 'joined', joinedAt: new Date().toISOString(), note: `Membership confirmed, post in ${JOIN_TO_POST_HOURS} h or later` };
  }
  if (!DRY_RUN && stored.joinedAt && Date.now() - Date.parse(stored.joinedAt) < JOIN_TO_POST_HOURS * 3600_000) {
    return { status: 'joined', note: `Joined less than ${JOIN_TO_POST_HOURS} h ago, post on a later run` };
  }
  return publish(group, text);
}

let used = 0;
try {
  await ensureLoggedIn();
  log(`${todo.length} groups to handle, at most ${budget} actions in this run${DRY_RUN ? ' (dry run, nothing saved)' : ''}.`);

  for (const [i, group] of todo.entries()) {
    if (used >= budget) {
      log('Cap reached. Run again later.');
      break;
    }
    const variant = variantFor(group);
    log(`→ ${group.name} (${group.url}), post variant ${variant}`);

    const before = state.actions.length;
    let result;
    try {
      result = await handle(group, posts[variant]);
    } catch (err) {
      await shot(group, 'exception');
      result = { status: 'error', note: errorText(err) };
    }
    log(`  ${result.status}${result.note ? `: ${result.note}` : ''}`);
    const { blocked, ...data } = result;
    // A result without a note keeps the note already stored for the group.
    saveGroup(group, { ...data, variant });
    used += state.actions.length - before;

    // Facebook warns or blocks when it sees too much activity. Stop and refuse to run for a while.
    const body = await page.locator('body').innerText().catch(() => '');
    if (blocked || RE.block.test(body)) {
      await shot(group, 'blocked');
      if (!DRY_RUN) {
        state.blockedAt = new Date().toISOString();
        writeState();
      }
      log(`Facebook shows a block or limit warning. Stopping. The script refuses to run for ${BLOCK_COOLDOWN_HOURS} h.`);
      break;
    }

    if (DRY_RUN || i === todo.length - 1 || used >= budget) continue;
    if (state.actions.length === before) continue; // nothing was clicked, no need to pause
    const mins = rand(PAUSE_MIN, PAUSE_MAX);
    log(`  pause ${mins.toFixed(1)} min`);
    await sleep(mins * 60_000);
  }
} finally {
  rl?.close();
  await context.close();
}
