# Rezervační systém Koupelny Syrový — podklad pro napojení na Matoušovo CRM

*Stav 2026-12-16 · připravil Martin (s Claude Code) · účel: vložit do GPT spolu s popisem Matoušova CRM a nechat vyhodnotit, kde se systémy překrývají a jak mezi nimi nastavit API.*

---

## 0. Zadání pro GPT (zkopírovat jako první zprávu)

> Níže je technický popis rezervačního systému, který běží na interní platformě Koupelny Syrový (Firebase). Já (Matouš) mám vlastní CRM a chci v něm řídit kalendáře obchodníků/designérů. Přiložím i popis svého CRM (datový model, co umí, jaké má API).
>
> Prosím:
> 1. Porovnej oba systémy a urči, kde se **překrývají** (stejná data / stejná zodpovědnost) a kde se **doplňují**.
> 2. Pro každý typ dat (dostupnost designéra, obsazenost, rezervace 1. schůzky, další schůzky, klient, obchodní případ) navrhni, **který systém má být zdrojem pravdy** a proč.
> 3. Navrhni **variantu integrace** (viz kapitola 6 tohoto dokumentu, můžeš navrhnout i jinou) a konkrétní **API kontrakt**: endpointy, směr, formát, autentizace, idempotence, co se stane při výpadku jedné strany.
> 4. Vypiš **otevřené otázky a rizika** (duplicity, souběh, časová pásma, GDPR, bezpečnost).
> 5. Drž se principu: žádná obousměrná synchronizace téhož objektu, každý objekt má jednoho vlastníka.

---

## 1. Kontext v kostce

- **Firma:** Koupelny Syrový, 4 studia (Praha, Brno, Hradec Králové, Pardubice). Od 01/2027 jedou studia na rezervaci.
- **Rezervační systém** nahrazuje Reservanto. Je to modul vlastní interní platformy (Firebase: Firestore + Cloud Functions, region `europe-central2`, frontend vanilla JS).
- **Co se rezervuje:** 1. schůzka s klientem u konkrétního **designéra** (= obchodník/projektový specialista). Dvě služby:
  - **Konzultace ve studiu** (zdarma, ~60 min, rezervace nejdřív za 2 h, rovnou potvrzená),
  - **Návrh u klienta doma** (4 990 Kč, ~120 min, nejdřív za 48 h, stav „čeká na potvrzení“ → CX potvrdí po úhradě zálohy).
  Služby jsou data, další jdou přidat bez programování.
- **Kanály rezervace:** veřejný web (bez přihlášení, vložitelný iframe na koupelnysyrovy.cz), telefon/CX, designér sám.
- **Stav:** F1 (jádro) **nasazeno na produkci 2026-11-05**, zatím pilot, nikde veřejně neodkazováno. Raynet zatím **nenapojen** (chybí API přístup). F2 (e-mail/SMS notifikace) a F3 (reporting, napojení na leady/návštěvnost) otevřené. Reservanto běží, dokud nebude F2.
- **Další systémy:** **Raynet** = CRM a obchodní případy (outsourcováno), **Pohoda** = účetnictví/ERP (bez integrace). Platforma je nadstavba nad nimi.

---

## 2. Kdo co dnes vlastní (rozhodnuto 2026-11-05)

| Data | Vlastník (zdroj pravdy) | Poznámka |
|---|---|---|
| **Dostupnost designéra** („kdy můžu“) | **Platforma** | Designér si proaktivně vypisuje bloky. Bez bloku ho klient nevidí. |
| **1. schůzka** (web, telefon, CX, lead) vč. přesunu a zrušení | **Platforma** → jednosměrně do Raynetu | Platforma hlídá pravidla, historii a bude posílat notifikace. |
| **2. a další schůzky** | **Raynet** | Designéři nemění návyk: „V appce si vypisuješ, kdy můžeš. Schůzky plánuješ, kde jsi zvyklý.“ |
| **Obsazenost designéra** (jiné schůzky) | **Raynet** — platforma čte **jen časy** (od–do, vlastník) | Odečte je z volných bloků. Obsah cizích událostí nečte. |
| **Klient, obchodní případ** | **Raynet** | Platforma zakládá klienta (jen když neexistuje) a **obchodní případ pro každou rezervovanou schůzku** (kvůli počtu schůzek a poměru schůzka → obrat). |

**Princip integrací:** úzká, jednosměrná, vlastní záznamy. Platforma smí upravovat/rušit jen to, co sama založila. Obousměrná synchronizace téhož objektu výslovně ne (byl to důvod, proč padala synchronizace Reservanto ↔ Raynet přes Make).

**⇒ Pro Matoušovo CRM je klíčová otázka:** nahrazuje v roli „kalendáře obchodníků“ Raynet (pak se jen vymění zdroj obsazenosti a cíl zápisu), nebo chce převzít i dostupnost a 1. schůzky, které dnes vlastní platforma (pak je nutné rozhodnout jednoho vlastníka — viz kap. 6).

---

## 3. Jak funguje výpočet volných termínů

```
volný termín = bloky dostupnosti designéra
             − rezervace na platformě (stavy requested/confirmed/done/no_show)
             − obsazenost z externího kalendáře (dnes Raynet)
             − minimální předstih (služba, v hodinách)
             − mimo horizont (výchozí 60 dní)
             − zavřené dny studia / svátky
             − čas na přesun kolem návrhu doma (výchozí 60 min)
krok slotů 30 min, délka podle služby (designér si ji může přepsat jen pro sebe)
```

- **Typy bloků:** „Na schůzky“ (konzultace ve studiu a/nebo návrh doma) a „Směna ve studiu“ (drží studio otevřené, bere jen konzultace). **Stálá směna** (např. HPP ve studiu) se dopočítá z otevírací doby.
- **Geografie návrhu doma:** 4 oblasti (podle studií); designér má oblasti, kam jezdí.
- **Výběr designéra:** klient vybírá konkrétního designéra (firma tlačí konkrétní lidi) nebo „Kdokoliv“ (systém přidělí toho s nejmenší vytížeností v daný den).
- **Souběh:** zápis rezervace jde v transakci se zámkem, druhý pokus na tentýž čas vrátí 409.
- Časy se ukládají v UTC (Firestore `Timestamp`), logika běží v `Europe/Prague` (vč. přechodu letního času a českých svátků).

---

## 4. Datový model (Firestore)

**`users/{slug}.reservations`** — designér (slug = ID člověka, např. `jan-novak`)
`enabled`, `studios[]`, `homeRegions[]`, `services[]`, `raynetUserId`, `publicPosition`, `bio`, `photoUrl`, `permanentShift`, `manageAll`, `overrides{serviceId: {durationMin, minLeadHours, …}}`, `travelMin`

**`res_services/{id}`** — služba
`name`, `type` (`studio`/`home`), `durationMin`, `minLeadHours`, `horizonDays`, `bufferMin`, `requiresConfirmation`, `priceText`, `description`, `active`, `order`

**`res_availability/{id}`** — blok dostupnosti
`designerSlug`, `kind` (`flex` = Na schůzky / `shift` = Směna), `serviceTypes[]`, `studio`, `start`, `end`, `createdBy`, `createdAt`
*Pravidlo: designér blok založí, zrušit/zkrátit ho smí jen admin (výjimka: oprava do 30 min).*

**`res_bookings/{id}`** — rezervace (zapisují jen Cloud Functions)
- `serviceId`, `serviceName`, `serviceType`, `designerSlug`, `designerName`, `studio`, `region`, `start`, `end`, `dayKey`
- `status`: `requested` / `confirmed` / `done` / `no_show` / `cancelled`
- `client{name, phone (+420…), email}`, `address` (u návrhu doma), `note`
- `source`: `web` / `phone` / `cx` / `lead`, `leadId`, `utm{}`, `sourceUrl`
- `raynet{state, companyId, businessCaseId, eventId, syncedAt, error, movedInRaynet}`
- `history[]` (kdo, kdy, co), `manageToken` (pro budoucí klientský odkaz na zrušení)
- `createdAt`, `createdBy`, `updatedAt`, `updatedBy`

**`res_busy/{slug}`** — cache obsazenosti z externího kalendáře
`intervals[]{start, end, raynetEventId}`, `fetchedAt`

**`config/rezervace`** — studia (adresy, otevírací doby, svátky, zavřené dny), oblasti, čas na přesun, Raynet volby
**`config/raynet`** — credentials, čte jen backend

Telefon je normalizovaný na `+420…` (stejně jako u leadů) — slouží k párování klienta napříč systémy.

---

## 5. Existující API a integrační body

### 5.1 Veřejné HTTP endpointy (bez přihlášení, pro web)
Base: `https://europe-central2-koupelny-navstevnost.cloudfunctions.net/`
CORS jen naše domény + koupelnysyrovy.cz, honeypot, limit na IP a telefon.

| Endpoint | Vstup | Výstup |
|---|---|---|
| `GET volneTerminy` (bez `sluzba`) | volitelně `designer` | nabídka služeb, studií, oblastí, profil designéra |
| `GET volneTerminy` | `sluzba`, `studio` / `oblast`, `designer?`, `od?` (YYYY-MM-DD) | seznam designérů (profil, délka, nejbližší volno) + `slots[]` (ISO časy začátků), max 31 dní |
| `POST vytvoritRezervaci` | `sluzba`, `studio`/`oblast`, `designer?`, `start` (ISO), `name`, `phone`, `email`, `address?`, `note?`, `utm?`, `sourceUrl?` | `{ok, id, status, start, end, designerName, designerPhone, designerEmail}`; obsazený termín → chyba `failed-precondition` |

Tyto endpointy nikdy nevrací kalendáře ani jména klientů, jen volné časy.

### 5.2 Interní API (`rezervaceAkce`, Firebase callable, vyžaduje přihlášeného uživatele platformy)
Akce: `sloty`, `vytvorit`, `potvrdit`, `presunout`, `zrusit`, `stav` (done/no_show), `pokryti` (pokrytí studia směnami), `mojeNastaveni`, `nastavitDesignera`, `info`.
Oprávnění: designér spravuje svoje, admin/HR a „Spravuje všechny rezervace“ (CX, vedení) všechny. **Pro server-to-server volání z cizího systému se nehodí** (je vázané na Firebase přihlášení člověka) — pro CRM by vznikl samostatný endpoint (kap. 7).

### 5.3 Napojení na Raynet (jako vzor, jak by vypadalo napojení na jiné CRM)
- **Push** (Firestore trigger na změnu rezervace): potvrzená rezervace → najít/založit klienta → obchodní případ → událost v kalendáři designéra. Přesun → úprava události. Zrušení → smazání události. Výsledek/chyba do `res_bookings.raynet{}`, při chybě se opakuje. **Rezervace kvůli výpadku CRM nikdy nespadne.**
- **Čtení obsazenosti:** každých 10 min (`onSchedule`) načte události všech designérů na 60 dní dopředu do `res_busy`. Vlastní události pozná podle uloženého `eventId` (+ externí ID `platforma-rezervace:<bookingId>`) a přeskočí je.
- **Detekce přesunu v CRM:** když se čas vlastní události v Raynetu liší od rezervace, přehled ukáže „přesunuto v Raynetu — uprav v appce“ (nepřepisuje se automaticky).
- Mapování člověka: `users/{slug}.reservations.raynetUserId` ↔ ID uživatele v Raynetu.
- Raynet je volitelný: bez konfigurace vše funguje, jen se nezapisuje ani nečte obsazenost.

**⇒ Stejný vzor (push vlastních záznamů + periodické čtení časů obsazenosti + mapování ID uživatele) jde zopakovat pro Matoušovo CRM** — buď místo Raynetu, nebo vedle něj.

---

## 6. Varianty integrace s Matoušovým CRM

### A) CRM = kalendář obchodníků (místo Raynetu v roli obsazenosti), platforma dál vlastní dostupnost a 1. schůzky
- Platforma **čte z CRM obsazenost** (jen časy) → odečte ze slotů.
- Platforma **zapisuje do CRM** vzniklé 1. schůzky (a jejich přesun/zrušení).
- CRM nesmí 1. schůzku přesunout samo — jen signalizovat; přesun jde přes platformu (kvůli notifikacím klientovi).
- **Nejmenší zásah**, odpovídá dnešní architektuře. Vhodné, pokud CRM chce „vidět vše v jednom kalendáři“.

### B) CRM vlastní dostupnost designérů, platforma jen rezervuje
- Designéři vypisují bloky v CRM, platforma je čte (místo `res_availability`) a nad nimi počítá sloty a přijímá rezervace z webu.
- Platforma zapisuje rezervace zpět do CRM.
- Riziko: dvě místa s pravidly (předstih, směny, oblasti, otevírací doba) — buď se přenesou do CRM, nebo zůstanou na platformě a CRM dodá jen „syrové“ bloky.

### C) CRM vlastní všechno včetně rezervací, platforma jen veřejný formulář
- Platforma se volá do CRM pro volné termíny a zakládá rezervace přímo v CRM.
- Znamená přesunout do CRM celou slotovací logiku, historii, pokrytí studií, reporting „Aktivita za měsíc“ a budoucí notifikace. Největší přestavba, v podstatě zrušení modulu Rezervace.

### D) Jen reporting
- CRM jen čte hotové rezervace (export / read-only API / webhook při změně) pro své přehledy, do kalendářů nezasahuje. Nejjednodušší, ale neřeší „řízení kalendářů“.

**Doporučení z pohledu platformy:** A (případně D jako první krok). Zachovává jednoho vlastníka u každého objektu a znovu použije už hotový vzor napojení na Raynet. Ale rozhodnutí závisí na tom, co Matoušovo CRM umí a co má nahradit (Raynet ano/ne?).

---

## 7. Návrh API kontraktu (výchozí pro variantu A — k upřesnění podle CRM)

**Autentizace:** server-to-server, sdílený tajný token v hlavičce (`X-Api-Token`, uložen ve Firestore `config/…`, čte jen backend — stejný vzor jako webhook leadů), případně HMAC podpis payloadu. Jen HTTPS. Žádný přístup CRM přímo do Firestore.

**Identita lidí:** obě strany si drží mapování `slug` (platforma) ↔ `userId` (CRM), např. `users/{slug}.reservations.crmUserId`.

**Platforma → CRM (CRM vystaví):**
| Volání | Účel |
|---|---|
| `GET /busy?userId=&from=&to=` | časy obsazenosti (jen od–do, ID události), stránkování; platforma volá à 10 min nebo při rezervaci |
| `PUT /events` (s `externalId = platforma-rezervace:<bookingId>`) | založení 1. schůzky; idempotentní podle `externalId` |
| `PATCH /events/{externalId}` | přesun / změna stavu |
| `DELETE /events/{externalId}` nebo stav `cancelled` | zrušení |

**CRM → platforma (platforma vystaví nový endpoint, např. `crmRezervace`):**
| Volání | Účel |
|---|---|
| `GET sloty?sluzba=&studio=&designer=&from=&to=` | volné termíny (stejná logika jako web) |
| `POST rezervace` | CRM založí 1. schůzku přes platformu (kvůli pravidlům a notifikacím) |
| `GET rezervace?from=&to=&designer=` | čtení rezervací pro reporting |
| webhook z platformy do CRM `booking.created/updated/cancelled` | alternativa k pollingu |

**Pravidla:**
- Časy v ISO 8601 s offsetem, interpretace `Europe/Prague`.
- Idempotence přes `externalId` / `bookingId` (opakované doručení nezaloží duplikát).
- Výpadek CRM nesmí zablokovat rezervaci — fronta a opakování (jako u Raynetu).
- Telefon normalizovaný `+420XXXXXXXXX` pro párování klientů.
- Limit volání, logování, žádné osobní údaje v URL.

---

## 8. Co potřebujeme vědět o Matoušově CRM (checklist)

1. Technologie a hosting (kde běží, kdo ho spravuje, jak se nasazuje)?
2. Má **API**? REST/GraphQL, autentizace, dokumentace, limity, webhooky?
3. **Datový model kalendáře:** událost/schůzka, vlastník, typ, místo, klient, vazba na obchodní případ? Umí externí ID?
4. Má **pojem dostupnosti** (pracovní doba, bloky „můžu“), nebo jen obsazené události?
5. **Nahrazuje Raynet?** (klienti, obchodní případy, 2. a další schůzky) Pokud ne — kde budou designéři plánovat 2. schůzky, v Raynetu, nebo v CRM?
6. Jak identifikuje lidi (e-mail, interní ID)? Jde namapovat na naše `users/{slug}`?
7. Kdo v CRM pracuje — jen Matouš/vedení, nebo i designéři denně?
8. Kde jsou uložena osobní data klientů (GDPR, zpracovatel, EU)?
9. Má CRM vlastní přístupová práva a audit změn?

---

## 9. Omezení a rizika na straně platformy

- **Bezpečnost:** napojení externího systému = nový přístupový bod k osobním údajům klientů. Před ním dořešit bezpečnostní audit platformy (Storage pravidla, role) a mít token jen server-to-server.
- **Raynet výjimka:** dnešní integrace s Raynetem je úzce vymezená rozhodnutím vedení. Napojení dalšího CRM je nové vědomé rozhodnutí (zapsat do `docs/architektura.md`).
- **Dvojí zdroj pravdy:** pokud by obsazenost šla z Raynetu i z CRM zároveň, nutné sloučení obou zdrojů (technicky jde, `res_busy` umí víc zdrojů po úpravě).
- **Notifikace klientovi** (F2) musí jít z toho systému, který vlastní 1. schůzku — jinak klient dostane SMS na starý termín.
- **Raynet zatím nenapojen** — pokud CRM Raynet v kalendářích nahradí, ušetří se jeho napojení; pokud ne, poběží obě integrace.

---

*Zdroje v repu: `docs/rezervace-spec.md` (spec), `docs/rezervace-pruzkum.md` (průzkum Raynet API), `docs/architektura.md` (rozhodnutí), kód `functions/rezervace/`.*
