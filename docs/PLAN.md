# Kilo weiterentwickeln

> Im Studio sofort wissen, was dran ist. Dem Gewicht vertrauen können.

## Nächster Schritt

**Stand 29.12.2026.** App-Basis `2743589`, bisherige Übergabe `501a38b` (nur Doku). Der jüngste weinrote Entwurf ist als Bild beurteilt. Ob und wo die bearbeitbare Fassung vorliegt, beim Fortsetzen im Arbeitsverzeichnis prüfen. Ein Bild belegt weder Integration noch Bedienbarkeit.

1. **Laufendes P1-3 abschließen.** Aktuellen Zweig, lokale Änderungen und jüngste lauffähige Fassung sichern. Die [gewählte Richtung](DESIGN.md#trainingsansicht) am [normalen Ablauf](UMSETZUNG.md#fassung-1-im-hochformat) prüfen. Keine neue Farbauswahl. Fehlt der Entwurf, zuerst nach dem letzten Arbeitsstand suchen und die Lücke benennen. Keinen älteren Stand darüberkopieren.
2. **Vor weiteren Funktionen die [vier Befunde](UMSETZUNG.md#gegenproben-zum-bestand) am aktuellen Code prüfen.** Vorrang hat das mögliche Überschreiben eines eigenen Plans. Bei bestätigten Fehlern gezielt absichern und im Rahmen des Auftrags beheben. Die laufende Gestaltungsarbeit getrennt halten.
3. **Danach P1 vervollständigen.** Planübernahme, erster und zweiter Besuch sowie [Beobachtung ohne Anleitung](UMSETZUNG.md#kurzer-beobachtungstest-im-studio). Für die erste nutzbare Version zählt der verlässliche Weg vom Einrichten bis zum nächsten Training. Die private APK folgt später. Gewohnheitshilfen sind ein Versuch außerhalb des MVP. Keine Ablenkungssperre.

**Übergabe hier aktualisieren.** Zweig, Commit oder Pfad zur Fassung, getesteter Ablauf, Ergebnis, offene Geräteprüfung und nächste Aufgabe knapp festhalten. Die Entscheidung für das Aussehen ersetzt keine Freigabe zur Veröffentlichung.

### P0 vor weiteren Funktionen

Die Haken beziehen sich auf die genannten Testfälle. Die folgenden Gegenproben sind zusätzlich offen.

- [ ] [Sicherung vor dem ersten Training](UMSETZUNG.md#gegenproben-zum-bestand) – Überschreiben bereits angelegter Daten absichern.
- [ ] [Plan](UMSETZUNG.md#gegenproben-zum-bestand) – Grenzen für Wiederholungen als Paar prüfen.
- [ ] [Fortschritt](UMSETZUNG.md#gegenproben-zum-bestand) – Übungswahl ohne Messpunkt erhalten.
- [ ] [Kraftvergleich](UMSETZUNG.md#gegenproben-zum-bestand) – Wechsel des Referenzsatzes und seine Wirkung auf Entlastungshinweise prüfen.
- [x] P0-1a Entwurf und Mehrfachzugriff – ein Lese- oder Schreibfehler löscht nichts, zwei Fenster vertragen sich. Tests: `tests/ui/draft.test.ts`, `draftKeeper.test.ts`.
- [x] P0-1b Wiederherstellung – beschädigte, fremde und zu neue Dateien werden vor dem Ersetzen abgelehnt. Test: `roundTrip.test.ts`.
- [x] P0-1c Eingabe – eine Korrektur zählt erst nach dem Verlassen des Feldes, Ausreißer nur nach einem eigenen „Ja, 1300 kg“. Test: `tests/ui/workout.test.ts`.
- [x] P0-2 Gerätegrenzen – Widersprüche werden beim Eintragen genannt und in alten Daten umgangen. Tests: `limits.test.ts`, `gym.test.ts`.
- [x] P0-3 Erster Plan – nur geeignete Übungen, Gerätewunsch ist kein Zwang, Lücken werden genannt, geschätzte Startlast heißt so, kleiner Plan für neue Installationen. Tests: `exerciseChoice.test.ts`, `planRules.test.ts`.
- [x] P0-4 Fortschritt – Fehlversuche, gemischte Lasten und Unterstützung in den bisherigen Vergleichsfällen geprüft. Tests: `achievement.test.ts`, `failure.test.ts`.
- [x] P0-5 Neue Versionen laden die Seite nie unter den Fingern neu. Test: `tests/ui/update.test.ts`.
- [x] P0-6 Fortsetzen – dieselbe Übung, derselbe Satz, dieselbe Reserve, und die Mitteilung nennt die Übung, die dran ist. Test: `tests/ui/draft.test.ts`. Offen: Mitteilung am Handy.

### P1 für die erste Testrunde mit anderen

- [x] P1-1 Einstieg – erste Seite nur auf einem neuen Handy: Tage antippen, dann „Plan vorschlagen“ oder „Eigenen Plan eintragen“. Trainingstage lassen sich hinzufügen, umbenennen und löschen. Ein neuer Plan hat keine versäumten Tage. Tests: `tests/ui/start.test.ts`, `weekRound.test.ts`, `planRules.test.ts`. Offen: Der Nutzer hat das Aussehen noch nicht bestätigt, und noch kein Neuling hat es ausprobiert.
- [x] P1-2 Gewicht einmal eingeben – auch von Satz 2 auf Satz 3 bei gleicher Vorgabe. Bei der Überarbeitung [Übernahme prüfen](UMSETZUNG.md#gewicht). „kg je Hantel“ und bestehende Aufwärmregel behalten.
- [ ] [P1-3 Trainingsansicht](DESIGN.md#trainingsansicht) – Bedienung und Übergänge bestätigen, [Belastung](UMSETZUNG.md#belastung) prüfen. Prototyp, Integration und Test am echten Gerät separat festhalten.
- [x] P1-4 „Wenig Zeit“ – kürzt einmalig und gehört fest zu einem Training. Tageswechsel, Verschieben mit „Rückgängig“ und alle drei Gerätewünsche sind geprüft. Tests: `planRules.test.ts`, `tests/ui/workout.test.ts`. Offen: Stimmen die Minuten im echten Studio?
- [ ] [P1-5 Plan anpassen](UMSETZUNG.md#planübernahme) – zusätzliche Übungen und Arbeitssätze im Abschluss einzeln auswählbar machen.
- [ ] [P1-6 Erstes und zweites Training](UMSETZUNG.md#einstieg) – am Gerät und mit echten Einsteigern prüfen, wie viel Hilfe der Startwert braucht.
- [ ] [Hörtest am Handy](UMSETZUNG.md#hörtest-am-handy) – kann nur der Nutzer.

### P2 und P3 nach Bedarf

- [ ] [P2 Grenzfälle](UMSETZUNG.md#grenzfälle) – Kalender, Import und große Historien. Wiederholungen nur bei beobachtetem Bedarf als Ziel zur Übernahme anbieten.
- [ ] [P2 Ritual und Alltag](UMSETZUNG.md#p2-ritual-und-alltag) – erst die Hürde erfragen, bei Bedarf einmalige freiwillige Vorbereitung gegen den Abschluss ohne Hinweis testen.
- [ ] [P3 Android und Veröffentlichung](UMSETZUNG.md#p3-android-und-veröffentlichung) – private, signierte APK mit geprüftem Datenumzug und Update als Ziel. Technischer Weg offen. Öffentliche Veröffentlichung separat entscheiden.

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
- Keine Tages-Serien, Ranglisten, allgemeinen Push-Erinnerungen oder Ratschläge, das Studio zu wechseln. Weinrot ist ein Akzent. Mehr Gewicht bleibt eine sachliche Angabe ohne Warnfarbe.
- Keine Standortpflicht, keine Handy-Sperre, kein ungefragter Eingriff in Musik. Kein Pflichtkonto, kein Tracking, keine KI für Gewicht, Schmerzen oder automatische Planänderungen. Ein guter Vorschlag muss offline funktionieren und nachrechenbar sein.
- Eigene Uhr-App, weitere Sprachen und große Übungsfilm-Bibliothek erst bei belegtem Bedarf. Kurze Hilfe zur Ausführung bei Einsteigern gezielt prüfen.
- Die gewählte Richtung beibehalten. Bestehende Abläufe nur bei klarem Nutzen ändern. Offene Gestaltungsdetails mit konkreten Aufgaben prüfen.

## Nachschlagen

[Regeln](../AGENTS.md) · [Gestaltung](DESIGN.md) · [Rechenregeln und Tests](TECHNIK.md) · [Entscheidungen und Studien](ENTSCHEIDUNGEN.md) · [Detaillierte Umsetzung](UMSETZUNG.md)
