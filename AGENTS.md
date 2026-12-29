# AGENTS.md – Kilo

Persönliche PWA fürs Krafttraining (Android, GitHub Pages) für **einen** Nutzer. Oberfläche deutsch, Code und Kommentare englisch. Läuft komplett offline, alle Daten liegen auf dem Handy.

## Leitidee
**Im Studio nichts überlegen müssen.** Kilo weiß, was dran ist, schlägt beim nächsten Mal von selbst mehr Gewicht vor und zeigt, ob man stärker wird. Alles andere ist Nebensache.

## Weiterarbeiten an Kilo
Bei Produkt- und Umsetzungsaufträgen zuerst oben in [docs/PLAN.md](docs/PLAN.md) den nächsten offenen Punkt lesen. In [docs/UMSETZUNG.md](docs/UMSETZUNG.md) stehen Vorgehen, Beispiele und Abnahme je Punkt. Nur die passenden Abschnitte laden.
Eigene bessere Ideen sind willkommen. Die Bedienung kritisch prüfen, bei fachlichen Zweifeln nachrecherchieren und bei echten Alternativen mit Empfehlung kurz fragen. Beispiele sind keine starren Entwürfe. Der Plan allein gibt weder Änderungen an der App noch eine Veröffentlichung frei.

**Gegenprobe für Claude.** Bei folgenreichen Vorschlägen zuerst am aktuellen Stand prüfen, was für das Beibehalten spricht und welcher beobachtbare Fall die eigene Idee widerlegen würde. Nutzervorlieben, Messung und Vermutung auseinanderhalten. Bei Gewicht oder Speicherung das erwartete Ergebnis vor dem Fix unabhängig bestimmen. Keine Checkliste in jede Antwort kopieren.

**Wenn die Arbeit festhängt.** Nach zwei erfolglosen Korrekturen desselben Problems oder bei widersprüchlichem Kontext kurz Bilanz ziehen, Ursache neu prüfen und bei Bedarf einen frischen Chat mit knapper Übergabe empfehlen. Nicht von selbst den Kontext löschen. [Vorgehen und Übergabe](docs/UMSETZUNG.md#vorgehen).

## Zusammenarbeit (in allen Apps gleich)
- **Vor jeder Änderung: lohnt sie sich?** Gilt auch, wenn der Nutzer sie selbst vorschlägt, und für eigene Vorschläge. „Never change a running system“: Was läuft, bleibt, wenn der Nutzen nicht klar größer ist.
  1. **Zweck:** Hilft sie dem, wofür die App da ist, oder schadet sie ihm?
  2. **Risiko:** Was könnte dabei kaputtgehen (Daten, Bedienung, Offline, Updates)?
  3. **Aufwand:** Lohnt sie sich, obwohl die App dadurch komplexer wird? Geht es einfacher oder ganz ohne?

  Spricht etwas dagegen: erst kurz und ehrlich sagen und eine Empfehlung geben, dann den Nutzer entscheiden lassen. Spricht nichts dagegen: einfach machen, ohne Rückfrage.
- **Eigenes Urteil:** Nicht sofort zustimmen. Bei einem Einwand neu prüfen und begründen, auch wenn das Ergebnis „bleibt so“ heißt. „Entscheide du“ heißt: entscheiden und kurz begründen.
- **Fertig ist eine App**, wenn man sie gern öffnet, alles gleich findet, ihr vertraut und nicht mehr über sie nachdenkt. Das dann auch sagen und nicht von selbst den nächsten Umbau vorschlagen.
- **Belege vor Gefühl:** Studien und Messungen entscheiden, mit Quelle und ehrlicher Grenze. Vorher in `docs/ENTSCHEIDUNGEN.md` nachsehen: Frühere Ablehnungen nur bei neuen Gründen oder geändertem Bedarf wieder öffnen.
- **Nichts ungefragt entfernen:** Funktionen und gewohnte Abläufe erst nach Rückfrage streichen. Geht es um Logik oder Bedienung, bleibt das Aussehen.
- **Verlass geht vor:** Daten gehen nie verloren, alte Sicherungen bleiben lesbar, alles läuft offline. Speicherformate nur erweitern.
- **Firefox für Android:** Dort laufen die Apps, als Symbol auf dem Startbildschirm. Nichts darf nur in Chrome gehen. Wurde nur mit Chromium geprüft, das dazusagen.
- **Diktierte Nachrichten:** Namen und Fachwörter kommen oft falsch an. Sinngemäß verstehen, die Deutung kurz nennen, nur bei echter Unklarheit fragen.
- **Antworten an den Nutzer:** deutsch, kurz, einfache Wörter. Immer sagen, was geprüft ist und was nicht (das echte Handy meist nicht).
- **Sichtbare Änderungen** erst als Bild zeigen (hell, dunkel, kleines Handy), wenn sie mehr als eine Kleinigkeit sind. Geht es um Geschmack oder Logik: ein paar Entwürfe mit Empfehlung und wenige Fragen zum Antippen.
- **Git:** Oft arbeiten mehrere Chats gleichzeitig. Vor dem Anfangen und vor jedem Push `git fetch` und `origin/main` zusammenführen, nie überschreiben, nie force-push. Ein Push auf `main` geht sofort aufs Handy: nur, wenn der Nutzer es in diesem Chat erlaubt hat. Danach den Lauf in GitHub Actions abwarten und Bescheid sagen, wenn es online ist. Commits deutsch: was sich ändert und warum.
- **Öffentliches Repo:** nie echte Daten, Namen, Adressen (auch nicht von Nextcloud oder Worker), Schlüssel oder Persönliches aus Chats in Code, Tests, Bildern oder Doku.
- **Doku mitziehen:** Ändert sich eine Regel, hier den alten Satz ersetzen, keinen zweiten anhängen. Gründe und Verworfenes gehören nach `docs/ENTSCHEIDUNGEN.md`. Diese Datei bleibt unter 200 Zeilen.

## Aussehen und Texte (in allen Apps gleich)
- **Kein KI-Look, der wichtigste Wunsch:** keine Floskeln, keine Erklärtexte zur Oberfläche, keine Verläufe, Schatten, Pillen, Kästen um alles oder farbigen Balken links, keine Allerweltsschrift, kein Creme mit Terrakotta, kein Lila. Das Aussehen kommt aus der Sache der App: eigen, aber schlicht und ruhig.
- **Gleiches gleich, Verschiedenes verschieden**, im Aussehen und in den Wörtern. Jede Funktion hat genau einen Platz und einen Namen.
- **SEEV** (Salience, Effort, Expectancy, Value): Häufiges und Wichtiges auffällig und nah am Daumen, Seltenes weiter weg oder zugeklappt, alles dort, wo man es erwartet. **CRAP** (Contrast, Repetition, Alignment, Proximity) für die Anordnung.
- **Nicht überladen:** eine gefüllte Hauptaktion je Seite, höchstens ein Hinweis, nichts zweimal sagen, kein Scrollen wegen ein paar Punkten. Aber nie etwas verstecken, das der Nutzer geplant oder eingetragen hat.
- **Nichts ändert sich still:** Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf oder in der Rückmeldung. „Rückgängig“ statt Rückfrage. Nichts taucht plötzlich auf oder verschwindet, ohne dass man sieht, warum.
- **Keine Verwaltung:** Die App schlägt vor, der Nutzer wählt. Wenige Begriffe, keine Frage, die die App selbst beantworten kann, kein Druck durch etwas, das gerade nicht geht.
- **Belohnen statt bestrafen:** keine Tages-Serien, keine Münzen, kein Schuldgefühl, nie Rot für Versäumtes. Nichts beschönigen und nichts behaupten, was nicht stimmt.
- **Texte:** kurz, alltägliches Deutsch, keine halben Übersetzungen, kein Zuspruch. Wörter statt Zeichen: keine „→“, „…“, „·“, „✓“ und keine Gedankenstriche in der Oberfläche.

## Kilo: was der Nutzer will
- **„Heute“ bleibt leer genug:** Woche, Tag mit Scheibe, ein Startknopf, zwei Nebenwege. Der Startknopf steht immer an derselben Stelle, ein Hinweis steht darunter und schiebt ihn nie weg.
- **Fortschritt mit wenig Text:** zuerst der Zeitverlauf, die Kraftlinien einen Tipp entfernt. Im Plan sind alle Tage zugeklappt.
- **Mehr Gewicht muss man sehen:** „+10 kg“ am Satz und in der Übungsliste auf „Heute“. Mehr Wiederholungen bekommen keine Marke, das wäre fast immer so.
- **Reserve ist freiwillig**, gut erreichbar und gehört immer zu genau einem Satz. Ohne Eintrag darf die Rechnung den Zielwert annehmen. Die Reserve selbst bleibt unbekannt.
- **Wenig Bewegung beim Abhaken:** Innerhalb einer Übung scrollt die Seite nur, wenn der nächste Satz sonst verdeckt wäre. Nach der letzten Wiederholung einer Übung steht die nächste immer an derselben Stelle.
- **Ein beendetes Training kommt nie zurück, ein angefangenes ist nach dem Schließen wieder da** (`resumeWorkout`, eigene Datenbank `kilo-active-workout`).
- **Die Reihenfolge läuft weiter** (`weekSchedule.ts`): Die Trainingstage kommen aus dem Plan, was darauf liegt, folgt dem, was wirklich trainiert wurde. Ausgelassenes fällt nicht still weg, es schiebt den Rest nach hinten. Ein Training an einem freien Tag bringt die Woche zurück auf den Plan. Nie zweimal dieselbe Körperhälfte an zwei Tagen hintereinander, außer der Plan oder der Nutzer will es. Einträge der zweiten Sportart verschieben sich dabei nie.
- **Pausensignal** muss über Musik hörbar sein und auch kommen, wenn der Bildschirm aus ist.
- **Am Ende des Trainings** schlägt die Scheibe hörbar an der Stange an (`plateSound.ts`), einmal und mit eigenem Schalter. Mehr Töne gibt es nicht. Was der Finger trifft, gibt sofort nach (`press.ts`).
- Im Training kann man Übungen tauschen, „Jetzt machen“, „Später machen“, die ganze Reihenfolge ziehen („Reihenfolge ändern“, nur für heute) und einen Aufwärmsatz hinzufügen. Übungslisten sind alphabetisch.
- **Zweite Sportart** (etwa BJJ): einmal je Termin fragen, drei gleichwertige Antworten, danach nie wieder.
- **Entlastung** schaltet Kilo nie von selbst ein. Vorgeschlagen wird sie erst, wenn mindestens zwei Übungen nachlassen.

## Gestaltung „Hantelscheibe“
Der Nutzer mag dieses Aussehen sehr, also nicht umbauen. Einzelheiten: `docs/DESIGN.md`.
- Jeder Trainingstag ist eine Hantelscheibe in eigener Farbe (`src/design/tags.ts`), die Woche ist die Stange. Farbe sagt nur, **welcher** Tag, nie wie gut. Der Name steht immer dabei.
- Geplant = Eisen mit farbigem Rand, erledigt = volle Farbe, offen = dünner Stahlrand, nie rot.
- Eckig = Wert, rund = Haken. Hauptaktion in der Tagesfarbe gefüllt, weitere umrandet, Nebensachen als unterstrichener Text.
- Archivo, breit und fett (`cast`) nur für Namen, große Zahlen und die Uhr. Ecken 3 px, Trennung durch Linien und Abstand.
- Immer dunkel. Text ≥ 13 px, Tippziele ≥ 44 px, bedienbar bei 320 px Breite und 200 % Schrift. Kontraste prüft `design.test.ts`.

## Wörter
Training (nicht Einheit), Reserve (nicht RIR), geschätztes Maximum (nicht 1RM), Entlastung (nicht Deload), Sätze pro Muskel (nicht Volumen), Kein Fortschritt (nicht Plateau), Arbeitssatz, Aufwärmsatz, flexibel (Training ohne festen Tag), Studio, Sicherung (nicht Backup), Überspringen.

## Programmieren mit Claude Code und Codex
- **Einstieg.** Zweig, lokale Änderungen, betroffene Aufrufer und Tests prüfen. Fremde Arbeit erhalten. Bei größeren Änderungen vorab knapp festlegen, woran Erfolg und ein möglicher Irrtum erkennbar sind.
- **Umsetzung.** Bestehende Muster nutzen. Die Ursache mit einer überschaubaren Änderung beheben, einschließlich Fehlerpfad. Umbauten und neue Abhängigkeiten nur mit konkretem Nutzen für die Aufgabe.
- **Gegenprobe.** Fehler möglichst vorab nachstellen. Sollwert unabhängig bestimmen, gezielt testen, dann die Projektprüfungen ausführen. Tests nie für ein grünes Ergebnis abschwächen. Abschließend den gesamten Diff auf Nebenwirkungen, fremde Dateien und vertrauliche Daten prüfen.
- **Früh hinweisen.** Bei erheblichen Risiken, widersprüchlichen Anforderungen oder fehlenden Belegen kurz Auswirkung und Empfehlung nennen. Bestehende Fehler von neuen trennen. Nur bei relevanten offenen Entscheidungen oder nötiger Freigabe nachfragen.
- **Kontext.** Nur relevante Ausschnitte laden. Nach zwei Fehlversuchen am selben Problem die Annahmen neu prüfen und bei Bedarf einen frischen Chat anbieten. Übergabe mit Ziel, Zweig und Commit, lokalen Änderungen, kleinstem Beispiel, Prüfstand und nächstem Schritt. Den Chat nie eigenmächtig leeren.
- **Beispiel.** Bei Gewichtsänderungen den erwarteten Satz unabhängig bestimmen. Für dasselbe Gerät müssen Anzeige, gespeicherter Satz und nächster Vorschlag zusammenpassen. Als Gegenprobe ein anderes Studio mit abweichenden Gewichten einfügen.

## Technik
- React 19, TypeScript strict, Vite, Tailwind 4, Dexie, Lucide, vite-plugin-pwa, Vitest. Neue Abhängigkeiten nur mit Grund.
- `src/engine` reine Logik ohne React (Tests Pflicht), `src/db` Speicher, `src/services` Browserfunktionen, `src/features` Seiten, `src/design` Scheibe, Stange, Farben. Regeln und Schwellen: `docs/TECHNIK.md`, **vor Änderungen an der Steigerung lesen**.
- **Nie ändern:** Datenbankname `kilo-strength-db`, Aufbau der Sicherung (`exportDatabaseAsJson`), Tabellennamen. Klarheit liest beides (`src/utils/apps.js` dort). Neue Tabellen dort nachtragen.
- Schema nur über eine neue `version()`, nie destruktiv. Gelöschtes bekommt `isDeleted`. Entfernte Felder (`pauseRanges`, `weeklyExternalTarget`, `jointFlag`, `sessionNote`) werden weiter gespeichert.
- Gewichte immer auf echte Gerätestufen runden (`snapToDeviceWeight`), nie auf 0 kg, nie über das Gerätelimit.
- Tage sind lokale `YYYY-MM-DD`-Schlüssel, die Woche beginnt am Montag. Tests decken Zeitumstellung und Jahreswechsel ab.
- **Kein eigener Server, kein Tracking.** Die Sicherung in die eigene Nextcloud macht Klarheits eingebettete Seite (`src/services/cloudSync.ts`), nur in eine Richtung. Geladen wird nur von Hand.
- Alle Apps unter `skavos.github.io` teilen sich Speicher und Cache: nur Eigenes anfassen.

## Prüfen
- Vor jedem Commit: `npm test`, `npm run build`.
- Nach Änderungen an der Oberfläche oder am Training zusätzlich `npm run test:ui -- --project=chromium`. Firefox läuft nach dem Push auf GitHub, den Lauf abwarten.
- Nach Änderungen an der Steigerung zusätzlich `npm run test:deep`, nach größeren `npm run test:mutation` (`docs/TECHNIK.md`, Abschnitt 4).

## Wo steht was
- `README.md`: was Kilo kann, Aufbau, Befehle
- `docs/DESIGN.md`: Aussehen, was wo steht und warum
- `docs/TECHNIK.md`: Datenmodell, Steigerung, Auswertung, alle Schwellen
- `docs/PLAN.md`: Prioritäten, Stand und Weg zur Veröffentlichung. **Neue Ideen hier eintragen.**
- `docs/UMSETZUNG.md`: Abläufe, offene Fälle, Prüfkriterien und Spielraum für eigene Lösungen.
- `docs/ENTSCHEIDUNGEN.md`: Entscheidungen, Entferntes, Studien. **Vor einer Änderung den Abschnitt zum Bereich lesen.**
