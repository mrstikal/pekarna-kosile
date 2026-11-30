# Demo scénář – Pekárna Košile

## Demo účty

Všichni demo uživatelé mají heslo `Kosile2026!`. Všechny jména a další údaje jsou fiktivní.

| E-mail | Role |
|---|---|
| `majitel@kosile.example` | OWNER (Karel Košťál) |
| `prodavacka@kosile.example` | STAFF (Jana Malá) |
| `pekar@kosile.example` | BAKER (Petr Vlček) |
| `pekar2@kosile.example` | BAKER (Tomáš Holub) |
| `zakaznik@kosile.example` | CUSTOMER (Eva Svobodová) |
| `zakaznik2@kosile.example` | CUSTOMER (Martin Dvořák) |
| `firma@kosile.example` | CUSTOMER (Kavárna Na Rohu, B2B) |

# Dvanáct kroků, které ukazují, jak aplikace řeší problémy z analýzy zákazníka.

## 1. Telefonická rezervace

- **Kdo:** prodavačka (`prodavacka@kosile.example`), případně majitel.
- **Co ukázat:** *Nová rezervace* → vyhledat zákazníka telefonem nebo jménem (např. „Svobodová“), vybrat den a výdejní okno, přidat výrobky a uložit. Ukázat, že systém sám odmítne množství nad kapacitu nebo nad pravidla.
- **Proč:** ruční zápisy do tištěných archů se ztrácely a nešlo snadno zkontrolovat, zda rezervace odpovídá výrobě a kapacitě ([02-analyza.md](../projekt/02-analyza.md), body 2 a 3.1).

## 2. Online rezervace a pravidla

- **Kdo:** zákazník (`zakaznik@kosile.example`).
- **Co ukázat:** veřejný katalog `/kosile` → vybrat den a okno, přidat do košíku, otevřít *Pravidla* a odeslat rezervaci. Ukázat limity množství, sezónnost a upozornění „připravujeme den předem“.
- **Proč:** rezervace byly jen telefonické; zákazník neměl přehled o dostupnosti a pravidlech ([02-analyza.md](../projekt/02-analyza.md), bod 2 a 3.4).

## 3. Výdej

- **Kdo:** prodavačka.
- **Co ukázat:** *Výdej* → záložky podle výdejních oken, vyhledání rezervace, označení „Vydáno“ a tisk výdejního archu.
- **Proč:** ruční evidence neumožňovala rychlý přehled, co je vydané a co zbývá ([02-analyza.md](../projekt/02-analyza.md), bod 2).

## 4. Plán výroby a úkoly pro pekaře

- **Kdo:** pekař (`pekar@kosile.example`).
- **Co ukázat:** *Výroba* → Úkoly (odškrtnutí úkolu), Časová osa (pece, hnětače, tvarování) a Položky (rezervace, pult, pojistka). Na tabletu 1024 × 768.
- **Proč:** plánování bylo intuitivní a pekaři neměli jednotný seznam úkolů ([02-analyza.md](../projekt/02-analyza.md), bod 3.1 a 3.4).

## 5. Uzávěrka plánu a objednávka

- **Kdo:** majitel (`majitel@kosile.example`).
- **Co ukázat:** *Výroba* → vybrat den → *Uzavřít plán a připravit objednávku* → odkaz *Zobrazit objednávku*. Ukázat návrh objednávky a možnost upravit počet balení.
- **Proč:** nákup surovin se dělal odhadem a občas něco chybělo ([02-analyza.md](../projekt/02-analyza.md), body 3.2 a 3.3).

## 6. Příjem závozu

- **Kdo:** pekař.
- **Co ukázat:** *Objednávky* → detail objednávky → *Příjem závozu* s předvyplněnými množstvími → *Potvrdit příjem*; poté *Sklad → Pohyby*.
- **Proč:** zavážka probíhá každý den v 3:00 a sklad je malý; je potřeba přesně evidovat, co dorazilo ([02-analyza.md](../projekt/02-analyza.md), část Subdodavatelský řetězec).

## 7. Sklad pod pojistnou zásobou

- **Kdo:** pekař nebo majitel.
- **Co ukázat:** *Sklad* → upozornění „Pod pojistnou zásobou“, inventuru (napočítaný stav) a odpis s důvodem.
- **Proč:** chybějící surovina blokovala výrobu; majitel chtěl vidět, co je potřeba dokoupit ([02-analyza.md](../projekt/02-analyza.md), bod 3.3).

## 8. Kalkulace a doporučené ceny (zdražení másla)

- **Kdo:** majitel.
- **Co ukázat:** *Náklady a ceny* → Kalkulace (marže, „Pod cílem“, doporučená cena) → Simulace: vybrat „Máslo 82 %“, zadat novou cenu balení a spočítat dopad na výrobky.
- **Proč:** cenotvorba se dělala nárazově z měsíčních odhadů a byla časově náročná ([02-analyza.md](../projekt/02-analyza.md), bod 3.5).

## 9. Stálé objednávky a konflikt v pondělí

- **Kdo:** prodavačka.
- **Co ukázat:** *Stálé objednávky* → nová stálá objednávka (kavárna, okno, dny, výrobky) → panel neřešených konfliktů: v pondělí nelze připravit těsto den předem, protože je v neděli zavřeno → *Vyřešeno*.
- **Proč:** firemní odběratelé mají stálé objednávky a konflikty s výrobou se řešily ručně ([02-analyza.md](../projekt/02-analyza.md), část Upřesnění po prvním návrhu).

## 10. Uzávěrka dne a odhad prodeje

- **Kdo:** prodavačka.
- **Co ukázat:** *Uzávěrka dne* → zadat zbytky a čas vyprodání u základních výrobků → uložit. Ukázat, že z těchto dat systém odhaduje prodej z pultu na další dny.
- **Proč:** prodej z pultu se odhadoval intuitivně a základní sortiment docházel ([02-analyza.md](../projekt/02-analyza.md), body 3.1 a 3.4).

## 11. Přehled majitele

- **Kdo:** majitel.
- **Co ukázat:** *Přehled* → dnešní rezervace podle oken, zítřejší plán a vytížení, objednávka surovin, sklad pod pojistnou zásobou, ceny pod cílem, upozornění a graf rezervací podle kanálu.
- **Proč:** majitel potřeboval jeden přehled místo listů, Excelu a měsíčních uzávěrek ([02-analyza.md](../projekt/02-analyza.md), body 2 a 3).

## 12. Obnovení dema

- **Kdo:** majitel (v demo režimu).
- **Co ukázat:** demo lišta → *Obnovit demo* → potvrzení, že všechna data se přegenerují a všichni budou odhlášeni; po dokončení přesměrování na přihlášení.
- **Proč:** ukázka musí být kdykoli znovu spustitelná se stejnými výchozími daty; noční obnova udržuje demo aktuální.
