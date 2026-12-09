# Modul Reklamace — specifikace

*Stav: návrh 2026-12-09 · zdroj: šablona `evidence_a_schvalovani_vraceni_zbozi.xlsx` (Excel ověří Martin před spuštěním) a odpovědi Martina 2026-12-09. Body označené ⚠️ jsou výchozí návrh, který zatím nikdo neodsouhlasil. Do té doby platí, jak jsou tu napsané.*

---

## 1. Proč a co

- **Reklamace odcházejí z Raynetu** (rozhodl Martin 2026-12-09). První verze je záměrně jednoduchá: formulář a posouzení, ne plnohodnotný reklamační systém.
- Pokrývá reklamace klientů i interní vrácení zboží (špatně objednané, zaměřené nebo navržené). Obojí prochází stejným tokem: **žádost → posouzení provozním ředitelem → výsledek a vyčíslení dopadu**.
- **Výsledek se posílá zpět** tomu, kdo žádost podal, a tomu, kdo nese odpovědnost („viník“). Viník dostane vyčíslený finanční dopad a dopad na provizi.

**Pravidlo ze šablony, které platí beze změny:** schválit fyzické vrácení neznamená automaticky, že za chybu odpovídá obchodník nebo že se krátí provize. Odpovědnost a dopad na provizi se posuzují samostatně.

## 2. Role

| Kdo | Co smí |
|---|---|
| **Kdokoliv přihlášený** (obchod, designéři, realizace, CX, …) | Podat žádost, vidět **své** žádosti (stav, rozhodnutí, odůvodnění), doplnit žádost vrácenou k doplnění |
| **Viník** (osoba, které Lagron přiřadí odpovědnost) | Vidět rozhodnutí, vyčíslení a dopad na provizi u žádostí, kde je uvedený, i když je sám nepodal |
| **Posuzovatel — Jan Lagron** (`jan-lagron`) | Vidí všechno a jako jediný mění všechno: rozhodnutí, odpovědnost, vyčíslení, stav realizace |
| ⚠️ `platformRole: admin` (Matouš, Martin, …) | Jen čtení všech žádostí a souhrnů, nic nemění |

Posuzovatelé se nastavují v `config/reklamace.deciders` (pole slugů), výchozí hodnota je `['jan-lagron']`. Zástupce se tak dá přidat bez zásahu do kódu.

## 3. Formulář žádosti (`public/reklamace/reklamace.html`)

Stejný vzor jako u Dovolené: nahoře formulář, pod ním seznam „Moje žádosti“.

| Pole | Povinné | Poznámka |
|---|---|---|
| Podal | auto | přihlášený uživatel (`createdBy` slug), nemění se |
| Obchodník na zakázce | ✔ | výběr z `users`, předvyplněný podávajícím, pokud je z obchodu |
| ⚠️ Typ | ✔ | **Reklamace klienta** (vada, poškození, nespokojenost) / **Vrácení zboží** (interní chyba, změna) |
| Číslo zakázky | ✔ | volný text, bez napojení na Pohodu ani Raynet |
| Klient | ✔ | jméno, ⚠️ volitelně telefon |
| Položky zboží | ✔ alespoň 1 | **víc položek v jedné žádosti**: název ✔, kód, množství ✔, hodnota v Kč |
| Důvod podle podávajícího | ✔ | číselník z Excelu + ⚠️ nově „Vada výrobku“ a „Poškození při dopravě“ (kvůli reklamacím klientů) |
| Popis situace | ✔ | |
| Bylo zboží instalováno? | ✔ | Ano / Ne / Není relevantní (v Excelu chybou chybělo „Není relevantní“) |
| Je zboží upravené / na míru? | ✔ | Ano / Ne / Není relevantní |
| Navrhované řešení | | |
| Zboží už je vrácené / akce je urgentní | | zaškrtávátko pro mimořádnou situaci ze šablony, Lagron ji uvidí zvýrazněně |
| Fotky a podklady | | ⚠️ **F1: odkazy** (Drive, Raynet, e-mail), nahrávání souborů až ve F2, viz kap. 8 |

„Hodnota v Kč“ je ⚠️ **prodejní cena s DPH**, protože ji obchodník zná ze zakázky. Nákupní cenu doplní při posouzení Lagron, pokud ji potřebuje k vyčíslení.

## 4. Posouzení (`public/reklamace/posouzeni.html`, jen posuzovatel a admin)

- **Fronta** nevyřízených (Čeká na posouzení, Doplněno), nejstarší nahoře, urgentní zvýrazněné. Počet ve frontě se ukazuje v titulku záložky.
- **Detail žádosti** a rozhodnutí:
  - **Rozhodnutí:** Schváleno / Zamítnuto / Vrátit k doplnění (u vrácení povinný komentář, co má podávající doplnit)
  - **Odpovědnost:** číselník z Excelu (Klient, Obchodník, Technická příprava, Stavba / montáž, Dodavatel, Sklad / logistika, Jiné oddělení, Neurčeno). Místo položky „Sdílená“ se dá vybrat **víc odpovědností s podílem v %** (součet 100).
  - **Viník (osoba)**: u interních odpovědností (Obchodník, Technická příprava, Stavba / montáž, Sklad) se vybírá konkrétní člověk z `users`. Nemusí to být ten, kdo žádost podal.
  - **Finanční dopad v Kč**: ⚠️ **zadává Lagron ručně** jako celkovou částku a krátký rozpis (např. „poplatek dodavatele 1 200 + doprava 800“). Počítat se automaticky zatím nic nebude.
  - **Dopad na provizi:** Bez dopadu / Zohlednit podle pravidel / Individuální posouzení / Dosud nerozhodnuto, plus ⚠️ **částka krácení v Kč, kterou zadá ručně Lagron**. Pravidla provizí v systému zatím nejsou, Excel na ně jen odkazuje.
  - **Odůvodnění rozhodnutí** (povinné u zamítnutí a u dopadu na provizi)
- **Stav realizace** (mění jen Lagron): ⚠️ Čeká na vrácení → Odesláno dodavateli → Dobropis přijat → Dokončeno (+ datum dokončení). V Excelu byl sloupec omylem napojený na Ano / Ne.
- **Evidence**: tabulka všech žádostí se stejnými sloupci jako list „Evidence vratek“, filtry (stav, obchodník, viník, odpovědnost, období) a **export CSV** (středník a BOM jako jinde na platformě).
- **Souhrn za měsíc**: počty, finanční dopad a krácení provizí po viníkovi a po odpovědnosti, CSV jako podklad k výplatám.

## 5. Tok stavů

```
submitted ──► approved
   │   ▲  └──► rejected
   ▼   │
needs_info ──(podávající doplní)──► resubmitted ──► (dál jako submitted)
```

Každá změna se zapíše do `history[]` (kdo, kdy, co, komentář). Zrušit žádost smí podávající jen ve stavu `submitted` nebo `needs_info`.

## 6. Datový model — kolekce `complaints`

`number` (`RK-2026-0001`, čítač v `config/reklamace.counter` přes transakci) · `type` (`claim`/`return`) · `createdBy`, `createdAt`, `salesSlug` · `orderNumber` · `client{name, phone}` · `items[]{name, code, qty, valueKc}` · `reason`, `description`, `installed`, `customMade`, `proposal`, `urgent`, `links[]` · `status` (`submitted`/`needs_info`/`resubmitted`/`approved`/`rejected`/`cancelled`) · `decision{by, at, note}` · `responsibility[]{party, sharePct, personSlug}` · `impactKc`, `impactNote` · `commission{kind, amountKc}` · `fulfillment{state, doneAt}` · `viewers[]` (slugy podávajícího, obchodníka a viníků, aby se dalo dotazovat přes `array-contains` a rules mohly hlídat čtení) · `history[]` · `updatedAt`, `updatedBy`

**Firestore rules:**
- **Založení:** smí kdokoliv přihlášený, `createdBy` se musí rovnat jeho slugu, `status == 'submitted'` a nesmí obsahovat pole rozhodnutí.
- **Úprava podávajícím:** jen v `needs_info` a jen pole žádosti, přechod na `resubmitted`. Zrušení jen ze stavů `submitted` a `needs_info`.
- **Úprava posuzovatelem:** cokoliv kromě `createdBy` a `createdAt`.
- **Čtení:** posuzovatel, admin, nebo `slug in viewers`.

Stejně jako Dovolená a Leady jde zápis přímo přes rules. Logika je tu jen jednoduché přechody stavů, takže není potřeba nová `onCall` funkce (a s ní ruční nastavení Cloud Run Invokeru).

## 7. Notifikace

E-maily z platformy dodnes nedochází, takže **F1 je bez e-mailů**. Lagron uvidí počet ve frontě v titulku a na stránce. Podávající a viník uvidí štítek „Nové rozhodnutí“ u žádosti a ⚠️ odkaz s počtem v menu. Plnohodnotné notifikace spadají pod obecný dluh „Notifikační systém“.

## 8. Fázování

- **F1:** formulář, moje žádosti, posouzení, evidence, CSV, souhrn za měsíc. Podklady jako odkazy.
- **F2:** nahrávání fotek do Storage. **Předtím** je potřeba dořešit Storage rules z Bezpečnostního auditu: v repu žádný `storage.rules` není, pravidla žijí jen v konzoli. Nasazení nového souboru by přepsalo i pravidla pro fotky Realizace, takže je nejdřív potřeba stáhnout současná pravidla z konzole.
- **F3:** ⚠️ výpočet krácení provizí podle pravidel (až budou sepsaná) a napojení na číslo zakázky.

## 9. Otevřené otázky

1. Rozlišovat **Reklamace klienta** a **Vrácení zboží**, nebo stačí jeden typ? (Návrh: rozlišovat.)
2. Je hodnota zboží prodejní cena s DPH? Má Lagron doplňovat i nákupní cenu?
3. Pravidla pro krácení provizí: existují sepsaná? (F1 = ručně zadaná částka.)
4. Smí admini (Matouš, Martin) číst všechny žádosti a vyčíslení?
5. Sedí stavy realizace (Čeká na vrácení → Odesláno dodavateli → Dobropis přijat → Dokončeno)?
6. Co s rozpracovanými reklamacemi v Raynetu: převádět je, nebo je dojet v Raynetu a nové zakládat už jen tady?
