# Gestaltung „Hantelscheibe“

Wie Kilo aussieht und wo was steht. Was entfernt wurde, die Studien und was geprüft ist: [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md).

## Die Idee

Jeder Trainingstag ist eine Hantelscheibe, die Woche ist die Stange.

- **Geplant** = Eisen mit farbigem Rand. **Erledigt** = volle Farbe. **Offen** = dünner Stahlrand, nie rot markiert.
- Der Rand der Scheibe hat so viele Kerben wie der Tag Sätze. Groß und mit Zahl steht sie nur auf dem Abschluss, dort ist sie der Lohn.
- Nach dem Training schiebt sich die Scheibe auf die Stange der Woche.
- Dieselbe Farbe begleitet den Tag überall: Woche, Training, Plan, Fortschritt.

Vorbild sind Wettkampfscheiben, deren Farben die IWF festlegt. Trainingsscheiben dürfen schwarz sein und nur einen
farbigen Rand tragen. In Kilo steht die Farbe für den Tag, nicht für ein Gewicht. Deshalb steht immer ein Name dabei.

## Bausteine

| Baustein | Regel |
| :--- | :--- |
| Schrift | Archivo, eine Datei, lokal. Breit und fett (`cast`) nur für Namen, große Zahlen und die Uhr, wie gegossene Schrift auf Eisen. Alles andere normal breit. |
| Farben | Eisen `#191816`, Kreide `#f2eee4`, Stahl `#8e897d`. Tagesfarben Blau, Gelb, Rot, Grün, Weiß, Stahl (`src/design/tags.ts`). Kontraste prüft `design.test.ts`. |
| Hauptaktion | gefüllt in der Tagesfarbe, eine pro Bildschirm |
| Weitere Aktion | Umriss; Nebensachen als unterstrichener Text |
| Auswahl | Kreide gefüllt = gewählt, Umriss = nicht gewählt. Schalter folgen derselben Regel. |
| Ecken, Flächen | 3 px, keine Schatten, keine Karten, Trennung durch Linien und Abstand |
| Größen | Text mindestens 13 px, Ziele mindestens 44 px, meist 48 px und mehr |

## Erste Seite (nur auf einem neuen Handy)

Eine Frage: An welchen Tagen? Dieselbe Stange wie auf „Heute“, jeder Tipp hängt eine Scheibe auf. So ist das Bild der Woche schon bekannt, bevor es gebraucht wird.
Zwei Wege, gleich viel Aufwand: vorschlagen lassen oder den eigenen Plan eintragen. Der Vorschlag steht sofort fertig da und ändert sich mit Minuten und Geräten, statt erst nach einem Fragebogen zu kommen.
Keine Tour, keine Körperdaten, keine Frage nach der Erfahrung. Mit zwei Tipps ist man auf „Heute“.

## „Heute“ (SEEV und CRAP, auf Wunsch entschlackt)

Eine Frage: Was trainiere ich, und los. Von oben nach unten: die Woche, der Tag mit Scheibe, **ein** Knopf, zwei Nebenwege.

- **Wert und Erwartung:** Der Startknopf steht immer an derselben Stelle. Ein Hinweis steht darunter und schiebt ihn nie weg, höchstens einer auf einmal.
- **Aufwand:** „Übungen“ zeigt alles zum Training, auch welches Gewicht steigt. „Anpassen“ enthält Tauschen, Verschieben, Wenig Zeit und Entlastung, alles selten. Wenig Zeit und Entlastung haben dieselben Schalter, und immer gilt nur eines.
- **Nähe und Ausrichtung:** Tag, Name, Umfang und Dauer sind ein Block neben der Scheibe, eine linke Kante.
- **Wiederholung:** „Als Nächstes“ sieht genauso aus, nur kleiner und mit Umriss statt Fläche.
- **Weg sind:** die große Scheibe mit doppelter Zahl, der Satz über steigende Gewichte, drei Nebenknöpfe, Sätze, die nur die Woche wiederholten.

## Kraftlinien (Fortschritt, Kraft)

Zuerst steht der Zeitverlauf, weil man ihn ohne Erklärung lesen kann. Die Kraftlinien sind einen Tipp entfernt.

Gewicht nach oben, Wiederholungen nach rechts. Jede Linie verbindet Sätze, für die man etwa gleich stark sein muss.
Darunter steht eine Zeile Legende (zuletzt, nächster Satz), keine Erklärung. Ein Zuwachs wird erst ab zwei Wochen
Abstand behauptet, vorher ist es meist nur das Finden des richtigen Gewichts.
So sieht man, dass 140 kg × 12 mehr ist als 145 kg × 9, was eine reine Gewichtskurve nicht zeigt.
Die Fläche zwischen erster und heutiger Linie ist der Zuwachs, der gestrichelte Kreis der nächste geplante Satz.
Berechnung: `src/engine/strengthMap.ts`. Die Linien sind Schätzungen, der Zusammenhang schwankt von Mensch zu Mensch
und von Übung zu Übung ([Nuzzo u. a. 2024](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10933212/)).

## Die Reihenfolge läuft weiter

Was trainiert wurde, zählt vor dem, was geplant war. Wer etwas auslässt, macht beim nächsten Mal genau dort weiter, auch in der neuen Woche.
Wer einen Tag vorzieht, macht den geplanten Tag frei. Wer zwei Tage vertauscht, sieht sie vertauscht, aber nur dieses eine Mal.
„Offen“ steht an einem vergangenen Tag, bis das Training nachgeholt ist. Was diese Woche keinen Platz mehr hat, steht unter „Anpassen“ bei „Kommt erst nächste Woche“.
An einem freien Tag, an dem ein Training die Woche zurück auf den Plan bringt, steht dort „Dann passt die Woche wieder zum Plan.“

## Reihenfolge im Training

Ein Fenster mit allen offenen Übungen, eine Zeile je Übung, rechts ein Griff. Gezogen wird nur am Griff, damit die Liste normal rollt und nichts aus Versehen wandert.
Der Griff ist das einzige Zeichen dafür. Die gezogene Zeile ist heller, die anderen rücken zur Seite. Fertige Übungen stehen nicht darin.

## Trainingsansicht

**Abgestimmte Richtung B · Übung im Mittelpunkt.** Das aktive Training darf grundlegend neu aufgebaut werden. Archivo, dunkles Eisen, Tagesfarben, Hantelscheiben und die Woche bleiben. Die räumliche Anordnung ist ein Entwurf. Die bestehende Tabellenansicht ist unten zum Vergleich dokumentiert.

- **Vorbereiten** Übungsname und „Aufwärmen 1 von 2“ oder „Arbeitssatz 2 von 3“ geben Orientierung. Gewicht und Wiederholungen groß, mit eigener Einheit und direkter Korrektur. Vorwert leiser daneben. Nach eigener Änderung bleibt der ursprüngliche Vorschlag nachvollziehbar.
- **Abhaken** Eine gut erreichbare Hauptaktion benennt eindeutig, welche Übung, welcher Satz und welche Werte zählen. Normalfall ein Tipp. Frühere Leistung, Vorschlag und bestätigtes Ergebnis bleiben unterscheidbar, auch nach Scrollen und Wiederaufnahme.
- **Pause** Nächste Last bleibt sichtbar. Restzeit und Steuerung kompakt. Letzter Satz samt freiwilliger Reserve und Korrektur zusammenhalten. Das gesamte Protokoll ist mit einem Tipp erreichbar. Abweichende Folgegewichte rechtzeitig sichtbar machen. Kein Zwangsschritt beim Übungswechsel.
- **Abschluss** Erst das tatsächliche Ergebnis, danach bei Bedarf [ausgewählte Ergänzungen](UMSETZUNG.md#planübernahme). Scheibe und abschaltbaren Klang erhalten.

**Vergleich vor dem Umbau.** Gleiche Situation in A (kompakte Tabelle), B und optional C (ein Satz, in der Pause dominiert die Uhr). Beispiel Brustpresse, Satz 1 mit 60 × 10 erledigt, 1:32 Pause, Satz 2 von 3, zuletzt 60 × 9. Jetzt 62,5 einstellen, für Satz 3 übernehmen, Satz 1 korrigieren, kurz unterbrechen. Eine frei gestaltete Alternative ist als Versuch willkommen. Realistische Bilder mit Empfehlung zeigen. Keine zusätzlichen dauerhaften Ansichtsmodi einbauen.

B verliert, wenn abweichende Lasten übersehen werden, Korrekturen umständlicher werden oder mehr falsche Haken entstehen. Erst richtige Zuordnung und selbstständige Wiederaufnahme, danach Tippzahl, Scrollen, Zeit und Vorliebe vergleichen. [Kleine Bildschirme und Tastatur](UMSETZUNG.md#belastung).

### Bestand bei `4619292` (SEEV)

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
  sieben Tage laufen, steht das Ende bei jedem Training. Von selbst schaltet Kilo sie nie ein. Vorgeschlagen wird sie erst,
  wenn mindestens zwei Übungen gleichzeitig nachlassen; ob sie den Muskelaufbau verbessert, ist nicht belegt, in
  [Coleman u. a. 2024](https://peerj.com/articles/16777) tat sie es nicht. Deshalb „kann beim Erholen helfen“.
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
