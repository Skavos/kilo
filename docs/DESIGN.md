# Gestaltung „Hantelscheibe“

Wie Kilo aussieht und wo was steht. Was entfernt wurde, die Studien und was geprüft ist: [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md).

## Die Idee

Jeder Trainingstag ist eine Hantelscheibe, die Woche ist die Stange. Der Rand der großen Scheibe gliedert sich nach Satzzahl. Beim Abschluss fährt die Scheibe auf die Stange. Das ist der besondere Moment. Im Training selbst lenkt die Stange den Blick auf die aktuelle Übung.

**Zwei Maßstäbe auseinanderhalten.** In der Woche steht eine Scheibe für einen Trainingstag. Im Training steht eine Gruppe für eine Übung und eine kleine Scheibe für einen Satz. Die aktuelle Position muss auch nach dem Wiederöffnen erkennbar sein.

## Bausteine

| Baustein | Ziel für die gewählte Fassung | Bestand bei `2743589` |
| --- | --- | --- |
| Farbe | Weinrot als durchgehender Akzent, dunklere Töne für die Pause. Kein Farbcode für Erfolg, Warnung oder Gewicht. | Eisen `#191816`, Kreide `#f2eee4`, Stahl `#8e897d`, sechs Tagesfarben in `src/design/tags.ts`. |
| Woche | Wochentag und Tagesname bzw. Kürzel eindeutig zuordnen. Umriss für geplant, Füllung für erledigt, Stahl für offen. Auch ohne Farbe testen. | Unterschiedliche Tagesfarben begleiten einen Tag durch die App. |
| Navigation | Heute, Plan, Fortschritt als Wörter. Aktuellen Bereich durch zusätzliche Markierung und programmatisch erkennbar machen. | Text und Symbole. |
| Aktionen | Eine deutliche Hauptaktion. Übungsname und aufklappbarer Wert jeweils als ganze Fläche bedienbar. Seltenes am passenden Objekt bündeln. | Tagesfarbe, Umriss und unterstrichene Textaktionen. |
| Schrift und Maße | Große, stabile Ziffern für Gewicht und Restzeit. Dezimalstellen und Einheiten lesbar halten. Lokale Schrift, Text ab 13 px, Tippziele ab 44 px, meist 48 px. | Archivo variabel, breite fette Namen und Zahlen, Ecken 3 px. |

**Bei der Übernahme** die echten Farbtöne, Schriftdatei und Lizenz aus der gewählten Fassung prüfen und hier eintragen. Das Wort Maroon bezeichnet die Farbrichtung. Kein CSS-Farbwort und keine aus Bildern geschätzten Werte übernehmen. Die bisherigen Farbtests bei der Umstellung durch gleichwertige Prüfungen für Text, Scheiben, aktive und inaktive Zustände ergänzen. Wochenansicht, Plan, Training, Abschluss und Verlauf zusammen prüfen. Den Ist-Stand erst nach Integration nachziehen.

## Erste Seite (nur auf einem neuen Handy)

Eine Frage: An welchen Tagen? Dieselbe Stange wie auf „Heute“, jeder Tipp hängt eine Scheibe auf. So ist das Bild der Woche schon bekannt, bevor es gebraucht wird.
Zwei Wege: vorschlagen lassen oder den eigenen Plan eintragen. Der Vorschlag steht sofort fertig da und ändert sich mit Minuten und Geräten, statt erst nach einem Fragebogen zu kommen.
Keine Tour, keine Körperdaten, keine Frage nach der Erfahrung. Mit den voreingestellten Tagen gelangt man über „Plan vorschlagen“ und „Plan nutzen“ zu „Heute“. Der eigene Plan führt in die Bearbeitung.

## „Heute“ (SEEV und CRAP, auf Wunsch entschlackt)

Im Vordergrund stehen der gewählte Tag, die Woche, die Scheibe, die Dauer und der Start. „Übungen“ und „Anpassen“ bleiben die beiden Nebenwege. Am Entwurf prüfen, ob Tag und Status auf der größeren Scheibe auch bei wenig Höhe verständlich bleiben.

- **Wert und Erwartung:** Der Startknopf steht immer an derselben Stelle. Ein Hinweis steht darunter und schiebt ihn nie weg, höchstens einer auf einmal.
- **Aufwand:** „Übungen“ zeigt alles zum Training, auch welches Gewicht steigt. „Anpassen“ enthält Tauschen, Verschieben, Wenig Zeit und Entlastung, alles selten. Wenig Zeit und Entlastung haben dieselben Schalter, und immer gilt nur eines.
- **Nähe und Ausrichtung:** Tag, Name, Umfang und Dauer sind ein Block neben der Scheibe, eine linke Kante.
- **Wiederholung:** „Als Nächstes“ sieht genauso aus, nur kleiner und mit Umriss statt Fläche.
- **Grenzfall:** Beim Start am Dienstag kann das Wochenziel drei betragen, obwohl nur noch zwei Termine geplant sind. Prüfen, ob Ziel, tatsächliche Termine und bereits absolvierte Trainings klar auseinanderzuhalten sind.

## Kraftlinien (Fortschritt, Kraft)

**Ziel:** Die letzte vergleichbare Leistung erkennen, danach die nächste Vorgabe und ihren Grund. Protokollierte Wiederholungen und auf eine gemeinsame Reserve umgerechnete Werte klar auseinanderhalten. Eine einzelne Leistung ist ein Ausgangspunkt. Wo kein Vergleich möglich ist, bleiben Übungswahl und Protokoll trotzdem erreichbar.

**Bestand:** Bei mehreren gewichteten Messpunkten startet der Zeitverlauf. Bei nur einem passenden Messpunkt erscheinen direkt die Kraftlinien. Der Zeitverlauf umfasst die verfügbare Serie, die Kraftlinien höchstens die letzten zwölf geeigneten Termine. Beim Wechsel kann sich der angezeigte Zuwachs ändern. Den Bezugszeitraum und den gewählten Satz erkennbar machen. [Gegenproben](UMSETZUNG.md#gegenproben-zum-bestand).

Gewicht nach oben, Wiederholungen nach rechts. Eine Linie steht für dasselbe geschätzte Maximum. Der gestrichelte Kreis zeigt die nächste Vorgabe. Bei gleicher Reserve liegt 140 kg × 12 im Modell über 145 kg × 9. Die tatsächliche Beziehung schwankt je Mensch und Übung ([Nuzzo u. a.](https://pubmed.ncbi.nlm.nih.gov/37792272/)). [Berechnung](TECHNIK.md#kraftverlauf-plateauts-strengthmapts).

## Die Reihenfolge läuft weiter

Was trainiert wurde, zählt vor dem, was geplant war. Wer etwas auslässt, macht beim nächsten Mal genau dort weiter, auch in der neuen Woche.
Wer einen Tag vorzieht, macht den geplanten Tag frei. Wer zwei Tage vertauscht, sieht sie vertauscht, aber nur dieses eine Mal.
„Offen“ steht an einem vergangenen Tag, bis das Training nachgeholt ist. Was diese Woche keinen Platz mehr hat, steht unter „Anpassen“ bei „Kommt erst nächste Woche“.
An einem freien Tag, an dem ein Training die Woche zurück auf den Plan bringt, steht dort „Dann passt die Woche wieder zum Plan.“

## Reihenfolge im Training

Ein Fenster mit allen offenen Übungen, eine Zeile je Übung, rechts ein Griff. Gezogen wird nur am Griff, damit die Liste normal rollt und nichts aus Versehen wandert.
Im Bestand bedient man den Griff durch Ziehen oder mit den Pfeiltasten. Die zusätzliche Tippalternative ist noch zu prüfen. Die gezogene Zeile ist heller, die anderen rücken zur Seite. Fertige Übungen stehen nicht darin.

## Trainingsansicht

**Gewählte Richtung, Abnahme offen.** Dunkler Grund, Weinrot, gefüllte Satzzustände und die Übung im Mittelpunkt. Die waagerechte Satzfolge bleibt. Oben zeigt die Stange die gesamte Runde, darunter ist der konkrete Satz direkt erreichbar. Keine weitere Variantenserie ohne beobachtetes Problem.

- **Vor dem Satz** Aufwärmen und Arbeit unterscheiden. Aktuelle Last und Wiederholungen dominieren. Sitzposition und letzte Leistung bleiben leiser. Unterschiedliche kommende Gewichte müssen vor dem Heben auffallen.
- **Eintragen** Die Wiederholungswahl ändert nur den offenen Wert. Eine eigene Taste bestätigt genau einen Satz. Bei unveränderter Vorgabe reicht ein Tipp. Bei Abweichung die tatsächliche Auswahl eindeutig vom Ziel abheben. Ob dafür die Werte auch im Knopf nötig sind, prüft die [Aufgabe mit Ziel 8 und Auswahl 7](UMSETZUNG.md#fassung-1-im-hochformat).
- **Übung ändern** Den Übungsnamen mit Öffnungspfeil als Zugang zu Übersicht, Tausch, Verschieben und Zusatzsatz prüfen. Das Gewicht direkt am Wert bearbeiten. Keine zweite Reihe gleich lauter Textlinks. Ziehen am Griff mit Tippalternative anbieten. Ein Wisch allein darf weder buchen noch löschen.
- **Pause** Restzeit zuerst. Den letzten Satz mit Korrektur und freiwilliger Reserve zusammenhalten, darunter die nächste Aufgabe mit Last. Die Taste zum Beenden muss im aktiven Zustand bedienbar wirken. Bei Übungswechsel die nächste Übung nennen.
- **Abschluss** Erst das tatsächliche Ergebnis, danach bei Bedarf [ausgewählte Ergänzungen](UMSETZUNG.md#planübernahme). Scheibe und abschaltbaren Klang erhalten.

**Entscheidungskriterium:** Falsche Einträge, unbemerkte Lastwechsel und verlorene Korrekturen wiegen schwerer als Tippzahl oder Vorliebe. [Kleine Bildschirme und Tastatur](UMSETZUNG.md#belastung) gegenprüfen.

### Frühere Tabellenansicht bei `4619292` (SEEV)

Nach Auffälligkeit, Aufwand, Erwartung und Wert (Wickens). Gleiches sieht gleich aus, Verschiedenes verschieden.

| Was | Wie oft | Darstellung |
| :--- | :--- | :--- |
| Satz abschließen | jeder Satz | großer Knopf unten in der Tagesfarbe, immer am selben Platz. Nach dem letzten Satz steht dort „Training abschließen“ (ein Doppeltipp wird 0,7 s lang ignoriert). |
| Nächster Satz | jeder Satz | die einzige helle Zeile, die einzige mit Schrittknöpfen und dickem farbigem Kreis |
| Reserve | ab und zu | Leiste unten, vom Abhaken bis zum nächsten Satz, auch nach dem allerletzten. Danach steht sie in der Zeile anstelle von „Vorher“ und lässt sich dort antippen. Die Zeile wird dabei nie höher. |
| Mehr Gewicht als letztes Mal | ab und zu | „+10 kg“ fett unter „Vorher“, bis der Satz erledigt ist, und in der Übungsliste auf „Heute“. Fett statt farbig, weil Farbe den Tag meint. Mehr Wiederholungen bekommen keine Marke: Das ist fast jedes Mal so, und was immer da ist, fällt nicht mehr auf. |
| Woher die Zahlen kommen | jede Übung | eine ruhige Zeile unter dem Namen: der Grund oder „Wie letztes Mal, eine Wiederholung mehr.“ |
| Was beim nächsten Mal kommt | je Übung einmal | in der Zeile der fertigen Übung: „Nächstes Mal 70 kg“, heller, wenn es mehr Gewicht ist |
| Studio, Gewichtsstufen | selten | Studio im Menü des Trainings, Stufen im Menü der Übung |
| Pause ändern | selten | unterstrichener Text neben der Uhr |
| Satz, Aufwärmsatz hinzufügen | ab und zu | nebeneinander unter den Sätzen, als unterstrichener Text |
| Satz löschen | sehr selten | hinter der Satznummer |

- **Eckig = Wert, rund = Haken.** Links steht, welcher Satz es ist, rechts, ob er erledigt ist. Der Haken ist eine Scheibe von vorn:
  dünner Stahlrand = offen, dicker farbiger Rand = dran, volle Farbe = erledigt. Er füllt sich in 0,2 s von der Mitte, nur bei echter Änderung.
- **Übung fertig:** Sie klappt zu und die nächste gleitet in 0,26 s an ihren Platz: direkt unter den Kopf, die fertige bleibt als Zeile darüber
  sichtbar. Zuklappen und Scrollen sind eine Bewegung. Gemessen wird erst nach dem Zuklappen (`src/design/focusScroll.ts`),
  sonst scrollt die Seite um die Höhe zu weit, die gerade verschwunden ist.
- Ist für die fertige Übung kein ganzer Platz (kleine Handys), verschwindet sie ganz. Eine halbe Zeile sieht kaputt aus.
- **Innerhalb einer Übung** bewegt sich die Seite nur, wenn der nächste Satz sonst verdeckt wäre.
- **Unter dem Finger** antwortet alles sofort (`src/services/press.ts`): Knöpfe geben nach, Zeilen werden heller, der Haken
  beginnt sich von der Mitte zu füllen.
- **Nach dem Training** fährt die Scheibe auf die Stange der Woche, schlägt an und prallt einmal leicht zurück. Der Klang
  (`src/services/plateSound.ts`) fällt genau auf den Anschlag, ein Test hält beides zusammen.
- **Leeres Training:** Ist nichts abgehakt, heißt der Knopf am Ende „Training verwerfen“. Sonst zählte ein leeres Training in der Woche als erledigt.

## Bewegung

Bewegt wird nur, was gerade kommt oder geht, und nur einmal. Fenster gleiten in 0,22 s von unten herein, der Hintergrund wird in 0,16 s dunkel, „Rückgängig“ kommt in 0,18 s.
Wer auf dem Handy weniger Bewegung eingestellt hat, sieht keine davon.

## Wörter

„Training“ statt Einheit, „in Reserve“ statt RIR, „geschätztes Maximum“ statt 1RM, „Entlastung“ statt Deload, „Sätze pro Muskel“ statt Volumen.
„Sicherung“ heißt überall so, auch in den Einstellungen. Aktionen stehen als Wort da, nicht als Symbol zum Raten.
Keine Pfeile, Punkte oder Haken als Satzzeichen. Hinweise höchstens ein, zwei Zeilen.

## Nichts ändert sich still

Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf, daneben oder in der Rückmeldung.

- **Entlastung** heißt überall so und steht an einer Stelle, unter „Anpassen“: „Aus“, „Nur jetzt“ oder „7 Tage“. Solange die
  sieben Tage laufen, steht das Ende bei jedem Training. Von selbst schaltet Kilo sie nie ein. Die Empfehlung auf „Heute“ erscheint ab zwei nachlassenden Übungen. „Fortschritt“ kann schon bei einer einzelnen Übung auf Entlastung hinweisen.
  Die Wirkung der konkreten Kilo-Entlastung auf den Muskelaufbau ist offen. Keine Garantie geben.
- **Anderes Gewicht als letztes Mal:** Der Grund steht direkt bei der Übung, nicht mehr hinter „…“. Sonst bleibt er im Menü.
- **Wochentag im Plan:** Ist er belegt, tauschen beide Tage, mit „Rückgängig“. Vorher verlor einer still seinen festen Tag,
  und alles, was diese Woche verschoben war, sprang zurück.
- **Neuer Plan:** „Trainingstage pro Woche“ setzt auch das Wochenziel, und das steht dort. Die Einstellung nennt die Tage des Plans.
- **Zweite Sportart:** Der Hinweis auf schwere Beine erscheint nur, solange der Termin noch kommt. Dass Sparring den Griff ermüdet, steht bei der Übung, die es betrifft.
- **Hinweis ausblenden** gilt auch nach dem Schließen der App: 2 Tage (Trainingstage in Folge), 14 Tage (Entlastung), 28 Tage (Termin).
- **Bestwert** heißt es erst ab einem Prozent und einem Kilo mehr. Darunter schwankt die Schätzung von Tag zu Tag.

## Hinweis auf die Sicherung

Höchstens einmal im Monat, nur unter einem erledigten Training, nie davor. „Hinweis ausblenden“ gibt 30 Tage Ruhe. „Sicherung ansehen“ führt zu
den Einstellungen (`src/engine/backupHint.ts`). Sichert Klarheit Kilo in Nextcloud, kommt der Hinweis nicht mehr.

Oben neben dem Zahnrad steht dann ein Symbol: Pfeile = sichert gerade, Wolke mit Haken = gesichert, durchgestrichene Wolke = offline
oder es klappt nicht. Ein Tipp darauf öffnet die Einstellungen, dort steht es in Worten.
