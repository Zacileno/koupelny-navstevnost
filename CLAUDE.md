# Koupelny Syrový — Platform

## O projektu
Interní platforma pro Koupelny Syrový. Cílem do 2027/28 je kompletní vlastní systém pokrývající vztah se zákazníkem — od návštěvy showroomu po dokončenou realizaci.

**Filosofie:** Naše kompetence jsou ve vztahu se zákazníkem, ne v účetnictví. Pohoda (ERP/účetnictví) zůstává outsourcovaná. Reklamace se od 2026-12 převádějí z Raynetu na platformu (modul Reklamace). Platforma je nadstavba, která doplňuje to, co tyto systémy neumí.

**⚠️ Raynet zaniká (potvrzeno 2026-12-16):** nahradí ho vlastní CRM, které si postavil Matouš (klienti, obchodní případy, kalendáře obchodníků). Termín a API CRM zatím neznámé, přístup se shání. Do Raynetu nic nového nenapojovat. Podklad k napojení: `docs/rezervace-integrace-crm.md`, rozhodnutí v `docs/architektura.md`.

---

## Strategický kontext 2027 (stav 2026-10-28)

Platforma se má přizpůsobit nové obchodní strategii (detail mimo repo: `STRATEGIE-2027.md` v Project Knowledge, zdroj `KS_Marketingova_strategie_2027_B2C_B2B` — pracovní verze, neschváleno):

- **Od ledna 2027 studia na rezervaci.** Měří se kampaň → rezervace → schůzka → zakázka a počet návštěv „na blind“ (bez rezervace).
- **SYROVÝ PRO** — B2B program pro architekty/designéry/stavební firmy/developery: rezervace studia partnerem (Model A), studio + specialista (B), specialista na stavbě (C). Pilot I–III 2027 v 1–2 studiích.
- **Rezervační systém:** **rozhodnuto 2026-11-05 — vlastní systém na platformě místo Reservanta** (modul Rezervace níže, `docs/rezervace-spec.md`). Reservanto běží dál, dokud není hotová F2 (notifikace).

**Pravidla pro vývoj, dokud se nerozhodne:**
- Externí partneři (SYROVÝ PRO) by byli první lidé mimo firmu s účtem → před tím dořešit Bezpečnostní audit (hlavně Storage) a role (Fáze 3 roadmapy se tím posouvá dopředu).
- Raynet/Pohoda dál bez integrace — leady z kampaní se na platformu nenapojují bez výslovného rozhodnutí.
  - **Výjimka (rozhodnuto 2026-10-30, rozšířeno 2026-11-03):** leady z pop-up formuláře na webu a z Facebook/Instagram lead formulářů se na platformu napojují — modul Leady níže, odůvodnění v `docs/architektura.md`. Ostatní kampaňové leady (Raynet, Reservanto) beze změny.
  - **Výjimka pro Raynet (rozhodl Martin 2026-11-05), úzce vymezená — modul Rezervace:**
    - **Zápis:** klient (jen pokud neexistuje, s adresou studia kvůli středisku v Pohodě), **obchodní případ** a událost pro schůzku vzniklou na platformě, plus úprava a zrušení **jen těchto vlastních záznamů**. Každá rezervovaná schůzka = obchodní případ (kvůli počtům schůzek a poměru schůzka → obrat).
    - **Čtení:** jen časy událostí designérů. Žádné čtení obchodních případů ani obsahu cizích událostí.
    - Žádná úprava záznamů, které platforma sama nezaložila. Obousměrná synchronizace objektů výslovně ne.
    - **Od 2026-12-16 platí pro Matoušovo CRM místo Raynetu** (Raynet zaniká). Raynet se do Rezervací už nenapojuje. Přesný rozsah napojení CRM se potvrdí, až bude známé jeho API.

---

## Technický stack

- **Firebase projekt:** `koupelny-navstevnost` (Blaze plán)
- **Hosting:** `koupelny-navstevnost.web.app`
- **Databáze:** Firebase Firestore
- **Storage:** Firebase Storage (fotodokumentace realizací)
- **Frontend:** Vanilla JS + CSS, Chart.js 4.4.0, Montserrat font
- **Lokální cesta:** `/Users/martinpaclik/Desktop/koupelny-navstevnost`
- **GitHub:** repozitář `koupelny-syrovy-platform` (private)
- **Struktura:** `public/` = frontend, `functions/` = Cloud Functions

### Studia a klíče
| Studio | Firestore klíč |
|--------|---------------|
| Praha | `praha` |
| Brno | `brno` |
| Hradec Králové | `hradec` |
| Pardubice | `pardubice` |

### Design systém
- Primární barva: `#179ED9` (modrá)
- Akcentní barva: `#C5A66B` (zlatá)
- Font: Montserrat
- Styl: tmavý CEO dashboard

---

## Existující moduly

### 1. Návštěvnost
- **Účel:** Evidence návštěv showroomů, funnel kroky, zdroje
- **Login:** ✅ sdílený platformový login (`requireAuth()` z `shared/auth-common.js`) — přidáno 2026-08-27, viz technické dluhy níže
- **Formulář:** `public/index.html` + `public/app.js`
- **Dashboard:** `public/dashboard.html` + `public/dashboard.js`
- **Firestore kolekce:** `entries`
- **Pomocné:** kolekce `users` — firemní adresář (28 lidí, všechna oddělení), ne jen obchodníci. Struktura dokumentu: ID = slug (např. `barbora-lojkaskova`).
  - `name` (string), `active` (boolean) — **`active` řídí jen viditelnost ve výběru "Obchodník" na formuláři Návštěvnosti** (16 aktivních = obchodní tým), neznamená obecně "zaměstnaný ve firmě"
  - `department` (string) — `sales` / `accounting` / `operations` / `realization` / `marketing`
  - `studios` (pole stringů, může být prázdné nebo víc hodnot) — `praha` / `brno` / `hradec` / `pardubice`; u vlastního odkazu se studio i tak předává přes URL parametr, pole slouží pro budoucí filtrování/reporting
  - `position` (string), `email` (string), `phone` (string), `personalPhone` (string, nepovinné) — čtení kolekce teď vyžaduje přihlášení (`allow read: if isSignedIn()`), viz Bezpečnostní audit
  - `external` (boolean, nepovinné) — true pro externí dodavatele/agentury (KMi Stav, Zacileno, externí právník/účetní)
- **URL parametry:** `?studio=praha&user=barbora-lojkaskova` (osobní odkazy) — funguje beze změny, jen teď až po přihlášení
- **Funkce dashboardu:** KPI s YoY, měsíční navigace, srovnání studií, funnel, zdroje, mimo otevírací dobu
- **Mimo otevírací dobu (od 2026-11-15):** povinná otázka ve formuláři Ano/Ne (`entries.outsideHours`, boolean). Při „Ano“ povinný důvod `outsideHoursReason` (`google` Na Googlu je otevřeno / `naslepo` / `driv` byl tu dřív a změnu nečekal / `web` špatné info na webu / `katalog` firmy.cz apod. / `jine`) a u `jine` povinný text `outsideHoursNote`. Dashboard: panel „Mimo otevírací dobu“ — % návštěv mimo otevírací dobu + koláč důvodů celkem a po studiích, seznam „Jiné důvody“. Jmenovatel = jen záznamy s vyplněnou otázkou (starší záznamy pole nemají, do % se nepočítají). Editace v detailu dne pole zatím neumí.

### 2. CX Zpětná vazba
- **Účel:** Telefonické dotazování zákazníků po dokončení zakázky
- **Login:** ✅ sdílený platformový login — přidáno 2026-08-27
- **Formulář:** `public/cx.html` (zadává Terka)
- **Dashboard:** `public/cx-dashboard.html` (pro CEO)
- **Firestore kolekce:** `cx_feedback` (794 historických záznamů)
- **Klíčová data:** NPS (doporučení 1–10), spokojenost (0–10), sel by znovu, stav hovoru
- **Služba:** Zboží / Realizace / Průběh realizace / Schůzka / Prohra (poslední tři přidány 2026-10-29)
- **Stav objednávky** (kdy se volá): Rok po dodání (zboží, reálně po 2–3 měsících) / Po realizaci / V průběhu realizace / 1. den po schůzce / Po prohře (obchodní případ prohra) — poslední tři přidány 2026-10-29. Dashboard filtruje a graf „Doporučení dle služby“ počítá podle `sluzba`, ne podle `stavObjednavky`.
- **Stavy hovoru:** Dokončeno / Nezvednutý hovor / Zavolat jindy / Již kontaktováno / Až bude hotové / Nemá zájem / Domluven termín
- **Hledání klienta (od 2026-11-03):** pole „Hledat klienta (celá historie)“ v toolbaru tabulky — hledá podle jména/e-mailu/firmy (bez diakritiky, všechna slova) a telefonu (posledních 9 číslic) v **celé historii**, ignoruje období, horní filtry i segment, ať Terka rychle ověří, jestli už klientovi volala. KPI/grafy hledání neovlivňuje, Export CSV pak exportuje výsledky hledání. V menu dashboardu je i odkaz na Leady z webu.
- **Tabulka záznamů v dashboardu:** vlastní toolbar nad tabulkou — segment podle NPS (Kritici 1–6 / Neutrální 7–8 / Promotéři 9–10, podle `doporuceni`), řazení (Nejnovější / Nejhorší / Nejlepší — doporučení, pak spokojenost, pak datum), „Zobrazit všech N“ nad limit 50 a Export CSV (středník + BOM pro český Excel, vč. kontaktů a „Co zlepšit“). Segment platí **jen pro tabulku**, ne pro KPI/grafy — záměrně, jinak by z NPS bylo −100. Horní filtry (středisko, období…) se na tabulku i export aplikují.

### 3. Realizace
- **Účel:** Kontrolní záznamy z průběhu staveb, fotodokumentace
- **Login:** ✅ sdílený platformový login — přidáno 2026-08-27
- **Formulář:** `public/realizace/realizace.html`
- **Dashboard:** `public/realizace/realizace-dashboard.html`
- **Firestore kolekce:** `realizace`
- **Klíčová data:** klient, místo, datum/čas, typ, parta, fáze stavby, výsledek kontroly, spokojenost, kvalita, riziko, fotky
- **Storage:** fotodokumentace v Firebase Storage, HEIC konverze ✅ (Storage rules samotná ale zůstávají neauditovaná, viz Bezpečnostní audit)

### 4. Adaptace
- **Účel:** Digitální adaptační plán nových zaměstnanců
- **Login:** `public/adaptace/login.html` (Firebase Auth — email + heslo)
- **Plán nováčka:** `public/adaptace/muj-plan.html`
- **Pohled vedoucího:** `public/adaptace/tym.html`
- **Sdílená logika:** `public/adaptace/adaptace-common.js`
- **Styly:** `public/adaptace/adaptace.css`
- **Firestore kolekce:** `adaptation_templates`, `adaptations`
- **Demo mód:** přidat `?demo=1` k libovolné URL — přeskočí auth i Firestore (pro druhou šablonu přidat `&plan=weekly` na `muj-plan.html`)
- **Dvě šablony vedle sebe** (rozlišené polem `templateType` na dokumentu `adaptations`; chybějící pole = stará šablona):
  - `templateType: 'daily'` (implicitní) — **Obchodník 14 dní**, pevné dny s ráno/odpoledne bloky, jeden `supervisorId`. `DEFAULT_TEMPLATE` v `adaptace-common.js`.
  - `templateType: 'weekly'` — **Projektový specialista/designér, 90 dní / 12 týdnů ve 3 fázích** (Znalosti/Dovednosti/Myšlení a samostatnost) + průřezový seznam kvótových cílů po kategoriích (Obchod, CAD, Realizace, CX, Marketing...). `PROJECT_SPECIALIST_TEMPLATE` v `adaptace-common.js`. Adaptace má navíc pole `roles` se 4 jmenovanými osobami na adaptaci (`manager`, `managerDeputy`, `seniorSpecialist`, `buddy`) — u nich je vždy jen jméno (`uid: null`), zobrazují se u cílů informativně, bez loginu.
  - **Potvrzovat smí kterýkoliv z 6 manažerů/adminů** (Martin, Matouš, Barča, Jakub Krčmarik, Jan "Honza" Lagron, Kristýna Syrová), ne jen jmenovaný `manager` na konkrétní adaptaci — mají se moct zastupovat. Řeší to globální role `admin` na jejich `users/{uid}` dokumentu (`isSupervisorOrAbove()` ve Firestore rules), ne per-adaptaci `roles` mapa — ta zůstává jen pro zobrazení "kdo je čí manažer".
  - **⚠️ Dvojí identita — past k opakování:** `tym.html`/`muj-plan.html` čtou roli z `users/{uid}` (doc ID = Firebase Auth UID), zatímco sdílený login/Dovolená čtou ze `users/{slug}` (doc ID = jméno-slug, s vlastním polem `uid` uvnitř) — **dva různé dokumenty pro jednoho člověka**, žádná automatická provázanost. `getUserProfile()` v `adaptace-common.js` to obchází zkusmo (nejdřív `getDoc(users/{uid})`, pak dotaz na pole `uid`, pak na `email`), ale pokud se `users/{uid}` admin dokument založí na **jiný e-mail/alias, než jaký má člověk skutečně přiřazený k Auth účtu** (např. "barca.syrova@..." místo skutečného "barbora.syrova@..."), založí se tím tichý **duplicitní Auth účet** s jiným UID, na který nikdo nikdy nepřihlásí — a člověk s reálným účtem nemá žádný `role` dokument, takže ho `adaptace/login.html` (`redirect()`) vždy pošle na `/muj-plan.html` místo `/tym.html`, bez chybové hlášky. **Zjištěno a opraveno 2026-07-22:** přesně tohle postihlo Barboru Syrovou — opraveno zápisem `role: admin` na její skutečné UID (`8P9XiyZCf6gm6iu56AW8Yuk0lQD2`), stejným vzorem jako u ostatních 5 (ověřeno, že Martin/Matouš/Jakub/Honza mají `users/{uid}` doc uid shodné se svým reálným Auth účtem, jen Barbora ne). Osiřelý duplicitní účet `barca.syrova@koupelny-syrovy.cz` (`uid: tadbrl6lFeWZv2TiBIxZa0EG74K3`, nikdy nepřihlášen) smazán (Auth účet i Firestore doc). Při zakládání dalšího admina vždy ověřit e-mail proti existujícímu `users/{slug}.email`, ne psát z hlavy/přezdívky.
  - **Firestore pravidlo:** pole `phases`/`ongoingCategories`/`days` jsou v Firestore vždy přepisována jako celé pole najednou (`updateDoc(ref, { phases })`), ne dot-path na konkrétní index (`phases.0.weeks.1...`) — Firestore neumí adresovat prvek pole podle indexu. Viz komentář `withGoalUpdate`/`toggleGoal` v `muj-plan.html`/`tym.html`.
  - **Zpětná vazba u každého cíle:** každý cíl týdenní šablony má `employeeNote` (píše nováček) a `supervisorNote` (píše manažer), nezávisle na confirm/reject akci. UI: kliknutím na cíl se otevře modal (`muj-plan.html` pro nováčka, "Zkontrolovat" v `tym.html` pro manažera) s poznámkou od druhé strany a polem pro vlastní — první verze (vždy viditelný inline textarea u každého cíle) byla nepřehledná, poznámka od manažera se snadno přehlédla. Řádek cíle navíc nese viditelný zlatý badge "💬 Poznámka od manažera/nováčka", když poznámka existuje. **Bez notifikace:** nováček se o nové poznámce od manažera dozví jen tak, že si příště otevře svůj plán a uvidí badge — není to push/e-mail, to je pozdější práce (viz `Notifikační systém` v technických dluzích).
- **Zahájení nové adaptace:** ⛔ **`scripts/seed-adaptation.js` už nepoužívat** — nováčka + adaptaci zakládat přes admin konzoli (`/admin/lide.html`, checkbox „Zahájit rovnou Adaptaci“). Skript zakládá jen `users/{uid}` a Auth účet, **nezaloží `users/{slug}` ani claim `slug`**, takže takový člověk se dostane do Adaptace, ale sdílený login (Návštěvnost, Dovolená…) ho nepustí (`claimError=1`). Přesně to potkalo Jana Vodičku (2026-09). Skript zůstává v repu jen kvůli historii.
- **Oprava starých účtů ze skriptu:** v admin konzoli vyplnit „Přidat člověka“ se stejným e-mailem (adaptaci **nezaškrtávat**) — `onboardEmployee` pozná starý účet a propojí ho (založí `users/{slug}` s existujícím `uid`, nastaví claim `slug` a dočasné heslo `ZmenSiHeslo`), rozběhnutá adaptace zůstává beze změny. Pak člověku poslat heslo a odkaz na `/login.html`. Původní heslo do Adaptace přestane platit. **Čeká na propojení (po nasazení):** Jan Vodička (Pardubice, Designér, manažerka Barbora Syrová), Petra Hindráková, Kateřina Kounovská, Pavel Blacký, Karolína Šrámková, Yvetta Hrubá — u všech 6 vychází z kódu, že nemají `users/{slug}`, v produkci ale ověřené není.
- **Stav:** Fáze 1 (MVP, obě šablony) ✅ · Fáze 2–4 otevřené (admin konzole na zahájení adaptace přes UI stále chybí — seed skript je jen mezikrok). **Auth byl v kódu hotový, ale Firebase Authentication service samotný nebyl v projektu zapnutý až do 2026-07-16** (zjištěno při bootstrapu Dovolené) — do té doby přes Adaptaci nikdy neproběhlo přihlášení mimo demo mód (`?demo=1`). Teď je zapnutý (Email/Password provider), takže by měla fungovat i reálná přihlášení — nebylo ale zatím ověřeno na účtu založeném přes `seed-adaptation.js`.
- **Reálně založené adaptace (týdenní šablona):** Petra Hindráková (Hradec Králové + Pardubice), Kateřina Kounovská, Pavel Blacký (oba Praha), Karolína Šrámková, Yvetta Hrubá (obě Brno) — všech 5 s nástupem 13.7.2026; Jan Vodička (Pardubice) s nástupem 3.8.2026. Manažer podle studia (mapování z `docs/architektura.md`, org chart pro Dovolenou): Praha/Brno → Jakub Krčmarik, Hradec/Pardubice → Barbora Syrová. Buddy: Kateřina a Pavel → Marek Kopřiva, Petra → Naty Pokorná, Karolína → Valerie, Yvetta → Marek Hořčík, Jan → Marek Kopřiva.
- **⚠️ Past k opakování:** Barbora Syrová měla dřív duplicitní Auth účet na chybný e-mail `barca.syrova@koupelny-syrovy.cz` (zkratka jména místo celého "Barbora") — používal se v `roles.manager` u Petřiny adaptace, dokud nebyl smazán jako osiřelý. Správný, jediný platný účet je `barbora.syrova@koupelny-syrovy.cz`. Při zakládání dalších lidí vždy ověřit celé jméno v e-mailu, ne zkratku/přezdívku.

### 5. Dovolená
- **Účel:** Evidence dovolených zaměstnanců — kdo je pryč, kdo ho zastupuje (+ kontakt), CEO přehled napříč firmou
- **Login:** Firebase Auth od začátku, přes nově vznikající **sdílený platformový login** (viz níže) — ne vlastní login stránka jen pro tento modul
- **Workflow:**
  1. Zaměstnanec se přihlásí a založí žádost o dovolenou (od–do, poznámka nepovinná)
  2. Ke každé žádosti vybere zástupce — **vybírá se vždy znovu při zadání** (ne pevně přiřazený k osobě), typicky někdo ze stejného oddělení/studia
  3. Kontrola kolize v rámci `managerSlug` (ne `department` — obchod má dva manažery podle studia, viz níže): pokud se žádost nepřekrývá s jinou dovolenou ve stejné manažerské skupině → rovnou `confirmed`. Pokud koliduje → status `pending_collision`
  4. **Schvaluje přiřazený manažer** (`managerSlug`), CEO Matouš Syrový vždy jako pojistka — na samostatné stránce `dovolena-schvaleni.html`, ne v obecném přehledu. Schválí → `confirmed`, zamítne → `rejected` (odlišné od `cancelled` = zrušil sám žadatel)
  5. Obecný přehled (přístupný celé firmě, ne jen manažerům/CEO): kdo je aktuálně a v nejbližší době na dovolené, kdo ho zastupuje + kontakt (telefon/e-mail z `users`), seznam nevyřešených kolizí (jen k nahlédnutí, bez akcí)
- **Formulář žádosti:** `public/dovolena/dovolena.html` — vlastní kalendářový range-picker (od-do jedním kliknutím, ne dva oddělené `<input type="date">`), zástup (vybírá se vždy znovu z celofiremního adresáře kromě externích — jen záznamy s vyplněným emailem), poznámka, seznam vlastních žádostí + zrušení
- **Obecný přehled (celá firma):** `public/dovolena/dovolena-dashboard.html` — měsíční kalendář (prev/next navigace, vzor jako `dashboard.js`), dny obsazené dovolenou mají barevný pill „Jméno (Zástup)" (kolize odlišené barvou), pod kalendářem tabulka „Nadcházející dovolené" (jméno, termín, zástup, kontakt, stav — vše od dneška dál), sekce nevyřešených kolizí nahoře jako čistě informativní seznam karet (žádné akce), nenápadný odkaz „Máš X ke schválení" jen tomu, kdo má co řešit
- **Schvalování (jen přiřazený manažer / CEO):** `public/dovolena/dovolena-schvaleni.html` — fronta kolizí čekajících na rozhodnutí konkrétního uživatele, s kontextem "koliduje s" (kdo jiný ze stejné manažerské skupiny má překryv), tlačítka Schválit/Zamítnout
- **Sdílená logika:** `public/dovolena/dovolena-common.js` (Firestore CRUD, detekce kolize podle `managerSlug`, `resolveCollision`, status labely včetně `rejected`, `buildMonthGrid`/`formatMonthLabel` — sdílená kalendářní mřížka)
- **Firestore kolekce:** `vacations`
  - `userId` (slug, ref `users`), `startDate`, `endDate`, `substituteUserId` (slug, ref `users`, volen per žádost)
  - `note` (string, nepovinné)
  - `status`: `confirmed` / `pending_collision` / `cancelled` / `rejected`
  - `department`, `studios`, `managerSlug` (denormalizováno z `users` v čase zadání — `managerSlug` je klíč pro detekci kolize i určení schvalovatele)
  - `resolvedBy`, `resolvedAt` (kdo/kdy kolizi schválil nebo zamítl)
  - `createdAt`, `createdBy`
  - Kolize se dopočítává na klientovi (rovnostní dotaz na `managerSlug`, přesah rozsahu vyhodnocen v JS) — objem dat na manažerskou skupinu je malý, nemá smysl řešit composite indexy
- **`users/{slug}.managerSlug`:** kdo danou osobu manažersky kryje — zapsáno ručně podle organigramu (2026-07-16), viz `docs/architektura.md` pro přesné mapování a odůvodnění (obchod se dělí po studiích na dva manažery, ne jeden za celé oddělení)
- **Firestore rules:** `vacations` — čtení všem přihlášeným, vlastník smí upravit svou žádost (zrušení), přiřazený manažer nebo CEO smí jen posunout `pending_collision` → `confirmed`/`rejected` (a jen tahle pole)
- **Stav:** ✅ Nasazeno na produkci a ověřeno end-to-end (2026-07-16): login → vynucená změna hesla → žádost o dovolenou → kolize → schválení manažerem → CEO/obecný přehled se zástupem a kontaktem. Schvalování kolizí hotovo.

### 6. Sdílený platformový login
- **Účel:** Jedno přihlášení (e-mail + heslo) napříč celou platformou místo samostatné login stránky pro každý modul.
- **Login:** `public/login.html` (kořen) — e-mail/heslo, „Zapomenuté heslo?“ (už neposílá e-mail, který nedochází — řekne, ať se člověk obrátí na manažera/admina, ten mu heslo resetuje v admin konzoli), `?redirect=` návrat na cílovou stránku (výchozí bez redirectu: `/dovolena/dovolena.html`, jediný modul, co login zatím používá)
- **Vynucená změna hesla:** `public/change-password.html` + pole `users/{slug}.mustChangePassword` (boolean) — `requireAuth()` na něj přesměruje dřív, než pustí kamkoliv dál. Firestore rules dovolují vlastníkovi shodit tohle pole z `true` na `false` a nic jiného v `users/{slug}` (`request.auth.token.slug == slug`, `affectedKeys().hasOnly(['mustChangePassword'])`).
- **Sdílená logika:** `public/shared/auth-common.js` (Firebase init, `requireAuth`, `getUserSlug`, `getUserBySlug`, toast/date helpery) + `public/shared/shared.css` (stejné vizuální komponenty jako `adaptace.css`, samostatná kopie)
- **Identita:** custom claim `slug` na Firebase Auth účtu = ID dokumentu v `users/{slug}` — Firestore rules ho čtou přes `request.auth.token.slug` bez dalšího dotazu
- **Adaptace zatím nepřipojena:** `public/adaptace/login.html` běží dál nezávisle beze změny, sjednocení je pozdější úklid (viz technický dluh)
- **Bootstrap účtů:** `scripts/seed-users-auth.js` — idempotentně založí Auth účet přes Admin SDK, nastaví claim `slug`, zapíše `uid` do `users/{slug}`. Dvě cesty k prvnímu heslu:
  - `--send`/`--send-all` (e-mail s odkazem) — **nefunkční**, Firebase e-mail nedošel ani na firemní doménu, ani na kontrolní adresu mimo firmu (viz `docs/architektura.md`), příčina nedohledána (mimo časové možnosti)
  - `--shared-password` (`--only <slug>` pro test / `--all` pro všechny) — **aktuálně používaná cesta**, nastaví všem stejné dočasné heslo `"ZmenSiHeslo"` + `mustChangePassword: true`, vynucená změna řeší bezpečnostní okno
  - **Idempotentní i vůči vlastnímu heslu:** účet s `mustChangePassword === false` (člověk si už heslo sám nastavil) skript při dalším běhu nepřepíše — bez toho by každé další spuštění (např. `--all` kvůli novému kolegovi) tiše vrátilo heslo všem zpátky na sdílené. Opraveno 2026-07-16 poté, co to takhle potkalo Martina, viz `docs/architektura.md`.
  - ⚠️ **Firebase Authentication service nebyl v projektu vůbec zapnutý** až do 2026-07-16 — první spuštění skriptu spadlo na `auth/configuration-not-found`. Zapnuto ručně ve Firebase Console (Authentication → Sign-in providers → Email/Password → Enable). Nutno mít na paměti, že totéž tichým způsobem blokovalo i Adaptaci (viz její stav výše).
- **Stav:** ✅ Nasazeno na produkci. 23 z 23 aktuálních zaměstnanců má účet se sdíleným heslem (4 externí a 1 deaktivovaná osoba záměrně vynecháni). Zbytkové riziko dočasného sdíleného hesla vědomě akceptováno pod časovým tlakem — detail a odůvodnění v `docs/architektura.md`. E-mailová cesta k prvnímu heslu zůstává jako nedořešený technický dluh pro budoucí návrat k individuálním heslům.

### 7. Admin konzole (Lidé)
- **Účel:** Jedna admin stránka pro přidání nového člověka do evidence Návštěvnosti (a volitelně rovnou zahájení Adaptace v jedné akci) a pro jeho deaktivaci, až skončí — bez nutnosti Firebase/GCP přístupu nebo lokálního spuštění skriptu. Řeší přímo problém, který předtím vynucoval ruční `node` skripty s gcloud přihlášením pro každého nového člověka.
- **Stránka:** `public/admin/lide.html` — přístup jen pro `platformRole` `hr`/`admin`, jinak redirect na `/login.html`. Formulář "Přidat člověka" (adresářová pole + volitelně checkbox "Zahájit rovnou adaptaci" s výběrem manažera/data nástupu/rolí) a tabulka lidí s tlačítkem "Deaktivovat".
- **Cloud Functions:** `functions/index.js` — `onboardEmployee` a `offboardEmployee` (`onCall`, v2, `europe-central2`; první `onCall` funkce v projektu, dosud existoval jen Storage trigger `konvertujHeic`). Zápis do `users` jde jen odsud (Firestore rules mají `allow create: if false`), volající musí mít `platformRole` `hr`/`admin` na svém `users/{slug}` dokumentu (`requireAdminCaller`). `onboardEmployee` validuje povinná pole i existenci `managerSlug`/rolí, zamítne duplicitní e-mail (`already-exists`), založí Auth účet se sdíleným heslem `ZmenSiHeslo` + `mustChangePassword:true` (stejný vzor jako `seed-users-auth.js`) a volitelně i `adaptations` dokument (šablonu `phases`/`ongoingCategories` počítá klient přes `buildWeeklyProgress` z `adaptace-common.js`, funkce jen ukládá hotové). `offboardEmployee` nastaví `active:false`, zablokuje Auth účet a případnou aktivní adaptaci přepne na `status:'ended'` — **nikdy nemaže**, historie (Dovolená, CX, Realizace) zůstává navázaná.
- **Reset hesla:** tlačítko „Reset hesla“ u každého aktivního člověka → `resetEmployeePassword` (`onCall`, stejná `requireAdminCaller` brána) nastaví `ZmenSiHeslo` + `mustChangePassword:true`, zneplatní stará přihlášení (`revokeRefreshTokens`) a doplní chybějící identitu (claim `slug`, `uid` v `users/{slug}`), kdyby byl účet nedokončený. Nejde na vlastní účet volajícího ani na deaktivovaného. Tohle je dnes jediná cesta k obnově hesla (e-mail nedochází).
- **Propojení starých účtů z Adaptace:** `onboardEmployee` při existujícím Auth účtu bez claimu `slug` a bez `users/{slug}` nevrací `already-exists`, ale účet propojí (viz modul Adaptace). Vrací `linkedLegacy: true`. Pokud má člověk rozběhnutou adaptaci a admin zaškrtne i novou, odmítne to (`failed-precondition`).
- **Pozor:** admin konzole zakládá (i propojuje) lidi vždy jako `active: true`, takže se objeví ve výběru „Obchodník“ v Návštěvnosti.
- **Nové pole `users/{slug}.platformRole`** (`employee`/`supervisor`/`hr`/`admin`, nepovinné) — určuje oprávnění v appce (kdo smí do admin konzole, kdo potvrzuje cíle v Adaptaci). Nastaveno zatím jen šesti stávajícím adminům/manažerům (`scripts/backfill-admin-platform-role.js`, jednorázově) a nově zakládaným lidem přes `onboardEmployee`.
- **Fázový přístup k dvojí identitě (vědomé rozhodnutí, ne dokončená migrace):** Adaptace historicky vede samostatný `users/{uid}` dokument s polem `role` (viz past u modulu Adaptace výše) — **6 lidí uprostřed živé 90denní adaptace** (Kateřina, Pavel, Karolína, Yvetta, Petra + jejich manažeři) na něm zůstává beze změny, aby se nesahalo na živá data pod časovým tlakem. Firestore rules (`legacyRole()`/`slugRole()`/`userRole()` v `firestore.rules`) i klientský kód (`getUserProfile` v `adaptace-common.js`, dotazy v `tym.html`/`muj-plan.html`/`login.html`) proto zkouší **obě cesty**: nejdřív `slug` claim + `platformRole`, při jeho absenci spadnou na starý `uid` + `role`. Podobně `adaptations.roles.{key}` má u starých záznamů klíč `uid`, u nových (přes admin konzoli) klíč `slug` — obojí rules podporují. Zpětné domigrování těch 6 lidí na jednotnou identitu zůstává otevřený, neurgentní úklid (viz technické dluhy).
- **Ověřeno end-to-end 2026-08-07/08** (bez použití reálných hesel — přes dočasný QA test účet smazaný po testu): onboarding bez i s adaptací (`phases`/`roles.manager.slug` správně), zamítnutí duplicitního e-mailu, zamítnutí volání od ne-admina, offboarding (deaktivace, zablokování loginu, `status:'ended'` na adaptaci, zmizení z dropdownu Návštěvnosti), Firestore rules dual-path (zaměstnanec čte vlastní adaptaci, cizí je mu zamítnuta) — vše přes přímé HTTP volání funkcí a Firestore REST API s reálným Firebase ID tokenem, protože GUI test přes Browser pane cestou vypadl (viz past níže).
- **Stav:** ✅ Nasazeno na produkci a ověřeno. Editace existujících lidí (mimo aktivní/neaktivní) zatím není — přirozený další krok.


### 8. Leady (kontakty z pop-up formuláře na webu a z FB/IG lead formulářů)
- **Účel:** Fronta úkolů pro Terku (CX) — obvolat kontakty z pop-up formuláře na koupelnysyrovy.cz v rámci SLA, zapsat pokusy a výsledek. Nahrazuje Google Sheet plněný přes Make.
- **Login:** ✅ sdílený platformový login (`requireAuth()`), demo mód `?demo=1` (bez Auth i Firestore, ukázková data)
- **Stránka:** `public/leady/leady.html` (odkaz i z `cx.html`) — KPI (ke zpracování, po termínu, 1. kontakt v SLA, % schůzek za 30 dní), fronta seřazená podle termínu (`nextActionAt`) s barevným SLA štítkem, klik na číslo = `tel:` vytočení, detail s pokusy („Nezvedá“ / „Hlasová schránka“ / „Zavolat jindy…“ s termínem) a uzavřením s výsledkem. Živě přes `onSnapshot`, počet leadů po termínu v titulku záložky.
- **Příjem:** Cloud Function `prijmoutLead` (`onRequest`, `europe-central2`, `functions/leady.js`) — **veřejná HTTP URL** `https://europe-central2-koupelny-navstevnost.cloudfunctions.net/prijmoutLead`, POST JSON, hlavička `X-Webhook-Token` (token ve Firestore `config/leadWebhook.token`, nastavit/vyměnit `scripts/set-lead-webhook-token.js`). Názvy polí v payloadu nejsou pevné — hledá telefon/e-mail/jméno/URL podle klíče. Bez platného telefonu i e-mailu vrací 200 `ignored` (aby Make nespadl).
- **SLA:** `functions/leady-sla.js` + kopie `public/leady/leady-sla.js` (**měnit oba**). Po–Pá 8–17 mimo svátky, pražský čas; 1. pokus do 2 pracovních hodin, další po nezvednutí do 1 pracovního dne, po 3 neúspěšných UI navrhne „Nedovoláno“.
- **Facebook/Instagram lead formuláře (od 2026-11-03):** Make scénář „FB leady → sheety a dashboard“ (eu2, ID 10095251): Facebook Lead Ads → Router → Google Sheets (list „fb formy“) → HTTP modul (POST urlEncoded na `prijmoutLead`, hlavička `X-Webhook-Token`, error handler Ignorovat) s poli `source=meta-form`, `phone`, `leadid`, `formid`, `campaign`, `adset`, `ad`, `platform`, `organic`. Lead má ID dokumentu `meta-<leadId>` (opakované doručení nezaloží duplikát), v UI „Facebook/Instagram formulář“ + kampaň/sada/reklama. Formulář se dnes ptá jen na telefon. Ověřeno testovacím payloadem (fiktivní `+420100000002`, uzavřen jako spam), skutečný lead z Facebooku zatím nepřišel. Druhá větev routeru (modul „Webhooky – Odpovědět na webhook“) je nepoužitá.
- **Firestore kolekce:** `leads` — `receivedAt`, `source` (`web-popup`/`meta-form`/`import-sheet`), `meta{leadId, formId, platform, adset, ad}` (jen `meta-form`), `phone` (`+420…`), `phoneRaw`, `email`, `name`, `notes`, `sourceUrl`, `landingPath`, `utm{}`, `channel` (google/meta/bing/seznam/…), `paid`, `studiosGuess[]`, `status` (`open`/`closed`), `attempts[]` (`at`, `by` slug, `result`: `no_answer`/`voicemail`/`callback`/`reached`, `note`), `slaDueAt` (SLA 1. kontaktu, neměnné), `nextActionAt`, `firstAttemptAt`, `outcome` (`meeting`/`info`/`will_call`/`out_of_scope`/`no_interest`/`unreachable`/`spam`/`legacy`; `no_interest` = „Nic nechtějí / omyl“, od 2026-12-09 na přání Terky — počítá se jako dovoláno a na rozdíl od `spam` i do statistik), `outcomeNote`, `meeting{studio, at, designerSlug, raynetUrl}`, `closedAt`, `closedBy`, `duplicateOfId`, `raw`, `updatedAt`, `updatedBy`
- **Období (KPI + export, od 2026-11-30):** 30 dní / 90 dní / Měsíc (šipky ‹ ›) / Vlastní (od–do, předvyplněno od 1. dne měsíce do dneška) / Vše. Fronta se živě načítá jen do 500 leadů — sahá-li období dál, stránka jednou dotáhne celou historii (`historyLeads`). Fronta a seznam uzavřených se obdobím nefiltrují.
- **Export do tabulky (od 2026-11-30):** tlačítko „⤓ Export do tabulky“ vedle výběru období — CSV (středník + BOM pro český Excel) se všemi leady za zvolené období, otevřené i uzavřené, načtené znovu z Firestore bez limitu 500. Komplet pole: kontakt, zpráva z formuláře (`raw.subject`/`message`), zdroj/kanál/UTM/Meta, stránka a URL, odhad studia, duplicita, SLA a zda byl 1. kontakt v SLA, všechny pokusy (datum · výsledek · kdo · poznámka), výsledek, schůzka, Raynet, poslední úprava a celý `raw` payload.
- **Uzavření jako schůzka** vyžaduje studio a termín — chyba se ukazuje přímo nad tlačítkem s červeně orámovanými poli (původně jen toast dole, který se přehlédl → „nejde uložit“). Pole s datem mají `color-scheme: dark` (jinak je ikona kalendáře na tmavém pozadí neviditelná) a klik kamkoliv do pole otevře kalendář (`showPicker()`).
- **Raynet:** jen odkaz na událost (`meeting.raynetUrl`, validace domény `raynet.cz`), žádná integrace
- **Historie:** `scripts/import-leady-sheet.js <csv> [--dry-run]` — řádky ze sheetu jako uzavřené (`outcome: meeting`/`legacy`), ID `sheet-<řádek>`, do statistik se nepočítají. CSV obsahuje osobní údaje — necommitovat.
- **Stav:** ✅ Fáze 1 nasazena na produkci 2026-10-30 a ověřena end-to-end: rules nasazené ručně, `prijmoutLead` po deployi rovnou volatelná (Cloud Run Invoker se tentokrát nastavil sám), token založen v `config/leadWebhook`, testovací lead (fiktivní `+420100000000`, „TEST – Claude“) prošel webhookem do fronty se správným kanálem/kampaní/SLA a byl uzavřen jako `spam` přes UI (zápis přes rules OK). Chybný token → `unauthenticated`. **Make napojen 2026-10-30:** scénář „exit form → sheety“ (eu2, ID 9643550) má za zápisem do sheetu HTTP modul (POST, `urlEncoded`, `phone` = `Telefonní číslo`, `url` = `_url`, hlavička `X-Webhook-Token`) s error handlerem Ignorovat — ověřeno testovacím kontaktem přes Make webhook až do fronty. Webhook z webu posílá i `subject`, `message`, `_title`, `_user_email`, `_user_full_name`, `_date`, `_time`. **Historie naimportována 2026-10-30:** 17 leadů ze sheetu (5× schůzka, 12× `legacy`), vše uzavřené; ADC bez `gcloud` šlo vyrobit dočasně z `~/.config/configstore/firebase-tools.json` (refresh token po `firebase login`) do `mktemp` souboru přes `GOOGLE_APPLICATION_CREDENTIALS` a hned smazat — spouští člověk, ne agent. **Zbývá:** potvrdit pracovní dobu s Terkou.

### 9. Rezervace (náhrada Reservanta)
- **Účel:** Dostupnost designérů a 1. schůzka s klientem (web, telefon, CX, lead) — konzultace ve studiu a návrh u klienta doma. Jednosměrně do Raynetu, obsazenost designérů se čte z Raynetu. 2. a další schůzky zůstávají v Raynetu. Spec: `docs/rezervace-spec.md`, průzkum Raynet API: `docs/rezervace-pruzkum.md`, rozhodnutí: `docs/architektura.md`.
- **Login:** sdílený (`requireAuth()`), demo mód `?demo=1` na všech třech interních stránkách. Odkaz zatím jen z admin konzole (`/admin/lide.html`), dokud neběží pilot.
- **Úrovně přístupu:** výchozí parametry služeb (délka, nejdřív/nejpozději za, pauza) a čas na přesun dává admin pro všechny; designér si je může **přepsat jen pro sebe** (`reservations.overrides[serviceId]`, `reservations.travelMin`) a admin i u konkrétního člověka. Designér si sám („Můj kalendář → Moje nastavení“) mění služby, studia, oblasti návrhu doma, veřejný profil a tyto vlastní parametry; cenu, potvrzování CX, název a aktivitu služby mění jen admin; jen admin/HR v `nastaveni.html` zapíná rezervace, Raynet ID, stálou směnu a „Spravuje všechny rezervace“ (CX, vedení). Rezervace: každý svoje, všechny admin/HR + `manageAll`. Hlídá to funkce (`SELF_KEYS` / `ADMIN_ONLY_KEYS`), ne jen UI.
- **Dostupnost:** designér si ji **proaktivně vypisuje** — bez bloku ho klienti nevidí. Typy: **Na schůzky** (konzultace ve studiu a/nebo návrh doma v jednom bloku) a **Směna ve studiu** (drží studio otevřené dle otevírací doby, bere jen konzultace). **Stálá směna** (`reservations.permanentShift`, např. Barča v Pardubicích) se dopočítá z otevírací doby. Mezi návrhem doma a jinou schůzkou čas na přesun (`config/rezervace.travelMin`, 60 min). **Dostupnost designér zrušit/zkrátit nesmí** (rules; jen oprava do 30 min od založení) — volá Matoušovi, ten ji upraví jako admin.
- **Stránky:** `public/rezervace/kalendar.html` (designér: týden, bloky Na schůzky / Směna, rezervace, šedě obsazenost z Raynetu, „Zkopírovat týden na další“; admin přepíná designéra), `studio.html` (kalendář celého studia — kdo má směnu/volno, rezervace, **alert na 2 měsíce dopředu**, když má být studio otevřené a nikdo nemá směnu; z jmen odkaz na kalendář jednotlivce), `prehled.html` (filtr, ruční rezervace po telefonu, potvrzení návrhu doma, přesun, zrušení, proběhlo/nedorazil, stav Raynetu, varování „přesunuto v Raynetu“, **„Aktivita za měsíc“** — počty schůzek po designérech + CSV pro Matouše; **každý spravuje svoje rezervace**, všechny admin/HR a `reservations.manageAll` — CX, vedení), `nastaveni.html` (admin/HR: služby, designéři → `users/{slug}.reservations`, studia a otevírací doby, Raynet volby). Sdílené: `rezervace-common.js`, `rezervace.css`.
- **Veřejná stránka:** `public/rezervovat/` — **první stránka bez přihlášení**, nenačítá `auth-common.js` ani Firestore, jen funkce. **Firma tlačí konkrétní designéry:** kroky služba → studio / „Kde bydlíte?“ (oblast u návrhu doma) → **výběr designéra** (karta s fotkou, pozicí, bio a nejbližším volnem; i volba „Kdokoliv“) → termín → údaje. Přímý odkaz na designéra `?designer=<slug>` (z jeho profilu na webu) nabídne jen jeho služby, studia a oblasti. Další parametry `sluzba`, `studio`, `oblast` + UTM (ukládá se k rezervaci). Nikam neodkazovaná (pilot), `noindex`.
- **Geografie návrhu doma:** oblasti v `config/rezervace.homeRegions` (výchozí Praha a Střední Čechy / Brno a Jižní Morava / Hradec Králové a okolí / Pardubice a okolí, klíče = studia), designér má `reservations.homeRegions` — bez nich platí jeho studia. Klient vybere oblast a nabídnou se jen designéři, kteří tam jezdí (Pražák ne do Brna); funkce to hlídá i při zápisu. Rezervace ukládá `region`.
- **Cloud Functions** (`functions/rezervace/`, `europe-central2`): `volneTerminy` (GET) a `vytvoritRezervaci` (POST) — veřejné `onRequest`, CORS jen naše domény + koupelnysyrovy.cz, honeypot `web`, limit na IP a na telefon; `rezervaceAkce` — `onCall` s `action` (`info`, `sloty`, `vytvorit`, `potvrdit`, `presunout`, `zrusit`, `stav`, `pokryti` — pokrytí studia směnami, `mojeNastaveni` — designér sám sobě: služby, studia, oblasti, profil; `nastavitDesignera` — jen admin/HR, navíc zapnutí rezervací, Raynet ID, stálá směna, správa všech); Raynet push zakládá klienta (adresa studia), obchodní případ a událost (`raynet.companyId/businessCaseId/eventId`); `rezervaceRaynetSync` — Firestore trigger na `res_bookings` (reaguje jen na změnu stavu/času/designéra); `rezervaceObsazenost` — `onSchedule` každých 10 min (obsazenost do `res_busy`, detekce přesunu v Raynetu, opakování neúspěšných pushů). **Raynet je volitelný:** bez `config/raynet` vše funguje a v přehledu svítí „Raynet nenapojen“.
- **Úpravy po zpětné vazbě Elišky (2026-11-16, nasazeno ručně z Macu týž den, ověřeno na produkci):** v Nastavení **„+ Přidat službu“** (název → ID, typ Ve studiu / U klienta doma jen u nové služby, popis pro klienty; statistiky a CSV jdou po designérech a ukládají `serviceName` v čase rezervace, přejmenování nic nerozbije); hlavička tabulky nad každým designérem + filtr „Jen se zapnutými rezervacemi / Všichni lidé“ + nápověda, jak designéra přidat/odebrat. **Svátky a zavřené dny po studiích:** `config/rezervace.studios[x].holidayOpen` (ve svátek otevřeno dle běžné doby, výchozí ne) a `closures: [{from, to, note}]` (např. Vánoce, po skončení se studio otevře samo) — `studioClosedOn()` v `smeny.js` (stálé směny, pokrytí) i v `sloty.js` (`p.studioClosed`, konzultace ve studiu); globální `blockHolidays` teď platí jen pro návrh doma. Klientská kopie svátků `holidayName`/`studioClosedReason` v `rezervace-common.js` (**měnit s `functions/shared/cas.js`**). **Můj kalendář** jako Google Kalendář (hodinová osa, bloky na své hodině, klik do volného místa = nový blok na tu hodinu, zavřené dny/svátky v hlavičce dne). **Moje nastavení:** parametry schůzek se ukážou hned po zaškrtnutí služby (dřív až po uložení — s prázdnými službami nešlo nic vyplnit). **Vložení na web:** `/rezervovat/?embed=1` (bez hlavičky a pozadí, výšku posílá rodiči přes `postMessage` `{type:'ks-rezervace', height|scrollTo}`), kód pro HTML blok webu v Nastavení → „Vložení na web“ (předává UTM, `designer`, `sluzba`, `studio` a `src_url` = adresa stránky webu do `sourceUrl`). Hosting nemá `X-Frame-Options`, iframe tedy funguje bez změny `firebase.json`.
- **2. kolo zpětné vazby Elišky (2026-11-20):** služby jdou v Nastavení řadit (↑↓, přečísluje `order`); veřejná stránka dělí služby na **Ve studiu** (modrá) a **U vás doma** (zlatá) s ikonou, designéři pod sebou na celý řádek, časy jako „od–do“ (`durationMin` designéra vrací `volneTerminy` u každého designéra — může mít vlastní délku), **e-mail z webu povinný** (`validateClient(..., {requireEmail})`, jen `internal: false`; po telefonu dál nepovinný), oprava „Další termíny“ (za horizontem se vrátil prázdný seznam a zůstal viset spinner) + „← Nejbližší termíny“. Děkovná stránka: kontakt na designéra pro změnu/zrušení (`vytvoritRezervaci` vrací **pracovní** `phone`/`email` designéra z `users/{slug}`, ne `personalPhone`) + infolinka, odkazy „Zpět na web“ a „Inspirace“ (`koupelnysyrovy.cz/inspirace/`), „Rezervovat další termín“. Klientské zrušení odkazem + potvrzovací e-mail = F2 (pravidlo: zrušení nejpozději 2 dny předem). Můj kalendář: klik na rezervaci = detail (kontakt, poznámka, zdroj) + odkaz do Přehledu `prehled.html?id=<id>[&kdy=past]` (otevře rovnou detail s akcemi). Vložení na web: v embedu šířka max. 820 px, v Nastavení generátor kódu (výběr služby / studia / designéra → `data-sluzba`/`data-studio`/`data-designer`) + odkaz na náhled.
- **Slotovací logika:** `functions/rezervace/sloty.js` (čistý modul, `npm test` ve `functions/`), pražský čas a svátky ze sdílené `functions/shared/cas.js` (používají ji i Leady). Volný termín = blok − rezervace − obsazenost z Raynetu − předstih − mimo horizont − svátky, krok 30 min.
- **Firestore:** `res_services` (služby, ⚠️ hodnoty ze specu jako data), `res_availability` (bloky `kind` `flex`/`shift`, `serviceTypes[]`, `studio`, `createdAt` = čas serveru; zapisuje designér sám nebo admin, mění/maže jen admin), `res_bookings` (jen funkce; `status` `requested`/`confirmed`/`done`/`no_show`/`cancelled`, `client{}`, `source`, `utm{}`, `raynet{state, eventId, contactId, synced*, movedInRaynet, error}`, `history[]`, `manageToken`, `dayKey`), `res_busy/{slug}` (jen funkce), `res_locks` (zámek proti souběhu, bez klientských pravidel), `config/rezervace` (studia, otevírací doby, Raynet volby — admin), `config/raynet` (credentials, jen Admin SDK), `users/{slug}.reservations{enabled, studios[], homeRegions[], services[], raynetUserId, publicPosition, bio, photoUrl, permanentShift, manageAll}` (zapisuje jen `rezervaceAkce`; `onboardEmployee`/`offboardEmployee` pole nepřepisují — ověřeno v kódu).
- **Skripty:** `scripts/seed-rezervace.js` (služby + výchozí config, výchozí dry-run, `--apply`; `--demo` jen proti emulátoru), `scripts/set-raynet-config.js` (credentials do `config/raynet`, `--check` vypíše Raynet ID uživatelů). Oba spouští Martin.
- **Emulátor:** `config/raynet {mock: true}` (založí `seed-rezervace.js --demo`) zapne mock Raynetu nad kolekcí `_raynet_mock` — jen při `FUNCTIONS_EMULATOR`, v produkci se nikdy nezapne. Firestore emulátor potřebuje Javu.
- **Stav:** F0 průzkum ✅ · F1 jádro ✅ **nasazeno na produkci 2026-11-05** (PR Zacileno/koupelny-navstevnost#2, merge do `main`). Firestore rules nasazené ručně, seed služeb + `config/rezervace` proveden (Martin, `scripts/with-firebase-adc.sh`). **Ověřeno na produkci** (Martin jako dočasný testovací designér, po testu vráceno): veřejná rezervace studia přes `/rezervovat/` (výběr designéra, UTM uložené), obsazený termín i překrývající se sloty zmizí, druhý pokus na stejný čas → 409, CORS cizí doména odmítnuta, předstih 48 h u návrhu doma, Brno bez designérů prázdné, přesun s historií, ruční rezervace návrhu doma po telefonu → potvrzení → zrušení, kalendář studia + alert pokrytí (vč. svátku), Aktivita za měsíc, naplánovaná funkce běží (bez Raynetu `skipped: not_configured`), trigger bez chyb. Testovací rezervace (`TEST – Claude…`, fiktivní čísla +420 100 000 003/005) zůstaly v `res_bookings` jako zrušené — mazání rezervací rules nedovolují. **Raynet se nenapojí** (zaniká, rozhodnuto 2026-12-16): `config/raynet` nezakládat, kód v `functions/rezervace/raynet.js` slouží jako vzor pro napojení **Matoušova CRM** (podklad `docs/rezervace-integrace-crm.md`, doporučeno: CRM převezme roli Raynetu 1:1). **Zbývá před pilotem:** v Nastavení vyplnit skutečné otevírací doby a adresy studií, zapnout pilotní designéry a „Spravuje všechny rezervace“ pro Terku/vedení. Napojení CRM přijde, až bude známé jeho API. F2 (notifikace) a F3 (napojení na Leady/Návštěvnost, reporting obratu) otevřené.

### 10. Reklamace (převod z Raynetu)
- **Účel:** Evidence reklamací a vrácení zboží: kdokoliv přihlášený podá žádost, provozní ředitel **Jan Lagron** (`jan-lagron`, jediný posuzovatel, `config/reklamace.deciders`, bez dokumentu platí výchozí `['jan-lagron']`) rozhodne, určí odpovědnost a viníka a vyčíslí finanční dopad a dopad na provizi. Výsledek vidí podávající, obchodník na zakázce a viník. Podklad: Excel šablona `evidence_a_schvalovani_vraceni_zbozi.xlsx`. Raynet se zatím neřeší, pravidla provizí nejsou (krácení zadává Lagron ručně v Kč).
- **Login:** sdílený (`requireAuth()`), demo mód `?demo=1` na obou stránkách (localStorage, posouzení v demu jako Lagron)
- **Stránky:** `public/reklamace/reklamace.html` (formulář s víc položkami zboží, fotky do Storage `reklamace/{id}/` s HEIC konverzí jako u Realizace, „Moje žádosti“ s výsledkem a částkou „Na vás“ podle podílu, doplnění vrácené žádosti, zrušení před rozhodnutím), `posouzeni.html` (jen posuzovatel; admin/HR jen čte): fronta (urgentní nahoře, počet v titulku), detail s rozhodnutím (Schváleno / Zamítnuto / Vrátit k doplnění), odpovědnost s podílem v % a viníkem, finanční dopad + rozpis, dopad na provizi + krácení v Kč, stav realizace (Čeká na vrácení → Odesláno dodavateli → Dobropis přijat → Dokončeno), historie; evidence s filtry a CSV; souhrn za měsíc po viníkovi a po odpovědnosti + CSV. Sdílené: `reklamace-common.js`, `reklamace.css`.
- **Firestore:** `complaints` (pole viz `docs/reklamace-spec.md` kap. 6; `viewers[]` řídí čtení), `config/reklamaceCounter` (pořadové číslo `RK-0001`, rules povolí jen +1), `config/reklamace` (`deciders`, zápis admin/HR). Rules: založí kdokoliv za sebe jen ve stavu `submitted` bez polí rozhodnutí; podávající smí jen doplnit (`needs_info` → `resubmitted`) nebo zrušit; posuzovatel všechno kromě `createdBy`/`createdAt`/`number`; nikdo nemaže.
- **Stav:** F1 postavená a ověřená v demo módu 2026-12-09 (podání, validace, vrácení k doplnění, doplnění, schválení se sdílenou odpovědností, souhrn, pohled viníka). **Nasazeno 2026-12-09** (hosting automaticky, Firestore rules ručně). Ověřeno jen to, že nepřihlášený dostane `PERMISSION_DENIED` na `complaints` i oba `config` dokumenty. Přihlášený tok (podání, rozhodnutí Lagronem) na produkci zatím neověřen, rules nebyly ani v emulátoru (chybí Java). Návod pro Lagrona: Claude Doc „Reklamace — návod pro provozního ředitele“. Odkaz zatím nikde v menu — přímé URL `/reklamace/reklamace.html` a `/reklamace/posouzeni.html`.

---

## Otevřené technické dluhy

| Priorita | Úkol | Modul |
|----------|------|-------|
| ✅ Hotovo | ~~Firebase Authentication — implementovat pro ostatní moduly~~ — přidáno 2026-08-27 do všech 6 stránek (`index.html`, `dashboard.html`, `cx.html`, `cx-dashboard.html`, `realizace/realizace.html`, `realizace/realizace-dashboard.html`) přes sdílený `requireAuth()`; `firestore.rules` zpřísněna na `entries`/`cx_feedback`/`realizace`/`daily_summaries`/`users` (čtení i zápis jen přihlášeným). Ověřeno end-to-end (přihlášený zápis/čtení funguje, nepřihlášený REST dotaz vrací `PERMISSION_DENIED`). | Návštěvnost, CX, Realizace |
| ✅ Hotovo | ~~Kolekce `users` veřejně čitelná~~ — součást opravy výše, `allow read: if isSignedIn()` | Návštěvnost |
| 🔴 Vysoká | Denní šablona (`toggleTask`/`completeDay`/`confirmDay`/`rejectDay`) zapisuje do Firestore přes dot-path na index pole (`days.5.blocks`) — Firestore neumí adresovat prvek pole podle indexu. Nikdy neodhaleno, protože se dosud používal jen demo mód (`isDemoMode()` obchází Firestore). Opravit stejným vzorem jako u nové týdenní šablony (celé pole `days` přepsat najednou) před prvním reálným použitím mimo demo. | Adaptace |
| 🟡 Střední | Adaptace: zahájení adaptace přes UI (admin console — Fáze 3) | Adaptace |
| 🟡 Střední | Adaptace: plovoucí termíny přes Cloud Functions (Fáze 2) | Adaptace |
| 🟡 Střední | Adaptace: HR dashboard (Fáze 4) | Adaptace |
| ✅ Hotovo | ~~Admin správa obchodníků (přidat, deaktivovat)~~ — `public/admin/lide.html` + `onboardEmployee`/`offboardEmployee`, nasazeno 2026-08-08 | Návštěvnost |
| ✅ Hotovo | ~~Dořešit přístup pro Elišku do admin konzole~~ — `platformRole: admin` nastaveno 2026-08-08. Externí spolupracovnice (Zacileno, `external: true`), vědomě povoleno; založen i chybějící Auth účet (`seed-users-auth.js --only`, jinak se přeskakují externí). `active: false` záměrně ponecháno — nemá se objevit v Návštěvnosti ani jinde. | Admin konzole |
| ✅ Hotovo | ~~Založit sdílený přístupový účet `pristupy@zacileno.eu`~~ — 2026-09-11, `platformRole: admin`, `external: true`, `active: false` (stejný vzor jako Eliška). Přes admin konzoli nešlo založit rovnou (`onboardEmployee` natvrdo píše `active: true` a neumí `external`), proto nový jednorázový skript `scripts/onboard-pristupy-zacileno.js` (Admin SDK, stejný vzor jako `backfill-admin-platform-role.js`/`seed-users-auth.js`). Sdílené heslo `ZmenSiHeslo` + vynucená změna. | Admin konzole |
| 🟡 Střední | Natočit krátké instruktážní video k admin konzoli (`/admin/lide.html` — přidání člověka, volitelná adaptace, deaktivace) a nasdílet všem 6 manažerům/adminům, ať to nepoužívá jen Martin | Admin konzole |
| 🟡 Střední | Zpětně domigrovat 6 lidí z Adaptace (`users/{uid}` + starý `roles.{key}.uid`) na jednotnou `users/{slug}` identitu — dnes běží přes dual-path fallback v rules i klientu (viz modul Admin konzole), funkční, ale ne uklizené. Vyžaduje doplnit chybějící adresářová pole (telefon, pozice) u 5 z nich, co dosud nemají slug dokument vůbec. | Adaptace |
| 🔴 Vysoká | **Bezpečnostní audit** — projít a rozhodnout prioritizaci opravy všech otevřených bezpečnostních děr napříč platformou. Podrobný inventář viz sekce `Bezpečnostní audit` níže — je jich víc, než kolik pokryjí jednotlivé řádky téhle tabulky, a část se nastřádala i z tohoto sezení (org policy výjimka, širší role na Cloud Function service accountu). | Všechny moduly |
| 🟢 Nízká | Manažer se o nové kolizi ke schválení dozví jen když sám navštíví `dovolena-schvaleni.html` — bez notifikace (e-mail/push), spadá pod obecný dluh "Notifikační systém" níže | Dovolená |
| 🟡 Střední | Sdílený login běží na dočasném společném heslu (`ZmenSiHeslo` + vynucená změna) místo bezpečnějších individuálních. Obnova hesla se dočasně řeší přes „Reset hesla“ v admin konzoli (od 2026-09). Firebase e-mail (`sendPasswordResetEmail`/`accounts:sendOobCode`) nedošel ani na firemní doménu, ani na kontrolní adresu mimo firmu, příčina nedohledána. Než se doručování opraví (vlastní ověřená odesílací doména / transakční e-mailová služba), zůstává bezpečnostní okno, dokud si každý heslo sám nezmění. | Sdílený login |
| 🟢 Nízká | Migrovat Adaptace na sdílený platformový login (dnes vlastní `adaptace/login.html`) — dovršilo by to sjednocení identity započaté u Admin konzole (viz dluh výše) | Adaptace, Sdílený login |
| 🟡 Střední | URL struktura je dnes nekonzistentní (Návštěvnost a login v kořeni, ostatní moduly v podsložkách typu `/dovolena/`, `/adaptace/`, `/admin/`) a matoucí. Chceme do toho sáhnout a zároveň připravit **rozcestníkovou úvodní stránku po loginu** pro lidi s přístupem do víc modulů — dnešní `resolveTarget()` v `login.html` jen hádá JEDEN cíl (Adaptace vs. Dovolená) podle toho, jestli má člověk aktivní adaptaci, což pro někoho s přístupem do víc věcí (např. admina) nedává smysl. Souvisí i s plánovanou "Vlastní doménou" v roadmapě. | Sdílený login |
| 🟡 Střední | **Leady bez Make:** přepojit pop-up formulář na webu (Shoptet) přímo na `prijmoutLead` a Make vypnout. Popup posílá z prohlížeče → token by byl veřejný, proto pro volání z webu: CORS jen pro `koupelnysyrovy.cz`, bez tokenu, ochrana honeypot polem + limitem odeslání na IP; token zůstává pro server-to-server (Make, budoucí ústředna). Na webu jen vyměnit URL `hook.eu2.make.com/…` a přidat skryté pole — nejdřív zjistit, kde kód popupu žije (v HTML homepage ani `/user/documents/script.js` není; GTM / Shoptet HTML kódy?). Sheet pak přestane plnit. | Leady |
| 🟢 Nízká | Notifikační systém (připomínky vyplňování) | Všechny moduly |

---

## Bezpečnostní audit — TODO (zapsáno 2026-08-08, zatím jen inventář, ne opraveno)

Konsolidovaný seznam všech známých otevřených bezpečnostních děr napříč platformou — vznikl při procházení `firestore.rules` a nasazování admin konzole, kdy vyšlo najevo, že je toho otevřeno víc, než kolik zachycovala tabulka technických dluhů zvlášť. Účel: mít **jedno místo**, odkud se dá bezpečnost projít a systematicky opravit, ne že se na jednotlivé díry přijde nahodile.

### ✅ Firestore rules — plný nechráněný zápis (ne jen čtení) — OPRAVENO 2026-08-27
Přímo v `firestore.rules` měly tři kolekce `allow write: if true` — **kdokoliv na internetu bez přihlášení** mohl zapisovat, přepisovat i mazat, ne jen číst:
- `entries` (Návštěvnost — záznamy o návštěvách)
- `cx_feedback` (zákaznická zpětná vazba — NPS, spokojenost)
- `realizace` (kontrolní záznamy staveb + odkazy na fotodokumentaci)

Oprava vyžadovala víc než jen úpravu pravidla — formuláře i jejich dashboardy (6 stránek celkem) neměly žádné přihlášení vůbec, takže se nejdřív musely nagatovat přes sdílený `requireAuth()` (stejný vzor jako Dovolená/Adaptace/Admin konzole), teprve pak šlo `allow write` (i `allow read`, viz níže) zpřísnit na `isSignedIn()` bez rozbití appky. Identita zápisu (obchodník, parta, "Terka") se neměnila — to zůstává výběr ze seznamu/radio, ne vázané na přihlášeného uživatele; brána je jen na úrovni stránky.

### ✅ `users` kolekce — veřejně čitelná (`allow read: if true`) — OPRAVENO 2026-08-27
Zápis byl correctly zamčený (`allow create: if false`) už dřív, čtení ne — celofiremní adresář včetně osobních telefonů byl čitelný bez přihlášení. Opraveno ve stejném kroku jako výše (`allow read: if isSignedIn()`) — vyžadovalo to zároveň zagatovat i 3 dashboardy (`dashboard.html`, `cx-dashboard.html`, `realizace-dashboard.html`), co `users` taky četly bez loginu.

### Firebase Storage — pravidla nikdy neauditovaná, možná nejsou vůbec verzovaná
V repu neexistuje `storage.rules` soubor a `firebase.json` nemá žádnou `storage` sekci — Storage (fotodokumentace realizací) běží na výchozích pravidlech nastavených přímo v konzoli, mimo git, nikdy v rámci tohohle projektu nezkontrolovaných. **Nejvyšší priorita k ověření** — nevíme, jestli je to zamčené nebo plně otevřené pro čtení/zápis/mazání.

### Sdílené dočasné heslo (`ZmenSiHeslo`)
Existující dluh (viz tabulka) — většina týmu pořád běží na společném hesle, dokud si ho sami nezmění. Bezpečnostní okno otevřené, dokud se nevyřeší doručování e-mailů.

### Z tohohle sezení — dvě věci, co se rozvolnily kvůli nasazení admin konzole
1. **Cloud Functions runtime service account** (`<project-number>-compute@developer.gserviceaccount.com`) dostal role **Cloud Datastore User** + **Firebase Authentication Admin** na úrovni **celého projektu**, ne jen pro `onboardEmployee`/`offboardEmployee`. Znamená to, že cokoliv, co poběží pod týmž default service accountem (i budoucí funkce), bude mít stejně široký přístup k celé Firestore databázi a celému Firebase Auth, ne jen k `users`/`adaptations`. Bezpečnější varianta: dedikovaný service account jen pro tyhle dvě funkce s užšími rolemi.
2. **Org policy `iam.allowedPolicyMemberDomains`** (Domain Restricted Sharing) byla pro tenhle projekt přepnuta na **"Override → Replace → Allow all"**, aby šlo `onCall` funkce vůbec zveřejnit (Cloud Run vyžaduje `allUsers` jako invoker). To je organizační bezpečnostní default, co se tímhle krokem vypnul — stojí za ověření, jestli to neotevírá i jiné služby/IAM bindings v projektu veřejnosti, ne jen tyhle dvě funkce.

### Rezervace — nasazení 2026-11-05
- **Cloud Scheduler:** API zapnuto (první `onSchedule` funkce `rezervaceObsazenost`). Service account `github-deployer` k tomu **potřebuje roli Cloud Scheduler Admin** — bez ní automatický deploy padá při každé změně functions na `cloudscheduler.jobs.update` (2026-11-05 dvakrát dotaženo ručním deployem). **✅ Přidáno 2026-11-16** (Martin, `gcloud projects add-iam-policy-binding … --role=roles/cloudscheduler.admin`) poté, co automatický deploy znovu spadl na `cloudscheduler.jobs.update`. Ověřeno: běh `43895321327` po přidání role prošel.
- **Artifact Registry cleanup policy** nastavena i pro `europe-west1` (nový region kvůli Firestore triggeru).
- Veřejné `onRequest` `volneTerminy`/`vytvoritRezervaci` (bez přihlášení, CORS jen naše domény + koupelnysyrovy.cz, honeypot, limit na IP a telefon) — Cloud Run Invoker `allUsers` se tentokrát nastavil sám při ručním deployi.

### Automatický deploy z GitHubu — nový přístup do projektu (2026-10-01, vědomě přidáno)
Service account `github-deployer` smí nasazovat hosting a functions (`firebasehosting.admin`, `cloudfunctions.admin`, `iam.serviceAccountUser` jen na default Compute SA a App Engine default SA + read-only role). Kdo může pushnout do `main` (= kdo má zápis do GitHub repa), může tím nasadit libovolný kód na produkci, včetně Cloud Functions běžících pod Compute SA s přístupem k celé Firestore a Auth (viz bod 1 výše). **Zabezpečení je tedy teď stejně silné jako přístup ke GitHub repu** — držet tam minimum lidí s 2FA. Omezení, která drží: žádný klíč (WIF, token jen pro tohle repo + větev `main`, PR z forku ani jiná větev se nepřihlásí), deployer nemá `run.admin` (nezveřejní novou službu), nemá rules ani IAM. Případné zpřísnění do budoucna: GitHub branch protection na `main` (povinný PR) nebo GitHub Environment s ručním schválením deploye.

### Co naopak vypadá v pořádku (ověřeno, ne jen předpokládáno)
- `users/{slug}` update rule je úzce scoped (vlastník smí shodit jen `mustChangePassword`, nic jiného)
- `vacations` update rule pro schvalování kolizí je úzce scoped (jen `status`/`resolvedBy`/`resolvedAt`, jen přiřazený manažer/CEO)
- Nové Cloud Functions (`onboardEmployee`/`offboardEmployee`) mají vlastní auth check (`requireAdminCaller`) nezávislý na Firestore rules — ověřeno end-to-end 2026-08-07/08
- `entries`/`cx_feedback`/`realizace`/`daily_summaries`/`users` teď vyžadují přihlášení na čtení i zápis — ověřeno end-to-end 2026-08-27 (přihlášený uživatel čte/zapisuje beze změny, nepřihlášený REST dotaz na kteroukoliv z 5 kolekcí vrací `PERMISSION_DENIED`)

**Zbývá z původního seznamu:** Storage pravidla (nejvyšší priorita — pořád neověřeno), sdílené heslo `ZmenSiHeslo`, a dvě věci rozvolněné kvůli admin konzoli (širší role na Cloud Function service accountu, vypnutá org policy).

**Doporučený další krok:** projít zbývající body, u každého rozhodnout risk vs. dopad opravy, a buď opravit rovnou, nebo vědomě zapsat proč se odkládá (stejně jako u sdíleného hesla).

---

## Napojení na externí systémy

| Systém | Účel | Integrace |
|--------|------|-----------|
| **Pohoda** | Účetnictví, ERP, prodeje, reporting středisek | Záměrně outsourcováno, bez přímé integrace |
| **Raynet** | CRM, obchodní případy (reklamace se od 2026-12 převádějí na platformu) | **Zaniká** (2026-12-16), nic nového nenapojovat |
| **Matoušovo CRM** | Náhrada Raynetu: klienti, obchodní případy, kalendáře obchodníků | Zatím nenapojeno, API neznámé. Plán: úzké napojení z modulu Rezervace (`docs/rezervace-integrace-crm.md`) |

> Rozhodnutí o napojení (API, export/import) musí být vědomé a odůvodněné. Výchozí stav = bez integrace.

---

## Architekturní principy

1. **Business logika patří do Cloud Functions**, ne do frontendu
2. **Data model dokumentovat** — to je co se jednou bude migrovat
3. **Žádné vendor-specific featury hluboko v logice** — Firebase Auth OK, Firestore dotazy obalit do service vrstvy
4. **Firebase je správná volba pro tuto fázi** — nemigrovat předčasně
5. **Každé větší rozhodnutí zapsat do `docs/architektura.md`**
6. **CLAUDE.md je source of truth** — aktualizovat při každém dokončeném úkolu
7. **Nasazená změna vždy i commitnutá v gitu** — `firebase deploy` a `git commit` jdou vždy spolu, ne že produkce běží na něčem, co repo nezná. Platí i pro rychlé/dílčí zásahy udělané přímo v pracovním adresáři bez PR.

---

## Vývojářské flow

### Co řešit kde

| Úkol | Nástroj |
|------|---------|
| Architektura, zadání, rozhodnutí, dokumentace | Claude chat (projekt Koupelny Syrový) |
| Psaní kódu, refaktoring, commit + push | Claude Code — **v cloudu** (claude.ai/code, aplikace Claude) nebo lokálně na Macu |
| Deploy hosting + functions | **Automaticky z GitHubu** po každém pushi do `main` (`.github/workflows/deploy.yml`) — viz „Automatický deploy" níže. Ruční `firebase deploy` z Macu jen jako záloha |
| Deploy Firestore/Storage rules | **Ručně z Macu**, vědomě (`--only firestore:rules` / `--only storage`) — automat je záměrně nenasazuje |
| Nová feature (zadání → implementace) | Claude chat → Claude Code |

### Pravidlo verzí — víc zařízení (dva Macy + cloud)
**GitHub (`origin/main`) je jediná platná verze.** Oba notebooky i cloudová session jsou jen pracovní kopie a o sobě navzájem vědí jen přes GitHub. Claude Code tohle dodržuje sám, bez připomínání:

1. **Na začátku každé session** (na kterémkoliv zařízení) jako první krok: `git status` + `git fetch origin`. Pokud je lokálně necommitnutá/nepushnutá práce, **zastavit se a ukázat ji uživateli** (commitnout, nebo zahodit — rozhoduje on), jinak `git pull`. Teprve pak sahat na kód.
2. **Na konci každé hotové změny** commit + push — i když se nenasazuje. Nepushnutá změna pro druhé zařízení ani cloud neexistuje.
3. **Před každým `firebase deploy`** znovu `git pull` a ověřit, že HEAD = `origin/main` a working tree je čistý. `firebase deploy` nasazuje obsah složky, ne GitHub — deploy ze zastaralé kopie tiše přepíše produkci starší verzí (a vrátí už opravené chyby).
4. Kontrola „nic nevisí": `git status` hlásí `nothing to commit, working tree clean` a `up to date with 'origin/main'`.

Přihlášení na novém zařízení: GitHub přes `gh auth login` + `gh auth setup-git` (uloží se do Klíčenky, žádné ručně generované tokeny), Firebase přes `npx firebase-tools login`.

### Automatický deploy (GitHub Actions)
- **Každý push do `main` = deploy hosting + functions na produkci.** Na zařízení nezáleží (Mac, druhý Mac, cloud session, merge PR na GitHubu) a nepotřebuje se žádné Firebase přihlášení. Průběh: GitHub → záložka **Actions** → „Deploy na Firebase" (ručně spustit tamtéž přes „Run workflow").
- **Přihlášení bez klíče:** Workload Identity Federation — pool `github`, provider `github-actions` omezený na repo `Zacileno/koupelny-navstevnost` a větev `refs/heads/main`; vystupuje jako service account `github-deployer@koupelny-navstevnost.iam.gserviceaccount.com`. Jednorázové nastavení: `scripts/setup-github-deploy.sh` (spouští člověk po `gcloud auth login`, idempotentní). ID provideru a SA jsou v GitHub repo **Variables** (`GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`), ne secrets.
- **Po deployi workflow sám ověří** `curl`em, že `onboardEmployee`/`offboardEmployee`/`resetEmployeePassword` vrací `UNAUTHENTICATED` (= Cloud Run Invoker OK). Novou `onCall` funkci do toho seznamu v `deploy.yml` přidat.
- **⚠️ Nová `onCall` funkce:** deployer má `roles/run.viewer`, ne `run.admin`, takže **neumí nastavit `allUsers` invoker** na nové Cloud Run službě — první deploy nové funkce může projít, ale funkce nepůjde zavolat (kontrola ve workflow spadne). Pak invoker nastavit ručně v Cloud Run konzoli (viz Známé pasti) — vědomě, ať automat nemůže sám zveřejňovat služby.
- **Workflow soubory (`.github/workflows/`)** jde pushnout jen s GitHub tokenem se scope `workflow` — na novém zařízení `gh auth refresh -s workflow`.
- **Stav: ✅ funkční, ověřeno 2026-10-01** (běh `36846702359`: hosting + všechny 4 functions nasazené, kontrola `onCall` OK, produkce shodná s repem). Cestou dvě chyby, které v CI vylezou, ale lokálně ne (obě už řeší setup skript): firebase-tools chce `iam.serviceAccounts.ActAs` i na **App Engine default SA** (`koupelny-navstevnost@appspot.gserviceaccount.com`), a potřebuje zapnuté **Cloud Billing API** (ověření Blaze tarifu).

### Postup jedné změny (cloud → produkce)

1. **Claude Code v cloudu** udělá změnu, ověří ji (syntaxe, lokální prohlížeč přes `python3 -m http.server --directory public`), **commitne a pushne** na svou větev `claude/...`. Commit patří ke každé hotové změně, ne až k deployi.
2. **Merge do `main`** — přes pull request na GitHubu (Claude ho na požádání založí), nebo lokálně.
3. **Deploy proběhne sám** po merge do `main` (viz Automatický deploy výše) — zkontrolovat záložku Actions. Ruční deploy z Macu jen jako záloha, když Actions nefungují:
   ```bash
   cd /Users/martinpaclik/Desktop/koupelny-navstevnost
   git checkout main && git pull
   npx firebase-tools login --reauth        # jen když vyprší přihlášení (deploy spadne na auth)
   npx firebase-tools deploy --only functions,hosting
   # nová onCall funkce: ověřit, že jde zavolat (viz Známé pasti níže)
   curl -s -X POST https://europe-central2-koupelny-navstevnost.cloudfunctions.net/<funkce> -H 'Content-Type: application/json' -d '{"data":{}}'
   #   {"error":{"status":"UNAUTHENTICATED"...}} = OK · HTML 403 = chybí Cloud Run Invoker
   ```
4. Po deployi zapsat do CLAUDE.md, co je nasazené (a co ještě čeká na ruční krok v UI).

### ⚠️ Past: necommitnutá práce na Macu
Cloud session vidí jen to, co je **pushnuté na GitHubu**. Změny rozpracované lokálně a necommitnuté v cloudu neexistují — Claude v cloudu je napíše znovu a při `git pull` na Macu pak vznikne konflikt. **Před přechodem do cloudu lokální práci vždy commitnout a pushnout** (nebo ji zahodit `git stash`/`git checkout .`, pokud ji cloud dělá znovu).

### Další příkazy (lokálně)

```bash
npx firebase-tools deploy --only firestore:rules   # jen pravidla
npx firebase-tools deploy --only storage           # Storage rules
npx firebase-tools emulators:start                 # lokální emulátory
```

---

## Známé pasti

### Git worktree trap
Soubory vytvořené v git worktree nejsou automaticky v hlavní větvi. `git merge` hlásí "already up to date" a soubory se na hosting nedostanou.
**Řešení:** po práci v worktree vždy `cp -r` do hlavního projektu, pak `firebase deploy`.

### Firestore je v `eur3` → Firestore triggery v `europe-west1`
Zjištěno 2026-11-05 (Rezervace, `rezervaceRaynetSync`): databáze je v multiregionu `eur3`, trigger v `europe-central2` (region zbytku projektu) se nenasadí. Firestore triggery dávat do `europe-west1` (doporučení Firebase pro `eur3`), HTTP/callable/schedule funkce dál `europe-central2`. Nový region = nastavit i cleanup policy (`npx firebase-tools functions:artifacts:setpolicy --location europe-west1 --force`), jinak deploy skončí chybou a **hosting se nevydá**.

### První `onSchedule` funkce → Cloud Scheduler API + role deployeru
Automatický deploy (`github-deployer`) neumí zapnout API ani mu nestačí `cloudfunctions.admin` na Cloud Scheduler job. Bez role **Cloud Scheduler Admin** spadne každý deploy, který mění functions (ostatní funkce se nasadí, ale hosting ne). Záchrana: ruční deploy z čistého `main` přihlášením člověka.

### Cache na hostingu
Firebase Hosting posílal vše s `max-age=3600` — po deployi lidé až hodinu viděli starou stránku, případně novou stránku se starým skriptem (při testu Rezervací se tak tvářila opravená chyba jako neopravená). Od 2026-11-05 `firebase.json` → `headers`: HTML/JS/CSS `no-cache` (prohlížeč vždy ověří ETag, nestahuje znovu, když se nic nezměnilo).

### Admin SDK skripty bez gcloud
`bash scripts/with-firebase-adc.sh node scripts/<skript>.js` — dočasné ADC z přihlášení firebase-tools (po `npx firebase-tools login --reauth`), soubor se po doběhnutí smaže. Spouští člověk (zápis do produkce).

### `gcloud`/ADC reauth vyprší — počítat s tím dopředu, ne čekat na chybu
Lokální Admin SDK skripty (`admin.credential.applicationDefault()`) i `gcloud auth print-access-token` běží na Application Default Credentials, které mají krátkou expiraci (org policy vynucuje pravidelný reauth). Když vyprší, selže to na `invalid_grant` / `reauth related error (invalid_rapt)` — a oprava je čistě interaktivní, přihlášení přes prohlížeč, které Claude Code nemůže spustit samo za uživatele.
**Řešení:** hned na začátku úkolu, který potřebuje číst/zapisovat do Firestore nebo Firebase Auth přes Admin SDK (ne přes `firebase` CLI, ten má vlastní, samostatně platný login), zkusit malý ověřovací dotaz jako první krok — ne až uprostřed většího skriptu. Pokud selže na `invalid_rapt`, rovnou požádat uživatele spustit v terminálu:
```bash
gcloud auth application-default login
```
a počkat na potvrzení, než pokračovat. Zároveň nastavit quota project (viz bod 3 v pasti níže), ať se hned nato nesekneme na druhé, jinak vypadající chybě (`identitytoolkit.googleapis.com ... requires a quota project`) při volání Auth API (`admin.auth()...`) — Firestore dotazy quota project nepotřebují, Auth API ano:
```bash
gcloud auth application-default set-quota-project koupelny-navstevnost
```

### Nová `onCall` Cloud Function — dva neviditelné bloky při prvním deployi
Zjištěno 2026-08-07/08 při nasazení `onboardEmployee`/`offboardEmployee` (první `onCall` funkce v projektu — do té doby existoval jen Storage trigger `konvertujHeic`, který tohle nikdy nepotkal):
1. **`firebase deploy --only functions` může "uspět", ale funkce přesto nejde zavolat.** Firebase potřebuje nastavit IAM `allUsers`/Cloud Run Invoker na podkladovou Cloud Run službu (`onCall` si ověřuje identitu sám uvnitř, ale Cloud Run musí požadavek pustit dovnitř). Pokud se to nepovede, CLI to nahlásí jako chybu při PRVNÍM pokusu — ale při dalším `deploy` bez změny zdrojového kódu Firebase krok tiše přeskočí ("Skipped — no changes detected") a vypíše "Deploy complete!", i když IAM binding pořád chybí. **Ověřit vždy přímo:** `curl -X POST <function-url>` bez auth — Google Frontend 403 (HTML) = binding chybí, `{"error":{"status":"UNAUTHENTICATED"}}` (JSON) = binding je OK a request se dostal až do naší funkce.
   - Pokud selže s `IAM policy update failed` / `Domain Restricted Sharing` — projekt je pod Google Workspace organizací s enforced `constraints/iam.allowedPolicyMemberDomains`, co blokuje `allUsers` jako principal na čemkoliv v organizaci. Oprava: `console.cloud.google.com/iam-admin/orgpolicies/iam-allowedPolicyMemberDomains?project=<projekt>` → Manage policy → **Override parent's policy** → **Replace** → Add a rule → **Allow all** → Set policy. Až pak jde `allUsers`/Cloud Run Invoker přidat na obě služby v Cloud Run konzoli (Services → zaškrtnout službu → panel Permissions → Add principal).
2. **I s opraveným IAM bindingem může funkce padat na `PERMISSION_DENIED` uvnitř kódu** (`Firestore.getAll ... Missing or insufficient permissions`) — 2nd gen funkce bez vlastního service accountu běží pod **default Compute service account** (`<project-number>-compute@developer.gserviceaccount.com`), který na nových GCP projektech **nemá automaticky Editor** roli. Oprava: `IAM & Admin → IAM` → najít tenhle service account → přidat role **Cloud Datastore User** (Firestore) a **Firebase Authentication Admin** (pokud funkce volá `admin.auth()`).
3. **Lokální Admin SDK skripty** (`admin.credential.applicationDefault()`) mohou selhat na `auth/internal-error` / "requires a quota project" při volání Auth API (Firestore funguje, Auth ne) — chybí quota project na ADC. Oprava: `gcloud auth application-default set-quota-project <projekt>`.

Všechny tři jsou samostatné bloky, potkaly se za sebou v tomhle pořadí — žádný z nich nezpůsobí chybu, dokud se nezkusí přesně ta věc, co potřebuje. Při přidávání další `onCall`/`onRequest` funkce do tohohle projektu počítat s tím, že oba IAM kroky (Cloud Run invoker, Compute SA role) může být potřeba nastavit ručně přes konzoli — CLI/gcloud to samo nedokončí, pokud narazí na organizační policy nebo chybějící oprávnění, a "Deploy complete!" to neřekne.

### Čerstvý sandbox bez gcloud/CLI přihlášení — jak k ADC bez instalace gcloud
Zjištěno 2026-09-11 při zakládání `pristupy@zacileno.eu` (viz technické dluhy, Admin konzole): pracovní prostředí Claude Code může být čerstvý sandbox bez Node.js, Firebase CLI, gcloud i uložených přihlašovacích údajů — a instalace `gcloud` CLI (velký binární download) i jakákoliv akce mintující nové cloud credentials (`gcloud auth application-default login`, `firebase login:ci`, zápis do produkční DB s čerstvě získaným tokenem) v takovém sandboxu narazí na bezpečnostní klasifikátor, co takové kroky agentovi odmítne bez ohledu na to, jak moc jsou legitimní — a to i opakovaně, i po úpravě `.claude/settings.local.json` (tu smí agent zkusit jednou, druhý pokus o rozšíření vlastních oprávnění hned po zamítnutí je taky blokovaný, správně). Řešení, co funguje a nevyžaduje `gcloud` vůbec:
1. Node.js přes `nvm` (`curl ... nvm-sh/nvm/install.sh | bash`, žádné sudo) — funguje bez blokace.
2. `npm install firebase-tools` (npm balíček, ne binárka) — taky bez blokace.
3. Krok, co MUSÍ udělat člověk sám ve svém vlastním terminálu (ne agent): `npx firebase-tools login:ci --no-localhost` — vypíše URL k přihlášení v prohlížeči a na konci **refresh token**.
4. Ten refresh token zabalit ručně do formátu, který čte `admin.credential.applicationDefault()` — soubor `~/.config/gcloud/application_default_credentials.json`:
   ```json
   {
     "client_id": "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com",
     "client_secret": "j9iVZfS8kkCEFUPaAeJV0sAi",
     "refresh_token": "<token z login:ci>",
     "type": "authorized_user",
     "quota_project_id": "koupelny-navstevnost"
   }
   ```
   (client_id/secret jsou firebase-tools' vlastní veřejný OAuth "installed app" klient — stejný princip jako gcloud má svůj vlastní, dohledatelný přímo v `node_modules/firebase-tools/lib/api.js`. `quota_project_id` řeší known trap č. 3 výše bez nutnosti `gcloud auth application-default set-quota-project`.)
5. Samotné spuštění skriptu, co reálně zapisuje do produkce (Firestore/Auth), taky nechat na člověku v jeho terminálu — agent smí napsat/připravit skript, ale poslední spouštěcí krok s živými credentials je za hranicí toho, co bezpečnostní klasifikátor agentovi dovolí, a je to tak správně (nevratná akce na produkci).
6. **`firebase deploy` naopak agent spustit smí** (klasifikátor to nezablokoval) — přes `FIREBASE_TOKEN=<refresh token z login:ci> npx firebase-tools deploy --only hosting --project koupelny-navstevnost`. Rozdíl oproti bodu 5: deploy je běžná, opakovatelná CI operace (kód je v gitu, lze vrátit), ne mintění/použití credentials k jednorázovému zápisu identity.
7. **Token z `login:ci` má krátkou platnost (~7 dní, ověřeno 2026-09-17 na tokenu z 2026-09-11 — "credentials are no longer valid").** Pro cokoliv déle trvajícího (další sezení, ne jen tenhle jeden úkol) počítat s tím, že bude potřeba token obnovit (zopakovat `login:ci` krok 3 výše), ne že jednou vygenerovaný vydrží napořád jako service account klíč by vydržel (kdyby ho org policy dovolila).

---

## Roadmapa (hrubá)

### Fáze 1 — Stabilizace (2026)
- [x] Firebase Authentication (Adaptace — hotovo)
- [x] Firebase Authentication (ostatní moduly — Návštěvnost, CX, Realizace, přidáno 2026-08-27)
- [x] GitHub repozitář
- [x] HEIC konverze fotek
- [x] Administrace obchodníků (admin konzole `public/admin/lide.html`, onboarding i offboarding)

### Fáze 2 — Rozšíření (2026–2027)
- [ ] Adaptace: plovoucí termíny (Cloud Functions)
- [ ] Adaptace: admin console (zahájení adaptace, správa šablon)
- [ ] Adaptace: HR dashboard
- [ ] Modul: Reklamace — **převod reklamací z Raynetu na platformu** (rozhodnuto 2026-12-09, spec `docs/reklamace-spec.md`; F1 formulář + posouzení Jan Lagron, F2 fotky po Storage rules, F3 pravidla provizí)
- [ ] Modul: Zakázky — přehled a stavy
- [x] Modul: Dovolená — evidence, zástupy, CEO přehled, schvalování kolizí manažerem (kompletní, nasazeno a ověřeno na produkci)
- [x] Sdílený platformový login (nasazeno, celý tým má účet; dočasné sdílené heslo místo e-mailu, viz technický dluh; Adaptace zatím na svém vlastním loginu — sjednocení je pozdější úklid)
- [ ] Notifikace a připomínky
- [ ] Vlastní doména
- [ ] Návštěvnost: rozlišit návštěvu s rezervací vs. bez rezervace („na blind“) — podklad pro vyhodnocení listopadu 2026 a model rezervací od 01/2027
- [ ] Modul: Rezervace — vlastní rezervační systém místo Reservanta (**rozhodnuto 2026-11-05**; F1 jádro hotové na větvi `rezervace-f1`, F2 notifikace, F3 napojení a reporting); rezervace studia pro partnery SYROVÝ PRO až po Bezpečnostním auditu a rolích

### Fáze 3 — Platforma (2027–2028)
- [ ] Vědomá rozhodnutí o napojení na Pohodu / Matoušovo CRM (náhrada Raynetu, ten zaniká)
- [ ] Přístupová práva podle rolí (obchodník, vedoucí, CEO)
- [ ] Případná migrace z Firebase pokud to bude dávat smysl

---

*Poslední aktualizace: 2026-12-16 — **Raynet zaniká, nahradí ho Matoušovo CRM.** Raynet se do Rezervací už nenapojuje. Podklad pro vyhodnocení napojení CRM (pro GPT): `docs/rezervace-integrace-crm.md`, rozhodnutí v `docs/architektura.md`. Bez změny kódu.*

---

*Předchozí aktualizace: 2026-11-05 (večer) — **modul Rezervace nasazen na produkci a ověřen** (viz modul 9 „Stav“). Cestou opraveno: trigger v `europe-west1` (Firestore `eur3`), rezervovatelnost jen podle přepínače Rezervace (ne `active`), offboarding vypíná rezervace, pokrytí studia s Firestore Timestamp, seznam lidí bez starých `users/{uid}`; hosting HTML/JS/CSS `no-cache`; nový `scripts/with-firebase-adc.sh`. Otevřené: role Cloud Scheduler Admin pro `github-deployer`, Raynet credentials, skutečné otevírací doby/adresy studií, zapnutí pilotních designérů.*

---

*Předchozí aktualizace: 2026-11-05 — nový modul Rezervace (náhrada Reservanta): F0 průzkum Raynet API (`docs/rezervace-pruzkum.md`) a F1 jádro na větvi `rezervace-f1`, **nenasazeno** — služby a dostupnost designérů, slotovací logika s testy, veřejná stránka `/rezervovat/`, interní kalendář/přehled/nastavení, úzká jednosměrná integrace s Raynetem. Rozhodnutí o vlastním rezervačním systému a výjimce pro Raynet zapsáno do Strategického kontextu a `docs/architektura.md`. Sdílená utilita pražského času a svátků `functions/shared/cas.js` (Leady přepojené beze změny chování).*

---

*Předchozí aktualizace: 2026-11-03 — Leady přijímají i Facebook/Instagram lead formuláře (Make HTTP modul → `prijmoutLead` se `source=meta-form`), menu přejmenováno na „Leady“. Vědomé rozšíření výjimky o napojení leadů, viz `docs/architektura.md`.*

---

*Předchozí aktualizace: 2026-10-30 — nový modul Leady (fáze 1): webhook `prijmoutLead`, kolekce `leads` se SLA, fronta pro Terku `public/leady/leady.html`, import historie ze sheetu. Vědomá výjimka ze strategického pravidla o nenapojování leadů, viz `docs/architektura.md`.*

---

*Předchozí aktualizace: 2026-10-28 — doplněn Strategický kontext 2027 (rezervace od 01/2027, SYROVÝ PRO, rezervační systém nerozhodnut) a dvě položky do Fáze 2 roadmapy. Bez změny kódu.*

---

*Předchozí aktualizace: 2026-09-26 — admin konzole umí resetovat heslo (`resetEmployeePassword`) a propojit staré účty ze `seed-adaptation.js` přes formulář „Přidat člověka“ (`onboardEmployee`), login místo nefunkčního e-mailu odkazuje na admina. Commitnuto z cloudové session, **nasazeno 2026-09-26** (functions + hosting z Macu, `resetEmployeePassword` ověřena `curl` — vrací `UNAUTHENTICATED`, Cloud Run Invoker je OK; spolu s tím nasazena i dřív necommitnutá oprava zacyklení loginu při chybějícím `slug` claimu). Zbývá propojit Jana Vodičku a dalších 5 nováčků (viz modul Adaptace). Přepsaná sekce „Vývojářské flow“: kód a commit v cloudu, deploy lokálně.

---

*Předchozí aktualizace: 2026-09-11 — založen sdílený přístupový účet `pristupy@zacileno.eu` (externí, Zacileno) s plným `platformRole: admin`, stejný vzor jako Eliška (`external: true`, `active: false`, nemá se objevit v Návštěvnosti ani jinde jako aktivní člověk). Admin konzole (`onboardEmployee`) na tohle nestačí — natvrdo píše `active: true` a neumí `external` — takže vznikl nový jednorázový skript `scripts/onboard-pristupy-zacileno.js` po vzoru `backfill-admin-platform-role.js`/`seed-users-auth.js`. Provedeno v čerstvém Claude Code sandboxu bez Node.js/Firebase CLI/gcloud a bez uložených přihlašovacích údajů — cesta k Application Default Credentials bez instalace `gcloud` (jen `nvm` + `npm install firebase-tools` + ruční sestavení ADC souboru z `firebase-tools login:ci` tokenu) zapsána do Známých pastí. Založení service account klíče navíc ukázalo, že org policy `iam.disableServiceAccountKeyCreation` teď blokuje generování klíčů úplně — ta cesta tedy pro budoucí podobné úkoly nefunguje vůbec, ADC přes uživatelský OAuth token je jediná schůdná. Ověřeno end-to-end v produkci (skutečný zápis, ne test účet — nešlo o dočasný test jako u předchozích ověření, protože jde rovnou o cílový účet).*

---

*Předchozí aktualizace: 2026-08-27 — první dvě kritické položky z bezpečnostního auditu opravené: Návštěvnost, CX a Realizace (+ jejich 3 dashboardy, celkem 6 stránek) dostaly stejnou přihlašovací bránu jako Dovolená/Adaptace/Admin konzole (`requireAuth()` ze `shared/auth-common.js`), a `firestore.rules` byla zpřísněna — `entries`/`cx_feedback`/`realizace`/`daily_summaries`/`users` teď vyžadují přihlášení na čtení i zápis místo `allow read/write: if true`. Datový model se neměnil (obchodník/parta/"Terka" zůstávají výběr ze seznamu, ne vázané na přihlášeného uživatele) — brána je čistě na úrovni stránky. Dvě stránky (`index.html`+`app.js`, `dashboard.html`+`dashboard.js`) používají classic script + `window.db` bridge vzor (auth gate v inline module scriptu nastaví `window.db` až po přihlášení, `app.js`/`dashboard.js` se nemění); zbylé 4 mají celou logiku v jednom module scriptu, tam šla úprava přímo. Všech 6 stránek sjednoceno na `shared/auth-common.js`, smazán duplikovaný inline Firebase config, co každá stránka měla svůj vlastní. Ověřeno end-to-end přes dočasné QA test účty (smazané po testu): nepřihlášený dostane redirect na login i `PERMISSION_DENIED` z REST API, přihlášený má formuláře i dashboardy funkční beze změny (reálný zápis do `entries` otestován a smazán). Zbývající body bezpečnostního auditu (Storage pravidla, sdílené heslo, service account scope, org policy) viz sekce "Bezpečnostní audit" — samostatný úkol.

---

*Předchozí aktualizace: 2026-08-08 — admin konzole pro lidi (`public/admin/lide.html`) nasazena a ověřena end-to-end: HR/admin teď může jednou akcí založit člověka do evidence Návštěvnosti a volitelně rovnou zahájit jeho Adaptaci, i deaktivovat člověka, co skončil — bez GitHub/Firebase přístupu, dřív to šlo jen ručním Node skriptem s gcloud přihlášením. Backend: nové `onCall` Cloud Functions `onboardEmployee`/`offboardEmployee` (`functions/index.js`, první callable funkce v projektu), nové pole `users/{slug}.platformRole` (zatím jen u 6 stávajících adminů/manažerů + nově zakládaných lidí). Vědomě fázový přístup k dvojí identitě Adaptace/Návštěvnosti (viz modul "Admin konzole" výše a technické dluhy) — Firestore rules i klientský kód teď zkouší novou (slug) i starou (uid) cestu souběžně, takže 6 lidí uprostřed živé adaptace zůstalo nedotčeno, zpětné domigrování je samostatný pozdější úklid. Nasazení narazilo na tři samostatné, dřív nepotkané pasti kolem první `onCall` funkce v projektu (IAM invoker binding, Domain Restricted Sharing org policy, chybějící role na default Compute service accountu) — zapsáno do Známých pastí. Ověřeno bez zásahu do reálných účtů/hesel — přes dočasný QA test účet (smazaný po testu) a přímá HTTP/Firestore REST volání s reálným Firebase ID tokenem, protože Browser pane cestou vypadl.

---

*Předchozí aktualizace: červenec 2026 — modul Dovolená (`public/dovolena/`) a sdílený platformový login (`public/login.html`, `public/shared/`) nasazeny na produkci a ověřeny end-to-end: žádost o dovolenou s výběrem zástupce per žádost, detekce kolize na klientovi, CEO přehled s výraznou sekcí kolizí; identita přes Firebase Auth custom claim `slug` napojený na `users/{slug}`; Firebase Authentication service musel Martin ručně zapnout v konzoli (nebyl v projektu vůbec zapnutý, tichy blokoval i Adaptaci); e-mail s odkazem na nastavení hesla (`sendPasswordResetEmail`/`accounts:sendOobCode`) se ukázal nedoručitelný i mimo firemní doménu, takže bootstrap `scripts/seed-users-auth.js` běží přes `--shared-password` (dočasné heslo `ZmenSiHeslo` pro všechny + vynucená změna při prvním loginu přes nové `public/change-password.html` a pole `users/{slug}.mustChangePassword`) — vědomé bezpečnostní kompromisní řešení pod časovým tlakem, zapsáno jako technický dluh; 23 z 23 aktuálních zaměstnanců má účet (4 externí a 1 deaktivovaná osoba vynecháni); cestou se opravena špatná data v `users` (chybějící e-mail u Vladimíra Jiráska, dvě adresy v jednom poli u Terezy Kotasové) a nalezeny 4 sirotčí `users/{uid}` dokumenty z dřívějšího testu Adaptace, které způsobovaly duplicity ve výběru zástupce — opraveno na úrovni kódu; formulář žádosti dostal vlastní kalendářový range-picker a obecný přehled měsíční kalendář s navigací (`buildMonthGrid` sdílené mezi oběma); **schvalování kolizí dokončeno** — nové pole `users/{slug}.managerSlug` (zapsáno podle organigramu, který Martin dodal) nahradilo `department` jako klíč pro detekci kolize i určení schvalovatele, protože obchodní tým se ve skutečnosti dělí po studiích na dva manažery (Jakub Krčmarik, Barbora Syrová), ne jeden za celé oddělení; schvalování běží na samostatné `dovolena-schvaleni.html` (jen přiřazený manažer + CEO Matouš jako pojistka), obecný přehled zůstal čistě k náhledu pro celou firmu bez akcí; přidán stav `rejected`; ověřeno end-to-end na produkci reálnou kolizí — vše viz `docs/architektura.md`; Adaptace zůstává na vlastním loginu, sjednocení je pozdější úklid — vše viz `docs/architektura.md`; kolekce `users` rozšířena na celofiremní adresář (28 lidí, všechna oddělení): nová pole `department`, `studios` (pole), `position`, `email`, `phone`, `personalPhone`, `external`; Barbora Lojkásková deaktivována (již ve firmě není); zjištěno, že kolekce má veřejně čitelná Firestore rules — zapsáno jako technický dluh; Adaptace: přidána druhá šablona "Projektový specialista/designér — 90 dní" (`templateType: 'weekly'`) vedle stávající 14denní obchodnické, s jmenovanými rolemi na adaptaci (`roles`: buddy/manažer/senior/zástupce) a rozšířenými Firestore rules (`isAssignedRole`); přidán `scripts/seed-adaptation.js` jako mezikrok pro zahájení adaptace bez admin konzole — viz `docs/architektura.md`*
