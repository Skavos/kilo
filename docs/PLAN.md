# Kilo weiterentwickeln

> Im Studio sofort wissen, was dran ist. Dem Gewicht vertrauen können.

## Nächster Schritt

Bei einem Umsetzungsauftrag mit dem ersten offenen Punkt beginnen. Zuerst den Fall am aktuellen Stand nachstellen. [Vorgehen und eigener Spielraum](UMSETZUNG.md#vorgehen) und danach nur den jeweils verlinkten Abschnitt lesen. Den Plan als lebende Arbeitsliste pflegen. Bei neuer Evidenz Reihenfolge und Lösung anpassen, kurz begründen und den nächsten Schritt aktualisieren.

**Prüfstand 29.12.2026.** Alle P0-Punkte sind umgesetzt und mit Tests belegt, offen bleibt jeweils das echte Handy. Als Nächstes P1-3: Entwürfe der Trainingsansicht vergleichen, erst nach der Entscheidung des Nutzers umbauen. [Abgestimmte Produktentscheidungen](ENTSCHEIDUNGEN.md#trainingsrunde) und [Gestaltungsrichtung](DESIGN.md#trainingsansicht).

### P0 vor weiteren Funktionen

- [x] P0-1a Entwurf und Mehrfachzugriff – ein Lese- oder Schreibfehler löscht nichts, zwei Fenster vertragen sich. Tests: `tests/ui/draft.test.ts`, `draftKeeper.test.ts`.
- [x] P0-1b Wiederherstellung – beschädigte, fremde und zu neue Dateien werden vor dem Ersetzen abgelehnt. Test: `roundTrip.test.ts`.
- [x] P0-1c Eingabe – eine Korrektur zählt erst nach dem Verlassen des Feldes, Ausreißer nur nach einem eigenen „Ja, 1300 kg“. Test: `tests/ui/workout.test.ts`.
- [x] P0-2 Gerätegrenzen – Widersprüche werden beim Eintragen genannt und in alten Daten umgangen. Tests: `limits.test.ts`, `gym.test.ts`.
- [x] P0-3 Erster Plan – nur geeignete Übungen, Gerätewunsch ist kein Zwang, Lücken werden genannt, geschätzte Startlast heißt so, kleiner Plan für neue Installationen. Tests: `exerciseChoice.test.ts`, `planRules.test.ts`.
- [x] P0-4 Fortschritt – Fehlversuche, gemischte Lasten und Unterstützung stimmen in allen Anzeigen. Tests: `achievement.test.ts`, `failure.test.ts`.
- [x] P0-5 Neue Versionen laden die Seite nie unter den Fingern neu. Test: `tests/ui/update.test.ts`.
- [x] P0-6 Fortsetzen – dieselbe Übung, derselbe Satz, dieselbe Reserve, und die Mitteilung nennt die Übung, die dran ist. Test: `tests/ui/draft.test.ts`. Offen: Mitteilung am Handy.

### P1 für die erste Testrunde mit anderen

- [x] P1-1 Einstieg – erste Seite nur auf einem neuen Handy: Tage antippen, dann „Plan vorschlagen“ oder „Eigenen Plan eintragen“. Trainingstage lassen sich hinzufügen, umbenennen und löschen. Ein neuer Plan hat keine versäumten Tage. Tests: `tests/ui/start.test.ts`, `weekRound.test.ts`, `planRules.test.ts`. Offen: Der Nutzer hat das Aussehen noch nicht bestätigt, und noch kein Neuling hat es ausprobiert.
- [x] P1-2 Gewicht einmal eingeben – auch von Satz 2 auf Satz 3 bei gleicher Vorgabe. Bei der Überarbeitung [Übernahme prüfen](UMSETZUNG.md#gewicht). „kg je Hantel“ und bestehende Aufwärmregel behalten.
- [ ] [P1-3 Trainingsansicht](DESIGN.md#trainingsansicht) – [Fassung 1 im Prototyp prüfen](UMSETZUNG.md#fassung-1-im-hochformat). Zuerst eine normale Trainingsrunde auf dem Handy, dann [kleine Displays, große Schrift und Tastatur](UMSETZUNG.md#belastung). Die Entscheidung über den Umbau ist offen.
- [x] P1-4 „Wenig Zeit“ – kürzt einmalig und gehört fest zu einem Training. Tageswechsel, Verschieben mit „Rückgängig“ und alle drei Gerätewünsche sind geprüft. Tests: `planRules.test.ts`, `tests/ui/workout.test.ts`. Offen: Stimmen die Minuten im echten Studio?
- [ ] [P1-5 Plan anpassen](UMSETZUNG.md#planübernahme) – zusätzliche Übungen und Arbeitssätze im Abschluss einzeln auswählbar machen.
- [ ] [P1-6 Erstes und zweites Training](UMSETZUNG.md#einstieg) – am Gerät und mit echten Einsteigern prüfen, wie viel Hilfe der Startwert braucht.
- [ ] [Hörtest am Handy](UMSETZUNG.md#hörtest-am-handy) – kann nur der Nutzer.

### P2 und P3 nach Bedarf

- [ ] [P2 Grenzfälle](UMSETZUNG.md#grenzfälle) – Kalender, Import und große Historien. Wiederholungen nur bei beobachtetem Bedarf als Ziel zur Übernahme anbieten.
- [ ] [P2 Ritual und Alltag](UMSETZUNG.md#p2-ritual-und-alltag) – einen selbst gewählten kleinen Anstoß gegen die heutige Variante ohne Hinweis erproben. Fokus und Standort nur bei einem beobachteten Problem neu bewerten.
- [ ] [P3 Android und Veröffentlichung](UMSETZUNG.md#p3-android-und-veröffentlichung) – privat testen, mit Einsteigern beobachten, getrennt über APK und öffentlichen Start entscheiden. Keine Freigabe zur Veröffentlichung.

**Arbeitsweise** Pro erledigtem Punkt direkt hier Test oder Commit und offene Geräteprüfung festhalten. [Schlanke Prüfstrategie](UMSETZUNG.md#prüfstrategie). Neue Ideen beim passenden Punkt einordnen. Bessere Alternativen und eigene Entwürfe sind ausdrücklich willkommen. Die vertraute Gestaltung und die gespeicherten Trainings schützen.

## Gewünschter Ablauf

| Schritt | Was Kilo tut | Was man selbst tut |
| :--- | :--- | :--- |
| Einrichten, einmal | passender Vorschlag oder eigener Plan | nur fehlende Angaben |
| Vor dem Training | zeigt den nächsten Tag und die geschätzte Dauer | Start |
| Aufwärmen | Gewichte wachsen mit dem Arbeitsgewicht mit | abhaken |
| Satz | bekannte Gewichte und Wiederholungen sind ausgefüllt, mit Grund | heben, abhaken |
| Pause | läuft von selbst, meldet sich | nichts |
| Übung fertig | sagt, was beim nächsten Mal kommt, holt die nächste Übung | nichts |
| Ende | Scheibe auf die Stange | bei Bedarf Ergänzungen für den Plan wählen |

**Regel gegen Überladung** Kein neuer Knopf, der immer dasteht. Neues ersetzt etwas, liegt in einem Menü, das es schon gibt, oder erscheint nur in dem Moment, in dem es hilft.

## Bestand zur Orientierung

| Idee | Vorhandener Ansatz | Wo |
| :--- | :--- | :--- |
| Dem Gewicht vertrauen | Der Grund steht bei der Übung: „65 statt 60 kg, weil 12 Wiederholungen geklappt haben“ | `engine/progression.ts`, `trust.test.ts` |
| Sagen, dass die Wiederholungen übernommen wurden | „Wie letztes Mal, eine Wiederholung mehr.“ | `engine/feedback.ts`, `takenOverLine` |
| Wissen, ob es beim nächsten Mal hochgeht | Nach dem letzten Satz „Nächstes Mal 70 kg“, gerechnet mit derselben Regel wie der Vorschlag | `engine/feedback.ts`, `nextTime` |
| Empfohlenes Aufwärmen | 50 % und 75 % bei der ersten großen Übung, 75 % bei jeder weiteren, wächst mit | `engine/startWeight.ts` |
| Reserve voreingestellt | Ziel 1 bis 2 je Übung, Eintragen freiwillig | `engine/planBuilder.ts` |
| Wiederholungen und Sätze | Assistent mit Bereichen je Übung. Nur geeignete Übungen | `engine/planBuilder.ts`, `engine/exerciseChoice.ts` |
| Wie oft und wie lang auswählen | Tage und „Minuten je Training, höchstens“ | `StartView.tsx`, `PlanWizardModal.tsx`, `fitToTime` |
| Gewicht je Übung voreingestellt | Startvorschlag, danach Verlauf | `engine/startWeight.ts` |
| Nach einer Pause | ab 2 Wochen keine Steigerung, ab 4 Wochen rund 10 % leichter, ab 12 Wochen rund 20 % | `engine/lastSession.ts`, `trainingBreakDays` |
| Mehrere Studios | Maschinen nach Studio getrennt, beim ersten Mal rund 20 % leichter „zum Ausprobieren“ | `engine/lastSession.ts`, `gymOfLogs` |
| Neues Studio | im Menü des Trainings oder in den Einstellungen, nur ein Name | `NewGymSheet.tsx` |
| Gewichtsschritte je Gerät | üblicher Schritt voreingestellt, ändern direkt an der Übung („Gewichtsstufen ändern“) | `DeviceSheet.tsx` |
| Übung schnell und sinnvoll tauschen | Gleicher Muskel, Bekanntes zuerst, „Rückgängig“ | `engine/swap.ts` |
| „Jetzt machen“ und andere Reihenfolge | Animation und „Rückgängig“ vorhanden, Ablauf siehe P1-3 | `ActiveWorkoutView.tsx` |
| Schwer, etwas falsch zu machen | Eingabeprüfung und „Rückgängig“ vorhanden, Grenzen siehe P0-1c | `engine/entry.ts` |
| Pausenton | „tief, tief, hoch“, Lautstärke gemessen, Hörtest offen | `services/audio.ts` |
| Bewegungen | Fenster und „Rückgängig“ kommen kurz von unten | `index.css` |
| Start ohne persönliche Lasten | keine eigenen Werte mehr im mitgelieferten Plan | `db/seed.ts` |
| Gründliche Tests | siehe [TECHNIK.md](TECHNIK.md), Abschnitt 4 | `src/**/__tests__`, `tests/ui` |

## Bewusst zurückgestellt

- Keine erzwungene Kraftmessung, keine automatische Entlastung und keine stillen Änderungen am Dauerplan. Für Fortschritt vergleichbare Leistungen verwenden.
- Keine Tages-Serien, Ranglisten, allgemeinen Push-Erinnerungen oder Ratschläge, das Studio zu wechseln. Die Tagesfarbe bleibt dem Trainingstag vorbehalten. Keine neue Warnfarbe für mehr Gewicht.
- Keine Standortpflicht, keine Handy-Sperre, kein ungefragter Eingriff in Musik. Kein Pflichtkonto, kein Tracking, keine KI für Gewicht, Schmerzen oder automatische Planänderungen. Ein guter Vorschlag muss offline funktionieren und nachrechenbar sein.
- Eigene Uhr-App, weitere Sprachen und große Übungsfilm-Bibliothek erst bei belegtem Bedarf. Kurze Hilfe zur Ausführung bei Einsteigern gezielt prüfen.
- Bestehendes Design bewahren. Weniger Elemente und klarere Abläufe dürfen die bisherige Lösung übertreffen. Bei anderer Evidenz auch frühere Entscheidungen neu bewerten.

## Nachschlagen

[Regeln](../AGENTS.md) · [Gestaltung](DESIGN.md) · [Rechenregeln und Tests](TECHNIK.md) · [Entscheidungen und Studien](ENTSCHEIDUNGEN.md) · [Detaillierte Umsetzung](UMSETZUNG.md)
