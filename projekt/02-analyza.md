Zákazník během jednání uvedl následující fakta a požadavky:

## Subdodavatelský řetězec

Zákazník používá jednoho velkoobchodní dodavatele surovin. 
Zavážka probíhá JIT každý den v 3:00, protože skladové prostory provozovny jsou velmi malé.
Zpravidla se dlouhodoběji skladují tuky a náplně, mouka jen v minimálním množství.
Objednávku u velkoobchodu je třeba provést den předem do 18:00.

## 1. Vytížení strojového vybavení

Veškeré strojové vybavení je na leasing, tudíž se snaží, aby byla kapacita využita maximálně.
Reálná kapacita je cca 70 % teoretické - viz [01-specifikace-zakaznika.md](01-specifikace-zakaznika.md), oddíl Technické vybavení.  
Zbytek jsou prostoje - předehřev, čištění, přestávky, přechod mezi produkty apod.

## 2. Rezervace 

Aktuálně zákazník prodá cca 50 % produkce na rezervace.  
Rezervace nyní probíhají jen telefonicky.  
Rezervace se zapisují ručně do vytištěných archů.
Zápis provádí buď prodavačka, nebo majitel.
Zákazník se snaží archivovat listy z již proběhlých dnů, ale občas se něco ztratí.
Pokoušeli se použít počítač, který je u pokladny a zapisovat vše do excelovských tabulek, ale to se ukázalo jako nepraktické, zejména z hlediska přehlednosti.

## 3. Úzká místa

1. V současnosti se rezervace zapisují vyloženě intutivně a občas se stává, že dojde k nesouladu mezi kapacitou, výrobou a dostupností rezervovaného produktu.
2. Problémy také nastavají při plánování nákupu surovin.
3. Plánování je také jen intuitivní, majitel vychází ze zkušeností, odhaduje, co by měl mít na skladě, ale stává se, že nějaká surovina chybí.
4. Také se stává, že některý druh pečiva není v odpoledních hodinách dostupný, protože došlo k nerovnoměrnému rozložení výroby nebo chybí suroviny. 
   To je problém v případech, kdy dojde základní sortiment, tj. rohlíky, housky nebo chléb.
5. Zákazník také udává problémy s cenotvorbou, snaží se nárazově dopočítávat náklady a podle nich korigovat ceny produktů, ale celkový obraz bere jen z měsíčních uzávěrek odhadem z nákladů vs. příjmů. Je to pro něj také časově velmi náročné.

## Možnost dodání podkladů

Zákazník přislíbil, že dodá:
- přehled sortimentu v excelovském souboru ve formátu produkt / suroviny / aktuální MOC
- minimálně rezervační archy za poslední měsíc přepsané do excelovského souboru
- odhadovné měsíční náklady - mzdy, energie, leasing, pronájem prostor

## Upřesnění po prvním návrhu řešení

Při dalším jednání zákazník doplnil:

- Část rezervací tvoří firemní odběratelé (kavárna, jídelna mateřské školy, penzion apod.) se stálými objednávkami. Zboží si vyzvedávají osobně, rozvoz pekárna neprovádí.
- Velkoobchod přijímá objednávky každý den do 18:00, i o víkendu a ve svátek. Objednávku na pondělí potvrzuje majitel v neděli online.
- Ve státní svátky je pekárna zavřená.
- Pekárna je plátce DPH, pečivo spadá do snížené sazby 12 %.
- Platba probíhá až při výdeji, zálohy ani platby předem zákazník nechce. Opakované nevyzvednutí rezervací chce řešit omezením online rezervací.
- Vybavení zahrnuje i laminovačku a fritézu, viz [01-specifikace-zakaznika.md](01-specifikace-zakaznika.md).

## Předběžné závěry

Po poradě týmu vznikl první návrh SW řešení - online aplikace.    
Základní funkcionality:

### Online rezervace
- koncoví zákazníci nebo pracovníci provozovny na základě telefonátu koncového zákazníka
- možnost registrace zákazníka - zákazník se buď zaregistruje sám, nebo pracovník provozovny provede základní registraci jen se jménem a telefonem  
Rezervace musí mít jasná pravidla tak, aby byly jasné dostupné časové sloty.

### Administrační rozhraní
- jednoduchá evidence skladu
- správa produktů
- základní automatický plánovač dne - které produkty a kdy péct
- plánovač nákupů z velkoobchodu - povinný základ pro rezervace, odhad zbytkové kapacity a surovin pro zbytkovou kapacitu, je nutné pracovat i s aktuálním stavem skladu
- jednoduchá základní predikce/doporučení cen produktů na základě nákladů - spočteno z cen surovin a ostatních nákladů - doplňuje si zákazník

Vše bude zatím založené na deterministických výpočtech.

**Během diskuze samozřejmě vznikla debata o našich nákladech a cenové dostupnosti takového produktu pro zákazníka.**  
Všechny podklady byly předány vedení firmy k finálnímu rozhodnutí o realizaci.



