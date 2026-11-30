# Schůzka s majitelem pekárny - zpětná vazba k pilotnímu projektu

**Majitel pekárny je s pilotem spokojený**.  
Velmi ocenil zejména pracovní postupy pro pekaře a doporučení objednávek od velkoobchodu.  
Diskutovali jsme i o dalších možnostech jak aplikaci rozšířit.  
Přál by si jednodušší zadávání telefonických rezervací a potvrzení výdeje rezervace.  

### STS hlasový asistent pro rezervace
- v této chvíli řeší proveditelnost CTO
- zdá se, že základní problém je v rychlost odezvy, STS je sice real time, ale agentovi chvíli trvá než provede RAG
- týká se to jak dostupnosti produktů, tak nalezení zákazníka
- v každém případě chceme nějak motivovat k on-line rezervacím (slevový program? - bude řešit marketing), které přinášejí největší časovou úsporu pro klienta

### Propojení pokladny s aplikací
- ideální by bylo při placení objednávky odeslat do aplikace výdej rezervace
- prověříme, zdali by bylo možné stávající pokladní systém připojit přes API
