# Promocja biegów w grupach na Facebooku

Ten folder zbiera wszystko, czego potrzeba, żeby ogłosić nasz bieg w grupach biegowych i Nordic Walking na Facebooku: listę grup, teksty postów, obrazek, skrypt i wnioski z poprzednich kampanii. Pierwszą kampanię zrobiliśmy w grudniu 2026 dla II NieboCrossu (18.04.2027).

## Pliki

| Plik | Co zawiera |
|---|---|
| `groups.json` | Wszystkie znalezione grupy: adres, kategoria, liczba członków, `approved` (czy publikujemy), opcjonalny `variant`, notatka i wynik sprawdzenia regulaminu (`rulesCheck`). |
| `posts/1.txt` ... `posts/4.txt` | Warianty posta. Wariant 4 to szablon grupy „Biegi charytatywne”. |
| `posts/voucher.png` | Obrazek dołączany do posta (przykładowy voucher NieboCross 2027). |
| `campaigns/2026-12-niebocross-2027.json` | Zapis kampanii z grudnia 2026 w formacie pliku stanu skryptu. |
| `post.mjs` | Skrypt Playwright, który dołącza do grup i publikuje posty we własnym profilu Chrome. |
| `state.json` | Stan bieżącej kampanii, który zapisuje skrypt. Plik jest w `.gitignore`. |

## Jak wybieramy grupy

- Grupa leży w promieniu około 50 km od Nieborowic. Bielsko-Biała, Opolskie i Dolny Śląsk odpadły jako za daleko. Do czterech z tych grup dołączyliśmy, zanim przyjęliśmy ten limit, i nadal jesteśmy ich członkami. Mają `approved: false` i notatkę w `groups.json`. Przed dołączeniem do nowej grupy sprawdź odległość.
- Regulamin grupy pozwala ogłaszać biegi. Przed kampanią sprawdzamy regulamin i opis każdej grupy i zapisujemy wynik w `rulesCheck`. Grupy z zakazem promocji, z płatnymi ogłoszeniami albo należące do innego organizatora pomijamy.
- Nie publikujemy w naszej grupie ZATYRANI. Jest w `groups.json` z `approved: false`, żeby nikt jej przypadkiem nie dodał.
- Grupa „Biegi charytatywne” przyjmuje tylko biegi charytatywne i tylko według swojego szablonu. Dlatego ma osobny wariant 4 i pole `charityOnly`.
- Mało aktywne grupy też dodajemy. Kosztują tylko jedno dołączenie, a czasem ktoś je jeszcze czyta.

Lista i limit 50 km dotyczą biegu w Nieborowicach. Dla innej imprezy przejrzyj `approved` od nowa.

## Nowa kampania krok po kroku

1. Zaktualizuj teksty w `posts/` i obrazek. Obecne teksty i voucher są świąteczne („Wesołych Świąt”, „prezent pod choinkę”). W innym terminie trzeba je wymienić.
2. Sprawdź `groups.json`: nowe grupy, regulaminy, `approved`. Pole `variant` ustawia wariant na stałe. Bez niego skrypt rotuje warianty 1, 2 i 3 według kolejności grup w pliku, więc przestawienie grup zmienia warianty.
3. Zacznij od pustego `state.json`. Skrypt pomija grupy, które w pliku stanu mają status końcowy, więc nowy plik oznacza nową publikację we wszystkich zatwierdzonych grupach. Żeby dokończyć starą kampanię, uruchom skrypt z `--state campaigns/<plik>.json`.
4. Zainstaluj zależności i zrób próbę: `npm install`, potem `npm run dry-run`. Skrypt wymaga zainstalowanego Google Chrome. Przy pierwszym uruchomieniu zaloguj się na Facebooka w oknie, które się otworzy.
5. Publikuj: `npm run post`. Opcje: `--confirm` pyta przed każdą publikacją, `--limit 5` ogranicza liczbę akcji, `--image <plik>` zmienia obrazek, `npm run status` pokazuje stan grup.
6. Po kampanii skopiuj `state.json` do `campaigns/` pod nazwą kampanii i dopisz ręcznie `postUrl` do opublikowanych postów (patrz niżej). Tabele na końcu tego pliku też aktualizujemy ręcznie.

Skrypt domyślnie robi losową przerwę od 8 do 20 minut między akcjami, najwyżej 30 akcji dziennie, i publikuje najwcześniej 3 godziny po dołączeniu do grupy. Po komunikacie o blokadzie zapisuje `blockedAt` i przez 24 godziny odmawia pracy.

Statusy w pliku stanu:

| Status | Znaczenie |
|---|---|
| `joined` | Jesteśmy członkami, post jeszcze nie wyszedł. |
| `join-requested` | Prośba o dołączenie czeka na admina. |
| `needs-manual-join` | Dołączenie wymaga odpowiedzi na pytania lub akceptacji zasad. Zrób to ręcznie i uruchom skrypt z `--retry-manual`. |
| `posted` | Post jest widoczny w grupie. |
| `post-pending-approval` | Post czeka na akceptację admina. |
| `post-declined` | Admin odrzucił post. Skrypt nie publikuje tam ponownie. |
| `needs-check` | Wynik po kliknięciu „Opublikuj” jest niepewny. Sprawdź grupę ręcznie. |
| `skipped` | Grupa pominięta. Powód jest w notatce. |
| `error` | Coś poszło nie tak przed publikacją. Skrypt spróbuje ponownie przy kolejnym uruchomieniu. |

## Publikacja ręczna przez przeglądarkę

Skrypt `post.mjs` działa tylko we własnym profilu Chrome (`.chrome-profile`). Chrome od wersji 136 nie pozwala sterować przez CDP domyślnym profilem, więc skrypt nie użyje konta, na którym już jesteś zalogowany.

W grudniu 2026 publikowaliśmy przez rozszerzenie Claude in Chrome w zwykłym, zalogowanym Chrome. Fragmenty JavaScriptu nie są w repozytorium, ale kroki dla jednej grupy wyglądały tak:

1. Otwórz stronę grupy i sprawdź, czy przycisk pokazuje „Dołączono”.
2. Kliknij „Napisz coś...” i wklej tekst do pola posta zdarzeniem `paste` z `DataTransfer` (`text/plain`). Tekst wariantu trzymaj w `window.name`, bo ta wartość przetrwa przejście między stronami w tej samej karcie.
3. Sprawdź, czy tekst w polu zgadza się z plikiem, po usunięciu pustych linii i spacji na końcach.
4. Dołącz obrazek przez ukryte pole `input[type=file]` „Zdjęcie/film” w oknie „Utwórz post”. Nie klikaj przycisku, bo otworzy systemowe okno wyboru pliku.
5. Kliknij „Opublikuj”. Potem sprawdź komunikaty: „przesłany do administratorów” oznacza, że post czeka na akceptację. Słowa „tymczasowo”, „zablokowane”, „spam” albo „wbrew naszym standardom” oznaczają, że trzeba natychmiast przerwać kampanię.
6. Zapisz wynik w pliku stanu.

Adres posta zdobędziesz, najeżdżając na znacznik czasu posta, na przykład „Przed chwilą”. Wtedy Facebook podmienia link na `/groups/<id>/posts/<numer>/`. Skrypt tego nie robi, więc `postUrl` dopisujemy ręcznie. Posty czekające na akceptację sprawdzisz pod `https://www.facebook.com/groups/<id>/my_pending_content`, opublikowane pod `my_posted_content`, a odrzucone pod `my_declined_content`.

## Wnioski z grudnia 2026

- 23.12 wysłaliśmy 24 posty: 17 jest widocznych, 6 czekało na admina, 1 admin odrzucił. Tego dnia dołączyliśmy też do 16 grup, a 20.12 do 11. Między postami robiliśmy przerwy od kilku do ponad 30 minut, zwykle około kwadransa. Facebook nie pokazał żadnego ostrzeżenia ani blokady.
- Do grupy, do której właśnie dołączyliśmy, publikujemy najwcześniej 3 godziny później. Świeży członek, który od razu wrzuca reklamę, wygląda na spam.
- Prawie połowa postów (11 z 24) trafiła najpierw do admina. W kilku grupach admini najpierw sprawdzają nowego członka, a dopiero potem jego posty. Planuj kampanię z kilkudniowym zapasem.
- Jeden post odrzucono bez podania powodu (40-latek Tychy). Przed następną kampanią zapytaj tamtego admina wprost.
- Linki w treści posta działały. Nie trzeba ich przenosić do komentarza.
- Obrazek musi pokazywać wszystkie formy udziału. Pierwsza wersja miała podpis „Nordic Walking 3 km” i wyglądała jak zaproszenie tylko na NW. Poprawiona wersja wymienia bieg, Nordic Walking i biegi dzieci.
- Teksty piszemy po ludzku: bez emotek, bez nadmuchanych przymiotników, z konkretami (data, miejsce, dystanse, limit, cena, cel zbiórki). Szczegóły ważne dla nas, ale zbędne dla obcego czytelnika, wycinamy.
- Rotujemy warianty 1, 2 i 3, żeby w sąsiednich grupach nie pojawiał się identyczny tekst.
- Reakcji było bardzo mało. 23.12 o 18:26 na 15 widocznych wtedy postach były 2 polubienia i żadnego komentarza. Posty wyszły tuż przed świętami. Skuteczność mierzymy zapisami i sprzedanymi voucherami na LESZY.RUN, nie polubieniami.
- Jedna z martwych grup (Wspólne bieganie - Rybnik) jest wstrzymana przez admina i nie da się do niej dołączyć.
- Na prośby o dołączenie z pytaniami nie odpowiadamy automatycznie. Robi to organizator.

## Pomysły na następną kampanię

- Wrzuć posta ponownie w największe grupy z ogłoszeniami biegów (Imprezy biegowe, Biegi w Polsce, Śląsk Biega) bliżej końca zapisów, na przykład w lutym i w marcu. Do tego potrzebne są nowe teksty i obrazek bez świątecznych motywów.
- Lokalne grupy mieszkańców (Żernica, Nieborowice, Pilchów, Sośnicowice) nie były w tej kampanii zatwierdzone. Można je dodać z myślą o mieszkańcach, którzy przyjdą kibicować albo zapiszą dzieci.
- Sprawdź grupy, które 23.12 jeszcze czekały: 6 postów u adminów (Biegi śląskie, Biegi charytatywne, trzy grupy NW z Gliwic i Knurowa, NW Pietrowice Wielkie) i 3 prośby o dołączenie (Kalendarz Biegów, NW Team Racibórz, nordic walking - Gliwice).

## Wynik kampanii z grudnia 2026

Stan z 23.12.2026. Kolumna „Wariant” odpowiada plikowi w `posts/`. W trzech grupach (Biegi w Polsce, Jejkowice Biegają, Orzesze Nordic Walking) post najpierw czekał na admina. Pole `approvalSeenAt` w zapisie kampanii to chwila, w której zauważyliśmy akceptację, a nie godzina publikacji.

### Grupy, w których publikowaliśmy lub prosiliśmy o dołączenie

| Grupa | Kategoria | Wynik | Wariant | Post |
|---|---|---|---|---|
| [Śląsk Biega](https://www.facebook.com/groups/Slask.Biega) | bieganie-slask | opublikowany | 1 | [link](https://www.facebook.com/groups/Slask.Biega/posts/4578850569045872/) |
| [Zawody biegowe woj. śląskie](https://www.facebook.com/groups/5380091935448870) | bieganie-slask | opublikowany | 3 | [link](https://www.facebook.com/groups/5380091935448870/posts/27869574449407298/) |
| [Biegam po Śląsku](https://www.facebook.com/groups/853778271406824) | bieganie-slask | opublikowany | 1 | [link](https://www.facebook.com/groups/853778271406824/posts/30328392943518633/) |
| [BIEGAJMY RAZEM - Katowice -spotkania biegowe](https://www.facebook.com/groups/397020600369532) | bieganie-slask | opublikowany | 1 | [link](https://www.facebook.com/groups/397020600369532/posts/40700792769565483/) |
| [Zabrzańskie Parkowe Bieganie](https://www.facebook.com/groups/268684940261383) | bieganie-slask | opublikowany | 3 | [link](https://www.facebook.com/groups/268684940261383/posts/2633171643812689/) |
| [Biegające Tychy](https://www.facebook.com/groups/262402483950618) | bieganie-slask | opublikowany | 2 | [link](https://www.facebook.com/groups/262402483950618/posts/3306706752853494/) |
| [Biegi dla dzieci Śląsk](https://www.facebook.com/groups/1881760502800499) | bieganie-slask | opublikowany | 3 | [link](https://www.facebook.com/groups/1881760502800499/posts/1966134117696470/) |
| [Orzesze Nordic Walking](https://www.facebook.com/groups/1322028599036035) | nw-slask | opublikowany | 2 | [link](https://www.facebook.com/groups/1322028599036035/posts/1858734302032126/) |
| [Nordic Walking Powiatu Mikołowskiego](https://www.facebook.com/groups/721691492079151) | nw-slask | opublikowany | 2 | [link](https://www.facebook.com/groups/721691492079151/posts/2286895025558782/) |
| [Nordic Walking Rybnik "Wędruj z Nami".](https://www.facebook.com/groups/782898976135746) | nw-slask | opublikowany | 1 | [link](https://www.facebook.com/groups/782898976135746/posts/1806679147091052/) |
| [Nordic Walking Senior Czerwionka Leszczyny & Gliwice](https://www.facebook.com/groups/1148562423039941) | nw-slask | opublikowany | 2 | [link](https://www.facebook.com/groups/1148562423039941/posts/1851271729435670/) |
| [Nordic Walking Senior Gliwice Aktywne Endorfiny](https://www.facebook.com/groups/1138073247407988) | nw-slask | opublikowany | 3 | [link](https://www.facebook.com/groups/1138073247407988/posts/1831993381349301/) |
| [Imprezy biegowe - co, gdzie, kiedy?](https://www.facebook.com/groups/780142298847301) | kalendarz-ogolnopolski | opublikowany | 1 | [link](https://www.facebook.com/groups/780142298847301/posts/3226360567558783/) |
| [Biegi w Polsce](https://www.facebook.com/groups/biegiwpolsce) | kalendarz-ogolnopolski | opublikowany | 2 | [link](https://www.facebook.com/groups/biegiwpolsce/posts/4083197358484024/) |
| [Jejkowice Biegają](https://www.facebook.com/groups/397293610932133) | bieganie-slask | opublikowany | 3 | [link](https://www.facebook.com/groups/397293610932133/posts/2085558155438995/) |
| [SuperBiegacz - Chorzów](https://www.facebook.com/groups/1413288770075428) | bieganie-slask | opublikowany | 1 | [link](https://www.facebook.com/groups/1413288770075428/posts/1647717879965848/) |
| [Podlesie Nordic Walking](https://www.facebook.com/groups/170813293608519) | nw-slask | opublikowany | 1 | [link](https://www.facebook.com/groups/170813293608519/posts/2078917786131384/) |
| [Biegi śląskie](https://www.facebook.com/groups/biegislaskie) | bieganie-slask | czekał na admina | 3 |  |
| [Nordic Walking w Gliwicach](https://www.facebook.com/groups/410727852363011) | nw-slask | czekał na admina | 1 |  |
| [Nordic Walking - Gliwice,Rybnik,Rudy](https://www.facebook.com/groups/405321086309624) | nw-slask | czekał na admina | 2 |  |
| [Najlepsze trasy Nordic Walking w Knurowie i okolicach](https://www.facebook.com/groups/700999956583919) | nw-slask | czekał na admina | 3 |  |
| [Biegi charytatywne](https://www.facebook.com/groups/235355313496727) | kalendarz-ogolnopolski | czekał na admina | 4 |  |
| [Nordic Walking Poland / Pietrowice Wielkie i Racibórz](https://www.facebook.com/groups/nordicwalkingpietrowicewielkie) | nw-slask | czekał na admina | 1 |  |
| [40-latek Tychy Klub biegacza](https://www.facebook.com/groups/294525757246727) | bieganie-slask | odrzucony przez admina | 2 |  |
| [nordic walking - Gliwice](https://www.facebook.com/groups/846165652895210) | nw-slask | prośba o dołączenie czekała |  |  |
| [Nordic Walking Team Racibórz](https://www.facebook.com/groups/1372439721594376) | nw-slask | prośba o dołączenie czekała |  |  |
| [Kalendarz Biegów](https://www.facebook.com/groups/155869748495110) | kalendarz-ogolnopolski | prośba o dołączenie czekała |  |  |

### Grupy pominięte

| Grupa | Kategoria | Dlaczego pominięta |
|---|---|---|
| [Silesia Marathon - Grupa Biegowa](https://www.facebook.com/groups/651781002041415) | bieganie-slask | Oficjalna grupa innej imprezy; promocja cudzego biegu ryzykowna |
| [Wspólne bieganie - Rybnik](https://www.facebook.com/groups/261962287274732) | bieganie-slask | Grupa wstrzymana przez admina (od lipca 2026), nie da się dołączyć |
| [TRENINGI i WYPADY w Rybniku](https://www.facebook.com/groups/treningiiwypadywrybniku) | bieganie-slask | Mało aktywna, głównie reklamy. Odrzucona przez organizatora |
| [Zajęcia biegowe Aktywny Śląski](https://www.facebook.com/groups/645324840251142) | bieganie-slask | Regulamin: zakaz promocji i spamu |
| [Bieganie Bielsko-Biała i okolice](https://www.facebook.com/groups/562567597204930) | bieganie-slask | Ponad 50 km od Nieborowic (Bielsko-Biała). Jesteśmy członkami, bo dołączyliśmy przed przyjęciem limitu 50 km |
| [Opolskie Bieganie](https://www.facebook.com/groups/1051607110730898) | bieganie-okolice | Ponad 50 km od Nieborowic. Jesteśmy członkami, bo dołączyliśmy przed przyjęciem limitu 50 km |
| [Zawody biegowe woj. dolnośląskie & opolskie](https://www.facebook.com/groups/776639600967523) | bieganie-okolice | Ponad 50 km od Nieborowic. Jesteśmy członkami, bo dołączyliśmy przed przyjęciem limitu 50 km |
| [Nordic walking Aktywny Śląski](https://www.facebook.com/groups/631578058062385) | nw-slask | Regulamin: zakaz promocji i spamu |
| [Nordic Walking Poland / Opole](https://www.facebook.com/groups/nordicwalkingopole) | nw-okolice | Ponad 50 km od Nieborowic. Jesteśmy członkami, bo dołączyliśmy przed przyjęciem limitu 50 km |
| [Puchar Nordic Walking](https://www.facebook.com/groups/pucharpolskinw) | kalendarz-ogolnopolski | Grupa jednego cyklu (Koszalin), nie ogólny kalendarz |
| [Biegamy w lesie](https://www.facebook.com/groups/459005354255702) | bieganie-ogolnopolskie | Niezatwierdzona do tej kampanii |
| [Nordic Walking - Razem](https://www.facebook.com/groups/1116783312199483) | nw-ogolnopolskie | Niezatwierdzona do tej kampanii |
| [Nordic Walking Poland](https://www.facebook.com/groups/NordicWalkingPoland) | nw-ogolnopolskie | Niezatwierdzona do tej kampanii |
| [Żernica / Nieborowice - Gmina Pilchowice](https://www.facebook.com/groups/184451404305727) | lokalna-spolecznosc | Niezatwierdzona do tej kampanii |
| [Żernica/Nieborowice - społeczność](https://www.facebook.com/groups/892224992025498) | lokalna-spolecznosc | Niezatwierdzona do tej kampanii |
| [Sośnicowice24.info](https://www.facebook.com/groups/sosnicowice24.info) | lokalna-spolecznosc | Niezatwierdzona do tej kampanii |
| [Pilchów - nasze sołectwo](https://www.facebook.com/groups/1649278909039721) | lokalna-spolecznosc | Niezatwierdzona do tej kampanii |
| [Jastrzębskie bieganie](https://www.facebook.com/groups/1644168272500106) | bieganie-slask | Regulamin: zakaz promocji / spamu |
| [Pogoria Biega](https://www.facebook.com/groups/223323111170986) | bieganie-slask | Opis: reklamy będą usuwane |
| [Miechowicka Grupa Biegowa](https://www.facebook.com/groups/grupa.mb) | bieganie-slask | Regulamin: zakaz spamu i autopromocji |
| [Wydarzenia Biegowe](https://www.facebook.com/groups/438247696687411) | kalendarz-ogolnopolski | Reklama wydarzeń tylko płatna (regulamin) |
| [Jurajskie Biegi Przełajowe](https://www.facebook.com/groups/grupaextremejura) | bieganie-okolice | Grupa innego organizatora (ExtremeJura) |
| [Nordic Walking - osiedle Ruda](https://www.facebook.com/groups/1131854958002233) | nw-slask | Nie wiadomo, które to miasto |
| [Nordic walking Katowice](https://www.facebook.com/groups/9131220950312030) | nw-slask | 6 członków, martwa |
| [Bieganie Sosnowiec](https://www.facebook.com/groups/406788249498084) | bieganie-slask | 11 członków, martwa |
| [Bieganie - Dąbrowa Górnicza](https://www.facebook.com/groups/150127009025155) | bieganie-slask | Martwa |
| [biegi przełajowe na politechnice śląskiej](https://www.facebook.com/groups/1015691938794738) | bieganie-slask | Akademicka, martwa |
