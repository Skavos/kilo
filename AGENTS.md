# AGENTS.md – Kilo

Derzeit persönliche PWA fürs Krafttraining (Android, GitHub Pages). Oberfläche deutsch, Code und Kommentare englisch. Training funktioniert offline. Die Daten bleiben lokal, eine Sicherung ist optional.

## Leitidee
**Im Studio nichts überlegen müssen.** Kilo weiß, was dran ist, schlägt das nächste passende Gewicht vor und zeigt, ob man stärker wird. Alles andere ist Nebensache.

## Weiterarbeiten an Kilo
Laufende Arbeit zuerst sichern und im vereinbarten Umfang abschließen. Für „weiter“ gilt der [nächste Schritt im Plan](docs/PLAN.md#nächster-schritt). Nur die zugehörigen Prüfaufgaben in [UMSETZUNG](docs/UMSETZUNG.md) nachschlagen. Die [Gestaltung](docs/DESIGN.md#bausteine) steht. Neue Varianten nur bei einem konkreten Problem. Der Plan allein gibt weder Änderungen noch eine Veröffentlichung frei.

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
- **Sichtbare Änderungen** vor größeren Umbauten als Bild zeigen (hell, dunkel, kleines Handy). Bei offener Grundsatzfrage wenige unterscheidbare Varianten mit Empfehlung anbieten. Nach einer Entscheidung am gewählten Entwurf testen und nur bei einem konkreten Problem erneut vergleichen.
- **Git:** Oft arbeiten mehrere Chats gleichzeitig. Vor dem Anfangen und vor jedem Push `git fetch` und `origin/main` zusammenführen, nie überschreiben, nie force-push. Ein Push auf `main` geht sofort aufs Handy: nur, wenn der Nutzer es in diesem Chat erlaubt hat. Danach den Lauf in GitHub Actions abwarten und Bescheid sagen, wenn es online ist. Commits deutsch: was sich ändert und warum.
- **Öffentliches Repo:** nie echte Daten, Namen, Adressen (auch nicht von Nextcloud oder Worker), Schlüssel oder Persönliches aus Chats in Code, Tests, Bildern oder Doku.
- **Doku mitziehen:** Ändert sich eine Regel, hier den alten Satz ersetzen, keinen zweiten anhängen. Gründe und Verworfenes gehören nach `docs/ENTSCHEIDUNGEN.md`. Diese Datei bleibt unter 200 Zeilen.

## Aussehen und Texte (in allen Apps gleich)
- **Kein KI-Look, der wichtigste Wunsch:** keine Floskeln, keine Erklärtexte zur Oberfläche, keine Verläufe, Schatten, Pillen, Kästen um alles oder farbigen Balken links, keine Allerweltsschrift, kein Creme mit Terrakotta, kein Lila. Das Aussehen kommt aus der Sache der App: eigen, aber schlicht und ruhig.
- **Gleiches gleich, Verschiedenes verschieden**, im Aussehen und in den Wörtern. Jede Funktion hat genau einen Platz und einen Namen.
- **SEEV** (Salience, Effort, Expectancy, Value): Häufiges und Wichtiges auffällig und nah am Daumen, Seltenes weiter weg oder zugeklappt, alles dort, wo man es erwartet. **CRAP** (Contrast, Repetition, Alignment, Proximity) für die Anordnung.
- **Nicht überladen:** eine gefüllte Hauptaktion je Seite, höchstens ein Hinweis, nichts zweimal sagen, kein Scrollen wegen ein paar Punkten. Aber nie etwas verstecken, das der Nutzer geplant oder eingetragen hat.
- **Nichts ändert sich still:** Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf oder in der Rückmeldung. Bei umkehrbaren Änderungen „Rückgängig“ anbieten. Vor dem Ersetzen eigener Daten ohne sicheren Rückweg erst bestätigen lassen. Nichts taucht plötzlich auf oder verschwindet, ohne dass man sieht, warum.
- **Keine Verwaltung:** Die App schlägt vor, der Nutzer wählt. Wenige Begriffe, keine Frage, die die App selbst beantworten kann, kein Druck durch etwas, das gerade nicht geht.
- **Belohnen statt bestrafen:** keine Tages-Serien, keine Münzen, kein Schuldgefühl, nie Rot für Versäumtes. Nichts beschönigen und nichts behaupten, was nicht stimmt.
- **Texte:** kurz, alltägliches Deutsch, keine halben Übersetzungen, kein Zuspruch. Wörter statt Zeichenfolgen. Keine „→“, „…“, „·“, „✓“ oder Gedankenstriche als Satzzeichen. Ein Haken am erledigten Satz oder ein Öffnungspfeil am Namen darf den Text ergänzen.

## Kilo: was der Nutzer will
- **„Heute“ bleibt leer genug:** Woche, die Übungen des Tages mit ihrem Gewicht, „Anpassen“, ein Startknopf. Die Woche ist ein Kalender mit Datum. Der Startknopf steht immer an derselben Stelle ganz unten, ein Hinweis steht darüber und schiebt ihn nie weg.
- **Fortschritt mit wenig Text:** Tatsächliche Sätze, Schätzwerte und nächste Vorgabe unterscheiden. Der wirklich geschaffte Satz steht groß, das geschätzte Maximum klein über der Kurve. „Fortschritt“ zeigt zuerst alle Übungen mit ihrer Linie, dahinter ist der Zeitverlauf das einzige Bild. „Nächstes Mal“ ist genau das, was das Training dann verlangt. Im Plan die Tagesübersicht kompakt halten.
- **Mehr Gewicht muss man sehen:** ein Pfeil mit dem Unterschied vor dem Satz und in der Übungsliste auf „Heute“. Ist es gleich, steht nichts da. Mehr Wiederholungen stehen erst nach dem Satz da, weil sie fast immer steigen. Gold bekommt nur ein echter Rekord (`records.ts`). Mehr Auszeichnungen gibt es nicht.
- **Reserve ist freiwillig**, gut erreichbar und gehört immer zu genau einem Satz. Ohne Eintrag darf die Rechnung den Zielwert annehmen. Die Reserve selbst bleibt unbekannt.
- **Im Training** bleiben Übung, nächster Satz und Hauptaktion eindeutig, auch nach Unterbrechungen. Alles Seltene liegt hinter dem Namen der Übung. Details in [DESIGN](docs/DESIGN.md#trainingsansicht).
- **Aufwärmsätze kommen von selbst mit Gewicht** (auf Wunsch, `warmupsOf`), aber nur, wo sie nötig sind: zwei bei der ersten großen Übung, einer, wenn ein Muskel an dem Tag zum ersten Mal drankommt. Wer im Plan 0 wählt, behält 0.
- **Pause:** Der Ton ist das Wichtigste, meist mit Kopfhörern, und muss verlässlich kommen, auch in einer späteren APK. Die Uhr ist Stilmittel, sie wird nicht weiter ausgebaut.
- **Minimum zuerst:** Mehrere Studios funktionieren und bleiben, wie sie sind. Dort nichts ausbauen.
- **Ein beendetes Training kommt nie zurück, ein angefangenes ist nach dem Schließen wieder da** (`resumeWorkout`, eigene Datenbank `kilo-active-workout`).
- **Die Reihenfolge läuft weiter** (`weekSchedule.ts`): Die Trainingstage kommen aus dem Plan, was darauf liegt, folgt dem, was wirklich trainiert wurde. Ausgelassenes fällt nicht still weg, es schiebt den Rest nach hinten. Ein Training an einem freien Tag bringt die Woche zurück auf den Plan. Nie zweimal dieselbe Körperhälfte an zwei Tagen hintereinander, außer der Plan oder der Nutzer will es. Einträge der zweiten Sportart verschieben sich dabei nie.
- **Pausensignal** mit Musik und gesperrtem Bildschirm am echten Handy prüfen. Grenzen der PWA und Hörtest in [UMSETZUNG](docs/UMSETZUNG.md#hörtest-am-handy).
- **Am Ende des Trainings** steht dieselbe Liste wie auf „Heute“ abgehakt da, mit bestem Satz und dem, was besser war, jede Übung einmal. Die Haken kommen nacheinander, jeder mit einem weichen Klick, zuletzt tiefer der Tag in der Woche (`landing.ts`, `plateSound.ts`, eigener Schalter). Beim Öffnen ist Kilo stumm. Mehr Töne gibt es nicht. Was der Finger trifft, gibt sofort nach (`press.ts`).
- Im Training kann man Übungen ersetzen, „Jetzt machen“, „Später machen“, die Reihenfolge am Griff ziehen (nur für heute) und Sätze, Aufwärmsätze und Übungen hinzufügen. Was über den Plan hinausging, lässt sich am Ende einzeln übernehmen. Übungslisten sind alphabetisch.
- **Zweite Sportart** (etwa BJJ): einmal je Termin fragen, drei gleichwertige Antworten, danach nie wieder.
- **Entlastung** schaltet Kilo nie von selbst ein. „Heute“ bietet sie nur an, wenn mindestens ein Drittel der Übungen klar schwächer wurde. Zu einer einzelnen Übung kein Rat, und Kilo behauptet nie Müdigkeit.

## Gestaltung „Hantelscheibe“
- **Die Scheibe steht nur im Training** (auf Wunsch): groß und angeschnitten neben dem Gewicht, jeder Satz ein Stück am Rand, dünn ist offen, voll ist geschafft. Nirgends sonst als Schmuck wiederholen, überall sonst heißt ein Haken geschafft. Der Plan steht in der Reihenfolge der Woche. Tagesname und Zustand auch ohne Farbunterschied verständlich halten. Keine Warnfarbe für Versäumtes.
- **Ruhige Flächen auf dunklem Eisen, Farben mit fester Bedeutung:** Weinrot = Gewicht, Geschafftes und die eine Hauptaktion, Blau = Wiederholungen, Grün = Pause, Gold = Rekord, Weiß = gerade dran. Nie ein Kasten im Kasten. Schrift Heros (freie Helvetica), eigene Zeichen neben dem Wort. Tabelle in [DESIGN](docs/DESIGN.md#bausteine). Der Nutzer mag diese Richtung ausgesprochen gern, also nicht umbauen.
- **Aufbau:** unten Heute, Plan, Fortschritt mit Zeichen und Wort, im Training ausgeblendet. Keine zweite Leiste zum Umschalten: eine Übersicht, dahinter Seiten mit Pfeil zurück. Einstellungen oben rechts auf „Heute“.
- Eine klare Hauptaktion, Änderungen am betreffenden Wert, seltene Aktionen im passenden Menü. Keine Reihe unterstrichener Nebenaktionen. Zahlen lesbar und ruhig, Schrift lokal verfügbar.
- Dunkle App, helle Entwürfe nur zum Vergleich. Text ≥ 13 px, Tippziele ≥ 44 px, bedienbar auch bei 320 px Breite mit 200 % Schrift. Kontraste und tatsächliche Sichtbarkeit prüfen.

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
- React 19, TypeScript strict, Vite, Tailwind 4, Dexie, vite-plugin-pwa, Vitest. Neue Abhängigkeiten nur mit Grund.
- `src/engine` reine Logik ohne React (Tests Pflicht), `src/db` Speicher, `src/services` Browserfunktionen, `src/features` Seiten, `src/design` Scheiben und Zeichen. Regeln und Schwellen: `docs/TECHNIK.md`, **vor Änderungen an der Steigerung lesen**.
- **Nie ändern:** Datenbankname `kilo-strength-db`, Aufbau der Sicherung (`exportDatabaseAsJson`), Tabellennamen. Klarheit liest beides (`src/utils/apps.js` dort). Neue Tabellen dort nachtragen.
- Schema nur über eine neue `version()`, nie destruktiv. Gelöschtes bekommt `isDeleted`. Alte Felder (`pauseRanges`, `weeklyExternalTarget`, `jointFlag`) erhalten. Satznotizen (`sessionNote`) bleiben im Verlauf und beim Datenaustausch erhalten.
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
