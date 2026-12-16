# Architektura — rozhodnutí

Log větších architektonických rozhodnutí platformy. Detaily modulů viz `CLAUDE.md`.

---

## 2026-07-16 — Modul Dovolená

**Kontext:** Potřeba jednoduché evidence dovolených — kdo je pryč, kdo ho zastupuje a jak ho kontaktovat, s přehledem pro CEO napříč celou firmou.

**Rozhodnuto:**

1. **Zadávání žádostí — self-service se schválením.** Zaměstnanec si žádost zakládá sám (ne HR/vedoucí za něj), ale žádost prochází schvalovacím krokem při kolizi (viz bod 3). Vyžaduje Firebase Auth účet pro každého zaměstnance.

2. **Zástup se vybírá při každé žádosti**, není to pevně přiřazená hodnota u osoby v `users`. Důvod: reálný zástup se mění podle toho, kdo je zrovna k dispozici, pevný default by rychle zastaral a musel by se ručně přepisovat.

3. **Schvalování kolizí — vědomě odloženo.** Když je z jednoho oddělení (`department`) na dovolené víc lidí najednou v překrývajícím se období, něco to musí schválit — ale kdo (vedoucí oddělení? CEO? jen upozornění bez blokace?) zatím není rozhodnuto. Do rozhodnutí bude kolize jen viditelná jako `pending_collision` stav v CEO přehledu, bez vynucené blokace. Toto je explicitně poslední věc, která se v tomto modulu doděla, ne blokující pro zahájení práce na zbytku.

4. **Auth od začátku, ne dodatečně, a sdílený napříč platformou** (viz samostatné rozhodnutí "Sdílený platformový login" níže) — Dovolená bude první modul, který sdílený login používá.

**Datový model (návrh):**

Kolekce `vacations`:
| Pole | Typ | Poznámka |
|------|-----|----------|
| `userId` | string (slug) | ref na `users` |
| `startDate`, `endDate` | date | |
| `substituteUserId` | string (slug) | ref na `users`, voleno per žádost |
| `note` | string, nepovinné | |
| `status` | `confirmed` \| `pending_collision` \| `cancelled` | |
| `department`, `studios` | denormalizováno z `users` v čase zadání | kvůli kolizním dotazům bez joinů |
| `createdAt`, `createdBy` | | |

**Otevřeno:** mechanismus schválení kolize (kdo, kdy, jak) — viz technický dluh v `CLAUDE.md`.

**Implementováno (2026-07-16):** `public/dovolena/dovolena.html` (žádost), `public/dovolena/dovolena-dashboard.html` (CEO přehled), `public/dovolena/dovolena-common.js`. Kolize se počítá čistě na klientovi (rovnostní dotaz na `department`, přesah rozsahu vyhodnocen v JS) — vědomě bez composite indexu, protože objem dat na jedno oddělení je v jednotkách záznamů. Ověřeno jen po stránce "neautentizovaný uživatel se správně přesměruje" — plný flow (založení žádosti, detekce kolize, CEO přehled) čeká na první reálný účet ze `seed-users-auth.js`.

---

## 2026-07-16 — Schvalování kolizí

**Kontext:** Bod 3 výše byl vědomě odložený. Martin dodal `Kontakty - všechna oddělení_.md` (interní organigram) a rozhodl, kdo má kolize schvalovat.

**Zjištění z organigramu, které změnilo návrh:** Obchodní tým (`department: sales`) nemá jednoho vedoucího — dělí se po studiích na dva manažery (Jakub Krčmarik: Praha+Brno, Barbora Syrová: Pardubice+Hradec Králové). Kolize počítaná jen podle `department` by tak nesprávně slučovala dva reálně nezávislé týmy. **Řešení:** nové pole `users/{slug}.managerSlug` (kdo danou osobu manažersky kryje) se stalo jedinou grupovací i schvalovací klíčem — nahrazuje `department` v `findCollision`. Pro sales se tím přirozeně rozpadne na dvě skupiny; pro ostatní oddělení efektivně vychází nastejno jako `department`, ale bez zvláštního kódu navíc.

**Mapování `managerSlug` (zapsáno přímo do `users`, 22 lidí):**
- sales/Praha+Brno → `jakub-krcmarik`; sales/Pardubice+Hradec → `barbora-syrova`
- Jakub, Barbora (jsou sami manažeři), Kristýna Syrová (bez studiové vazby) → `matous-syrovy`
- operations (Martina Pišvejcová, Veronika Tkáčová, Vladimír Jirásek) → `jan-lagron`; Jan Lagron sám → `matous-syrovy`
- realizace: Petr Lochman, Tereza Kotasová → `matous-syrovy` (v organigramu bez jasného manažera, Martinovo explicitní rozhodnutí)
- accounting (Šárka Syrová), marketing (Martin Paclík) → `matous-syrovy` (fallback, žádný jasný manažer/je to oni sami)
- Matouš Syrový (CEO) → bez pole, špička hierarchie

**Univerzální fallback:** kdykoliv není jasný manažer nebo je žadatel sám manažer, jde to na CEO Matouše Syrového — natvrdo `mySlug() == 'matous-syrovy'` ve Firestore rules (malá firma, jeden CEO, nemá smysl to zobecňovat na roli).

**Mechanismus schválení — záměrně oddělená stránka, ne tlačítka v obecném přehledu.** Martin chtěl `dovolena-dashboard.html` zachovat jako čistý přehled přístupný celé firmě (kalendář, tabulka, seznam kolizí bez akcí). Schvalování je nová `public/dovolena/dovolena-schvaleni.html` — vidí a řeší tam jen ten, komu `managerSlug` žádosti odpovídá jeho vlastnímu slugu, plus CEO vždy (pojistka). Obecný přehled dostal jen nenápadný odkaz „Máš X ke schválení", viditelný výhradně tomu, kdo má co řešit.

**Datový model — rozšíření:**
- `vacations.managerSlug` — denormalizace `users/{userId}.managerSlug` v čase zadání (stejný vzor jako `department`/`studios`), určuje grupování i schvalovatele.
- `vacations.status` — přidán čtvrtý stav `rejected` (odlišný od `cancelled`: zamítl manažer, ne zrušil sám žadatel). Zamítnuté/zrušené dovolené mizí z kalendáře a tabulky nadcházejících, ale zůstávají vidět v „Moje dovolené" u žadatele.
- `vacations.resolvedBy`, `resolvedAt` — kdo a kdy kolizi rozhodl.

**Firestore rules:** nové `allow update` pro `vacations` — smí jen ten, kde `mySlug() == resource.data.managerSlug` nebo `mySlug() == 'matous-syrovy'`, jen když je stav `pending_collision`, jen posun na `confirmed`/`rejected`, a jen tahle tři pole (`status`, `resolvedBy`, `resolvedAt`) — nejde to zneužít k přepsání zbytku žádosti.

**Ověřeno end-to-end na produkci:** reálná kolize (Nikola Moon, spadá pod Barboru) → Barbora ji viděla na `dovolena-schvaleni.html` s kontextem „Koliduje s: Natálie Pokorná" → Schválit → `status: confirmed`, `resolvedBy: barbora-syrova`. Testovací data i dočasná hesla po sobě uklizena, oba účty vráceny do stavu „ještě nepřihlášeno" (sdílené heslo + `mustChangePassword: true`), ať si Nikola a Barbora projdou reálně stejný first-login flow jako zbytek týmu.

**Zůstává otevřené:** notifikace (manažer se o nové kolizi dozví, jen když sám navštíví `dovolena-schvaleni.html` — bez push/e-mailu, viz existující dluh „Notifikační systém").

---

## 2026-07-16 — Sdílený platformový login

**Kontext:** Do teď má Firebase Auth jen Adaptace, s vlastní login stránkou (`public/adaptace/login.html`) a vlastní kopií Firebase inicializace v `adaptace-common.js`. Modul Dovolená je druhý modul, který auth potřebuje — a v `CLAUDE.md` je jako dluh zapsané zavedení auth i pro Návštěvnost, CX a Realizaci. Bez zásahu by tak postupně vznikaly 4–5 skoro identických login stránek a oddělených účtů.

**Rozhodnuto:** Jeden sdílený login pro celou platformu, ne per-modul.

- **Technický fakt, který to umožňuje:** Firebase Auth účty jsou vázané na celý Firebase projekt (`koupelny-navstevnost`), ne na konkrétní modul/stránku. Stejný e-mail a heslo tedy může fungovat napříč Adaptací, Dovolenou i budoucími moduly bez jakékoliv extra práce na straně Firebase — je to čistě otázka, jestli si to frontend takhle postaví.
- **Návrh struktury:**
  - Nová sdílená stránka `public/login.html` (kořen, ne pod konkrétním modulem)
  - Sdílený JS modul (např. `public/shared/auth-common.js`) — vytáhne `initFirebase`/`getUserProfile`/`getCurrentUser` z `adaptace-common.js` na jedno místo, aby to nebylo duplikované v každém modulu
  - Po přihlášení redirect: pokud uživatel přišel z chráněné stránky (`?redirect=...`), vrátí se tam; jinak na jednoduchý výběr modulů podle toho, k čemu má přístup
- **Migrace Adaptace:** `public/adaptace/login.html` zůstává funkční (nic se nerozbije, Auth je sdílené na úrovni projektu už teď), ale je to teď duplicitní kód k postupnému sjednocení — nejde o urgentní refaktor, jen o vědomý technický dluh.
- **Zakládání účtů a první heslo:** administrátorský Node skript (rozšíření vzoru `scripts/seed-adaptation.js`) projede kolekci `users`, pro každého bez Auth účtu založí účet přes Admin SDK (`admin.auth().createUser`) s náhodným heslem, které se nikam neukládá ani nevypisuje, a rovnou spustí Firebase `sendPasswordResetEmail` na jeho e-mail. Uživatel dostane standardní Firebase e-mail s odkazem „nastavte si heslo" a heslo si zvolí sám. Nikdo (včetně admina) tak nikdy neuvidí ani nepřenáší heslo v plaintextu — bezpečnější než dosavadní ruční předávání dočasných hesel u Adaptace.
- **Zapomenuté heslo:** login stránka dostane odkaz „Zapomenuté heslo?", který znovu spustí `sendPasswordResetEmail` — dřív nebo později to bude potřeba i tak, dává smysl udělat to hned se sdíleným loginem.

**Otevřeno:** přesný design "výběru modulů" po loginu (kdo vidí které moduly — zatím není řešeno přístupové řízení podle role, to je Fáze 3 v `CLAUDE.md`).

**Implementováno (2026-07-16):** `public/login.html`, `public/shared/auth-common.js`, `public/shared/shared.css`, `scripts/seed-users-auth.js`. Dvě odchylky od původního návrhu výše, obě vědomé:

- Místo `getUserProfile`/`uid`-based identity (vzor z Adaptace) se používá custom claim `slug` na Auth účtu, který přímo odpovídá ID dokumentu `users/{slug}` — umožňuje to Firestore rules ověřovat vlastnictví (`request.auth.token.slug`) bez extra `get()` dotazu. Nastavuje se v `seed-users-auth.js` přes `admin.auth().setCustomUserClaims`.
- Místo klientského `sendPasswordResetEmail` z prohlížeče volá bootstrap skript přímo Identity Toolkit REST endpoint (`accounts:sendOobCode`) ze serveru — funkčně stejný výsledek (Firebase pošle standardní e-mail s odkazem na nastavení hesla), ale nevyžaduje to přidávat klientský `firebase` npm balíček jen pro jeden skript.
- Místo "výběru modulů" po loginu bez `?redirect=` parametru je zatím natvrdo default `/dovolena/dovolena.html`, protože je to jediný modul, co sdílený login používá. Skutečný picker dává smysl řešit, až přibude druhý modul na sdíleném loginu.
- Bezpečnostní pojistka navíc oproti návrhu: `seed-users-auth.js` má `--send` (jen s `--only <slug>`, pro test na jednom účtu) oddělené od `--send-all` (hromadné rozeslání) — nejde je spustit zaměnit omylem.
- **Skript zatím neběžel proti produkci.** Až bude čas testovat: `node scripts/seed-users-auth.js --only <slug> --send` na jeden účet (doporučeno Martinův), pak teprve `--send-all` pro zbytek.

**Ověřeno na produkci (2026-07-16):** Při prvním spuštění `--only martin-paclik --send` skript spadl na `auth/configuration-not-found` — Firebase Authentication nebyl pro projekt `koupelny-navstevnost` vůbec zapnutý (potvrzeno i read-only `listUsers()`, který vracel stejnou chybu — v projektu neexistoval žádný Auth účet, ani z Adaptace). Tohle je systémové nastavení projektu, ne něco, co jde zapnout skriptem — Martin ho zapnul ručně ve Firebase Console (Authentication → Sign-in providers → Email/Password → Enable → Save). Po zapnutí skript proběhl bez chyby: účet založen, claim `slug` nastaven, `uid` zapsán do `users/martin-paclik`, e-mail s odkazem na nastavení hesla odeslán na `martin.paclik@koupelny-syrovy.cz`. **Zjištění:** Adaptace měla v `CLAUDE.md` status "Fáze 0 (Auth) ✅", ale reálně přes ni nikdy neproběhlo přihlášení mimo demo mód (`?demo=1`) — kód existoval, backend service nikdy nebyl zapnutý.

**Pivot na sdílené dočasné heslo (2026-07-16):** E-mail s odkazem na nastavení hesla nedošel ani na `koupelny-syrovy.cz`, ani (kontrolní test) na Martinovu vlastní doménu `zacileno.cz` — obě prázdné i po kontrole spamu, což ukazuje na problém s doručováním u tohoto Firebase projektu obecně, ne na filtr konkrétní firemní domény. Diagnostika (DNS/SPF/DKIM u odesílací domény Firebase) by zabrala čas, který Martin pod tlakem neměl, takže padlo vědomé rozhodnutí přejít na dočasné sdílené heslo pro bootstrap:

- Všichni dostanou stejné dočasné heslo `"ZmenSiHeslo"` (konstanta `SHARED_PASSWORD` v `seed-users-auth.js`, spouští se přes `--shared-password`).
- Aby dočasné heslo nezůstalo trvalou dírou (kdokoliv ze znalosti hesla + e-mailu kolegy by se mohl přihlásit za něj), přidán vynucovací gate: `users/{slug}.mustChangePassword` (boolean, `true` při bootstrapu). `requireAuth()` v `shared/auth-common.js` kontroluje tento flag a přesměruje na novou stránku `public/change-password.html`, než pustí kamkoliv dál. Po úspěšné změně hesla (`updatePassword`) klient nastaví `mustChangePassword: false` — Firestore rules u `users/{slug}` to dovolují jen vlastníkovi (`request.auth.token.slug == slug`) a jen jako jedinou dovolenou změnu pole (`affectedKeys().hasOnly(['mustChangePassword'])`, hodnota musí být `false`) — nejde tak zneužít k přepsání jiných polí cizího profilu.
- `--send`/`--send-all` (e-mailová cesta) zůstávají v skriptu zachované pro případ, že se doručování později opraví — obě cesty jde spustit, ale ne zároveň.
- Bezpečnostní pojistka zachována i pro sdílené heslo: `--shared-password` vyžaduje buď `--only <slug>` (test na jednom účtu), nebo výslovné `--all`.
- **Zbytkové riziko** (Martin ho vědomě akceptoval kvůli časovému tlaku): dokud si všichni heslo nezmění, kdokoliv znalý `"ZmenSiHeslo"` by se s cizím firemním e-mailem mohl přihlásit za kolegu. Menší dopad, protože Dovolená zatím vystavuje jen termíny nepřítomnosti a kontakty, ne citlivější data. Doporučeno časem přejít zpět na individuální hesla, až se vyřeší doručování e-mailu (vlastní ověřená odesílací doména nebo transakční e-mailová služba) — zapsáno jako technický dluh v `CLAUDE.md`.
- **Bug v datech objevený při běhu:** `users/tereza-kotasova.email` obsahoval dvě adresy v jednom stringu (`"fakturace@syrovydevelopment.cz, pece@koupelny-syrovy.cz"`) — Firebase to odmítl jako neplatný formát a shodil celý běh skriptu uprostřed (opraveno: per-uživatel try/catch, jedna chyba už neshodí zbytek běhu). `users/vladimir-jirasek` neměl e-mail vůbec. Martin upřesnil správné adresy (`pece@koupelny-syrovy.cz`, `vladimir.jirasek@koupelny-syrovy.cz`), opraveno přímo v Firestore.
- **Nasazeno a ověřeno end-to-end na produkci:** `firestore.rules` (přes `firebase deploy --only firestore:rules`) i `public/` (přes `firebase deploy --only hosting`) nasazeny — odchylka od CLAUDE.md konvence "deploy přes Warp", vědomě po explicitním souhlasu Martina v konverzaci. Plný flow (login sdíleným heslem → vynucená změna → žádost o dovolenou → CEO přehled se zástupem a kontaktem) prošel na `koupelny-navstevnost.web.app`. **Výsledek bootstrapu:** 23 z 23 aktuálních zaměstnanců má účet, 4 externí a 1 deaktivovaná osoba (Barbora Lojkásková, bez e-mailu) záměrně vynecháni.
- Mimochodem objeveno (nesouvisí s Dovolenou): čtyři sirotčí dokumenty v `users` klíčované Firebase UID místo slugem (`{uid, name, role, studioKey}` pro Matouše Syrového, Martina Paclíka, Petru Hindrákovou a "Barča Syrová" — duplicita Barbory Syrové, patrně z dřívějšího ručního testu Adaptace) — způsobovaly duplicity ve výběru zástupce v Dovolené (opraveno filtrem na `email` v `listSubstituteCandidates`), a později smazány (2026-07-16, na Martinovo přání).

**Bug objevený po nasazení (2026-07-16):** Po `--shared-password --all` Martinovi přestalo fungovat přihlášení heslem, které si sám nastavil — `ensureAuthUser` totiž při každém běhu skriptu s `--shared-password` bezpodmínečně přepsalo heslo *i* u účtů, které už prošly vynucenou změnou, a `ensureMustChangePassword` jim zase natvrdo nastavilo `mustChangePassword: true`. Důsledek: kdykoliv by se skript v budoucnu spustil znovu (např. `--all` kvůli nasazení nového kolegy), tiše by to všem 23 lidem vrátilo heslo na `"ZmenSiHeslo"` a zrušilo jejich vlastní — bez jejich vědomí. **Oprava:** `ensureAuthUser` dostal parametr `alreadyPersonalized` (odvozený z `users/{slug}.mustChangePassword === false`) — u takových účtů heslo ani `mustChangePassword` už nesahá. Ověřeno přes `--dry-run`: skript teď u `martin-paclik` (jediný, kdo si heslo v tu chvíli reálně změnil) hlásí přeskočení, u zbytku týmu normální reset. Invariant do budoucna: jakmile má `mustChangePassword: false`, skript se toho účtu na heslo/flag už nikdy nedotkne.

---

## 2026-07-16 — Adaptace: druhá šablona (Projektový specialista/designér, 90 dní)

**Kontext:** Modul Adaptace měl jen jednu šablonu ("Obchodník 14 dní") — pevné dny s ráno/odpoledne bloky, jeden `supervisorId` na adaptaci. Reálný plán pro roli Projektový specialista/designér má jinou strukturu: 90 dní / 12 týdnů ve 3 fázích, cíle vázané na konkrétní jmenovanou osobu (buddy, manažer, senior specialista, zástupce manažera — ne jeden generický vedoucí), plus průřezový seznam kvótových cílů (např. "min. 20 obchodních nabídek") platný celých 90 dní, nevázaný na den.

**Rozhodnuto:**

1. **Dvě šablony vedle sebe, ne migrace.** Nové pole `templateType` na dokumentu `adaptations` (`'daily'` implicitně, `'weekly'` pro novou šablonu) rozhoduje, který render/write kód se použije v `muj-plan.html`/`tym.html`. Stará šablona a její data zůstávají nedotčená.

2. **Jmenované role per adaptaci, ale potvrzuje výhradně manažer.** Adaptace nese mapu `roles: { manager, managerDeputy, seniorSpecialist, buddy }` (`{uid, name}` u každé role) — buddy/senior specialista/zástupce manažera se zobrazují u cílů jako informace, kdo s daným cílem pomáhá, ale nemají Firebase Auth účet ani Firestore přístup (`uid: null`). Jediná role s přístupem je `manager`, protože ten reálně adaptaci vyhodnocuje a potvrzuje — proto Firestore rules `isAssignedRole()` kontrolují jen jeho, ne globální roli `supervisor`. Jedna fyzická osoba může být ve dvou slotech zároveň (např. manažer je zároveň senior specialista).

3. **Zápis do Firestore vždy jako celé pole, nikdy dot-path na index.** Firestore neumí adresovat prvek pole podle indexu (`phases.0.weeks.1.goals.2.status` nefunguje spolehlivě — pole nejsou mapy). Nový kód (`toggleGoal`, `confirmGoal`, `withGoalUpdate` v `muj-plan.html`/`tym.html`) proto vždy čte celé pole `phases`/`ongoingCategories`, změní jeden prvek immutable mapováním a zapíše celé pole zpátky. **Pozor:** stávající starý kód pro denní šablonu (`toggleTask`, `completeDay`, `confirmDay`, `rejectDay`) tento anti-pattern používá (`days.${i}.blocks`) — nebylo to opravováno v rámci téhle práce (mimo rozsah), ale je to nutné ověřit/opravit, až se denní šablona poprvé použije mimo demo mód.

4. **Kvótové cíle bez per-goal potvrzování.** Cíle s `targetCount` (např. "min. 5 follow-upů") se jen sčítají (`currentCount`), auto-`completed` při dosažení cíle, bez samostatného kroku potvrzení vedoucím — jinak by potvrzovací fronta byla zahlcená desítkami drobných čísel. Cíle bez kvóty (`targetCount: null`) jsou prostý checkbox se stejnou logikou jako týdenní cíle.

5. **Zahájení adaptace bez admin konzole.** Dokud neexistuje Fáze 3 admin UI, `scripts/seed-adaptation.js` (Node, `firebase-admin`, stejný vzor jako `scripts/import-cx-feedback.js`) idempotentně založí Auth účty (e-mail+heslo) + `users` dokumenty pro nováčka a jmenované role a založí `adaptations` dokument ze šablony přes `buildWeeklyProgress()`.

**Otevřeno:** ~~oprava array-dot-path bugu ve staré denní šabloně (bod 3)~~ — opraveno, viz níže.

**Opraveno (2026-07-16):** `toggleTask`/`completeDay` v `muj-plan.html` a `confirmDay`/`rejectDay` v `tym.html` přepsány na stejný vzor jako `toggleGoal`/`withGoalUpdate` — nová `withDayUpdate(days, dayIndex, patch)` klonuje pole `days` a mění jen jeden prvek, zápis vždy `updateDoc(ref, { days })` (u `completeDay` navíc `currentDayIndex` jako samostatné skalární pole). Ověřeno mimo demo mód: Firestore emulátor nešlo spustit (chybí Java runtime, instalace OpenJDK vědomě přeskočena), místo toho Node test (`toggleTask`/`completeDay`/`confirmDay`/`rejectDay` extrahované přímo ze souborů a spuštěné proti fake Firestore, který vynucuje reálné omezení — dot-path segment nesmí adresovat prvek pole) potvrdil: zápis je vždy jediné pole `days` (nikdy dot-path), ostatní dny zůstávají nedotčené, cílový den se změní správně. Starý dot-path vzor byl týmž testem ověřen jako by ho reálný Firestore odmítl.

---

## 2026-07-17 — Adaptace: getUserProfile vracel špatný profil (admin práva nefungovala)

**Kontext:** Martin nahlásil, že `tym.html` ho po přihlášení přesměrovává na `muj-plan.html`, přestože měl mít roli `admin`.

**Zjištění:** `getUserProfile(uid)` dotazoval `users` kolekci přes `where('uid','==',uid)` — dotaz na hodnotu pole, ne přímý `get()` podle ID dokumentu. Firestore rules (`userRole()`) přitom vždy počítaly s přímým `get(users/{uid})`. Když měl někdo zároveň slug-keyed profil ze sdíleného loginu/Dovolené (`users/martin-paclik`, s polem `uid` nastaveným při bootstrapu) i uid-keyed profil z Adaptace (`users/{uid}`, s rolí `admin`), dotaz mohl vrátit kterýkoliv z nich — v tomto případě ten špatný (slug-keyed, bez pole `role`). Navíc se ukázalo, že `users/{uid}` dokumenty pro Martina, Matouše, Barču a Petru se z prvního běhu `seed-adaptation.js` vůbec nezapsaly (příčina nedohledána, pozdější běhy pro ostatní lidi fungovaly správně) — opraveno ručním zápisem přes Admin SDK.

**Oprava:** `getUserProfile` teď zkouší nejdřív přímý `getDoc(users/{uid})` (stejný předpoklad jako mají rules), a teprve pak padá zpátky na dotaz podle pole `uid` a nakonec podle e-mailu. Deterministické i do budoucna, kdyby oba typy profilu u někoho koexistovaly.

---

## 2026-07-17 — Sdílený login: chytrý výchozí redirect + zavření mustChangePassword mezery

**Kontext:** Adaptace zatím nepoužívá sdílený `requireAuth()` (viz dřívější rozhodnutí — není to urgentní refaktor), takže `/adaptace/muj-plan.html` sám o sobě nekontroluje `mustChangePassword`. Zároveň `/login.html` měl natvrdo výchozí přesměrování na `/dovolena/dovolena.html`, i pro lidi, co mají aktivní adaptaci a nic v Dovolené.

**Rozhodnuto:** `public/login.html` teď po přihlášení (bez explicitního `?redirect=`) sám zjistí, jestli přihlášený má aktivní `adaptations` dokument (`employeeId == uid`, `status in ['active','paused']`) — pokud ano, pošle ho na `/adaptace/muj-plan.html`, jinak zůstává výchozí `/dovolena/dovolena.html`. Zároveň se **formulářové přihlášení teď vždy provede přes sdílené `requireAuth()`** (dřív to dělal jen "už přihlášený" auto-redirect blok, ne samotné odeslání formuláře) — tím se `mustChangePassword` kontroluje centrálně na jednom místě při loginu, bez ohledu na to, kam se pak směruje, takže vynucená změna hesla funguje i pro cestu do Adaptace, přestože `muj-plan.html` samo o sobě tuhle kontrolu neumí.

---

## 2026-10-30 — Modul Leady: kontakty z pop-up formuláře na webu

**Kontext:** Pop-up formulář na koupelnysyrovy.cz sbírá telefon (+ URL stránky s UTM). Dosud to šlo přes Make do Google Sheetu, kde Terka (CX) leady obvolávala a výsledek psala do volného textu. Chybělo SLA, přehled o opakovaných pokusech, měření kampaň → schůzka a vazba na Raynet.

**Vědomé rozhodnutí (výjimka ze Strategického kontextu 2027 v CLAUDE.md):** pravidlo „leady z kampaní se na platformu nenapojují bez výslovného rozhodnutí“ — tohle je to výslovné rozhodnutí (Martin, 2026-10-30), jen pro leady z pop-up formuláře. S rezervačním systémem to nekoliduje: domluvená schůzka se jen zaznamená (studio, termín, kdo vede, odkaz na událost v Raynetu), nic se nerezervuje.

**Rozhodnuto:**
- **Příjem:** `onRequest` Cloud Function `prijmoutLead` (`functions/leady.js`) — první veřejný HTTP vstup do projektu. Chráněný tajným tokenem v hlavičce `X-Webhook-Token`; token leží ve Firestore `config/leadWebhook` (kolekce bez klientských pravidel → čte jen Admin SDK). Secret Manager záměrně ne — GitHub deployer ani Compute SA na něj nemají role a přidávat je kvůli jednomu tokenu nestojí za další IAM rozvolnění. Prázdné/testovací odeslání (bez platného telefonu i e-mailu) vrací 200 `ignored`, aby Make scénář nespadl.
- **Přechod:** fáze 1 = Make dál plní sheet a souběžně (další HTTP modul) posílá data sem. Po ověření se formulář na webu přepojí přímo na funkci a Make se vypne.
- **SLA** (`functions/leady-sla.js`, kopie v `public/leady/leady-sla.js` — hosting a functions se nasazují zvlášť): pracovní doba Po–Pá 8–17 mimo státní svátky, pražský čas. První pokus o kontakt do 2 pracovních hodin (noční/víkendový lead → 10:00 dalšího pracovního dne), další pokus po nezvednutí do 1 pracovního dne, po 3 neúspěšných pokusech UI navrhne uzavřít jako „Nedovoláno“. Pracovní doba je výchozí odhad, Terka ji má potvrdit.
- **Datový model `leads`:** `phone` normalizovaný na `+420…` (budoucí klíč pro párování s ústřednou), `attempts[]` (pokusy přes `arrayUnion`), `status` jen `open`/`closed`, `nextActionAt` = termín, podle kterého se řadí fronta, `slaDueAt` = SLA prvního kontaktu (neměnné), `outcome` + `meeting{studio, at, designerSlug, raynetUrl}`. Kanál/kampaň/odhad studia se dopočítají z URL už při příjmu. Stejný kontakt do 30 dní → `duplicateOfId`, nic se neslučuje automaticky.
- **Raynet:** jen pole s odkazem na událost (validace domény `raynet.cz`), bez API integrace.
- **Rules:** čtení/odbavování pro přihlášené (stejně jako `cx_feedback`), založení jen funkcí, pole z webu (`receivedAt`, `sourceUrl`, `utm`, `slaDueAt`, `raw`…) nejdou z klienta přepsat, mazání nikdo.
- **Historie ze sheetu:** `scripts/import-leady-sheet.js` (z CSV exportu) — vše jako uzavřené, do statistik se nepočítá.

**Otevřené:** notifikace o novém leadu (dnes jen živá fronta + počet po termínu v titulku záložky), GDPR lhůta pro anonymizaci neúspěšných leadů, přepojení webu napřímo, statistiky leadů v CX dashboardu.


**Ruční kroky k zprovoznění (po merge do `main`, pořadí záleží):**
1. `npx firebase-tools deploy --only firestore:rules` — bez toho klient `leads` nepřečte.
2. Cloud Run konzole → služba `prijmoutlead` → Permissions → `allUsers` = Cloud Run Invoker (deployer to neumí, viz Známé pasti). Kontrola: `curl -X POST …/prijmoutLead` bez tokenu vrací JSON `unauthenticated`, ne HTML 403 — kontrola v `deploy.yml` do té doby hlásí ✘.
3. `node scripts/set-lead-webhook-token.js` (ADC přihlášení) → token.
4. Make scénář: za modul zápisu do sheetu přidat HTTP „Make a request“ — POST na URL funkce, hlavička `X-Webhook-Token`, body JSON `{"phone": …, "url": …, "email": …, "name": …}`; error handler „Ignore“, ať případná chyba nezastaví sheet.
5. Sheet → CSV → `node scripts/import-leady-sheet.js <csv> --dry-run`, pak ostře.

---

## 2026-11-03 — Leady: i z Facebook/Instagram lead formulářů

**Kontext:** Meta lead formuláře (dosud jen telefon) šly přes Make scénář „FB leady → sheety a dashboard“ (eu2, ID 10095251) do listu „fb formy“ ve stejném sheetu jako pop-up. Cíl: ať padají Terce do stejné fronty jako pop-up.

**Vědomé rozhodnutí:** rozšíření výjimky z 2026-10-30 (Strategický kontext 2027) i na Meta lead formuláře — výslovně Martin, 2026-11-03. Ostatní kampaňové leady (Raynet, Reservanto) beze změny.

**Rozhodnuto:**
- **Přes Make, ne napřímo.** Napřímo by šlo (Meta webhook `leadgen` → funkce → Graph API s tokenem systémového uživatele + hodinová pojistka), ale vyžaduje Meta aplikaci, systémového uživatele a Lead Access na stránce. Zatím vybrán Make — stejný vzor jako pop-up, žádné nové přístupy do Meta. Přímé napojení zůstává možností, až se bude vypínat Make úplně.
- **Stejná funkce `prijmoutLead`**, rozlišení polem `source=meta-form` v payloadu (urlencoded z Make HTTP modulu: `phone`, `leadid`, `formid`, `campaign`, `adset`, `ad`, `platform`, `organic`). Lead dostane `source: 'meta-form'`, `channel: 'meta'`, `paid = !organic`, `utm.campaign`/`utm.content` z kampaně/reklamy, `meta{leadId, formId, platform, adset, ad}`; studio se odhaduje z názvů kampaně/sady/reklamy.
- **Idempotence:** ID dokumentu `meta-<leadId>` + `create()` — opakované doručení stejného leadu vrátí 200 `duplicate: true`, druhý záznam nevznikne (pop-up vlastní ID nemá, tam zůstává jen `duplicateOfId`).
- **SLA stejné jako u pop-upu** (výchozí, k potvrzení s Terkou).
- V Make zůstal původní nepoužitý modul „Webhooky – Odpovědět na webhook“ (druhá větev routeru) — nesmazán, nijak nevadí.

## 2026-11-05 — Modul Rezervace: vlastní systém místo Reservanta

**Kontext:** Obousměrná synchronizace Reservanto ↔ Raynet přes Make padá na edge casech a Reservanto neumí oddělit pravidla pro dvě služby (předstih 2 dny u návrhu doma platil i pro showroom). Od 01/2027 studia jedou na rezervaci (od 1. 12. 2026 hybridně), je potřeba měřit kampaň → rezervace → schůzka. Detailní zadání: `docs/rezervace-spec.md`, průzkum Raynet API a Reservanta: `docs/rezervace-pruzkum.md`.

**Rozhodnutí (Martin, call s Eliškou 2026-11-03 a 2026-11-05):**
- Vlastní rezervační systém na platformě — tím padá „nerozhodnuto“ ze Strategického kontextu 2027.
- **Kdo co vlastní:** dostupnost designérů (bloky podle služby) a 1. schůzka (web, telefon, CX, lead) včetně přesunu a zrušení = platforma. 2. a další schůzky = Raynet jako dnes. Pravidlo pro designéry: „V appce si vypisuješ, kdy můžeš. Schůzky plánuješ, kde jsi zvyklý.“
- **Úzká výjimka z „Raynet bez integrace“:** zápis kontaktu (jen když neexistuje) a události pro schůzku vzniklou na platformě + úprava/zrušení jen těchto vlastních událostí; čtení jen časů událostí designérů (od–do, vlastník). Žádné čtení obchodních případů ani obsahu cizích událostí, žádná úprava cizích záznamů, žádná obousměrná synchronizace.
- Notifikace (e-mail/SMS) přes SmartEmailing — až F2, jako sdílená notifikační služba. **Bez F2 se Reservanto nevypíná.**

**Technická rozhodnutí F1:**
- Zápis rezervací jen přes Cloud Functions (`res_bookings` má v rules `allow write: if false`), aby každá změna prošla validací, historií a Raynet pushem. Veřejná stránka `public/rezervovat/` je první frontend bez přihlášení — nečte Firestore vůbec, jen `volneTerminy`/`vytvoritRezervaci` (CORS jen pro naše domény + koupelnysyrovy.cz, honeypot, limit na IP a na telefon).
- Souběh dvou rezervací na stejný čas řeší transakce se zámkovým dokumentem `res_locks/{designér}_{den}` (dotazy bez složených indexů, objem je malý).
- Slotovací logika je čistý modul s unit testy (`functions/rezervace/sloty.js`), pražský čas a svátky ve sdílené utilitě `functions/shared/cas.js` (Leady na ni přepojené beze změny chování, klientská kopie `public/leady/leady-sla.js` zůstala).
- Body ⚠️ ze specu (délky, předstih, horizont, entita a režim zrušení v Raynetu, …) jsou konfigurace (`res_services`, `config/rezervace`) s výchozími hodnotami, ne kód.
- Raynet: Basic auth + `X-Instance-Name`, credentials v `config/raynet` (vzor `config/leadWebhook`, Secret Manager ze stejných důvodů ne). Vlastní událost se pozná podle `raynet.eventId` uloženého u rezervace (+ extId `platforma-rezervace:<id>` jako pojistka). Obsazenost se čte každých 10 min (`onSchedule`, první v projektu) z Událostí i Schůzek; webhooky Raynetu by to šly později nahradit. Raynet chyba rezervaci nikdy nezastaví — push se opakuje z naplánované funkce.
- Interní operace jsou jedna `onCall` funkce `rezervaceAkce` s parametrem `action` (méně Cloud Run služeb = méně ručních IAM kroků).

### Doplněk 2026-11-05 — body z porady k rezervacím

- **Každá schůzka = obchodní případ v Raynetu** (klient s adresou studia kvůli středisku v Pohodě + OP + událost). Rozšiřuje úzkou výjimku z „Raynet bez integrace“ — důvod: počty schůzek a poměr schůzka → obrat po designérech. Stále jen zápis vlastních záznamů, žádná obousměrná synchronizace.
- **Dostupnost:** typy Na schůzky (studio a/nebo doma) a Směna ve studiu; stálá směna dopočítaná z otevírací doby; čas na přesun kolem výjezdů. Kapacita studia (stoly) se neřeší.
- **Dostupnost designér nezruší** — vynucuje Firestore rules (jen admin; oprava překlepu do 30 min, `createdAt` musí být čas serveru, ať se okno nedá obejít).
- **Práva k rezervacím** jsou v Cloud Function (`assertCanManage`): vlastní rezervace designér, všechny admin/HR a `reservations.manageAll`. Nová role se nezaváděla — příznak na `users/{slug}.reservations`, stejně úzce jako zbytek modulu.
- **Pokrytí studia** počítá funkce (`pokryti`, `functions/rezervace/smeny.js`), ne klient — business logika ve functions; e-mailový alert přijde se sdílenou notifikační službou (F2).

## 2026-12-09 — Modul Reklamace: reklamace odcházejí z Raynetu

**Kontext:** Provozní ředitel (Jan Lagron) potřebuje jednotnou evidenci reklamací a vrácení zboží s rozhodnutím, určenou odpovědností a vyčíslením dopadu na viníka (finanční dopad, krácení provize). Podklad: šablona `evidence_a_schvalovani_vraceni_zbozi.xlsx`. Detail: `docs/reklamace-spec.md`.

**Rozhodnutí (Martin 2026-12-09):**
- **Reklamace se převádějí z Raynetu na platformu.** Mění se tím filosofie z CLAUDE.md („Raynet: CRM, obchodní případy, reklamace“): Raynet dál vede CRM a obchodní případy, reklamace už ne. První verze je záměrně jednoduchá, jen formulář a posouzení. Bez jakékoliv integrace s Raynetem.
- Žádost smí podat kdokoliv přihlášený. Rozhoduje a mění všechno (včetně stavu realizace vratky) **jen Jan Lagron** (`config/reklamace.deciders`, aby šel přidat zástupce bez úpravy kódu).

**Technická rozhodnutí F1:**
- Zápis přímo přes Firestore rules (vzor Dovolená a Leady), ne přes Cloud Function. Logika jsou jen přechody stavů a nová `onCall` funkce by znamenala ruční nastavení Cloud Run Invokeru.
- Čtení řídí pole `viewers[]` (podávající, obchodník a viníci), protože vyčíslení dopadu na provizi je citlivé.
- Fotky ve F1 jen jako odkazy. Nahrávání do Storage až po dořešení Storage rules z Bezpečnostního auditu.

## 2026-12-16 — Raynet zaniká, nahradí ho Matoušovo CRM

**Kontext:** Matouš (CEO) si postavil vlastní CRM a chce v něm řídit kalendáře obchodníků/designérů. Martin 2026-12-16 potvrdil, že **Raynet zanikne** a CRM ho nahradí. Termín zániku ani technický popis CRM (API, hosting, datový model) zatím nejsou známé; přístup do CRM se shání. Podklad pro vyhodnocení napojení: `docs/rezervace-integrace-crm.md`.

**Co z toho plyne:**
- Role Raynetu (klienti, obchodní případy, kalendáře designérů, 2. a další schůzky) přechází na Matoušovo CRM. Výjimka „Raynet bez integrace“ pro modul Rezervace (2026-11-05) se tím přenáší na CRM ve stejném úzkém rozsahu: zápis vlastního klienta/OP/události 1. schůzky, čtení jen časů obsazenosti, žádná obousměrná synchronizace. Rozsah napojení CRM se ale potvrdí samostatně, až bude známé jeho API.
- **Raynet se do Rezervací už nenapojuje** (`config/raynet` nikdy nevzniklo, nezakládat). Kód napojení (`functions/rezervace/raynet.js`, pole `res_bookings.raynet{}`) slouží jako vzor pro modul CRM. Do napojení CRM běží rezervace bez externího kalendáře.
- Doporučená varianta (k potvrzení po vyhodnocení s Matoušem): CRM převezme roli Raynetu 1:1, dostupnost designérů a 1. schůzky dál vlastní platforma.
- Otevřené: termín, migrace historie z Raynetu, jak se bude určovat středisko pro Pohodu (dnes adresa studia u klienta v Raynetu), poměr schůzka → obrat, odkaz `leads.meeting.raynetUrl`. Dlouhodobě i to, jestli CRM zůstane samostatný systém napojený přes API, nebo se stane součástí platformy. Mění to filosofii „CRM outsourcujeme“.
