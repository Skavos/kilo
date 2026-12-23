# CLAUDE.md – Kilo

Persönliche PWA fürs Krafttraining für **einen** Nutzer, komplett offline, Daten auf dem Handy, dazu eine Sicherung in der eigenen Nextcloud über Klarheit (nur in eine Richtung, `src/services/cloudSync.ts`). Was die App kann und warum, steht in `README.md` und `docs/` (Gestaltung: `docs/DESIGN.md`).

## Vor jeder Änderung: lohnt sie sich?
Gilt für jede Änderung an der App, auch wenn der Nutzer sie selbst vorschlägt, und für eigene Vorschläge. „Never change a running system“: Was läuft, bleibt, wenn der Nutzen nicht klar größer ist. Vor dem Bauen prüfen:
1. **Zweck:** Hilft sie dem, wofür die App da ist, oder schadet sie ihm?
2. **Risiko:** Was könnte dabei kaputtgehen (Daten, Bedienung, Offline, Updates)?
3. **Aufwand:** Lohnt sie sich, obwohl die App dadurch komplexer wird? Geht es einfacher oder ganz ohne?

Spricht etwas dagegen: erst kurz und ehrlich sagen und eine Empfehlung geben, dann den Nutzer entscheiden lassen. Spricht nichts dagegen: einfach machen, ohne Rückfrage.
