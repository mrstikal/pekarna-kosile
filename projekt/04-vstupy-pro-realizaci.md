# Technologie ve zkratce

## Full Typescript stack

* Frontend - Next
* Backend - NestJS + Drizzle + PostgreSQL

Tailwind

**Kontejnerizace celé aplikace, zatím jen Docker pro pilotní nasazení.**

## Lokalizace

V pilotním projektu zatím jen čeština, neuvažuje se zatím o vstupu na jiné trhy než český.

## Nasazení pilotu

Hosting [Roští.cz](https://docs.rosti.cz/) jako Stack s vlastním `docker-compose`. Běžný profil, ne uspávací, protože v aplikaci běží plánované úlohy (uzávěrky, připomínky, noční obnova dema).

## Způsob realizace

Implementace poběží autonomně pomocí autopilota bez průběžných zastavení. Po dokončení proběhne code review pomocí AI agentů a teprve potom nasazení.
