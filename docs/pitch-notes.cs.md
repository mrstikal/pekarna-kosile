# Podklady pro text aplikace

**Podklady – finální text napište vlastními slovy.**

- **Problém, který zákazník řeší:** rezervace na papíře, intuitivní plánování výroby, odhad nákupu surovin a cenotvorba z měsíčních součtů. Výsledkem jsou občasné nesoulady mezi kapacitou, výrobou a rezervacemi, chybějící suroviny a základní sortiment vyprodaný odpoledne.
- **Řešení v jedné větě:** webová aplikace spojuje rezervace, plán výroby, objednávky surovin, sklad, uzávěrky a kalkulace do jednoho systému, který respektuje kapacitu pecí i práci pekařů.
- **Pro zákazníka:** online rezervace s okamžitou dostupností, výdejními okny, sezónností a alergeny; rezervaci lze zrušit; firmy mohou mít stálé objednávky.
- **Pro prodavačku:** rychlá telefonická rezervace, výdej podle oken, uzávěrka dne, stálé objednávky a e-maily.
- **Pro pekaře:** přehledný denní plán s úkoly, časovou osou pecí a hnětačů, možností odškrtnout hotové a evidencí skladu.
- **Pro majitele:** uzávěrka plánu a automatický návrh objednávky, sklad pod pojistnou zásobou, kalkulace nákladů a doporučených cen, simulace dopadu zdražení suroviny, přehled rezervací podle kanálu.
- **Technicky:** sdílená doménová logika (kapacita, receptury, pravidla rezervací) běží na serveru i v testech; data jsou v PostgreSQL; aplikace je připravená jako multi-tenant pilot a má demo režim s fiktivními daty.
- **Co je záměrně mimo rozsah pilotu:** platby, SMS, rozvoz, dávky a expirace, věrnostní program, integrace s dodavatelem.
- **Přínos pro zákazníka:** méně ruční práce, méně chybějících surovin, rychlejší rozhodování o cenách a jeden přehled místo papírů a Excelu.
- **Možný další krok:** pilotní provoz v Pekárně Košile, doladění čísel podle skutečných uzávěrek a teprve potom rozšíření na další pekárny.
