# Plan: alle Ideen und was aus ihnen wird

Hier steht jede Idee mit Stand, Grund und Fundstelle, damit nichts verloren geht und nichts zweimal geprüft wird.
Warum etwas so ist, steht in [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md) (dort auch die Studien), wie gerechnet wird in [TECHNIK.md](TECHNIK.md), wie es aussieht in [DESIGN.md](DESIGN.md).

**Pflege:** Neue Idee: hier eine Zeile. Ändert sich der Stand: die Zeile ändern, keine zweite anhängen. „Fertig“ heißt eingebaut und geprüft.
Stand: Dezember 2026.

## Woran sich alles misst

> Im Studio nichts überlegen müssen. Dem Gewicht vertrauen können.

Der ganze Ablauf, und was Kilo dabei abnimmt:

| Schritt | Was Kilo tut | Was man selbst tut |
| :--- | :--- | :--- |
| Einrichten, einmal | Plan aus Tagen, Minuten und Geräten | drei Antworten |
| Vor dem Training | weiß, was dran ist und wie lange es dauert | Start |
| Aufwärmen | Gewichte wachsen mit dem Arbeitsgewicht mit | abhaken |
| Satz | Gewicht und Wiederholungen sind ausgefüllt, mit Grund | heben, abhaken |
| Pause | läuft von selbst, meldet sich | nichts |
| Übung fertig | sagt, was beim nächsten Mal kommt, holt die nächste Übung | nichts |
| Ende | Scheibe auf die Stange | nichts |

**Regel gegen Überladung:** Kein neuer Knopf, der immer dasteht. Neues ersetzt etwas, liegt in einem Menü, das es schon gibt, oder erscheint nur in dem Moment, in dem es hilft.

## Fertig

| Idee | Wie sie gelöst ist | Wo |
| :--- | :--- | :--- |
| Dem Gewicht vertrauen | Der Grund steht bei der Übung: „65 statt 60 kg, weil 12 Wiederholungen geklappt haben“ | `engine/progression.ts`, `trust.test.ts` |
| Sagen, dass die Wiederholungen übernommen wurden | „Wie letztes Mal, eine Wiederholung mehr.“ | `engine/feedback.ts`, `takenOverLine` |
| Wissen, ob es beim nächsten Mal hochgeht | Nach dem letzten Satz „Nächstes Mal 70 kg“, gerechnet mit derselben Regel wie der Vorschlag | `engine/feedback.ts`, `nextTime` |
| Empfohlenes Aufwärmen | 50 % und 75 % bei der ersten großen Übung, 75 % bei jeder weiteren, wächst mit | `engine/startWeight.ts` |
| Reserve voreingestellt | Ziel 1 bis 2 je Übung, Eintragen freiwillig | `engine/planBuilder.ts` |
| Wiederholungen und Sätze nach Studien | im Plan-Assistenten, jeder Muskel mindestens zweimal die Woche | `engine/planBuilder.ts`, `planRules.test.ts` |
| Wie oft und wie lang auswählen | Tage und „Minuten je Training, höchstens“ | `PlanWizardModal.tsx`, `fitToTime` |
| Gewicht je Übung voreingestellt | leichter Anfang, dann das letzte Mal | `engine/startWeight.ts` |
| Nach einer Pause | ab 2 Wochen keine Steigerung, ab 4 Wochen rund 10 % leichter, ab 12 Wochen rund 20 % | `engine/lastSession.ts`, `trainingBreakDays` |
| Mehrere Studios | Maschinen haben je Studio eigene Gewichte, Hanteln überall dieselben. Beim ersten Mal rund 20 % leichter | `engine/lastSession.ts`, `gymOfLogs` |
| Neues Studio | im Menü des Trainings oder in den Einstellungen, nur ein Name | `NewGymSheet.tsx` |
| Gewichtsschritte je Gerät | üblicher Schritt voreingestellt, ändern direkt an der Übung („Gewichtsstufen ändern“) | `DeviceSheet.tsx` |
| Übung schnell und sinnvoll tauschen | nur Übungen für denselben Muskel, Bekanntes zuerst, „Rückgängig“ | `engine/swap.ts` |
| „Jetzt machen“ und andere Reihenfolge | gleitet, auch bei Übungen weiter oben, „Rückgängig“ stellt alles wieder her | `ActiveWorkoutView.tsx` |
| Schwer, etwas falsch zu machen | Vertipper (600 statt 60) meldet sich mit „Rückgängig“, Felder nehmen nur Zahlen, alles lässt sich zurücknehmen | `engine/workoutDraft.ts`, `looksLikeTypo` |
| Pausenton | „tief, tief, hoch“ ohne Schnarren, so laut wie vorher | `services/audio.ts` |
| Bewegungen | Fenster und „Rückgängig“ kommen kurz von unten | `index.css` |
| Neutraler Start für andere | keine eigenen Werte mehr im mitgelieferten Plan | `db/seed.ts` |
| Gründliche Tests | siehe [TECHNIK.md](TECHNIK.md), Abschnitt 4 | `src/**/__tests__`, `tests/ui` |

## Offen: braucht eine Entscheidung

| Idee | Empfehlung | Grund |
| :--- | :--- | :--- |
| Kurzer Tag („heute nur 30 Minuten“) | ja, unter „Anpassen“ | Ein kurzes Training ist besser als keins. `fitToTime` kann es schon rechnen. Ein Schalter, der nur an diesem Tag gilt. |
| Nach dem ersten Satz einer neuen Übung: „Satz 2 und 3 auch mit 40 kg?“ | ja, nur beim ersten Mal | Das Startgewicht ist geraten. Sonst tippt man dieselbe Zahl dreimal. |
| „Tasche gleich neu packen“ nach dem Training | eher nein | Der Gedanke ist gut (jetzt vorbereiten, später kein Hindernis). Als Satz in der App wird er nach drei Trainings überlesen. Besser einmal selbst zur Gewohnheit machen. |
| Für wen Kilo erscheint und warum | zuerst wenige Bekannte | Davon hängen Einstieg, Sprache und Pflichtangaben ab. |

## Später

| Idee | Warum nicht jetzt |
| :--- | :--- |
| Als APK über Obtainium | siehe unten |
| Musik leiser machen oder anhalten, wenn die Pause vorbei ist | Eine Webseite darf das auf Android nicht. Als APK geht es. |
| Pausenuhr auf dem Sperrbildschirm | geht zuverlässig nur als APK |
| Fokus beim Start des Trainings anschalten | Der eigene Launcher kann das schon. Als APK könnte Kilo ihn dabei starten. |
| Einstieg für ganz Neue | erst wenn andere Kilo nutzen: Bilder oder kurze Filme der Übungen, Begriffe beim ersten Mal erklären |
| Fortschritt in einem Satz („vor vier Wochen 40 kg × 10, heute 45 kg × 10“) | Der Verlauf zeigt es schon. Lohnt sich beim nächsten Blick auf „Fortschritt“. |
| Uhr am Handgelenk, andere Sprachen | erst bei echter Nachfrage |

## Lieber nicht

| Idee | Grund |
| :--- | :--- |
| Kraft am Anfang messen | Ein Versuch mit dem Höchstgewicht ist für Neue unnötig riskant und sagt wenig über den Alltag. Die ersten Sätze zeigen es genauso, die Reserve macht es genauer. |
| Steigerung gelb markieren | Farbe sagt in Kilo, welcher Tag es ist. Gelb klingt nach Warnung. „+5 kg“ in fett und der Grund in Worten reichen. |
| Handy sperren in Kilo | Dafür gibt es schon den Launcher und Curbox. Dieselbe Bremse zweimal stört. |
| Studio am Standort erkennen | Der Browser müsste jedes Mal nach dem Standort fragen. Das Studio wechselt man mit einem Tipp. |
| „Such dir ein näheres Studio“ | Nähe hängt mit häufigerem Training zusammen, aber eine App, die das vorschlägt, belehrt. |
| Erinnerungen und Mitteilungen | Kilo stört nicht. Der Termin gehört in den Kalender. |
| Tages-Serien, Punkte, Ranglisten | Eine Pause wäre eine Strafe. |
| KI für Gewichte oder Texte | Gewichte müssen nachrechenbar sein. Sätze aus einem Sprachmodell kann niemand testen, und Kilo bräuchte einen Server. |
| Aussehen wie von Apple | Übernommen ist die Haltung: weglassen, sofort antworten, nichts erklären. Die Hantelscheibe bleibt. |

## Kleine Anstöße (Nudges)

Ein Anstoß darf nur an einer Stelle stehen, an der man ohnehin hinsieht, und nie als Mitteilung kommen.
Kilo nutzt: Voreinstellungen (Gewicht, Pause, Reserve), das Nächste ist schon da, sofortige Rückmeldung, der Lohn am Ende, ein leichterer Wiedereinstieg nach einer Pause.
Das passt zu dem, was belegt ist: In einer sehr großen Untersuchung mit 61.293 Mitgliedern eines Studios wirkte am besten eine kleine Belohnung fürs Zurückkommen nach einem verpassten Training.
Nur 8 % der 54 Programme wirkten danach noch (Quelle in [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md)).

## Weg zur Veröffentlichung

1. **Selbst benutzen**, zwei bis drei Wochen: Stimmen die Gewichte? Hört man den Ton? Was stört?
2. **Drei bis fünf Bekannte**, davon mindestens zwei Neue im Studio. Zusehen, nicht erklären. Aufschreiben, wo sie stocken.
3. **Einstieg nachbessern**, nur was dabei wirklich aufgefallen ist.
4. **Name, Impressum, Datenschutz** prüfen, sobald andere die App bekommen. Trainingsdaten bleiben auf dem Handy, das macht es einfach.
5. **Geld** erst danach. Kostenlos anfangen, ohne Konto.

## Als APK über Obtainium

Geht wie beim Launcher: GitHub baut die signierte Datei, Obtainium holt Updates. Die Rechenlogik und die Oberfläche blieben dieselben, sie liefen in einer Hülle (zum Beispiel Capacitor).

- **Gewinn:** Musik wird beim Signal leiser, Ton und Vibration kommen sicher, Uhr auf dem Sperrbildschirm, Fokus des Launchers beim Start.
- **Preis:** Die App startet leer, also einmal die Sicherung laden. Die Nextcloud-Sicherung über Klarheit geht nicht von selbst mit und braucht einen eigenen Weg. Zwei Ausgaben zu pflegen.
- **Ab 2027** verlangt Android weltweit geprüfte Entwickler. Für bis zu 20 Geräte gibt es ein kostenloses Konto ohne Ausweis ([Google](https://developer.android.com/developer-verification)).
- **Reihenfolge:** erst wenn sich an Kilo wochenlang nichts Wichtiges mehr ändert. Vorher müsste jede Änderung zweimal geprüft werden.

## Wo nachschlagen

| Frage | Datei |
| :--- | :--- |
| Was wünscht sich der Nutzer, was ist verboten? | [AGENTS.md](../AGENTS.md) |
| Warum ist das so? Gab es das schon einmal? | [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md) |
| Nach welcher Regel steigt das Gewicht? | [TECHNIK.md](TECHNIK.md), Abschnitt 2 |
| Wie ist es getestet? | [TECHNIK.md](TECHNIK.md), Abschnitt 4 |
| Was steht wo und warum? | [DESIGN.md](DESIGN.md) |
