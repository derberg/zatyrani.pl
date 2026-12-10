import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Supabase URL and/or service role key are not set in environment variables.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function getMembers() {
  try {
    const { data, error } = await supabase.from('members').select('id, name, phone');

    if (error) {
      console.error('Supabase query error:', error);
      process.exit(1);
    }

    if (!data || data.length === 0) {
      console.log('No members found.');
    } else {
      console.log('Members:');
      console.table(data);
    }
  } catch (e) {
    console.error('Unexpected error:', e);
    process.exit(1);
  }
}

getMembers();