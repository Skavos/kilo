# Entscheidungen

Was entschieden wurde und warum, damit es nicht noch einmal ausprobiert wird. Regeln stehen in [AGENTS.md](../AGENTS.md), Aussehen in [DESIGN.md](DESIGN.md), Rechenregeln in [TECHNIK.md](TECHNIK.md).
„Nutzer“ heißt: ausdrücklich so gewünscht.

## Was gilt

| Entscheidung | Grund |
| :--- | :--- |
| Jeder Trainingstag ist eine Hantelscheibe, die Woche die Stange | Nutzer: eigenes Aussehen, das nicht nach KI aussieht. Vorbild sind Wettkampfscheiben, deren Farben die IWF festlegt. In Kilo steht die Farbe für den Tag, nicht für ein Gewicht. |
| „Heute“ zeigt nur Woche, Tag und Start | Nutzer: war zweimal zu voll. Verschieben und Entlastung sind selten und liegen hinter „Anpassen“. |
| Hinweise stehen unter dem Startknopf, höchstens einer | Der Knopf soll nie wandern. |
| Reserve freiwillig, immer an einem Satz | Vorher gab es zwei Wege, und beim Knopf unten war unklar, welcher Satz gemeint ist. |
| Ohne Reserve gilt der Zielwert | Sonst bliebe die Steigerung stehen, sobald man nichts einträgt. |
| „+10 kg“ am Satz, keine Marke für mehr Wiederholungen | Mehr Wiederholungen gibt es fast jedes Mal. Was immer da ist, fällt nicht mehr auf. |
| Ausgelassenes wird nachgeholt, die Reihenfolge läuft über die Woche hinaus weiter | Nutzer: „so weitergeht, bis ich alle durch habe“. Vorher begann jede Woche von vorn: Nach zwei ausgelassenen Tagen fiel ein Unterkörpertag still weg, und zwei Oberkörpertage lagen hintereinander. Nachgerechnet über 26 Wochen mit zufälligen Lücken: Das häufigste Training kam vorher im Schnitt 4 bis 13 Mal öfter dran als das seltenste, jetzt höchstens 2 Mal. Dieselbe Körperhälfte lag vorher im Schnitt 2 bis 4 Mal an zwei Tagen hintereinander, jetzt nie. |
| Was trainiert wurde, bestimmt die Woche, nicht gemerkte Tausche | Vorher merkte sich Kilo Tausche. Dadurch wanderten Oberkörper- und Unterkörpertage, und ein angefangenes, verworfenes Training verschob die Woche. |
| Tauschen und Verschieben über „Anpassen“, kein Ziehen in der Woche | Langes Drücken war unsichtbar, die Ziele zu klein, und es gab dasselbe doppelt. |
| „Jetzt machen“ und „Später machen“ an der Übung selbst | „Vorziehen“ musste man bei der falschen Übung öffnen. |
| „Reihenfolge ändern“ als eigene Liste mit Griff zum Ziehen | Nutzer: wollte Übungen im Training frei umordnen. Eine eigene Liste, weil die Übungen im Training zu hoch sind: Man sähe beim Ziehen nur eine davon. Ein sichtbarer Griff statt langem Drücken, weil langes Drücken niemand findet und das Rollen stört. Ohne Ziehen geht es mit „Jetzt machen“, „Später machen“ und den Pfeiltasten. |
| Nach einer Entlastung geht es beim letzten normalen Training weiter | Sonst wirft jede Entlastung zurück. |
| Laufendes Training in IndexedDB | In `localStorage` kam ein beendetes Training nach schnellem Schließen zurück. |
| Leeres Training heißt am Ende „Training verwerfen“ | Es zählte sonst als erledigt. |
| Pausensignal als lauter Dreiklang statt Sinuston | Nutzer: war über Musik nicht zu hören. Gemessen rund 20 dB lauter. |
| Übungslisten alphabetisch, Übungsnamen deutsch | Suchen dauerte zu lange, Namen waren gemischt. |
| Sicherung in die eigene Nextcloud über Klarheit, nur in eine Richtung | Nutzer: nichts von Hand sichern müssen. Kein Abgleich, damit nie ein alter Stand einen neuen überschreibt. |
| Hinweis auf die Sicherung höchstens einmal im Monat, unter einem erledigten Training | Davor stört er. Mit Nextcloud entfällt er. |
| Am Ende des Trainings schlägt die Scheibe hörbar an | Belohnung mit echtem Material statt Lob: Das Training liegt auf der Stange. Was sich sofort gut anfühlt, sagt besser voraus, ob man dranbleibt, als das ferne Ziel ([Woolley und Fishbach](https://www.chicagobooth.edu/media-relations-and-communications/press-releases/implement-immediate-rewards-as-you-pursue-that-long-term-goal), fünf Untersuchungen, eine im Studio). Zu Tönen in Apps sagen sie nichts. In einem Spiel wirkten mittlere Effekte besser als keine und als übertriebene ([Kao 2020](https://www.researchgate.net/publication/339467686_The_Effects_of_Juiciness_in_an_Action_RPG), 3018 Personen). |
| Dieser Klang ist gerechnet, keine Aufnahme | Eine freie Aufnahme von Hantelscheiben war nicht zu bekommen. Gerechnet braucht er keine Datei und keine Lizenz. Ob er echt klingt, muss man hören. |
| Knöpfe antworten sofort auf den Finger (`press.ts`) | Gemessen mit einem Tipp von 60 ms: Vorher war in Chromium und Firefox nichts zu sehen. Am besten wirkt eine Antwort nach 30 bis 85 ms ([Kaaresoja 2016](https://theses.gla.ac.uk/7075/)). Vibrieren hilft hier nicht: Firefox für Android meldet es als möglich, tut aber nichts ([Fehler 1653318](https://bugzilla.mozilla.org/show_bug.cgi?id=1653318)). |

## Entfernt und warum

Mehr Funktionen wirken beim Aussuchen gut und stören beim Benutzen
([Thompson, Hamilton und Rust 2005](https://acawiki.org/Feature_Fatigue:_When_Product_Capabilities_Become_Too_Much_of_a_Good_Thing)).
Nicht wieder einbauen, außer der Nutzer will es. Alte Daten und Sicherungen bleiben gültig.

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
| Große Scheibe mit doppelter Zahl auf „Heute“, Satz über steigende Gewichte | wiederholte nur, was daneben stand |
| Ziehen von Trainings in der Woche | versteckte Geste, dasselbe wie „Verschieben“ |

„Studios“ und „Bildschirm anlassen“ stehen in den Einstellungen.

## Geprüft und verworfen
- **Serien, Punkte, Abzeichen, Ranglisten:** lenken vom Training ab, eine Pause wäre eine Strafe.
- **Reserve als Pflichtfeld:** kostet Zeit im Studio, und die Schätzung liegt ohnehin rund eine Wiederholung daneben.
- **Entlastung von selbst einschalten:** Der Nutzen ist nicht belegt (siehe unten), und nichts soll sich still ändern.
- **Quote in Prozent über 28 Tage:** sagte dasselbe wie die Woche, nur schwerer zu verstehen, und sah nach einer Pause wochenlang schlecht aus.
- **Tresor-App:** nicht mehr nötig, seit Klarheit alles sichert. Alte Tresor-Dateien lassen sich weiter laden.
- **Als APK statt PWA** (Dezember 2026): Die App würde leer starten, Updates kämen nicht mehr von selbst, die Nextcloud-Sicherung über Klarheit ginge nicht mehr, und ab 2027 verlangt Android dafür registrierte Entwickler. Die Rechenlogik bliebe gleich.
- **Strengere CSP nachrüsten:** vom Nutzer als zu viel Aufwand abgelehnt. Kilo lädt nichts von fremden Servern.
- **Ein Ton bei jedem Satz:** rund zwanzigmal im Training, über die eigene Musik. Das nervt, und der Haken sagt es schon.

## Studien und wofür sie stehen
- **Festhalten hilft:** Wer Fortschritt festhält, erreicht Ziele eher (138 Studien, d = 0,40, [Harkin u. a. 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/)). Deshalb Eintragen mit einem Knopf und ein sichtbarer Verlauf.
- **Reserve:** Menschen unterschätzen im Schnitt um etwa eine Wiederholung, was noch ginge ([Halperin u. a. 2022](https://pubmed.ncbi.nlm.nih.gov/34542869/)). Gut zum Feinjustieren, nicht als Pflicht.
- **Sätze pro Muskel, mittrainierte halb gezählt:** angelehnt an [Pelland u. a. 2024](https://sportrxiv.org/index.php/server/preprint/view/460) (Vorabdruck). 10 bis 16 ist Orientierung, keine Grenze.
- **Auslassen und Nachholen:** Bei gleicher Zahl an Sätzen in der Woche macht es kaum einen Unterschied, auf wie viele Tage sie fallen ([Schoenfeld u. a. 2019](https://pubmed.ncbi.nlm.nih.gov/30558493/), 25 Studien). Drei Tage hintereinander brachten ähnlich viel wie drei verteilte ([Yang u. a. 2018](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6015912/), nur 30 Männer, 12 Wochen). Es zählt also, dass kein Training wegfällt, nicht der Wochentag. Der freie Tag zwischen zwei gleichen Hälften ist eine vorsichtige Regel, kein Beweis. Zum Nachholen über die Woche hinaus gibt es keine eigene Studie.
- **Kraft wächst anfangs schnell, dann langsamer** ([Latella u. a. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7448836/)). „Gleich geblieben“ ist kein Fehler.
- **Entlastung:** In [Coleman u. a. 2024](https://peerj.com/articles/16777) brachte sie keinen Vorteil. Deshalb sagt Kilo nur „kann beim Erholen helfen“.
- **Kraftlinien sind Schätzungen:** Wie viele Wiederholungen bei welchem Gewicht gehen, schwankt je Mensch und Übung ([Nuzzo u. a. 2024](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10933212/)).
- **Zurückkommen nach einer Pause** ist der schwerste Schritt (Milkman u. a. 2021). Deshalb steht „Zurück im Training“ auf dem Abschluss ganz oben.

## Geprüft und nicht geprüft
- **Geprüft** mit erfundenen Daten (11 Wochen, 879 Sätze) in Chromium: Training von Anfang bis Ende, tauschen, verschieben, nachtragen, Plan ändern, Sicherung in eine leere App laden,
  angefangenes Training aus der alten Version. Dazu 320, 360 und 384 px, 200 % Schrift, axe, offline, etwa zwei Jahre Daten bei vierfach gebremstem Prozessor.
- **Nicht geprüft:** Vorlesen mit TalkBack am echten Gerät, andere Menschen als Testpersonen.
