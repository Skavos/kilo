# Design „Hantelscheibe“ und Funktionsprüfung (v3.0, Dezember 2026)

Dieses Dokument gilt für Aussehen, Wörter und Funktionsumfang. Wo ältere Dokumente etwas anderes sagen
(Grün als Akzent, Systemschrift, `#0D0D0F`, „RIR“, 28-Tage-Quote), gilt dieses hier.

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

## „Heute“ (SEEV und CRAP, auf Wunsch entschlackt)

Eine Frage: Was trainiere ich, und los. Von oben nach unten: die Woche, der Tag mit Scheibe, **ein** Knopf, zwei Nebenwege.

- **Wert und Erwartung:** Der Startknopf steht immer an derselben Stelle. Ein Hinweis steht darunter und schiebt ihn nie weg, höchstens einer auf einmal.
- **Aufwand:** „Übungen“ zeigt alles zum Training, auch welches Gewicht steigt. „Anpassen“ enthält Verschieben und Entlastung, beides selten.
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

## Die Woche folgt dem Training

Was trainiert wurde, zählt vor dem, was geplant war (`resolveWeekPlacement`). Wer einen Tag vorzieht, macht den geplanten Tag frei.
Wer zwei Tage vertauscht, sieht sie vertauscht. „Offen“ ist nur, was diese Woche wirklich fehlt.

## Im Training: was wo steht (SEEV)

Nach Auffälligkeit, Aufwand, Erwartung und Wert (Wickens). Gleiches sieht gleich aus, Verschiedenes verschieden.

| Was | Wie oft | Darstellung |
| :--- | :--- | :--- |
| Satz abschließen | jeder Satz | großer Knopf unten in der Tagesfarbe, immer am selben Platz. Nach dem letzten Satz steht dort „Training abschließen“ (ein Doppeltipp wird 0,7 s lang ignoriert). |
| Nächster Satz | jeder Satz | die einzige helle Zeile, die einzige mit Schrittknöpfen und dickem farbigem Kreis |
| Reserve | ab und zu | Leiste unten, vom Abhaken bis zum nächsten Satz, auch nach dem allerletzten. Danach steht sie in der Zeile anstelle von „Vorher“ und lässt sich dort antippen. Die Zeile wird dabei nie höher. |
| Mehr Gewicht als letztes Mal | ab und zu | „+10 kg“ fett unter „Vorher“, bis der Satz erledigt ist, und in der Übungsliste auf „Heute“. Fett statt farbig, weil Farbe den Tag meint. Mehr Wiederholungen bekommen keine Marke: Das ist fast jedes Mal so, und was immer da ist, fällt nicht mehr auf. |
| Pause ändern | selten | unterstrichener Text neben der Uhr |
| Satz, Aufwärmsatz hinzufügen | ab und zu | nebeneinander unter den Sätzen, als unterstrichener Text |
| Satz löschen | sehr selten | hinter der Satznummer |

- **Eckig = Wert, rund = Haken.** Links steht, welcher Satz es ist, rechts, ob er erledigt ist. Der Haken ist eine Scheibe von vorn:
  dünner Stahlrand = offen, dicker farbiger Rand = dran, volle Farbe = erledigt. Er füllt sich in 0,2 s von der Mitte, nur bei echter Änderung.
- **Übung fertig:** Sie klappt zu und die nächste gleitet in 0,26 s an ihren Platz: direkt unter den Kopf, die fertige bleibt als Zeile darüber
  sichtbar. Zuklappen und Scrollen sind eine Bewegung. Gemessen wird erst nach dem Zuklappen (`src/design/focusScroll.ts`),
  sonst scrollt die Seite um die Höhe zu weit, die gerade verschwunden ist.
- **Innerhalb einer Übung** bewegt sich die Seite nur, wenn der nächste Satz sonst verdeckt wäre.

- **Leeres Training:** Ist nichts abgehakt, heißt der Knopf am Ende „Training verwerfen“. Sonst zählte ein leeres Training in der Woche als erledigt.

## Weniger Funktionen

Mehr Funktionen wirken beim Aussuchen gut und stören beim Benutzen
([Thompson, Hamilton und Rust 2005](https://acawiki.org/Feature_Fatigue:_When_Product_Capabilities_Become_Too_Much_of_a_Good_Thing)).

| Entfernt | Grund |
| :--- | :--- |
| 28-Tage-Quote und Kennzahl-Kacheln | sagte dasselbe wie die Woche, nur abstrakter |
| „Pausen und Urlaub“ eintragen | wirkte nur auf diese Quote |
| Wochenziel für BJJ | hatte keine Wirkung mehr |
| Notiz für einen einzelnen Tag | die dauerhafte Notiz pro Übung reicht; alte Tagesnotizen bleiben lesbar |
| Satz zwischen Aufwärm- und Arbeitssatz umschalten | Aufwärmsätze werden direkt hinzugefügt |
| Hinweis „Gewicht senken?“ mitten im Satz | dieselbe Information steuert schon das nächste Training |
| Reihenfolge-Vorschlag im Plan | der Plan-Assistent sortiert bereits, einzelne Übungen lassen sich schieben |
| Tabelle „Das schaffst du etwa“ und Erklärtexte im Fortschritt | stand schon in den Kraftlinien, machte den Bildschirm voll |
| Reserve vom letzten Mal in der Spalte „Vorher“ | zählt in der Berechnung weiter, stört aber beim Training |

Verschoben: „Studios“ steht in den Einstellungen. Bildschirm anlassen auch.
Alle alten Daten und Sicherungen bleiben gültig, entfernte Felder werden weiter gespeichert.

## Warum das Übrige bleibt

- **Eintragen und Fortschritt sehen:** Wer Fortschritt festhält, erreicht Ziele eher (138 Studien, d = 0,40,
  [Harkin u. a. 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/)).
- **Reserve ist freiwillig:** Menschen unterschätzen im Schnitt um etwa eine Wiederholung, was noch ginge
  ([Halperin u. a. 2022](https://pubmed.ncbi.nlm.nih.gov/34542869/)). Gut genug zum Feinjustieren, nicht als Pflicht.
- **Sätze pro Muskel, mittrainierte halb gezählt:** angelehnt an
  [Pelland u. a. 2024](https://sportrxiv.org/index.php/server/preprint/view/460) (Vorabdruck). 10 bis 16 ist eine Orientierung, keine Grenze.
- **Kraft wächst anfangs schnell, dann langsamer** ([Latella u. a. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7448836/)).
  „Gleich geblieben“ ist deshalb kein Fehler und wird ruhig gezeigt.
- Keine Serien, Punkte, Abzeichen oder Ranglisten.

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

## Geprüft

Mit Beispieldaten (11 Wochen, 879 Sätze) in Chromium: Training von Anfang bis Ende, tauschen, verschieben, nachtragen,
Plan ändern, Sicherung in leere App laden, angefangenes Training aus der alten Version. Dazu 320, 360 und 384 px,
Schrift auf 200 %, axe, offline, etwa zwei Jahre Daten bei vierfach gebremstem Prozessor.
Nicht geprüft: TalkBack und Vorlesen am echten Gerät, andere Menschen als Testpersonen.

## Hinweis auf die Sicherung

Höchstens einmal im Monat, nur unter einem erledigten Training, nie davor. „Hinweis ausblenden“ gibt 30 Tage Ruhe. „Sicherung ansehen“ führt zu
den Einstellungen (`src/engine/backupHint.ts`). Sichert Klarheit Kilo in Nextcloud, kommt der Hinweis nicht mehr.

Oben neben dem Zahnrad steht dann ein Symbol: Pfeile = sichert gerade, Wolke mit Haken = gesichert, durchgestrichene Wolke = offline
oder es klappt nicht. Ein Tipp darauf öffnet die Einstellungen, dort steht es in Worten.
