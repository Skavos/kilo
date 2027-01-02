# Kilo

Krafttraining planen und festhalten, ohne Konto, ohne Server, komplett offline. Kilo ist eine PWA für das Handy und liegt auf
[skavos.github.io/kilo](https://skavos.github.io/kilo/).

## Was Kilo kann

- **Heute:** die Woche mit ihren Trainingstagen, das nächste Training als Scheibe mit seinen Übungen und Sätzen, ein Knopf zum Starten. Verschieben, nachtragen, kürzer oder leichter trainieren.
- **Training:** Gewichte sind ausgefüllt und steigen nach Plan, Aufwärmsätze kommen von selbst dazu, wo sie nötig sind. Ein großer Knopf trägt den Satz ein und startet die Pause mit Ton am Ende. Reserve eintragen ist freiwillig. Mehr Gewicht, mehr Wiederholungen und Rekorde stehen gleich nach dem Satz da. Übungen lassen sich ersetzen, vorziehen, später machen und am Griff umordnen, das Studio lässt sich wechseln. Was über den Plan hinausging, kann am Ende hinein.
- **Fortschritt:** alle Übungen mit ihrer Linie auf einen Blick, dahinter der letzte beste Satz, der nächste und der Zeitverlauf. Dazu Sätze pro Muskel und alle Trainings im Rückblick. Sätze fertiger Trainings lassen sich berichtigen.
- **Plan:** beim ersten Öffnen Tage antippen, dann vorschlagen lassen oder selbst eintragen. Mehrere Pläne, Assistent für einen bis sechs Tage und 45 bis 75 Minuten, eigene Übungen.
- **Einstellungen:** Wochenziel, zweite Sportart, Pausen und Töne, Studios, Sicherung, Übernahme aus FitNotes.

**Sicherung:** In den Einstellungen lässt sich eine Sicherungsdatei speichern. Beim Laden ersetzt sie alles auf dem Handy, Kilo fragt vorher. CSV exportiert nur die Sätze. Ist Klarheit im selben Browser mit der eigenen Nextcloud verbunden, sichert sich Kilo dort von selbst (Symbol oben auf „Heute“),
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
├── design/      Scheiben und Zeichen
├── features/    Seiten: start, today, workout, plans, progress, settings
├── components/  gemeinsame Bausteine
├── hooks/       Daten, Pausenuhr, Zurück-Geste
└── types/       alle Datentypen
tests/ui/        Tests, die die fertige App bedienen
```

## Schrift

TeX Gyre Heros, freie Fassung der Helvetica, unter der [GUST Font License](src/fonts/GUST-FONT-LICENSE.txt).

Klang am Trainingsende: „click-rocker-soft“ und „impact-light-firm“ aus dem SFX Kit von Wyzowl, gemeinfrei ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de)), bearbeitet.

Ton am Ende der Pause: „tone-ding-low“ aus dem SFX Kit von Wyzowl, gemeinfrei ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.de)), ein Oberton entfernt.

## Dokumentation

| Datei | Inhalt |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | Regeln und Wünsche, verbindlich für jede Änderung. `CLAUDE.md` bindet sie nur ein. |
| [docs/DESIGN.md](docs/DESIGN.md) | Gestaltung „Hantelscheibe“ und was wo steht |
| [docs/TECHNIK.md](docs/TECHNIK.md) | Datenmodell, Steigerung, alle Schwellen |
| [docs/ENTSCHEIDUNGEN.md](docs/ENTSCHEIDUNGEN.md) | was entschieden, entfernt und verworfen wurde, Studien |
| [docs/PLAN.md](docs/PLAN.md) | Prioritäten, offene Punkte und Weg zur Veröffentlichung |
| [docs/UMSETZUNG.md](docs/UMSETZUNG.md) | Ablauf im Studio, Beispiele und konkrete Prüfungen je Priorität |
