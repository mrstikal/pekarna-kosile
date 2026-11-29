# Základní plán – rezervační a plánovací systém pro Pekárnu Košile

> **Stav:** schválené odpovědi na otázky ([kap. 13](#13-rozhodnutí-a-otevřené-otázky)) · 29. 11. 2026
> **Detailní plán pro autopilota:** [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) (anglicky, 35 etap). Kde se liší, platí detailní plán.
> **Navazuje na:** [00-zadani.md](00-zadani.md) až [04-vstupy-pro-realizaci.md](04-vstupy-pro-realizaci.md)
> **Účel:** shodnout se na rozsahu, pravidlech, datech pro seed a pořadí prací. Detailní implementační plán pro autopilota vznikne až po připomínkách.

## 0. Shrnutí

- Stavíme **jeden propojený řetězec**: rezervace → plán výroby → objednávka surovin → náklady a ceny. Každý krok vychází z dat předchozího. Tím řešíme všech pět úzkých míst z [analýzy](02-analyza.md).
- **Klíčové zjištění:** termín objednávky (D-1 do 18:00) a retardér určují, kdy se musí uzavřít rezervace. Navrhuji dvoufázový den: **otevřený plán** (rezervace zvyšují výrobu až do kapacity) → **uzavřený plán** (rezervace už jen čerpají z naplánovaného).
- Kapacitu neomezují jen stroje, ale hlavně **lidé** (ráno 2 pekaři, odpoledne 1, v sobotu o jednoho méně). Model kapacity proto počítá se stroji i s prací pekařů.
- Výroba probíhá ve **vlnách pečení**, na které jsou navázané **výdejní sloty**. To řeší i odpolední nedostatek rohlíků, housek a chleba.
- Všechny výpočty jsou deterministické a **vysvětlitelné**: u každého čísla jde zobrazit, z čeho vzniklo.
- Architektura: monorepo, samostatná doménová knihovna bez frameworku (výpočty a jejich testy), NestJS API, Next.js frontend, PostgreSQL, multi-tenant od začátku.
- Seed nejsou ručně psané INSERTy, ale **simulace 90 dní provozu přes skutečnou doménovou logiku**. Data jsou vztažená k aktuálnímu dni a každou noc se obnovují, takže demo vždy vypadá jako běžící provoz. Simulace zároveň slouží jako integrační test.
- Rozhodnuto: demo poběží na Roští.cz, implementace poběží autopilotem bez zastavení a na konci projde code review AI agenty. Firemní odběratelé se stálými objednávkami jsou součástí, fritéza a laminovačka doplněny do specifikace. Viz [kap. 13](#13-rozhodnutí-a-otevřené-otázky).

## 1. Cíle a měřítka úspěchu

Pracujeme ve dvou rovinách:

1. **Výběrové řízení** (skutečný cíl): odkaz na běžící řešení, přihlašovací údaje, pár vět a následná společná prohlídka. Hodnotí se uvažování, ne množství kódu. Proto raději menší rozsah dotažený do konce s dobře vysvětlenými rozhodnutími než široká nedodělaná aplikace.
2. **Simulovaný obchodní případ**: pilot SaaS platformy pro malé pekárny ([rozhodnutí managementu](03-rozhodnuti-o-realizaci.md)). Zatím jen pro Pekárnu Košile a bez názvu platformy, datový model je ale multi-tenant.

**Způsob realizace:** implementace poběží autopilotem bez průběžných zastavení. Po dokončení projde kód code review pomocí AI agentů a teprve potom proběhne nasazení na Roští.cz. Plán proto nesmí obsahovat nic, co by čekalo na člověka, a vše musí jít ověřit strojově.

Demo je úspěšné, když:

- obsluha zapíše telefonickou rezervaci zhruba do 30 sekund, tedy rychleji než do papírového archu;
- zákazník si online zarezervuje jen to, co pekárna opravdu zvládne upéct, a vidí jasná pravidla;
- pekař ráno vidí jasný plán: co, kolik, kdy a na kterém stroji;
- majitel večer potvrdí návrh objednávky surovin jedním klepnutím (i z mobilu) a vidí, z čeho vznikl;
- majitel vidí náklad na kus, marži a doporučenou cenu a pozná, u kterého výrobku zdražení suroviny snížilo marži pod cíl;
- hodnotitel kdykoli otevře demo a uvidí rezervace na dnešek i zítřek, historii a smysluplné přehledy.

## 2. Co v podkladech chybí nebo z nich plyne

Seřazeno podle dopadu na návrh. U každého bodu je důsledek a návrh řešení.

### 2.1 Termín objednávky určuje uzávěrku rezervací

Objednávka musí odejít D-1 do 18:00, závoz je v den D ve 3:00. Obsluha ale odchází v 15:00, takže objednávku buď potvrdí majitel na dálku, nebo musí odejít do 15:00.
**Návrh:** uzávěrka plánu na den D je D-1 v 16:00 (nastavitelné). V tu chvíli se plán uzavře a vznikne návrh objednávky. Majitel ho potvrdí do 18:00 z mobilu, v 17:00 přijde připomínka. Automatické odeslání bez potvrzení nedoporučuji.
Uzávěrka nezastaví rezervace, jen způsob jejich vyřízení: po ní lze dál rezervovat, ale už jen z naplánovaného množství.

### 2.2 Retardér posouvá uzávěrku o den dříve

Těsto do retardéru připravuje odpolední pekař (11:00–15:00) pro pečení příští ráno. Suroviny na něj musí přijet závozem téhož dne, takže se objednávají už D-2.
**Návrh:** výrobky z těsta připravovaného den předem mají uzávěrku D-2 v 16:00. Systém ji odvodí z technologického postupu výrobku, nemusí se nastavovat ručně. Alternativou by byla pojistná zásoba mouky, jenže podle analýzy se mouka skladuje jen v minimálním množství.
**Důsledek:** den po zavřeném dni (pondělí, den po svátku) tyto výrobky nejsou, protože den předem nikdo nepracoval. Systém to odvodí z kalendáře a zákazník to uvidí v katalogu.
**Rozhodnuto:** retardér modelujeme u dvou výrobků, kváskového chleba Košile a máslového croissantu.

### 2.3 Pondělí a svátky

Pondělní závoz znamená objednávku v neděli do 18:00, kdy nikdo nepracuje. Svátky podklady vůbec neřeší.
**Rozhodnuto:** velkoobchod přijímá objednávky každý den do 18:00, takže objednávku na pondělí potvrzuje majitel v neděli online. To je mimochodem dobrý argument pro online aplikaci. Totéž platí pro den po svátku: termín je vždy kalendářní den před závozem, bez ohledu na to, jestli je pekárna otevřená.
Ve státní svátky je zavřeno. Provozní kalendář obsahuje dny pracovního klidu podle zákona 245/2000 Sb.: 1. 1., Velký pátek, Velikonoční pondělí, 1. 5., 8. 5., 5. 7., 6. 7., 28. 9., 28. 10., 17. 11., 24.–26. 12. Novela 59/2026 Sb. přidala jen významný den 30. 3., který je pracovní. Velikonoce se dopočítávají algoritmicky; testovací body: 2026 → 3. 4. a 6. 4., 2027 → 26. 3. a 29. 3. Kalendář umožňuje i vlastní výjimky (dovolená, sanitární den).

### 2.4 Úzkým místem jsou lidé, ne jen stroje

Hrubý přepočet ze [specifikace vybavení](01-specifikace-zakaznika.md): rotační pec zvládne při 70 % zhruba 15 vozíků denně (≈ 5 000 rohlíků), etážová pec zhruba 7 sázek (≈ 550 chlebů). To malá pekárna se 2 + 1 pekaři nevyrobí, protože dřív dojdou ruce (tvarování, ruční sladké pečivo). V sobotu navíc majitel stojí za pultem, takže peče o jednoho pekaře méně.
**Návrh:** kapacitu tvoří stroje i práce pekařů podle směn a dne v týdnu. Bez toho by systém sliboval kapacitu, která neexistuje.
**Upřesnění po ověření na datech seedu:** přes den je limitem personál, ale ráno je úzkým místem pec, protože všechno musí být hotové do 6:45. Ranní rotační pec je vytížená zhruba ze 70 % (v pátek z 92 %), práce pekařů ze 62–78 % (v sobotu nejvíc). Hnětače kapacitu neomezují, protože těsto jde míchat v menších i větších dávkách. Systém je jen rozvrhuje.

### 2.5 Jedno těsto, více výrobků

Rohlíky, housky a kaiserky vznikají z jednoho těsta a hnětač pracuje s kilogramy těsta, ne s kusy.
**Návrh:** dvouúrovňové receptury: surovina → polotovar (těsto, náplň, posyp) → výrobek. Bez toho nelze správně spočítat dávky hnětače ani spotřebu surovin.

### 2.6 Chybí informace o skutečném prodeji

Plánovač musí vědět, kolik se prodá přímo z pultu (zhruba 50 % produkce). Pokladna tato data nedodá a její napojení je mimo rozsah.
**Návrh:** jednoduchá **uzávěrka dne**, ve které obsluha zadá zbytky a u základního sortimentu čas, kdy se vyprodal. Z toho se deterministicky odhadne poptávka (viz [6.2](#62-odhad-prodeje-z-pultu)). Nová pekárna bez historie použije výchozí denní plán, který zadá majitel. Navíc vznikne přehled o odpadu.

### 2.7 Odpolední nedostatek řeší vlny pečení

Úzké místo č. 4 nevyřeší větší ranní výroba (pečivo by odpoledne nebylo čerstvé), ale **polední vlna** základního sortimentu, kterou peče odpolední pekař.
**Návrh:** vlny pečení (ranní hotová v 6:45, dopolední v 8:45, polední ve 12:30) a výdejní sloty (7–9, 9–11, 11–13, 13–15) s pevnou vazbou: rezervace na slot čerpá z vlny, která je hotová před jeho začátkem.

### 2.8 Nejčastější telefonát: „Odložte mi dva chleby na odpoledne“

Kromě rezervací na další dny existují i rezervace na týž den z výroby, která už je naplánovaná.
**Návrh:** dva režimy: **rezervace dopředu** (ovlivní výrobu a nákup) a **odložení na dnes** (jen z volného množství, nejpozději hodinu před začátkem slotu).

### 2.9 Odkud se bere 50 % produkce na rezervace?

Při běžném nákupu domácnosti by to znamenalo řádově 150 telefonátů denně na jednu prodavačku. Pravděpodobnější je, že velkou část tvoří firemní a pravidelní odběratelé (školka, kavárna, penzion) se **stálou objednávkou**.
**Rozhodnuto:** stálé (opakované) rezervace, například „každé úterý a pátek dva chleby“. Simulace počítá zhruba s 8 firemními odběrateli. Jen osobní výdej, fakturace a rozvoz zůstávají mimo rozsah.
Stálá objednávka se na konkrétní dny rozvine do běžných rezervací v rámci horizontu, aby procházela stejnou kontrolou kapacity. Konflikt s kapacitou (například zkrácený den) se zobrazí obsluze, nikdy se tiše nezahodí.

### 2.10 Vybavení neodpovídá sortimentu

Planetární šlehač je ve specifikaci i „na koblihy“, ale chybí fritéza. Pro croissanty chybí laminovačka (vyvalovačka těsta).
**Rozhodnuto:** laminovačka a fritéza jsou doplněné do [specifikace](01-specifikace-zakaznika.md). Croissant je zároveň druhým výrobkem s retardérem, protože laminované těsto se typicky připravuje den předem.

### 2.11 Ceny: DPH, práce majitele a rozpočítání režie

- MOC je včetně DPH (pečivo má 12 %), suroviny se nakupují bez DPH. Výpočty to musí rozlišovat. Předpokládám, že pekárna je plátce DPH, protože obrat řádově 9–10 mil. Kč ročně je výrazně nad limitem 2 mil. Kč.
- Majitel nemá mzdu, ale jeho práce je náklad. Bez ní vycházejí ceny podhodnocené. **Návrh:** do režie zahrnout kalkulační mzdu majitele.
- Režii je nutné rozpočítat. Jeden klíč by zkreslil výsledek: podle času pece by ručně dělané koláče vycházely levně, podle hmotnosti by byl chléb nesmyslně drahý. **Návrh:** dvě sazby. Mzdy podle pracnosti (minuty práce na kus) a provozní náklady (energie, leasing, nájem) podle času pece. Obojí je v modelu kapacit už k dispozici.
- Rezervace si pamatuje cenu z okamžiku vytvoření.

### 2.12 Alergeny

Nařízení EU 1169/2011 vyžaduje informace o alergenech i u nebaleného pečiva.
**Návrh:** alergeny se evidují u surovin (14 kategorií), výrobky je přebírají z receptury a zákazník je vidí v katalogu. Je to levné a v demu působí profesionálně.

### 2.13 Zákazníci, GDPR a zneužití

- Zákazník založený obsluhou má jen jméno a telefon. **Rozhodnuto:** online se přihlašuje e-mailem a heslem. Když se zaregistruje s telefonem, který už v evidenci je, vznikne žádost o spárování a obsluha ji potvrdí. Do té doby účet historii telefonického zákazníka nevidí, aby nikdo nezískal cizí údaje jen zadáním čísla. Bez SMS.
- Osobní údaje: informace o zpracování, mazání neaktivních zákazníků, export údajů.
- Falešné online rezervace by blokovaly kapacitu. **Návrh:** online rezervace jen pro přihlášené, limity na objednávku a evidence nevyzvednutí (po 3 nevyzvednutích se online rezervace zablokují, telefonicky přes obsluhu to jde dál).
- Bez platby předem. Nevyzvednuté zboží jde 30 minut po konci slotu do běžného prodeje.

### 2.14 Papír jako záloha

Výpadek internetu nesmí zastavit výdej.
**Návrh:** tisk přehledu výdeje a plánu výroby na A4. Navazuje to na současné zvyklosti s papírovými archy.

### 2.15 Onboarding dalších pekáren

SaaS potřebuje rychle naplnit katalog nového zákazníka. Pekárna slíbila Excel ve formátu produkt / suroviny / MOC.
**Návrh:** seed čte kmenová data ze souborů v tomto formátu (CSV), takže import je připravený i pro další pekárny. Import přes uživatelské rozhraní až po pilotu.

### 2.16 Provoz dema

- Data dema musí být vztažená k aktuálnímu dni, jinak za týden zastarají. **Návrh:** generátor vychází z dnešního data a každou noc se data obnoví.
- Hodnotitelé budou klikat a měnit data. **Návrh:** noční reset, tlačítko „Obnovit demo“ a banner „fiktivní data“.
- Demo účet pro každou roli.
- **Rozhodnuto:** hosting Roští.cz, technické důsledky jsou v [8.4](#84-kontejnery-prostředí-a-nasazení).
- Zadání žádá „pár vět vlastními slovy“. Ty by měl napsat uchazeč sám, já připravím jen podklady.

### 2.17 Grafik

Výstup externího grafika ([rozhodnutí](03-rozhodnuti-o-realizaci.md), bod 5) v době dema nebude.
**Návrh:** barvy a typografie jako design tokeny v tématu Tailwindu, aby šel vzhled vyměnit bez zásahu do komponent. Do té doby vlastní čistý návrh zaměřený na jednoduchost.

### 2.18 Technické drobnosti v repozitáři

- `.autopilot/` nebyl ignorovaný, přestože ho konfigurace autopilota tak předpokládá. Vyřešeno: kořenový `.gitignore` ho obsahuje.
- Paměť a evidence (`agent-memory/`, `docs/PROGRESS.md`) se nesmí commitovat. `docs/PROGRESS.md` je potřeba doplnit do `.git/info/exclude`.
- Větev `master` nemá commity, jako hlavní větev je nastavená `main`. Sjednotíme při prvním commitu podkladů.

## 3. Principy řešení

1. **Rychlejší než papír.** Jinak se obsluha k papíru vrátí.
2. **Systém navrhuje, člověk rozhoduje.** Plán i objednávka jsou návrhy, které lze upravit. Úpravy se evidují.
3. **Každé číslo je vysvětlitelné.** Například: „Mouka T530: potřeba 62,4 kg + pojistná zásoba 5 kg − očekávaný stav 14,1 kg = 53,3 kg → 3 pytle po 25 kg“.
4. **Jasná pravidla viditelná pro zákazníka.** Například: „Rezervace na zítřek, které navýší výrobu, přijímáme do 16:00.“
5. **Obecné jádro, pekařský jazyk v UI.** Zdroje (stroje, lidé), receptury a sloty jsou data, ne kód. Pro další obory nestavíme žádný framework předem, jen si nezavíráme cestu.
6. **Papír jako záloha.** Klíčové přehledy jde vytisknout.

## 4. Doménový model (přehled)

| Oblast | Hlavní pojmy |
|---|---|
| Platforma | pekárna (tenant), uživatel, role |
| Katalog | surovina (jednotka, balení, nákupní cena, alergeny, pojistná zásoba), polotovar s recepturou, výrobek (kategorie, hmotnost, MOC, DPH, receptura, technologický postup, sezónnost), historie cen |
| Provoz | zdroj (stroj nebo práce; kapacita, cyklus, efektivita), směna (den v týdnu, počet pekařů), vlna pečení, výdejní slot, kalendář výjimek, pravidla rezervací |
| Zákazníci a rezervace | zákazník (jméno, telefon, volitelně e-mail, firma, počet nevyzvednutí), rezervace (den, slot, kanál, stav, historie změn), položka (výrobek, množství, cena), stálá objednávka |
| Výroba | plán dne (otevřený / uzavřený / hotový), výrobní dávka (co, kolik, zdroj, čas), uzávěrka dne (zbytky, čas vyprodání) |
| Sklad a nákup | pohyb skladu, inventura, objednávka a její položky, příjem závozu |
| Náklady | měsíční režie po kategoriích, cílová marže, pravidla zaokrouhlení cen |

**Technologický postup výrobku:** hnětení polotovaru (hnětač, kg na dávku) → dělení a tvarování (dělička nebo ruční práce, minuty na kus) → kynutí (kynárna, minuty) → pečení (pec, kusů na sázku, minuty). Volitelně krok „příprava den předem“ (retardér).

## 5. Denní cyklus a pravidla rezervací

### 5.1 Denní cyklus pro den D

| Kdy | Co se děje | Kdo |
|---|---|---|
| D-2 v 16:00 | Uzávěrka plánu u výrobků z těsta připravovaného den předem | systém |
| D-2 do 18:00 | Objednávka pro závoz D-1 obsahuje i suroviny na tato těsta | majitel potvrdí |
| D-1, 11:00–15:00 | Odpolední pekař připraví těsta do retardéru pro den D (úkol v plánu D-1) | pekař |
| D-1 v 16:00 | Uzávěrka plánu D: plán se uzavře, vznikne návrh objednávky | systém |
| D-1 v 17:00 | Připomínka, pokud objednávka není potvrzená | systém → majitel |
| D-1 do 18:00 | Potvrzení a odeslání objednávky | majitel (i z mobilu) |
| D ve 3:00 | Závoz | velkoobchod |
| D ve 3:30 | Příjem závozu (potvrzení nebo rozdíly), začátek plánu výroby | pekař |
| D, 7:00–15:00 | Výdej po slotech, odkládání na dnes z volného množství | obsluha |
| D, 30 min po konci slotu | Nevyzvednuté rezervace jdou do prodeje | systém |
| D v 15:00 | Uzávěrka dne: zbytky, čas vyprodání, kontrola výdeje | obsluha |

### 5.2 Pravidla rezervací (výchozí hodnoty, vše nastavitelné)

| Pravidlo | Výchozí hodnota |
|---|---|
| Výdejní sloty | 7–9, 9–11, 11–13, 13–15, Po–So |
| Horizont | 14 dní dopředu, sezónní předobjednávky až 30 dní |
| Uzávěrka plánu (konec navyšování výroby) | D-1 v 16:00, u výrobků z těsta den předem D-2 v 16:00 |
| Výrobky z těsta den předem | nejsou v den po zavřeném dni (pondělí, den po svátku) |
| Po uzávěrce | rezervace jen z naplánovaného množství mimo ochranu pultu |
| Ochrana pultu | odhad prodeje z pultu nelze zarezervovat; obsluha ji v daný den může uvolnit |
| Odložení na dnes | z volného množství, nejpozději 60 minut před začátkem slotu |
| Storno zákazníkem | online do uzávěrky plánu, poté jen telefonicky přes obsluhu |
| Nevyzvednutí | 30 minut po konci slotu stav „nevyzvednuto“, zboží jde do prodeje |
| Blokace online rezervací | po 3 nevyzvednutích za 90 dní |
| Limity online | 30 ks na položku a 60 ks na rezervaci; větší objednávky telefonicky |
| Platba | při výdeji, bez zálohy |
| Cena | zafixovaná při vytvoření rezervace |

**Stavy rezervace:** potvrzená → připravená (zabalená) → vydaná, případně nevyzvednutá nebo zrušená.

## 6. Výpočty

Všechny výpočty jsou čisté funkce v doménové knihovně s jednotkovými testy. Každý výsledek nese rozpad, ze kterého ho UI umí vysvětlit.

### 6.1 Dostupnost pro rezervace

- **Otevřený plán:** volné množství je největší počet kusů, který se ještě vejde do plánu. Kontroluje se kapacita pecí a fritézy ve vlně (efektivita 0,7, skutečné sázky po plechách) a práce pekařů za celý den (efektivita 0,85, včetně přípravy těst na zítřek). Do zatížení se počítají všechny rezervace i odhad prodeje z pultu.
- **Uzavřený plán:** volné množství = naplánováno − rezervováno − ochrana pultu.
- Kontrola i zápis rezervace proběhnou v jedné transakci se zámkem, aby se při souběhu nepřeprodaly poslední kusy.

### 6.2 Odhad prodeje z pultu

- Prodej z pultu = vyrobeno − vydané rezervace − zbytky − odpisy.
- Odhad = průměr posledních 6 stejných dnů v týdnu (bez svátků). Pokud se výrobek vyprodal dřív, prodej se dopočítá podle času vyprodání (nejvýše +30 %).
- Při historii kratší než 4 týdny se použije výchozí denní plán majitele.
- Majitel může zadat ruční korekci, například „pouť +20 %“.

### 6.3 Plán výroby

1. Poptávka na výrobek a vlnu = rezervace + odhad prodeje z pultu + pojistka (výchozí 5 % u základního sortimentu).
2. Sázky pece = ⌈poptávka / kusů na sázku⌉. Volné místo v poslední sázce lze doplnit výrobky s nízkým rizikem neprodeje (nastavitelné), protože majitel chce stroje vytížit.
3. Těsto = Σ kusů × hmotnost těsta na kus, dávky hnětače = ⌈kg / kapacita dávky⌉. Hnětače se jen rozvrhují, kapacitu neomezují.
4. Rozvrh: sázky pecí za sebou od startu pece ve vlně, dávky hnětače od začátku práce na vlně, tvarování navazuje na hnětení. Když se plán nevejde do kapacity, systém nejdřív ubere pojistku a pak množství pro pult (rezervace nikdy) a zobrazí upozornění. Jde o heuristiku, ne o optimalizaci.
5. Výstup: časová osa po strojích a chronologický seznam úkolů pro pekaře, například „3:30 hnětač: rohlíkové těsto, 2 × 40 kg“.

V pilotu přesně plánujeme pece, hnětače a práci pekařů. Kynárnu a děličku jen kapacitně kontrolujeme, bez detailního rozvrhu.

### 6.4 Návrh objednávky pro závoz v den D

- Potřeba = spotřeba surovin podle plánu D (rozpad receptur přes polotovary) + těsta do retardéru připravovaná v den D pro D+1.
- Očekávaný stav ve 3:00 = aktuální stav − zbývající plánovaná spotřeba dnes + objednané, ale nepřijaté zboží.
- Objednat = max(0; potřeba + pojistná zásoba − očekávaný stav), zaokrouhleno nahoru na balení a minimální odběr.
- Výstupy: tisk / PDF, CSV a text e-mailu pro velkoobchod; tlačítko „odesláno“. Přímé napojení na velkoobchod až po pilotu.

### 6.5 Sklad

Stav = počáteční stav + příjmy − spotřeba − odpisy ± inventurní rozdíl. Spotřeba se odepíše automaticky z odškrtnutých výrobních dávek podle receptur. Šarže a expirace v pilotu nejsou.

### 6.6 Náklady a doporučená cena

- Materiál = receptura × aktuální nákupní ceny bez DPH, včetně polotovarů a obalu.
- Mzdová režie = pracnost [min/ks] × mzdová sazba. Mzdová sazba = měsíční mzdy vč. odvodů a kalkulační mzdy majitele / minuty práce ve výrobě.
- Provozní režie = čas pece [min/ks] × provozní sazba. Provozní sazba = (energie + leasing + nájem + ostatní) / využité minuty pecí za měsíc.
- Náklad na prodaný kus = (materiál + mzdová režie + provozní režie) / (1 − míra neprodeje výrobku).
- Doporučená MOC = náklad × (1 + cílová marže) × (1 + DPH), zaokrouhleno na cenové hladiny (např. na ,90 nebo celé koruny).
- Výstup: aktuální a doporučená cena, marže a dopad změny ceny suroviny (o kolik procentních bodů klesne marže vánočky po zdražení másla).

## 7. Role a hlavní obrazovky

| Role | Zařízení | Obrazovky |
|---|---|---|
| Majitel | PC, mobil | přehled dne a zítřka, katalog a receptury, kapacity a kalendář, plán výroby, objednávky a sklad, náklady a ceny, pravidla rezervací, uživatelé |
| Obsluha | PC u pokladny | rychlá rezervace po telefonu, přehled výdeje po slotech, vyhledání zákazníka, odložení na dnes, uzávěrka dne |
| Pekař | tablet ve výrobně | plán výroby jako časová osa a seznam úkolů, odškrtávání dávek, příjem závozu |
| Zákazník | mobil | katalog s dostupností a alergeny, rezervace, moje rezervace, storno |
| Provozovatel platformy | – | mimo pilot, jen připravený datový model |

**Nejdůležitější obrazovka – rychlá rezervace po telefonu:** telefonní číslo → našeptávač zákazníka (nebo založení jen jménem a telefonem) → mřížka výrobků s tlačítky +/− a dostupností pro zvolený den a slot → potvrzení. Ovladatelné klávesnicí, s upozorněním u zákazníka s nevyzvednutými rezervacemi.

**Tablet pro pekaře:** velké dotykové prvky, minimum psaní (ruce od mouky).

## 8. Architektura a technická rozhodnutí

### 8.1 Struktura repozitáře

```
apps/web             Next.js (App Router), Tailwind, vlastní malá sada komponent
apps/api             NestJS, moduly podle domén
packages/domain      čisté TypeScript výpočty bez I/O: dostupnost, dávky, rozvrh,
                     rozpad receptur, objednávka, odhad prodeje, kalkulace, provozní kalendář
packages/contracts   zod schémata a typy sdílené mezi web a api
packages/db          Drizzle schéma a migrace (sdílí api a seed)
tools/seed           generátor demo dat (simulace provozu)
```

Výpočty jsou oddělené od frameworku, protože jsou jádrem hodnoty. Dají se plně otestovat, seed je používá ke simulaci a pro jiný obor je lze použít znovu.

**Moduly API:** auth, tenancy, catalog, resources (kapacity a kalendář), customers, reservations, planning, inventory, procurement, costing, reporting, demo.

### 8.2 Zásadní rozhodnutí

- **Multi-tenancy:** sdílené schéma, `tenant_id` v každé tabulce s daty pekárny, vynucené v datové vrstvě a ověřené testy izolace. Postgres RLS jako možné zpřísnění po pilotu.
- **Peníze v haléřích** (celá čísla), množství v základních jednotkách (g, ml, ks), žádná desetinná čísla s plovoucí čárkou u peněz.
- **Čas:** ukládání v UTC, obchodní logika v časové zóně Europe/Prague (provozní den, sloty, uzávěrky). Testy pokrývají přechod na letní a zimní čas.
- **Souběh:** kontrola kapacity při rezervaci v transakci se zámkem.
- **Audit:** historie změn rezervací (kdo, kdy, kanál, co se změnilo).
- **Autentizace:** e-mail a heslo (scrypt vestavěný v Node, bez nativních závislostí), session v httpOnly cookie vydávaná API. Role OWNER, STAFF, BAKER, CUSTOMER. Omezení počtu požadavků na přihlášení a veřejné endpointy.
- **Lokalizace:** jen čeština, bez i18n frameworku. Formáty přes `Intl` (cs-CZ) včetně českého skloňování počtů (1 rohlík, 2 rohlíky, 5 rohlíků).
- **Veřejná stránka pekárny** přes slug v cestě (`/kosile`), subdomény až později.
- **Notifikace:** e-mailové potvrzení rezervace, změny a storna. Odesílání je oddělené adaptérem: v demu a při vývoji se e-maily ukládají do databáze a majitel je vidí v sekci „Odeslané e-maily“, takže je uvidí i hodnotitel. Pro skutečný provoz je připravený SMTP adaptér, v demu vypnutý. SMS mimo pilot.
- **Plánované úlohy** (uzavření plánu v 16:00, připomínka objednávky, nevyzvednuté rezervace, rozvinutí stálých objednávek, noční obnova dema) běží v procesu API. Každá úloha je idempotentní a po výpadku se dožene: stav se odvozuje z času, ne z toho, jestli úloha proběhla.

### 8.3 Testování

- `packages/domain`: jednotkové testy (Vitest) včetně invariantů, například „plán nepřekročí kapacitu“ nebo „objednávka pokryje potřebu“.
- `apps/api`: integrační testy proti PostgreSQL v Dockeru (izolace tenantů, souběžné rezervace).
- `apps/web`: několik scénářů v Playwright pro klíčové toky (telefonická rezervace, online rezervace, potvrzení objednávky).
- Simulace v seedu jako integrační test: po vygenerování proběhnou kontroly věrohodnosti (viz [10.9](#109-kontroly-věrohodnosti)).

### 8.4 Kontejnery, prostředí a nasazení

Docker Compose se službami postgres, api a web. Node 24 LTS, pnpm 10, NestJS 12, Next.js 16, TypeScript 6 (TypeScript 7 zatím nepodporuje testovací nástroj). Kombinace je ověřená na tomto počítači.

**Roští.cz** ([dokumentace](https://docs.rosti.cz/)) nabízí „Stack“, tedy kontejner, ve kterém běží vlastní `docker-compose`. Pro nás z toho plyne:

- **Běžný profil, ne uspávací.** Uspaný stack zastaví všechny kontejnery včetně plánovaných úloh a první požadavek čeká na start. Hodnotitel by narazil na pomalé načtení a neproběhla by noční obnova ani uzávěrky.
- **Veřejný je jen port 80**, HTTPS ukončuje Roští. Port 80 obsluhuje Next.js, který `/api` přeposílá na NestJS (ověřeno včetně cookies). Samostatná proxy není potřeba.
- **PostgreSQL jako kontejner ve stacku**, data v bind mountu pod `/srv/stack`. Roští dělá denní snapshoty se 14denní retencí. Pro demo to stačí, protože se data stejně každou noc obnovují.
- **Nasazení:** `rosticli stacks push` sestaví obrazy lokálně pro `linux/amd64`, přenese je přes SSH a spustí `docker-compose.rosti.yml`. Compose musí odkazovat na obrazy přes `image:`. Riziko: monorepo potřebuje build z kořene repozitáře, což CLI nemusí podporovat. Záloha: sestavit obrazy vlastním skriptem a použít `push --no-build`, případně registr.
- **Tajné hodnoty** jen v `/srv/stack/.env` na serveru, nikdy v repozitáři ani v paměti agenta.
- **Adresa:** výchozí `NAZEV-ID.rostiapp.cz` s funkčním HTTPS, vlastní doména není nutná.
- **Cena:** veřejný ceník se mi nenačetl (ceny se vykreslují až v prohlížeči). Nový účet má 30 dní zdarma, pak se platí po hodinách z předplaceného kreditu. Profil odhaduji na 2 GB RAM; sestavení obrazů běží lokálně, takže RAM stacku neomezuje build Next.js.

### 8.5 Realizace autopilotem

- Detailní plán bude kompaktní a v angličtině (podle `AGENTS.md`). Etapy budou mít ID a akceptační kritéria ověřitelná příkazem.
- Implementer čte na začátku každé session celý plán a jeho kontext je omezený. Plán proto musí být krátký a doménová pravidla půjdou do samostatné specifikace (`docs/spec/…`), na kterou etapy odkazují.
- Autopilot poběží bez zastavení, takže žádná etapa nemá povinnou akceptaci uživatelem. Nejasnost v plánu by běh zastavila (`PLAN_UNCLEAR`), proto musí být plán i specifikace jednoznačné.
- Kritéria, která vyžadují vizuální posouzení, autopilot označí jako NOT RUN. Proto Playwright testy, aby šlo UI ověřit strojově. Playwright navíc uloží snímky klíčových obrazovek, které poslouží jako podklad pro závěrečné code review a tvoji kontrolu UX.
- Autopilot nasazení jen připraví a ověří lokálně (produkční obrazy, `docker-compose.rosti.yml`, smoke test). Samotné nasazení na Roští potřebuje tvůj účet a API klíč, proto proběhne až po závěrečném code review, mimo autopilota.

## 9. Rozsah

| V pilotu (demo) | Až po pilotu | Mimo rozsah |
|---|---|---|
| vše v etapách E01–E35 | SMS, platby předem, rozvoz a fakturace pro firmy, import z Excelu v UI, štítky na tašky, správa platformy a předplatného, RLS, napojení na pokladnu a velkoobchod, šarže a sledovatelnost, nutriční hodnoty, více provozoven, další obory | pokladna a evidence tržeb, účetnictví, mzdy, predikce pomocí AI (zatím jen deterministické výpočty) |

Termín neomezuje rozsah, protože implementace poběží autopilotem. Pokud by některá etapa opakovaně selhávala, lze vypustit (v tomto pořadí): trendové grafy na přehledu → tisk → stálé objednávky. Jádro (rezervace, dostupnost, plán, objednávka, kalkulace, seed, příprava nasazení) zůstává vždy.

## 10. Seed a demo data

### 10.1 Princip

1. **Kmenová data** (suroviny, polotovary, receptury, výrobky, stroje, směny, zákazníci) z CSV ve formátu podkladů, které pekárna slíbila dodat.
2. **Simulace provozu za posledních 90 dní** přes doménové služby. Každý den vznikne poptávka → plán → objednávka → příjem → spotřeba → výdej → uzávěrka dne. Data jsou tak vzájemně konzistentní a aplikace vypadá jako tři měsíce v provozu.
3. **Budoucí rezervace** na 14 dní dopředu, s klesající hustotou podle vzdálenosti.
4. **Determinismus:** pevné semínko generátoru, vše relativně k dnešnímu datu. Generátor respektuje i aktuální čas, takže sloty, které už proběhly, jsou vydané.
5. **Noční reset** (např. ve 2:00), tlačítko „Obnovit demo“ pro majitele v demo režimu a banner „Demo – fiktivní data“.

### 10.2 Pekárna a provoz

Pekárna Košile, fiktivní adresa. Otevírací doba a směny podle [specifikace](01-specifikace-zakaznika.md), v sobotu majitel za pultem. Stroje podle specifikace s efektivitou 0,7. Tři vlny pečení, čtyři sloty, ve státní svátky zavřeno ([2.3](#23-pondělí-a-svátky)). Aplikace „běží“ 90 dní. Historie tak obsahuje i zavřené dny 28. 9., 28. 10. a 17. 11. a dny po nich s omezenou nabídkou.

### 10.3 Suroviny (orientační velkoobchodní ceny bez DPH)

Ceny jsou můj odhad cenové hladiny na konci roku 2026. V etapě seedu je ověřím krátkým průzkumem ceníků.

| Surovina | Balení | Cena |
|---|---|---|
| Mouka pšeničná hladká světlá T530 | pytel 25 kg | 11,50 Kč/kg |
| Mouka pšeničná chlebová T1050 | pytel 25 kg | 10,90 Kč/kg |
| Mouka pšeničná celozrnná | pytel 25 kg | 13,50 Kč/kg |
| Mouka žitná chlebová T960 | pytel 25 kg | 10,50 Kč/kg |
| Mouka žitná celozrnná | pytel 25 kg | 14,00 Kč/kg |
| Droždí čerstvé | 1 kg | 48 Kč/kg |
| Sůl jedlá | pytel 25 kg | 7 Kč/kg |
| Cukr krupice | pytel 25 kg | 21 Kč/kg |
| Cukr moučka | 10 kg | 26 Kč/kg |
| Zlepšující přípravek do pečiva | 10 kg | 95 Kč/kg |
| Olej řepkový | 10 l | 46 Kč/l |
| Pekařský tuk (margarín) | 10 kg | 62 Kč/kg |
| Máslo 82 % | 5 kg | 219 Kč/kg (před 3 týdny 189 Kč) |
| Mléko polotučné | 10 × 1 l | 21 Kč/l |
| Podmáslí | 10 × 1 l | 22 Kč/l |
| Vejce M | proklad 30 ks | 4,20 Kč/ks |
| Tvaroh pekařský | 5 kg | 105 Kč/kg |
| Mák modrý mletý | 5 kg | 125 Kč/kg |
| Povidla švestková | 5 kg | 72 Kč/kg |
| Džem meruňkový pekařský | 5 kg | 68 Kč/kg |
| Sýr eidam strouhaný | 2 kg | 155 Kč/kg |
| Kmín celý | 1 kg | 140 Kč/kg |
| Sezam loupaný | 1 kg | 85 Kč/kg |
| Slunečnicová semínka | 1 kg | 48 Kč/kg |
| Lněné semínko | 1 kg | 45 Kč/kg |
| Dýňová semínka | 1 kg | 190 Kč/kg |
| Rozinky | 1 kg | 95 Kč/kg |
| Mandle plátky | 1 kg | 290 Kč/kg |
| Skořice mletá | 1 kg | 220 Kč/kg |
| Kakao | 1 kg | 290 Kč/kg |
| Vanilkový cukr | 1 kg | 80 Kč/kg |
| Fritovací tuk | 10 kg | 55 Kč/kg |
| Čokoláda na pečení 50 % | 2,5 kg | 240 Kč/kg |
| Papírový sáček | 1 000 ks | 0,45 Kč/ks |
| Voda | – | 0,10 Kč/l, neobjednává se |

### 10.4 Polotovary

Rohlíkové těsto, chlebové těsto konzumní (pšenično-žitné), žitný kvas (vlastní, ze žitné mouky a vody), kváskové těsto Košile (retardér, den předem), croissantové laminované těsto (laminovačka a retardér, den předem), celozrnné těsto se semínky, jemné kynuté těsto, koblihové těsto, vánočkové těsto, tvarohová náplň, maková náplň, drobenka.

Receptury vycházejí z pekařských procent. Například rohlíkové těsto na 10 kg mouky: voda 5,6 l, droždí 0,35 kg, sůl 0,18 kg, cukr 0,15 kg, olej 0,4 kg, zlepšující přípravek 0,1 kg → zhruba 16,8 kg těsta → zhruba 350 rohlíků.

### 10.5 Výrobky (MOC včetně 12 % DPH)

| Výrobek | Hmotnost | MOC | Pec | Vlny |
|---|---|---|---|---|
| Chléb konzumní kmínový | 1 000 g | 62 Kč | etážová | ranní, dopolední, polední |
| Chléb konzumní – půlka | 500 g | 36 Kč | etážová | ranní, polední |
| Chléb žitný kváskový | 800 g | 79 Kč | etážová | ranní |
| Kváskový chléb Košile (den předem) | 750 g | 98 Kč | etážová | ranní |
| Chléb podmáslový | 900 g | 69 Kč | etážová | dopolední |
| Chléb celozrnný se semínky | 600 g | 79 Kč | etážová | dopolední |
| Bageta světlá | 250 g | 32 Kč | etážová | ranní, dopolední, polední |
| Bageta tmavá se semínky | 250 g | 38 Kč | etážová | dopolední |
| Rohlík tukový | 43 g | 5,90 Kč | rotační | ranní, polední |
| Rohlík sezamový | 45 g | 7,50 Kč | rotační | ranní |
| Rohlík celozrnný | 50 g | 8,90 Kč | rotační | ranní |
| Houska | 55 g | 6,90 Kč | rotační | ranní, polední |
| Kaiserka | 60 g | 7,90 Kč | rotační | ranní |
| Dalamánek | 70 g | 9,90 Kč | rotační | ranní |
| Sýrový rohlík | 75 g | 17 Kč | rotační | dopolední |
| Bulka hamburgerová (hlavně firmy) | 80 g | 14 Kč | rotační | ranní |
| Loupák | 70 g | 14 Kč | rotační | ranní |
| Koláč tvarohový | 80 g | 24 Kč | rotační | dopolední |
| Koláč makový | 80 g | 24 Kč | rotační | dopolední |
| Koláč povidlový | 80 g | 24 Kč | rotační | dopolední |
| Buchta tvarohová | 100 g | 26 Kč | rotační | dopolední |
| Pletýnka s mákem | 80 g | 19 Kč | rotační | dopolední |
| Šnek skořicový | 90 g | 32 Kč | rotační | dopolední |
| Bábovka mramorová | 600 g | 149 Kč | rotační | polední |
| Croissant máslový (den předem) | 70 g | 39 Kč | rotační | ranní |
| Kobliha meruňková | 75 g | 24 Kč | fritéza | ranní |
| Vánočka (sezónní 15. 11.–23. 12.) | 500 g | 159 Kč | rotační | polední |
| Mazanec (sezónní, Velikonoce) | 400 g | 129 Kč | rotační | polední |

Počty kusů na sázku určuji u každého výrobku zvlášť. U housek se odchyluji od specifikace (viz [kap. 13](#13-rozhodnutí-a-otevřené-otázky), otázka A).

### 10.6 Měsíční režie

| Položka | Kč / měsíc |
|---|---|
| Mzdy: 2 pekaři (42 000 Kč hrubého) a prodavačka (34 000 Kč) vč. odvodů 33,8 % | 158 000 |
| Kalkulační mzda majitele | 60 000 |
| Energie | 75 000 |
| Leasing strojů | 85 000 |
| Nájem | 45 000 |
| Voda, odpady, pojištění, účetní, údržba, software | 30 000 |
| **Celkem** | **453 000** |

S těmito režiemi vychází podle prototypu výpočtu čistá marže pekárny kolem 16 % a suroviny tvoří zhruba 17 % tržeb bez DPH (pečivo má nízký podíl materiálu, převažuje práce a provoz pecí). Rohlík a konzumní chléb jsou při plné kalkulaci těsně ztrátové, vydělávají sladké pečivo a speciality. Pro cenotvorbu je to zajímavé zjištění.

Historie obsahuje tři měsíční uzávěrky, aby šel ukázat vývoj.

### 10.7 Zákazníci, uživatelé a objemy

- **Uživatelé:** majitel, prodavačka, 2 pekaři, 3 demo zákazníci s historií. Každá role má vlastní demo účet.
- **Firemní odběratelé:** zhruba 8 fiktivních (kavárna, bistro, jídelna mateřské školy, penzion, večerka, firemní kantýna) se stálou objednávkou Po–Pá, typicky na slot 7–9. Osobní výdej.
- **Domácnosti:** zhruba 240 zákazníků s českými jmény a správně přechýlenými příjmeními. Zhruba třetina má online účet, ostatní jsou založení obsluhou jen se jménem a telefonem. E-maily na doméně `example.com`, telefony smyšlené; odesílání zpráv je v demu vypnuté.
- **Denní výroba (Po–Čt):** zhruba 1 500 kusů celkem, z toho asi 900 kusů běžného pečiva, 130 chlebů, 70 baget a 260 kusů sladkého pečiva. V pátek o 15 % více. V sobotu bez firemních odběratelů a s jedním pekařem méně odpoledne.
- **Rezervace:** 40–60 rezervací domácností denně (2–3 položky), k tomu stálé objednávky firem. Celkem zhruba 50 % výroby.
- **Stavy v historii:** zhruba 93 % vydáno, 4 % zrušeno, 3 % nevyzvednuto.
- **Kanály:** podíl online rezervací roste od spuštění z 10 % na zhruba 40 %.

### 10.8 Příběhy v datech (pro prohlídku dema)

1. Máslo před třemi týdny zdražilo z 189 na 219 Kč/kg. Kalkulace ukazuje dopad na máslové výrobky (croissant, vánočka, bábovka) a simulace umí ukázat i další zdražení. Několik výrobků je pod cílovou marží a systém doporučuje novou cenu.
2. Ranní vlna chleba na zítřek je téměř vyprodaná. Zákazník online vidí „poslední kusy“ a u slotu 7–9 nabídku slotu 11–13.
3. Návrh objednávky na zítřek čeká na potvrzení s odpočtem do 18:00. Mák je pod pojistnou zásobou.
4. Zákazník se dvěma nevyzvednutími: obsluha vidí varování při telefonické rezervaci.
5. V historii jsou dny, kdy se základní pečivo vyprodalo dřív. Odhad prodeje z pultu je díky zaznamenanému času vyprodání příště vyšší.
6. Vánoce, pokud demo poběží v sezóně: 24.–26. 12. je zavřeno, takže předobjednávky vánoček se soustředí na 22. a 23. 12. Objednávku na 28. 12. potvrzuje majitel online 27. 12.
7. Sobota s nižší kapacitou pekařů, a proto menším rezervovatelným množstvím.

### 10.9 Kontroly věrohodnosti

Seed skončí chybou, pokud neplatí:

- sklad nikdy neklesne pod nulu;
- žádná rezervace nepřekročí kapacitu a žádný plán nepřekročí kapacitu strojů a pekařů;
- podíl rezervací na výrobě je 35–60 %;
- materiál tvoří 10–30 % tržeb bez DPH, čistá marže pekárny 0–30 %, neprodané zboží 2–12 %;
- alespoň dva výrobky jsou pod cílovou marží (příběh 1);
- opakované spuštění pro stejné datum dá stejná data.

## 11. Etapy

Detailní rozpad je v [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md): 35 etap, každá s předpoklady, soubory, postupem a akceptačními kritérii ověřitelnými příkazem. Původních 15 etap jsem rozdělil, aby každá byla zvládnutelná pro méně zkušeného implementačního agenta.

| Etapy | Obsah |
|---|---|
| E01–E05 | Repozitář, kostra API a webu, databázové schéma |
| E06–E10 | Doménová logika bez I/O: kalendář a svátky, receptury, kapacity, plánovač, dostupnost a pravidla, objednávky, kalkulace |
| E11–E16 | Přihlášení a role, katalog, provoz a kalendář, import kmenových dat, zákazníci a e-maily |
| E17–E24 | Uzávěrky a plány, rezervace, stálé objednávky, sklad a nákup, plán výroby a uzávěrka dne, kalkulace a přehled, plánované úlohy |
| E25–E32 | Webové rozhraní: obsluha, zákaznický portál, výroba, sklad a objednávky, katalog, provoz, přehled majitele a ceny |
| E33 | Simulace 90 dní provozu, kontroly věrohodnosti, režim dema |
| E34–E35 | Příprava nasazení na Roští a lokální test produkční sestavy, dokumentace a snímky obrazovek |

Kmenová data pro seed jsou připravená v [apps/api/seed-data/](../apps/api/seed-data/). Objemy, kapacity a ekonomiku jsem ověřil prototypem výpočtu, takže simulace nemusí nic „ladit naslepo“.

**Po doběhnutí autopilota (mimo autopilota):**
1. Code review pomocí AI agentů a oprava nálezů.
2. Nasazení na Roští: vytvoříš účet a API klíč (`rosticli login`), zbytek provedeme spolu. Klíč zůstane jen u tebe.
3. Smoke test na veřejné adrese a kontrola UX nad snímky obrazovek.

## 12. Rizika

| Riziko | Opatření |
|---|---|
| Rozsah přeroste časové možnosti výběrového řízení | jasná hranice MVP a pořadí vypouštění ([kap. 9](#9-rozsah)) |
| Plánovač výroby je algoritmicky náročný | omezený model (pece, hnětače, pekaři), heuristika, ruční úpravy, srozumitelná upozornění |
| Seed je nekonzistentní nebo nevěrohodný | simulace přes doménové služby a automatické kontroly věrohodnosti |
| Levnější model v autopilotu udělá chybu v jádru | malé etapy, přesná akceptační kritéria, silné testy doménové knihovny, kontrola UX tebou |
| Hodnotitelé rozbijí demo data | noční reset a tlačítko „Obnovit demo“ |
| Chyby kolem časových zón a letního času | ukládání v UTC, explicitní provozní den, testy přechodů času |
| Orientační ceny surovin neodpovídají trhu | ověření v etapě seedu, v demu označené jako fiktivní |
| Autopilot se zastaví na nejasnosti v plánu | jednoznačná specifikace, pravidla s konkrétními čísly, žádné „podle uvážení“ |
| `rosticli` nesestaví obrazy z monorepa | vlastní skript pro sestavení obrazů a přenos přes `docker save`, ověřené v E34 lokálním testem produkční sestavy |
| Uspávací profil na Roští by zastavil plánované úlohy | běžný profil; úlohy idempotentní, s doháněním po výpadku |

## 13. Rozhodnutí a otevřené otázky

### 13.1 Rozhodnutí (29. 11. 2026)

| # | Otázka | Rozhodnutí |
|---|---|---|
| 1 | Hosting dema | Roští.cz, Stack s docker-compose ([8.4](#84-kontejnery-prostředí-a-nasazení)) |
| 2 | Termín a způsob realizace | autopilot bez zastavení, na konci code review AI agenty, pak nasazení |
| 3 | Firemní odběratelé a stálé objednávky | ano |
| 4 | Fritéza a laminovačka | doplněny do [specifikace](01-specifikace-zakaznika.md), koblihy i croissanty v katalogu |
| 5 | Retardér a těsto den předem | ano, u kváskového chleba Košile a croissantu |
| 6 | Objednávka na pondělí | velkoobchod ji přijímá v neděli do 18:00, majitel potvrzuje online |
| 7 | Státní svátky | zavřeno, svátky podle zákona 245/2000 Sb. ([2.3](#23-pondělí-a-svátky)) |
| 8 | Přihlášení zákazníka | e-mail a heslo; párování podle telefonu s potvrzením obsluhou; bez SMS |
| 9 | Notifikace | e-mailové potvrzení, v demu zachycené v aplikaci; bez SMS |
| 10 | Platba | při výdeji, bez zálohy; blokace online rezervací po 3 nevyzvednutích |
| 11 | Rozvoz | ne, jen osobní výdej |
| 12 | Jazyk detailního plánu | angličtina; tento plán česky |
| 13 | Název platformy | zatím bez názvu, v UI jen název pekárny; pilot jen pro Pekárnu Košile |
| 14 | Druhá demo pekárna | ne v UI, izolaci prokážou testy |
| 15 | Rozpočítání režie | dvě sazby: mzdy podle pracnosti, provozní náklady podle času pece |
| 16 | DPH | plátce DPH, pečivo 12 % |
| 17 | Úpravy obchodního případu | volná ruka; doplněno do [01](01-specifikace-zakaznika.md), [02](02-analyza.md) a [04](04-vstupy-pro-realizaci.md) |

### 13.2 Doplňující rozhodnutí

| # | Otázka | Rozhodnutí |
|---|---|---|
| A | Kapacita rotační pece pro housky ve specifikaci (90–110 ks na vozík) | Opraveno na 400–450 housek. |
| B | Cena profilu na Roští | Účet existuje, běžný profil zhruba 250 Kč měsíčně, schváleno. |

## 14. Další kroky

1. Projdeš [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) (hlavně části B a C).
2. První commit podkladů (`projekt/`, `IMPLEMENTATION_PLAN.md`, `apps/api/seed-data/`, `.gitignore`), aby měl autopilot výchozí stav.
3. Spuštění autopilota od E01.
4. Po doběhnutí: code review AI agenty, nasazení na Roští, smoke test a kontrola UX nad snímky obrazovek.
