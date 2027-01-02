# Kilo weiterentwickeln

> Im Studio sofort wissen, was dran ist. Dem Gewicht vertrauen können.

## Nächster Schritt

**Stand 02.01.2027.** Neues Aussehen mit Flächen und drei Farben, neuer Aufbau von Plan, Fortschritt und Einstellungen, Aufwärmsätze von selbst ([Gründe](ENTSCHEIDUNGEN.md#flächen-farben-und-aufbau-januar-2027)). Die Steigerung ist unverändert. Geprüft mit den Rechen-Tests, allen Tests der Oberfläche in Chromium, einem ganzen Training in Firefox 162 am Rechner, bei 320 bis 412 px Breite und 200 % Schrift. Der Umstieg von der vorigen Fassung mitten in einem Training und danach ohne Netz hat alle Daten behalten (Chromium). Noch nicht am echten Handy, Ton und gesperrter Bildschirm ebenso wenig. Danach kam die [neue Startseite](ENTSCHEIDUNGEN.md#flächen-farben-und-aufbau-januar-2027) mit Übungen und Gewicht statt der Scheibe, geprüft auf dieselbe Weise und mit 216 Trainings auf gebremstem Rechner. Zuletzt [ein Durchgang durch alle Ansichten](ENTSCHEIDUNGEN.md#ein-durchgang-durch-die-ganze-app-januar-2027): Woche als Kalender, Plan in der Reihenfolge der Woche, Abschluss als abgehakte Liste. Geprüft mit allen Rechen-Tests, allen Tests der Oberfläche in Chromium, einem kurzen Training in Firefox 162 am Rechner, bei 320 bis 412 px Breite und 200 % Schrift. Die Steigerung ist unverändert. Handy, Ton und gesperrter Bildschirm sind weiter offen.

**Stand 30.12.2026.** Die neue Trainingsansicht, das weinrote Aussehen auf allen Seiten, Rekorde, die Planübernahme und die vier Fehlerbehebungen sind eingebaut. Geprüft mit Rechen-Tests und in Browsern, auch der Umstieg von der vorigen Fassung mitten in einem Training (Chromium). Noch nicht am echten Handy. Eine zweite, unabhängige Prüfung fand Fehler im Fortschritt und beim Pausenton, [alle nachgestellt und behoben](UMSETZUNG.md#frühere-fehlerfälle). Neue Startseite, neuer Fortschritt und der Klang am Trainingsende sind eingebaut. Eine [dritte Prüfung](ENTSCHEIDUNGEN.md#dritte-prüfung-30122026) hat Ersetzen, Entlastungshinweis und „Nächstes Mal“ berichtigt, den Fortschritt vereinfacht und das Berichtigen fertiger Sätze ergänzt.

**Lokale Abnahme auf Basis von `162ac8c`** Rücktausch, unterstützte Klimmzüge, Satzzählung und FitNotes sind [korrigiert](UMSETZUNG.md#frühere-fehlerfälle). Chromium und Firefox haben den Wechsel vom alten zum neuen Build mit laufender Pause, anschließenden Neustart ohne Server und einen weiteren Satz bestanden. Auch die Sicherung über Klarheits Lesefunktion ließ sich mit Testdaten wieder laden. Der echte Nextcloud-Upload und Firefox auf Android bleiben offen.

1. **Zwei bis drei Wochen selbst damit trainieren.** Nur notieren, was wirklich stört. Zuerst den [Hörtest](UMSETZUNG.md#hörtest-am-handy) mit Kopfhörern und gesperrtem Bildschirm.
2. **Nur beheben, was dabei auffällt.** Falsche Gewichte und verlorene Sätze zuerst. Keine neuen Funktionen auf Verdacht, der MVP ist vollständig.
3. **Danach andere zuschauen lassen,** wie in der [Beobachtung ohne Anleitung](UMSETZUNG.md#kurzer-beobachtungstest-im-studio), und erst dann über die private APK entscheiden. Ihr stärkster Grund ist ein Pausenton bei gesperrtem Bildschirm. Der braucht dort [eigene Technik](UMSETZUNG.md#hörtest-am-handy), eine Hülle um die Webseite reicht nicht.

**Übergabe hier aktualisieren.** Getesteter Ablauf, Ergebnis, offene Geräteprüfung und nächste Aufgabe knapp festhalten.

### P0 vor weiteren Funktionen

- [x] [Vier Fehlerfälle](UMSETZUNG.md#frühere-fehlerfälle) – Sicherung vor dem ersten Training, Wiederholungsbereich, Fortschritt ohne Messpunkt, Wechsel des Vergleichssatzes. Tests: `tests/ui/start.test.ts`, `planEdit.test.ts`, `progressRules.test.ts`.
- [x] P0-1a Entwurf und Mehrfachzugriff – ein Lese- oder Schreibfehler löscht nichts, zwei Fenster vertragen sich. Tests: `tests/ui/draft.test.ts`, `draftKeeper.test.ts`.
- [x] P0-1b Wiederherstellung – beschädigte, fremde und zu neue Dateien werden vor dem Ersetzen abgelehnt. Test: `roundTrip.test.ts`.
- [x] P0-1c Eingabe – eine Korrektur zählt erst nach dem Verlassen des Feldes, Ausreißer nur nach einem eigenen „Ja, 1300 kg“. Test: `tests/ui/workout.test.ts`.
- [x] P0-2 Gerätegrenzen – Widersprüche werden beim Eintragen genannt und in alten Daten umgangen. Tests: `limits.test.ts`, `gym.test.ts`.
- [x] P0-3 Erster Plan – nur geeignete Übungen, Gerätewunsch ist kein Zwang, Lücken werden genannt, geschätzte Startlast heißt so, kleiner Plan für neue Installationen. Tests: `exerciseChoice.test.ts`, `planRules.test.ts`.
- [x] P0-4 Fortschritt – Fehlversuche, gemischte Lasten und Unterstützung in den bisherigen Vergleichsfällen geprüft. Tests: `achievement.test.ts`, `failure.test.ts`.
- [x] P0-5 Neue Versionen laden die Seite nie unter den Fingern neu. Test: `tests/ui/update.test.ts`.
- [x] P0-6 Fortsetzen – dieselbe Übung, derselbe Satz, dieselbe Reserve, und die Mitteilung nennt die Übung, die dran ist. Test: `tests/ui/draft.test.ts`. Offen: Mitteilung am Handy.

### P1 für die erste Testrunde mit anderen

- [x] P1-1 Einstieg – erste Seite nur auf einem neuen Handy: Tage antippen, dann „Plan vorschlagen“ oder „Eigenen Plan eintragen“. Trainingstage lassen sich hinzufügen, umbenennen und löschen. Ein neuer Plan hat keine versäumten Tage. Tests: `tests/ui/start.test.ts`, `weekRound.test.ts`, `planRules.test.ts`. Offen: Noch kein Neuling hat es ausprobiert.
- [x] P1-2 Gewicht einmal eingeben – auch von Satz 2 auf Satz 3 bei gleicher Vorgabe. Test: `tests/ui/workout.test.ts`. „kg je Hantel“ und bestehende Aufwärmregel behalten.
- [x] [P1-3 Trainingsansicht](DESIGN.md#trainingsansicht) – eingebaut und mit den [Prüffällen](UMSETZUNG.md#trainingsansicht) durchgespielt. Tests: `tests/ui/workout.test.ts`, `draft.test.ts`, `screens.test.ts`. Offen: echtes Gerät, Licht, Einhandbedienung, TalkBack.
- [x] P1-4 „Wenig Zeit“ – kürzt einmalig und gehört fest zu einem Training. Tageswechsel, Verschieben mit „Rückgängig“ und alle drei Gerätewünsche sind geprüft. Tests: `planRules.test.ts`, `tests/ui/workout.test.ts`. Offen: Stimmen die Minuten im echten Studio?
- [x] P1-5 In den Plan übernehmen – zusätzliche Übungen und Arbeitssätze im Abschluss einzeln, nichts vorausgewählt. Tests: `planEdit.test.ts`, `tests/ui/workout.test.ts`.
- [ ] [P1-6 Erstes und zweites Training](UMSETZUNG.md#einstieg) – der Ablauf vom Einrichten bis zum zweiten Training ist getestet (`tests/ui/start.test.ts`). Offen: mit echten Einsteigern prüfen, wie viel Hilfe der Startwert braucht.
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
| Aufwärmen | Sätze und Gewichte stehen da, wo sie nötig sind | abhaken |
| Satz | bekannte Gewichte und Wiederholungen sind ausgefüllt, mit Grund | heben, abhaken |
| Pause | läuft von selbst, meldet sich | nichts |
| Übung fertig | sagt, was beim nächsten Mal kommt, holt die nächste Übung | nichts |
| Ende | die Übungen werden abgehakt, mit dem, was besser war | bei Bedarf Ergänzungen für den Plan wählen |

**Regel gegen Überladung** Kein neuer Knopf, der immer dasteht. Neues ersetzt etwas, liegt in einem Menü, das es schon gibt, oder erscheint nur in dem Moment, in dem es hilft.

## Bestand zur Orientierung

| Idee | Vorhandener Ansatz | Wo |
| :--- | :--- | :--- |
| Dem Gewicht vertrauen | Der Grund steht bei der Übung: „65 statt 60 kg, weil 12 Wiederholungen geklappt haben“ | `engine/progression.ts`, `trust.test.ts` |
| Sagen, dass die Wiederholungen übernommen wurden | „Wie letztes Mal, eine Wiederholung mehr.“ | `engine/feedback.ts`, `takenOverLine` |
| Wissen, ob es beim nächsten Mal hochgeht | Nach dem letzten Satz „Nächstes Mal 70 kg“, gerechnet mit derselben Regel wie der Vorschlag | `engine/feedback.ts`, `nextTime` |
| Empfohlenes Aufwärmen | kommt von selbst: 50 % und 75 % bei der ersten großen Übung, 75 %, wenn später ein kalter Muskel drankommt, wächst mit | `engine/startWeight.ts` |
| Reserve voreingestellt | Ziel 1 bis 2 je Übung, Eintragen freiwillig | `engine/planBuilder.ts` |
| Wiederholungen und Sätze | Assistent mit Bereichen je Übung. Nur geeignete Übungen | `engine/planBuilder.ts`, `engine/exerciseChoice.ts` |
| Wie oft und wie lang auswählen | Tage und „Maximale Dauer“ | `StartView.tsx`, `PlanWizardModal.tsx`, `fitToTime` |
| Gewicht je Übung voreingestellt | Startvorschlag, danach Verlauf | `engine/startWeight.ts` |
| Nach einer Pause | ab 2 Wochen keine Steigerung, ab 4 Wochen rund 10 % leichter, ab 12 Wochen rund 20 % | `engine/lastSession.ts`, `trainingBreakDays` |
| Mehrere Studios | Maschinen nach Studio getrennt, beim ersten Mal rund 20 % leichter „zum Ausprobieren“ | `engine/lastSession.ts`, `gymOfLogs` |
| Neues Studio | in der Liste der Übungen im Training oder in den Einstellungen, nur ein Name | `NewGymSheet.tsx` |
| Gewichtsschritte je Gerät | üblicher Schritt voreingestellt, ändern direkt an der Übung („Gewichtsstufen ändern“) | `DeviceSheet.tsx` |
| Übung schnell und sinnvoll ersetzen | Gleicher Muskel, Bekanntes zuerst, „Rückgängig“ | `engine/swap.ts` |
| „Jetzt machen“ und andere Reihenfolge | Ziehen am Griff oder im Menü der Übung | `ExercisesSheet.tsx` |
| Schwer, etwas falsch zu machen | Eingabeprüfung und „Rückgängig“ vorhanden, Grenzen siehe P0-1c | `engine/entry.ts` |
| Pausenton | Zwei weiche Töne, Lautstärke gemessen, Hörtest offen | `services/audio.ts` |
| Bewegungen | Fenster und „Rückgängig“ kommen kurz von unten | `index.css` |
| Start ohne persönliche Lasten | keine eigenen Werte mehr im mitgelieferten Plan | `db/seed.ts` |
| Gründliche Tests | siehe [TECHNIK.md](TECHNIK.md), Abschnitt 4 | `src/**/__tests__`, `tests/ui` |

## Bewusst zurückgestellt

- Keine erzwungene Kraftmessung, keine automatische Entlastung und keine stillen Änderungen am Dauerplan. Für Fortschritt vergleichbare Leistungen verwenden.
- Keine Tages-Serien, Ranglisten, allgemeinen Push-Erinnerungen oder Ratschläge, das Studio zu wechseln. Mehr Gewicht bleibt eine sachliche Angabe ohne Warnfarbe.
- Keine Standortpflicht, keine Handy-Sperre, kein ungefragter Eingriff in Musik. Kein Pflichtkonto, kein Tracking, keine KI für Gewicht, Schmerzen oder automatische Planänderungen. Ein guter Vorschlag muss offline funktionieren und nachrechenbar sein.
- Eigene Uhr-App, weitere Sprachen und große Übungsfilm-Bibliothek erst bei belegtem Bedarf. Kurze Hilfe zur Ausführung bei Einsteigern gezielt prüfen.
- Bestehende Abläufe nur bei klarem Nutzen ändern.
- Ein eigener Zeichenstil für Übungen oder besondere Momente könnte Kilo langfristig mehr Charakter geben. Erst nach dem MVP, und nur, wenn er aus der Sache kommt und nichts verdeckt.

## Nachschlagen

[Regeln](../AGENTS.md) · [Gestaltung](DESIGN.md) · [Rechenregeln und Tests](TECHNIK.md) · [Entscheidungen und Studien](ENTSCHEIDUNGEN.md) · [Detaillierte Umsetzung](UMSETZUNG.md)
