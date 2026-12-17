# Předání platformy Koupelny Syrový — pro Matouše

*Stav k 2026-12-17 · připravil Martin (s Claude Code). Dokument je přehled a rozcestník. Podrobnosti ke každému modulu jsou v [`CLAUDE.md`](../CLAUDE.md) (hlavní zdroj pravdy, aktualizuje se při každé změně) a v [`docs/architektura.md`](architektura.md) (proč se co rozhodlo).*

---

## 1. Co platforma je, v jednom odstavci

Interní webová aplikace firmy na Firebase (projekt `koupelny-navstevnost`). Pokrývá vztah se zákazníkem a interní procesy: návštěvnost studií, CX zpětnou vazbu, kontroly realizací, adaptaci nováčků, dovolené, leady z webu a Facebooku, rezervace schůzek s designéry (náhrada Reservanta) a reklamace (náhrada Raynetu). Účetnictví zůstává v Pohodě, Raynet zaniká a nahradí ho tvoje CRM. Frontend je čisté HTML + JS bez frameworku, logika s oprávněními je v Cloud Functions a ve Firestore rules.

| Co | Kde |
|---|---|
| Aplikace (produkce) | https://koupelny-navstevnost.web.app |
| Firebase konzole | https://console.firebase.google.com/project/koupelny-navstevnost |
| Google Cloud konzole (IAM, Cloud Run, Scheduler) | https://console.cloud.google.com/home/dashboard?project=koupelny-navstevnost |
| Zdrojový kód | GitHub `Zacileno/koupelny-navstevnost` (soukromé repo), větev `main` |
| Automatický deploy | GitHub → záložka **Actions** → „Deploy na Firebase“ |
| Cloud Functions URL | `https://europe-central2-koupelny-navstevnost.cloudfunctions.net/<funkce>` |

---

## 2. Přístupy — co máš a co ještě zkontrolovat

| Přístup | Stav | K čemu |
|---|---|---|
| **Firebase konzole** (projekt `koupelny-navstevnost`) | ✅ předáno | Data (Firestore), uživatelé (Authentication), Storage, logy funkcí, ruční deploy |
| **Účet v aplikaci** (`users/{slug}` s `platformRole: admin`) | ✅ máš od začátku | Admin konzole Lidé, schvalování dovolených (jsi pojistka u všech), potvrzování cílů v Adaptaci, nastavení Rezervací |
| **GitHub repo** `Zacileno/koupelny-navstevnost` | ⬜ ověřit | Bez něj nejde měnit kód. **Kdo má zápis do `main`, ten nasazuje na produkci** (automaticky). Doporučuji 2FA a minimum lidí. |
| **Google Cloud IAM** (role v projektu) | ⬜ ověřit, jakou roli máš | Firebase role nemusí stačit na Cloud Run (veřejné volání nových funkcí), Cloud Scheduler a IAM. Pro plnou správu je potřeba **Owner** nebo kombinace Editor + Security Admin. |
| **Fakturace (Blaze)** | ⬜ ověřit | Kdo je billing account a komu chodí upozornění. Projekt běží na placeném tarifu (Cloud Functions to vyžadují). |
| **Make** (eu2) | ⬜ ověřit | Dva scénáře posílají leady na platformu (kap. 7). Kdo je vlastní a kdo je spravuje. |
| **Google Workspace organizace** | ⬜ ověřit | Projekt je pod organizací s org policies (kap. 9). Úprava policies vyžaduje roli na úrovni organizace. |

> Pokud máš v GCP roli Owner, máš všechno. Pokud ne, pošli Martinovi, co ti chybí. Rozhoduje se, kdo bude správce, ne kolik lidí má přístup.

---

## 3. Architektura

```
Prohlížeč (vanilla JS, public/)
   │  přihlášení: Firebase Auth (e-mail + heslo), custom claim `slug`
   ├──► Firestore (databáze, eur3)  ◄── firestore.rules (kdo smí co číst/zapsat)
   ├──► Storage (fotky realizací a reklamací)  ◄── storage.rules
   └──► Cloud Functions (functions/, Node 24)
          europe-central2: onCall/onRequest/onSchedule
          europe-west1:    Firestore trigger (kvůli eur3)
          europe-central2: Storage trigger (HEIC → JPG)

Vnější svět → platforma:
   web pop-up formulář ─► Make ─► prijmoutLead (webhook s tokenem)
   FB/IG lead formuláře ─► Make ─► prijmoutLead
   web /rezervovat/ (bez přihlášení) ─► volneTerminy / vytvoritRezervaci
```

**Principy, které jsme drželi** (viz `CLAUDE.md` → Architekturní principy):
1. Business logika a oprávnění patří do Cloud Functions a rules, ne jen do UI.
2. Každé větší rozhodnutí se zapisuje do `docs/architektura.md`.
3. `CLAUDE.md` je zdroj pravdy a aktualizuje se s každou změnou.
4. Co je nasazené, je i commitnuté v gitu. GitHub `main` = jediná platná verze.
5. Integrace s externími systémy jen vědomě, úzce a jednosměrně (každý objekt má jednoho vlastníka).

---

## 4. Moduly

| # | Modul | Stránky (pod `/`) | Firestore | Stav |
|---|---|---|---|---|
| 1 | **Návštěvnost** | `index.html` (formulář), `dashboard.html` | `entries`, `daily_summaries`, `users` | ✅ běží |
| 2 | **CX zpětná vazba** | `cx.html` (Terka), `cx-dashboard.html` | `cx_feedback` | ✅ běží |
| 3 | **Realizace** | `realizace/realizace.html`, `realizace/realizace-dashboard.html` | `realizace` + Storage | ✅ běží |
| 4 | **Adaptace** | `adaptace/login.html`, `muj-plan.html`, `tym.html` | `adaptations`, `adaptation_templates` | ✅ běží (vlastní login, viz dluhy) |
| 5 | **Dovolená** | `dovolena/dovolena.html`, `dovolena-dashboard.html`, `dovolena-schvaleni.html` | `vacations` | ✅ běží |
| 6 | **Sdílený login** | `login.html`, `change-password.html` | `users/{slug}` | ✅ běží |
| 7 | **Admin konzole Lidé** | `admin/lide.html` | `users`, `adaptations` | ✅ běží |
| 8 | **Leady** | `leady/leady.html` | `leads`, `config/leadWebhook` | ✅ běží |
| 9 | **Rezervace** | `rezervace/kalendar.html`, `studio.html`, `prehled.html`, `nastaveni.html`; veřejně `rezervovat/` | `res_*`, `config/rezervace` | 🟡 nasazeno, **pilot ještě nespuštěn** |
| 10 | **Reklamace** | `reklamace/reklamace.html`, `reklamace/posouzeni.html` | `complaints`, `config/reklamace*` | 🟡 nasazeno, přihlášený tok na produkci neověřen |

Většina stránek má **demo mód** `?demo=1` (bez přihlášení a bez zápisu do databáze). Hodí se na ukázky a na zkoušení UI.

### Stručně k jednotlivým modulům

- **Návštěvnost:** obchodníci zapisují návštěvy studia (funnel, zdroj, mimo otevírací dobu). Osobní odkazy `?studio=praha&user=<slug>`. Dashboard s YoY, srovnáním studií a funnelem.
- **CX:** Terka zapisuje telefonáty po zakázce/schůzce/prohře (NPS 1–10, spokojenost). Dashboard s hledáním klienta přes celou historii a exportem CSV.
- **Realizace:** kontrolní záznamy ze staveb s fotkami. Fotky z iPhonu (HEIC) převádí funkce `konvertujHeic` na JPG.
- **Adaptace:** dvě šablony (obchodník 14 dní, designér 90 dní / 12 týdnů). Potvrzovat cíle smí kterýkoliv ze 6 manažerů/adminů. Nové adaptace se zakládají **jen přes admin konzoli**, starý skript `seed-adaptation.js` nepoužívat.
- **Dovolená:** žádost + zástup. Kolize v rámci manažerské skupiny (`managerSlug`) čeká na schválení manažerem, ty jsi pojistka u všech.
- **Admin konzole:** přidání člověka (volitelně rovnou s adaptací), deaktivace (nic se nemaže) a reset hesla. Přístup mají `platformRole` `hr`/`admin`.
- **Leady:** fronta pro Terku s SLA (Po–Pá 8–17, 1. pokus do 2 pracovních hodin). Zdroje: pop-up na webu a FB/IG lead formuláře, obojí přes Make. Export do CSV.
- **Rezervace:** designér si vypisuje dostupnost, klient si rezervuje přes `/rezervovat/` (vložitelné na web jako iframe) nebo CX po telefonu. Slotovací logika s testy (`cd functions && npm test`). **Raynet se nenapojí.** Kód `functions/rezervace/raynet.js` je vzor pro napojení tvého CRM.
- **Reklamace:** kdokoliv podá žádost, jediný posuzovatel je Jan Lagron (`config/reklamace.deciders`). Pořadová čísla `RK-0001`. Návod pro Lagrona je v Claude Doc „Reklamace — návod pro provozního ředitele“.

---

## 5. Identita, účty a role

- **Jeden člověk = dokument `users/{slug}`** (např. `matous-syrovy`) + Firebase Auth účet s custom claimem `slug`. Rules čtou `request.auth.token.slug`.
- **`platformRole`:** `employee` / `supervisor` / `hr` / `admin`. Admin a HR smí do admin konzole a do nastavení Rezervací.
- **`active`** řídí jen to, jestli je člověk ve výběru „Obchodník“ v Návštěvnosti. Externí (Eliška, `pristupy@zacileno.eu`) mají `active: false` záměrně.
- **`managerSlug`** = kdo člověka manažersky kryje (Dovolená). Obchod je rozdělený po studiích: Praha/Brno → Jakub Krčmarik, Hradec/Pardubice → Barbora Syrová.
- **⚠️ Dvojí identita v Adaptaci:** starší lidé z Adaptace mají i dokument `users/{uid}` s polem `role`. Rules i kód zkouší obě cesty. Funguje to, jen to není uklizené (dluh v kap. 10).
- **Hesla:** e-maily z Firebase (reset hesla) nedocházejí. Nový člověk dostane **dočasné sdílené heslo** a při prvním přihlášení si ho musí změnit. Zapomenuté heslo = admin klikne „Reset hesla“ v admin konzoli.

---

## 6. Jak udělat změnu a dostat ji na produkci

### Kód (hosting + functions) — automaticky
1. Změna v kódu → commit → push do `main` (přímo nebo přes pull request).
2. GitHub Actions (`.github/workflows/deploy.yml`) sám nasadí hosting i functions a ověří, že veřejné funkce jdou zavolat.
3. Výsledek je v GitHub → Actions. Když je červený, produkce může být napůl (functions nové, hosting starý).

Přihlášení do GCP bez klíče (Workload Identity Federation, service account `github-deployer`). Nastavení: `scripts/setup-github-deploy.sh`.

### Pravidla (Firestore / Storage) — vždy ručně a vědomě
```bash
npx firebase-tools deploy --only firestore:rules
npx firebase-tools deploy --only storage
```
Automat je záměrně nenasazuje. Chyba v rules může zamknout celou firmu, nebo naopak otevřít data.

### Ruční deploy (záloha, když Actions nefungují)
```bash
git checkout main && git pull          # vždy z aktuálního main, jinak přepíšeš produkci starší verzí
npx firebase-tools login --reauth
npx firebase-tools deploy --only functions,hosting
```

### Práce s Claude Code
Repo je na to připravené. Claude Code čte `CLAUDE.md` a drží se pravidel v něm (git pull na začátku, commit + push na konci, zápis do `CLAUDE.md`). Funguje v cloudu (claude.ai/code) i lokálně.

---

## 7. Napojení na vnější systémy

| Systém | Směr | Jak | Kde nastavit |
|---|---|---|---|
| **Pop-up formulář na webu** (Shoptet) | web → platforma | Make scénář „exit form → sheety“ (eu2, ID 9643550) → HTTP POST na `prijmoutLead` | Make |
| **Facebook/Instagram lead formuláře** | Meta → platforma | Make scénář „FB leady → sheety a dashboard“ (eu2, ID 10095251) → `prijmoutLead` se `source=meta-form` | Make |
| **Webhook token** | — | Hlavička `X-Webhook-Token`, hodnota ve Firestore `config/leadWebhook.token` | Výměna: `scripts/set-lead-webhook-token.js` (pak změnit i v obou Make scénářích) |
| **Rezervace na webu** | web → platforma | iframe `/rezervovat/?embed=1`, kód generuje Rezervace → Nastavení → „Vložení na web“ | Web |
| **Raynet** | — | **Nenapojovat**, zaniká | — |
| **Tvoje CRM** | plán | Převezme roli Raynetu v Rezervacích: klient, obchodní případ za každou schůzku, událost v kalendáři designéra, čtení obsazenosti | Podklad: [`docs/rezervace-integrace-crm.md`](rezervace-integrace-crm.md) |
| **Pohoda** | — | Bez integrace, záměrně | — |

---

## 8. Běžné provozní úkony

| Úkol | Jak |
|---|---|
| **Nový zaměstnanec** | `/admin/lide.html` → „Přidat člověka“ (volitelně zaškrtnout adaptaci). Pošli mu dočasné heslo a odkaz na `/login.html`. |
| **Odchod zaměstnance** | `/admin/lide.html` → „Deaktivovat“. Zablokuje login, ukončí adaptaci, vypne rezervace. Historie zůstane. |
| **Zapomenuté heslo** | `/admin/lide.html` → „Reset hesla“. |
| **Úprava údajů člověka** (telefon, pozice, manažer) | Zatím jen přímo ve Firestore konzoli (`users/{slug}`). Editace v admin konzoli chybí. |
| **Designér do Rezervací** | `/rezervace/nastaveni.html` → Designéři → zapnout. Dostupnost si pak vypisuje sám v `kalendar.html`. |
| **Otevírací doby, svátky, zavřené dny studií** | `/rezervace/nastaveni.html` → Studia. |
| **Posuzovatel reklamací** | Firestore `config/reklamace.deciders` (pole slugů). |
| **Logy funkcí / chyby** | Firebase konzole → Functions → Logs (nebo `npx firebase-tools functions:log`). |
| **Admin skript proti produkci** | `bash scripts/with-firebase-adc.sh node scripts/<skript>.js`. Spouští vždy člověk, ne agent. |

---

## 9. Bezpečnost — co je potřeba vědět

**V pořádku (ověřeno):** všechny kolekce vyžadují přihlášení. Zápis do `users` jde jen přes Cloud Functions. Schvalování dovolených a změny hesla mají úzká pravidla. Admin funkce si oprávnění kontrolují samy.

**Otevřené body (nic z toho není akutní únik, ale stojí za rozhodnutí):**

1. **Storage pravidla:** v repu už je `storage.rules` (čtení i zápis jen pro přihlášené), dřív bylo čtení veřejné. **Ověřit ve Firebase konzoli → Storage → Rules, že je nasazená verze stejná jako v repu.** Do té doby považovat za neověřené.
2. **Sdílené dočasné heslo:** kdo si heslo po prvním přihlášení nezměnil, má pořád společné. Kdo ho pořád má, je vidět ve Firestore konzoli (`users`, pole `mustChangePassword: true`). Trvalé řešení vyžaduje opravit doručování e-mailů (vlastní odesílací doména).
3. **Service account Cloud Functions** (default Compute SA) má přístup k celé Firestore a Auth na úrovni projektu. Bezpečnější by byl dedikovaný SA s užšími rolemi.
4. **Org policy Domain Restricted Sharing** je pro tenhle projekt vypnutá („Allow all“), jinak by nešly zveřejnit funkce. Ověřit, že to neotevírá nic dalšího.
5. **Deploy = přístup ke GitHubu.** Kdo pushne do `main`, nasadí kód na produkci. Zvážit branch protection (povinný PR).
6. **Osobní data v gitu:** v kořeni repa jsou commitnuté `Souhrn_zpetne_vazby.csv` (cca 800 řádků CX hovorů vč. telefonů a jmen klientů) a `historical_data.json` (agregace návštěvnosti, bez osobních údajů). Repo je soukromé, ale CSV v historii gitu zůstává i po smazání. Doporučení: smazat z repa a přidat do `.gitignore`. Úplné odstranění z historie je samostatný, vědomý krok.
7. **Externí partneři (SYROVÝ PRO):** než dostane účet kdokoliv mimo firmu, dořešit body 1–5 a role.

Úplný inventář je v `CLAUDE.md` → „Bezpečnostní audit“.

---

## 10. Otevřené úkoly a rozpracované věci

**Rezervace (před pilotem, leden 2027):**
- V Nastavení vyplnit skutečné otevírací doby a adresy studií.
- Zapnout pilotní designéry a „Spravuje všechny rezervace“ pro Terku a vedení.
- F2 notifikace (potvrzovací e-mail/SMS, zrušení odkazem). Dokud nejsou hotové, běží Reservanto.
- Napojení **tvého CRM** místo Raynetu, až bude známé jeho API (`docs/rezervace-integrace-crm.md`, kap. 0 je připravené zadání pro GPT).
- F3: napojení na Leady a Návštěvnost, reporting obratu.

**Reklamace:** ověřit přihlášený tok na produkci (podání → rozhodnutí Lagronem). Přidat odkaz do menu (dnes jen přímé URL). F2 fotky, F3 pravidla provizí.

**Leady:** potvrdit pracovní dobu s Terkou. Přepojit web přímo na platformu a vypnout Make (návrh v `CLAUDE.md`, tabulka dluhů).

**Adaptace:**
- 🔴 Denní šablona (obchodník 14 dní) zapisuje do Firestore způsobem, který nefunguje. Před prvním reálným použitím opravit (týdenní šablona je v pořádku).
- Propojit staré účty 6 nováčků se sdíleným loginem (Jan Vodička, Petra Hindráková, Kateřina Kounovská, Pavel Blacký, Karolína Šrámková, Yvetta Hrubá): v admin konzoli „Přidat člověka“ se stejným e-mailem, adaptaci nezaškrtávat.
- Sjednotit Adaptaci na sdílený login a uklidit dvojí identitu.

**Platforma obecně:**
- Rozcestník po přihlášení a sjednocení URL (dnes každý modul jinde).
- Editace lidí v admin konzoli.
- Notifikace (e-mail/push) napříč moduly.
- Návštěvnost: rozlišit návštěvu s rezervací a bez ní („na blind“), důležité pro strategii 2027.
- Vlastní doména.

---

## 11. Známé pasti (výběr — podrobně v `CLAUDE.md` → „Známé pasti“)

- **Nová `onCall`/`onRequest` funkce:** deploy může projít, ale funkce nepůjde zavolat. V Cloud Run konzoli je potřeba ručně přidat `allUsers` jako Cloud Run Invoker (automat to záměrně neumí). Ověření: `curl -X POST <url>`. JSON `UNAUTHENTICATED` = OK, HTML 403 = chybí invoker.
- **Firestore triggery jen v `europe-west1`** (databáze je v `eur3`). Ostatní funkce v `europe-central2`.
- **Nový region funkcí** = nastavit cleanup policy Artifact Registry, jinak deploy spadne a hosting se nevydá.
- **Deploy ze zastaralé kopie** přepíše produkci starší verzí. Vždy z aktuálního `main`.
- **Při zakládání admina** ověřit e-mail proti `users/{slug}.email`, ne psát přezdívku (vznikl tak duplicitní účet Barbory).
- **ADC / gcloud přihlášení vyprší** a obnovit ho jde jen interaktivně v prohlížeči.

---

## 12. Kde hledat víc

| Dokument | Obsah |
|---|---|
| [`CLAUDE.md`](../CLAUDE.md) | Všechno: moduly do detailu, datový model, dluhy, bezpečnost, deploy, pasti |
| [`docs/architektura.md`](architektura.md) | Rozhodnutí s odůvodněním (Dovolená, login, Adaptace, Leady, Rezervace, Reklamace, Raynet → CRM) |
| [`docs/rezervace-spec.md`](rezervace-spec.md) | Specifikace Rezervací |
| [`docs/rezervace-integrace-crm.md`](rezervace-integrace-crm.md) | Podklad pro napojení tvého CRM |
| [`docs/rezervace-pruzkum.md`](rezervace-pruzkum.md) | Průzkum Raynet API (historické, vzor) |
| [`docs/reklamace-spec.md`](reklamace-spec.md) | Specifikace Reklamací |
| `firestore.rules`, `storage.rules` | Kdo smí co číst a zapisovat |
| `functions/` | Cloud Functions: `index.js` (lidé, HEIC), `leady.js`, `rezervace/` |
| `scripts/` | Jednorázové a správcové skripty (Admin SDK) |

### Cloud Functions — kompletní seznam

| Funkce | Typ | Region | Účel |
|---|---|---|---|
| `konvertujHeic` | Storage trigger | europe-central2 | HEIC → JPG u nahraných fotek |
| `onboardEmployee` | onCall | europe-central2 | Přidání člověka (+ adaptace, propojení starého účtu) |
| `offboardEmployee` | onCall | europe-central2 | Deaktivace člověka |
| `resetEmployeePassword` | onCall | europe-central2 | Reset hesla na dočasné |
| `prijmoutLead` | onRequest (veřejná, token) | europe-central2 | Webhook leadů z Make |
| `volneTerminy` | onRequest (veřejná) | europe-central2 | Volné termíny pro `/rezervovat/` |
| `vytvoritRezervaci` | onRequest (veřejná) | europe-central2 | Rezervace z webu |
| `rezervaceAkce` | onCall | europe-central2 | Všechny interní akce Rezervací |
| `rezervaceRaynetSync` | Firestore trigger | europe-west1 | Push rezervací do CRM (dnes bez napojení, nic nedělá) |
| `rezervaceObsazenost` | onSchedule (10 min) | europe-central2 | Obsazenost z CRM, opakování pushů (dnes `not_configured`) |
