# Kilo

Krafttraining planen und festhalten, ohne Konto, ohne Server, komplett offline. Kilo ist eine PWA für das Handy und liegt auf
[skavos.github.io/kilo](https://skavos.github.io/kilo/).

## Was Kilo kann

- **Heute:** die Woche als Hantelstange, das nächste Training als Scheibe, ein Knopf zum Starten. Verschieben, nachtragen, kürzer oder leichter trainieren.
- **Training:** Gewichte sind ausgefüllt und steigen nach Plan. Ein großer Knopf hakt den Satz ab und startet die Pause. Reserve eintragen ist freiwillig. Bei jeder Übung steht, woher das Gewicht kommt und was beim nächsten Mal dran ist. Übungen lassen sich tauschen, vorziehen, später machen und in einer Liste umordnen, das Studio lässt sich wechseln.
- **Fortschritt:** Zeitverlauf und Kraftlinien je Übung, Sätze pro Muskel, alle Wochen im Rückblick.
- **Plan:** beim ersten Öffnen Tage antippen, dann vorschlagen lassen oder selbst eintragen. Mehrere Pläne, Assistent für zwei bis sechs Tage und 45 bis 75 Minuten, eigene Übungen.
- **Einstellungen:** Wochenziel, zweite Sportart, Pausen und Töne, Studios, Sicherung, Übernahme aus FitNotes.

**Sicherung:** In den Einstellungen lässt sich eine Sicherungsdatei speichern. Beim Laden ersetzt sie die lokalen Daten. Auch ein eigener Plan ohne abgeschlossenes Training kann dabei ohne Rückfrage überschrieben werden. Vor dem Laden den aktuellen Stand sichern. CSV exportiert nur die Sätze. Ist Klarheit im selben Browser mit der eigenen Nextcloud verbunden, sichert sich Kilo dort von selbst (Symbol oben auf „Heute“),
nur in eine Richtung. Kilo spricht selbst mit keinem Server, das macht Klarheits Seite `sichern.html`.

## Auf dem Handy

Die Adresse öffnen, dann in Chrome **App installieren** (Android) oder in Safari **Zum Home-Bildschirm** (iOS).

## Entwickeln

```bash
npm install
npm run dev      # Entwicklung
npm test         # Rechen-Tests
npm run test:ui  # bedient die fertige App in Chromium und Firefox
npm run build    # Typprüfung und fertige App in dist/
```

Ein Push auf `main` veröffentlicht über `.github/workflows/deploy.yml` auf GitHub Pages, wenn alle Tests grün sind.

```text
src/
├── engine/      reine Logik ohne Oberfläche, mit Tests: Steigerung, Woche, Kraftverlauf, Plan-Assistent
├── db/          Dexie-Schema, mitgelieferte Übungen, laufendes Training
├── services/    Ton, Vibration, Bildschirm an, Mitteilung, Nextcloud-Sicherung
├── design/      Scheibe, Stange, Tagesfarben
├── features/    Seiten: start, today, workout, plans, progress, settings
├── components/  gemeinsame Bausteine
├── hooks/       Daten, Pausenuhr, Zurück-Geste
└── types/       alle Datentypen
tests/ui/        Tests, die die fertige App bedienen
```

## Dokumentation

| Datei | Inhalt |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | Regeln und Wünsche, verbindlich für jede Änderung. `CLAUDE.md` bindet sie nur ein. |
| [docs/DESIGN.md](docs/DESIGN.md) | Gestaltung „Hantelscheibe“ und was wo steht |
| [docs/TECHNIK.md](docs/TECHNIK.md) | Datenmodell, Steigerung, alle Schwellen |
| [docs/ENTSCHEIDUNGEN.md](docs/ENTSCHEIDUNGEN.md) | was entschieden, entfernt und verworfen wurde, Studien |
| [docs/PLAN.md](docs/PLAN.md) | Prioritäten, offene Punkte und Weg zur Veröffentlichung |
| [docs/UMSETZUNG.md](docs/UMSETZUNG.md) | Ablauf im Studio, Beispiele und konkrete Prüfungen je Priorität |
