# Entscheidungen

Was entschieden wurde und warum, damit es nicht noch einmal ausprobiert wird. Regeln stehen in [AGENTS.md](../AGENTS.md), Aussehen in [DESIGN.md](DESIGN.md), Rechenregeln in [TECHNIK.md](TECHNIK.md).
„Nutzer“ heißt: ausdrücklich so gewünscht. Alle Ideen mit ihrem Stand, auch die offenen: [PLAN.md](PLAN.md).

## Ein Durchgang durch die ganze App (Januar 2027)

Nutzer: Nicht weiter an einzelnen Stellen drehen, sondern alles nebeneinander ansehen. Alle 64 Ansichten lagen als Bilder nebeneinander, geändert wurde nur, wo etwas störte. Unverändert blieben die Trainingsansicht, die Pause, die Eingabe, die Übersicht „Fortschritt“, die Farben und der Aufbau.

| Entscheidung | Grund |
| :--- | :--- |
| Die Scheibe steht nur noch im Training | Nutzer: Dort gefällt sie sehr und bleibt. Der Ring mit Punkt neben jedem Trainingstag war bei allen gleich, sagte also nichts, und sieht aus wie ein [ausgewählter Auswahlknopf](https://developer.apple.com/design/human-interface-guidelines/toggles). Apple rät, [das eigene Zeichen nicht überall zu wiederholen](https://developer.apple.com/design/human-interface-guidelines/branding). Auch weg: als Zeichen für „Heute“ in der Leiste (jetzt eine Hantel) und bei den Gewichtsstufen. |
| Die Woche zeigt Daten statt Punkten | Nutzer: Punkte und Ringe wirkten seltsam. Jeder kennt sieben Tage mit Datum aus dem Kalender. Ersetzt „Gleich große Scheiben in der Woche“. Verglichen und verworfen: Ringe um das Datum (neben den Haken unruhiger) und der gewählte Wochentag als weißer Knopf (das Hellste der Seite war dann ein Tagesname). |
| „Plan“ steht in der Reihenfolge der Woche | Nutzer: war nicht nach Wochentag sortiert. Der Wochentag steht links in einer eigenen Spalte, so liest man ihn von oben nach unten. |
| Auf „Heute“ kein Ring mehr vor jeder Übung | Vor dem Training war er immer leer. Nebeneinander verglichen war es ohne ihn ruhiger, und die Zahl der Sätze steht hinter einem Tipp. |
| „Geschafft“ ist die abgehakte Liste statt der großen Scheibe | Nutzer: gefällt dort nicht. Die Übungen standen zweimal da, neben der Scheibe und darunter bei „besser als letztes Mal“. Apple beschreibt den Abschluss als Seite, die [bestätigt und die Werte zeigt](https://developer.apple.com/design/human-interface-guidelines/workouts), [Hevy](https://www.hevyapp.com/features/workout-log/) zeigt Dauer, Sätze, Übungen und Rekorde. Der weiche Klang bleibt, ein Klick je Übung statt je Satz. |
| Dafür verglichen und verworfen: Kacheln mit Dauer, Sätzen und Wiederholungen, mit und ohne Liste | Große Zahlen ohne Aussage: „146 Wiederholungen“ hilft nicht weiter und lädt zum Vergleichen ein. Dauer und Sätze stehen klein unter der Überschrift. |
| Ein Tipp auf die Kurve ändert die große Zahl oben | Vorher stand dieselbe Angabe ein zweites Mal klein unter der Kurve. |
| Gerät klein hinter dem Namen statt in Klammern, überall gleich | In jeder Liste sah es anders aus. Den Namen sucht man, das Gerät bestätigt nur. |
| Der Hinweis „Zählt als Sparring“ und der Satz zum belegten Tag unter „Anpassen“ sind weg | Der erste sagte, was der Knopf schon sagt. Der zweite steht dort, wo man den Wochentag wirklich ändert. |

## Flächen, Farben und Aufbau (Januar 2027)

Nutzer: Die Richtung „Fläche“ gefällt ausgesprochen gut, mehr Zeichen wie bei Apple, viel weniger Text, nichts doppelt, dunkel bleibt. Auch der Aufbau durfte hinterfragt werden. Die Steigerung wurde geprüft und nicht verändert.

| Entscheidung | Grund |
| :--- | :--- |
| Drei Farben mit fester Bedeutung: Weinrot für Gewicht und Geschafftes, Blau für Wiederholungen, Grün für die Pause | Ersetzt „eine Farbe“. Die sechs Tagesfarben waren verwirrend, weil sie nichts bedeuteten. Zwei Zahlen nebeneinander verwechselt man erschöpft leicht, die Farbe trennt sie vor dem Lesen. Apple verlangt dafür, dass [eine Farbe nie zwei Dinge heißt und nie allein etwas sagt](https://developer.apple.com/design/human-interface-guidelines/color). |
| Zeichen neben dem Wort, ohne Wort nur, was jeder kennt | Ersetzt „nur Wörter“. Nutzer wünscht mehr Zeichen. Mit Wort wurden Zeichen in einem Test zu [88 statt 60 Prozent](https://www.usertesting.com/blog/user-friendly-ui-icons/) richtig gedeutet, wirklich bekannt sind [nur wenige](https://www.nngroup.com/articles/icon-usability/). Eigene Zeichen statt einer fertigen Sammlung, darum ist Lucide entfernt. |
| Vor dem Satz steht nur ein Pfeil, wenn es mehr Gewicht ist | Nutzer: Ist es gleich, braucht das letzte Mal nicht dazustehen. Große Zahlen und nichts Nebensächliches im Training empfiehlt auch [Apple](https://developer.apple.com/design/human-interface-guidelines/workouts). |
| Die Leiste unten bleibt, mit drei Zielen, im Training fehlt sie | Geprüft, ob es ohne geht. „Heute“ allein würde Plan und Fortschritt hinter Zeichen verstecken, und was man nicht sieht, benutzt man seltener. Vier Ziele bräuchte nur, wer die Einstellungen oft öffnet. |
| „Fortschritt“ ist eine Übersicht statt drei Reitern | Die erste Frage ist „Werde ich stärker?“, nicht „Welche Übung?“. Vorher musste man erst eine wählen. Eine zweite Leiste unter der ersten fällt weg. |
| „Plan“ zeigt die Tage, alles Seltene als Zeilen darunter | Derselbe Grund: ein Weg hinein, ein Pfeil zurück, keine Reiter. |
| Einstellungen als Liste mit Seiten, oben rechts auf „Heute“ | Aufklappen verschob alles darunter. Jede Zeile sagt schon, was eingestellt ist. |
| Die Woche ohne Stange | Die Linie durch sieben Tage trennte nichts und sah bei zwei Trainings leer aus. Seitdem ist die Woche [ein Kalender](#ein-durchgang-durch-die-ganze-app-januar-2027). |
| „Heute“ zeigt die Übungen mit Gewicht statt der angeschnittenen Scheibe | Ersetzt die Startseite vom Dezember. Nutzer: sieht noch nicht clean aus, eine Scheibe muss es nicht sein. Das größte Bild der Seite sagte nur „13 Sätze“, die Namen standen daneben und noch einmal hinter „Übungen“, und Gewicht und Pfeil lagen hinter einem Tipp. Jetzt steht beides gleich da, in denselben Zeilen wie im Training. Apple rät, [nach Wichtigkeit zu ordnen und Kanten auszurichten](https://developer.apple.com/design/human-interface-guidelines/layout), und hält [Zeilen für gut geeignet, um Text zu überfliegen](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables). |
| Dafür verglichen und verworfen: erste Übung groß in Weinrot, nur Schrift ohne Fläche, „3 Sätze“ als Text in jeder Zeile | Groß in Weinrot nimmt den nächsten Bildschirm vorweg und macht dem Startknopf Konkurrenz. Ohne Fläche sieht nichts antippbar aus. Der Text war mehr zu lesen als ein Ring, und auch der ist inzwischen weg. |
| Aufwärmsätze kommen auch bei selbst eingetragenen Übungen von selbst, mit Gewicht | Nutzer: „Hat fast keinen Sinn, dass man es nicht automatisch macht.“ Bisher galt das nur für vorgeschlagene Pläne, und „Aufwärmsatz hinzufügen“ begann mit 0 kg. Nur wo nötig und nicht zu viele: zwei bei der ersten großen Übung, einer, wenn ein Muskel an dem Tag zum ersten Mal drankommt, sonst keiner. Wer im Plan 0 wählt, behält 0. |
| Nicht übernommen: Ringe zum Schließen, Auszeichnungen, Wischseiten im Training | Ringe messen Tage, nicht Kraft, und eine Pause wäre ein Versäumnis. Nach dem Umbau der Trainings-App von Apple häuften sich [Beschwerden](https://www.macrumors.com/2025/11/20/apple-watch-users-workout-app-complaints/), weil bekannte Knöpfe wanderten: Der große Knopf bleibt bei Kilo immer am selben Platz. |

## Trainingsrunde und Aussehen (Dezember 2026)

| Entscheidung | Grund |
| :--- | :--- |
| Ein Satz groß statt einer Tabelle | Nutzer: „eindeutig besser“. Was gerade dran ist, sieht man auf Armlänge. Alles Seltene liegt hinter dem Namen der Übung. |
| Weinrot `#b33856`, für alle Tage gleich | Nutzer: genau diese Farbe. Sechs Tagesfarben waren verwirrend, Name und Platz sagen, welcher Tag es ist. |
| Blutrot `#660000` verworfen | Gegen das Eisen nur etwa 1,3 zu 1, ein geplanter Rand wäre unsichtbar. Nötig sind [3 zu 1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). |
| Schrift Heros | Nutzer: Helvetica gefällt. Heros ist ihre freie Fassung und liegt in der App. |
| „Rekord“ in Gold, „+10 kg“, „+1 Wdh.“ nach dem Satz | Nutzer mochte das an Strive. Übernommen ist nur die sofortige Rückmeldung zum eigenen Fortschritt. Den Fortschritt zu beobachten hilft beim Erreichen von Zielen ([Harkin u. a. 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/1/bul%20harkin%20raw%20final.pdf), d = 0,40), bei Belohnungen in Apps sind die Ergebnisse gemischt ([Hosseinpour und Terlutter 2019](https://link.springer.com/article/10.1007/s40279-019-01128-3)). Eine Studie nur zu Bestleistungen im Krafttraining haben wir nicht gefunden. |
| Rekord nur für das schwerste Gewicht, ab dem vierten Training, einmal je Übung und Training | Am Anfang wäre jedes Gewicht einer. Geschätzte Werte zählen nicht. Was selten ist, bleibt etwas wert. |
| Nicht von Strive: Pokale, Serien, Prozentwerte | Widerspricht der Leitidee. |
| Das Jahr auf einen Blick unter „Trainings“ | Regelmäßigkeit ohne Serie: Eine Lücke löscht nichts. |
| „Ersetzen“ statt „Tauschen“, Ziehen für die Reihenfolge | Nutzer hielt Tauschen neben dem Ziehen für fast überflüssig. Es sind aber zwei Fragen: welche Übung und wann. Bei einem besetzten Gerät hilft Ziehen nicht immer. Der neue Name macht den Unterschied klar. |
| Wischen nach links löscht einen Satz, mit „Rückgängig“ | Nutzer wünscht Wischen. Dagegen spricht versehentliches Löschen, darum gibt es keinen Wisch zum Eintragen, denselben Weg durch Antippen und immer „Rückgängig“. |
| Der große Knopf ruht nach jedem Wechsel 0,7 s | Unter dem Daumen erscheint etwas anderes. Bei anhaltendem Tippen höchstens 2 s, sonst käme man nicht weiter. Die Zeiten sind geschätzt. |
| Eigene Tasten für Zahlen | Die Handytastatur verdeckte den Satz und den Knopf. |
| Pausenuhr bleibt, wird nicht ausgebaut | Nutzer: In der Pause lässt fast niemand das Handy offen, der Ton zählt. |
| Der Ton wird beim Eintragen im Voraus geplant (`audio.ts`) | So hängt er nicht an einer Uhr, die Android im Hintergrund bremst. Hält Android die ganze App an, bleibt er aus, dann kommt höchstens die Mitteilung. Ein stiller Dauerton würde helfen, kann aber Musik anhalten. Auch eine APK macht das nicht von allein verlässlich: [Was sie dafür braucht](UMSETZUNG.md#hörtest-am-handy). |
| Mehr als geplant: einzeln in den Plan, nichts vorausgewählt | Der Plan ist die Absicht, der Verlauf das Geleistete. Eine Änderung kann einmalig sein. Nur mehr wird angeboten, nie weniger. |

## Zweite Prüfung (29.12.2026)

| Entscheidung | Grund |
| :--- | :--- |
| „Seit 4 Trainings gleich“ ohne Rat | „Zwei Sätze mehr oder eine andere Übung“ stand auch nach 8, 10, 12 und 8 Wiederholungen da. Aus vier Trainings lässt sich nicht ablesen, was hilft. Lieber keine Aussage als eine unbegründete. |
| Geschaffter Satz und Schätzung stehen getrennt | Die früheren Kraftlinien nannten 120 × 9 mit 1 in Reserve „120 × 8“. |
| „Richtwert“ statt „Ziel“ bei 10 bis 16 Sätzen | Ein guter Plan mit zwei Tagen liegt oft darunter und baut trotzdem Kraft auf ([Iversen u. a. 2021](https://pubmed.ncbi.nlm.nih.gov/34125411/)). „Ziel“ klang nach Versäumnis und heißt im Training schon etwas anderes. |
| Fünf Sekunden nach dem Ende läutet nichts mehr nach (`useRestTimer.ts`) | Nahm das Handy der Seite den Ton weg, wartete das Signal und erklang beim nächsten Eintragen, mitten im Satz. Wer Kilo lange nach dem Ende öffnet, sieht, dass die Pause vorbei ist. |
| Die Skala im Zeitverlauf umfasst mindestens 5 % | Gleiche Werte ergaben gar keine Linie. Ein Kilo mehr soll nicht wie ein Sprung aussehen. |

## Dritte Prüfung (30.12.2026)

| Entscheidung | Grund |
| :--- | :--- |
| Ein Tipp auf einen Satz öffnet beim fertigen Training dieselbe Eingabe wie im Training | Vorher ließ er sich nur löschen. „Ändern“ und „Löschen“ nebeneinander wirkte für den Nutzer gedrängt. So kommt kein Knopf dazu, und die Bedienung ist schon bekannt. |
| Keine Erklärung zur Reserve | Nutzer: ausdrücklich nicht. „In Reserve“ mit 0, 1, 2, 3+ bleibt, freiwillig. Nur das Vorleseprogramm sagt mehr. |
| Aufwärmgewichte wandern beim Ersetzen nur zwischen Übungen mit vergleichbarer Last | Latzug mit 40 kg Aufwärmen gegen Klimmzug getauscht ergab 40 kg Zusatzgewicht. |
| „Klimmzug“ steht in der Übungsliste | Es gab nur weit, einarmig, unterstützt und zum Aufwärmen, als Ersatz für den Latzug kam zuerst der einarmige. |
| „kg Hilfe“ statt „kg“ im Training und bei der Eingabe | Beim unterstützten Klimmzug sind mehr Kilo leichter. |
| Nur Aufwärmsätze übrig: Das Training bleibt und gilt als erledigt | Nichts wird ungefragt gelöscht, und die Reihenfolge springt nicht zurück. Wer den Tag neu machen will, löscht ihn. |
| Aus FitNotes ergänzte Tage bleiben, wie sie sind, und das wird gesagt | Zusammenführen brächte gelöschte und berichtigte Sätze zurück. Vorher hieß es fälschlich, es sei schon alles da. |

**Wann „Heute“ eine leichtere Woche anbietet.** Gedachte Verläufe, je zehn Personen, ein Jahr, ein bis sechs Tage in der Woche (6, 12, 18, 26 und 31 Übungen), Reserve nie, manchmal oder immer eingetragen. Falsche Hinweise je Person und Jahr:

| Regel | wächst stetig | bleibt gleich | einzelne schlechte Tage | echter Einbruch erkannt |
| :--- | :--- | :--- | :--- | :--- |
| früher: zwei Übungen lassen nach | 1,3 bis 12,5 | 2,2 bis 17,1 | 1,5 bis 13,8 | nicht verglichen |
| dieselbe mit vier Übungen | bei sechs Tagen 3,6 bis 7,6 | | | bei einem Tag nur 7 % |
| Vergleich der letzten drei Wochen, ein Drittel | | 0,5 bis 4,0 | | nach etwa 3 Wochen |
| **letzte zwei Trainings klar unter den drei davor, ein Drittel** | 0 bis 0,1 | 0 bis 0,6 | 0 bis 1,3 | 83 % bei einem Tag, sonst 100 %, nach 4 bis 5 Wochen |

Der Hinweis kommt lieber eine Woche später als ständig grundlos. Echter Einbruch heißt hier: 2 % je Woche bis 12 %. Die Verläufe sind erfunden, die Zahlen vergleichen nur die Regeln. Die Grenze von 3 % liegt innerhalb der üblichen Schwankung: Schon Maximaltests derselben Person schwanken um rund 4 % ([Grgic u. a. 2020](https://doi.org/10.1186/s40798-020-00260-z)). Darum müssen es zwei Trainings hintereinander und viele Übungen zugleich sein.

## Was gilt

| Entscheidung | Grund |
| :--- | :--- |
| Jeder Trainingstag ist eine Hantelscheibe | Die Metapher verbindet Einstieg, Training und Abschluss. Name, Platz und Zustand tragen die Orientierung, nicht die Farbe. |
| „Heute“ zeigt nur Woche, Tag und Start | Nutzer: war zweimal zu voll. Verschieben und Entlastung sind selten und liegen hinter „Anpassen“. |
| Hinweise stehen über dem Startknopf, höchstens einer | Der Knopf soll nie wandern. Er steht ganz unten beim Daumen. |
| Reserve freiwillig, immer an einem Satz | Vorher gab es zwei Wege, und beim Knopf unten war unklar, welcher Satz gemeint ist. |
| Für die Steigerung gilt ohne Reserve der Zielwert | Sonst bliebe die Steigerung stehen, sobald man nichts einträgt. |
| Vor dem Satz nur „+10 kg“, mehr Wiederholungen erst danach | Mehr Wiederholungen gibt es fast jedes Mal. Als Vorgabe fällt das nicht mehr auf, als Ergebnis freut es. |
| Ausgelassenes wird nachgeholt, die Reihenfolge läuft über die Woche hinaus weiter | Nutzer: „so weitergeht, bis ich alle durch habe“. Vorher begann jede Woche von vorn: Nach zwei ausgelassenen Tagen fiel ein Unterkörpertag still weg, und zwei Oberkörpertage lagen hintereinander. Nachgerechnet über 26 Wochen mit zufälligen Lücken: Das häufigste Training kam vorher im Schnitt 4 bis 13 Mal öfter dran als das seltenste, jetzt höchstens 2 Mal. Dieselbe Körperhälfte lag vorher im Schnitt 2 bis 4 Mal an zwei Tagen hintereinander, jetzt nie. |
| Was trainiert wurde, bestimmt die Woche, nicht gemerkte Tausche | Vorher merkte sich Kilo Tausche. Dadurch wanderten Oberkörper- und Unterkörpertage, und ein angefangenes, verworfenes Training verschob die Woche. |
| Tauschen und Verschieben über „Anpassen“, kein Ziehen in der Woche | Langes Drücken war unsichtbar, die Ziele zu klein, und es gab dasselbe doppelt. |
| „Jetzt machen“ und „Später machen“ an der Übung selbst | „Vorziehen“ musste man bei der falschen Übung öffnen. |
| Reihenfolge am Griff ziehen, in der Liste aller Übungen | Nutzer: wollte Übungen im Training frei umordnen. Ein sichtbarer Griff statt langem Drücken, weil langes Drücken niemand findet und das Rollen stört. Ohne Ziehen geht es mit „Jetzt machen“, „Später machen“ und den Pfeiltasten. |
| Nach einer Entlastung geht es beim letzten normalen Training weiter | Sonst wirft jede Entlastung zurück. |
| Startseite fragt nur nach den Tagen | Die Tage braucht Kilo jede Woche, und niemand kann sie erraten. Minuten und Geräte haben eine gute Voreinstellung und stehen erst beim fertigen Vorschlag. Wer die Tage selbst wählt, hat zugleich einen Vorsatz mit Zeitpunkt. Das hilft im Mittel beim Umsetzen ([Gollwitzer und Sheeran 2006](https://doi.org/10.1016/S0065-2601(06)38002-1)), für eine Trainings-App ist es nicht gezeigt. |
| Keine Frage nach der Erfahrung | Sie hätte am Plan nichts geändert: Wer viel kann, zeigt es mit dem ersten eingetragenen Satz, und `provenExercises` merkt es sich. |
| Ein neuer Plan hat keine versäumten Tage (`since`) | Wer Kilo an einem Dienstag einrichtete, las „Seit Montag offen“ und „Heute nachholen“, bevor es überhaupt ein Training gab. |
| Trainingstage hinzufügen, umbenennen, löschen | Vorher ließ sich ein mitgebrachter Plan gar nicht eintragen: Es gab nur den Assistenten. Beides mit „Rückgängig“, das Wochenziel geht mit, wenn es bisher „jeder Tag des Plans“ war, und die Meldung sagt es. |
| „Ein guter Anfang“ statt „und 8 weitere“ | Kilo schlug zwei kurze Tage vor und bemängelte darunter fast jeden Muskel. Umgekehrt stand „Ja, alle großen Muskeln“ auch bei einem Plan ohne Beine, weil fehlende Muskeln nicht mitgezählt wurden. |
| Ein geändertes Gewicht wird angeboten, nicht übernommen (`carryOver.ts`) | Wer sein Gewicht kennt, tippte es im ersten Training für jeden Satz neu, dazu das Aufwärmen. Von selbst ändert Kilo offene Sätze trotzdem nie: Mancher macht den letzten Satz mit Absicht leichter. Alles, was der Tipp ändert, steht im Angebot. |
| Zwei Aufwärmsätze nur bei der ersten großen Übung | Geprüft: zwei auch für die erste große Beinübung nach der Brustpresse. Das kostet je Training rund zwei Minuten, und der eine Satz mit 75 % ist schon da. Wer mehr will, tippt „Aufwärmsatz hinzufügen“. Kein Beleg gesucht, der den Aufwand rechtfertigt, deshalb bleibt es einfach. |
| Die Pause überlebt das Schließen | Android beendet Apps im Hintergrund, sobald etwas anderes mehr Speicher braucht. Danach war die Uhr weg, und bei langen Trainings stand man oben bei den fertigen Übungen. Eine Pause, die inzwischen vorbei ist, läutet nicht nach. |
| „Wenig Zeit“ kürzt den Tag einmalig (`shortenDay`) | Früher aufhören ging schon immer, aber erst am Ende merkt man, was fehlt. Zuerst fallen kleine Übungen weg, die großen bleiben mit mindestens zwei Sätzen: Beine, Drücken und Ziehen decken bei wenig Zeit das meiste ab (Iversen u. a. 2021). Zeigt die echte Schätzung, auch wenn es 35 Minuten sind. Der Plan ändert sich nicht, nachholen muss man nichts. Im laufenden Training gibt es keinen eigenen Knopf, dort reicht „Training abschließen“. |
| Schätzung der Minuten bleibt | Sie rechnet die Pause nach dem letzten Satz mit und liegt damit eher zu hoch. Das gleicht Warten am Gerät etwas aus. Ohne gemessene Trainings wäre eine genauere Formel nur Schein. Nach dem ersten ganzen Training zählt die echte Zeit. |
| Neue Versionen warten auf einen ruhigen Moment | Kilo lud sich vorher wenige Sekunden nach dem Öffnen neu, auch mitten im Tippen: Das Fenster war zu, die Eingabe weg. In einer Pause mit ausgeschaltetem Bildschirm hätte das auch das Signal verschluckt. Nachgestellt mit zwei Versionen (`tests/ui/update.test.ts`). |
| Laufendes Training in IndexedDB | In `localStorage` kam ein beendetes Training nach schnellem Schließen zurück. |
| Leeres Training heißt am Ende „Training verwerfen“ | Es zählte sonst als erledigt. |
| Pausensignal sind zwei weiche Töne, der zweite höher, davor drei leise zum Zählen | Nutzer: Der erste Ton war über Musik nicht zu hören, der zweite (Rechteckwelle) schnarrte, der dritte („tief, tief, hoch“ bis 2637 Hz) war richtig nervig und zu hoch, die Glocke vom Boxen klang künstlich und blechern. Gewünscht: „irgendwas Cleanes“, ein Signal, kein Alarm. Blechern war die Glocke, weil ihre Teiltöne schief zueinander liegen: Nur rund 22 % der Energie lagen auf Grundton und Obertönen, jetzt sind es 97 %. Angeschlagene, ausklingende Töne nerven weniger als gleichbleibende und werden nicht schlechter bemerkt ([Foley u. a. 2023](https://doi.org/10.1016/j.bja.2022.10.045), Alarme im Krankenhaus, nur Zusammenfassung gelesen). Gemessen etwa so laut wie die Glocke. Ob das gefällt und über Musik reicht, zeigt nur das Handy. |
| Dem Gewicht vertrauen: Grund an der Übung, danach „Nächstes Mal 70 kg“ | Nutzer: wusste nicht, ob Kilo etwas angepasst hat. Beide Sätze kommen aus derselben Rechnung wie der Vorschlag, ein Test prüft, dass das Versprochene beim nächsten Mal wirklich dasteht. |
| Keine Warnfarbe für Steigerungen | Den Unterschied direkt beim Satz zeigen, in der Farbe des Gewichts. Sie bewertet weder den Tag noch die Last. |
| Was gar nicht ging, kommt nicht sofort wieder | Vorher ließ Kilo Sätze mit 0 Wiederholungen weg und schlug dasselbe zu schwere Gewicht noch einmal vor, „weil 12 Wiederholungen geklappt haben“. Eine übersprungene Übung ist kein Fehlversuch und ändert nichts. |
| Nach einer Pause leichter, mit Ansage | Nutzer wollte eine Regel für Pausen. Vorher schlug Kilo nach Monaten Pause noch mehr Gewicht vor. Es zählt die Zeit ganz ohne Training, nicht das Alter der Übung: Wer selten kommt, macht keine Pause. |
| Geräteverlauf je Studio, freie Gewichte überall gleich | Gleich beschriftete Maschinen können unterschiedlich schwer sein. |
| Neues Gerät: rund 80 % vom anderen „zum Ausprobieren“ statt leerem Feld | 80 % ist keine Messung, darum nennt Kilo es auch nicht so und zeigt kein „letztes Mal“ und kein „+5 kg“. Ein leeres Feld wäre ehrlicher, macht aber jede Übung zur Aufgabe. Der Aufwärmsatz zeigt, ob es passt, danach zählt nur noch der eigene Wert. |
| Studiowechsel gilt für das ganze Training, auch für fertige Sätze, und das steht in der Meldung | Mitten im Training wechselt man fast nie das Studio, meistens war das falsche gewählt. Zwei Studios in einem Training bräuchten ein neues Datenmodell für einen Fall, den „Training abschließen“ und neu starten löst. |
| Übernommene Trainings ohne Studio gehören zum ersten Studio | Vorher passten sie still zu jedem, auch zu einem ganz neuen. Bei mehreren Studios fragt die Übernahme nach. Ein falsches Studio lässt sich beim alten Training ändern. |
| Gewichtsstufen „10,20,30“ werden nachgefragt | Kilo las daraus still eine einzige Stufe von 10,2 kg. |
| „Neues Studio“ fragt nur nach dem Namen | Stufen und Limits kennt man erst am Gerät, dort lassen sie sich ändern. |
| Tauschen nur gegen Übungen für denselben Muskel, mit „Rückgängig“ | Vorher reichte das gleiche Bewegungsmuster: Für einen Bizepscurl kam Trizeps. |
| Aufwärmgewichte wachsen mit | Sie blieben sonst beim ersten Plan stehen, während das Arbeitsgewicht steigt. |
| Vertipper: Ungewöhnliches (doppelt, halb) meldet sich mit „Rückgängig“, grob Widersprüchliches (vierfach, ein Viertel) wird einmal gefragt | 600 statt 60 zerstört den nächsten Vorschlag und den Bestwert. „Rückgängig“ nach sieben Sekunden übersieht man beim Ablegen der Hantel. Eine Rückfrage beim Doppelten träfe auch alle, die es ernst meinen, beim Vierfachen fast niemanden. Bestätigt wird nur mit einem eigenen „Ja, 1300 kg“, ein wiederholter Haken führt bloß zur Zahl. Die Grenzen sind eigene Annahmen, keine Messung. |
| Schreibfehler bleiben bis zur Behebung sichtbar | Gilt für Sätze und für den Entwurf. Ein Lesefehler beim Öffnen hat früher ein laufendes Training gelöscht, weil er wie „es gibt keins“ aussah. |
| Mitgelieferter Plan ohne persönliche Werte, kein Maximaltest | Startgewichte sind Vorschläge. Der Erstumfang und die Eignung der Auswahl sind noch zu prüfen. |
| Plan-Assistent mit Dauerwahl und wiederkehrenden großen Bewegungen | Bei zwei und drei Tagen kam die Brust vorher nur einmal dran. Beim Kürzen zuerst vierte Sätze und Ergänzungen prüfen. Die Minuten sind eine Schätzung. |
| Ungefragt nur Übungen von einer festen Liste | Nach Punkten sortiert kam „Klimmzug einarmig“ mit 3 × 8 bis 12 in einen Anfängerplan. Die Liste ist nach „hat fast jedes Studio, schnell eingestellt, leicht zu beginnen“ geordnet. Das ist unser Urteil, keine Studie. Ausnahmen mit Beleg: sitzender Beincurl vor liegendem ([Maeo u. a. 2021](https://pubmed.ncbi.nlm.nih.gov/33009197/), 20 Personen), stehendes Wadenheben vor sitzendem ([Kinoshita u. a. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835/)). |
| Neue Installation beginnt mit zwei kurzen Tagen statt vier mit 91 Sätzen | Zwei Tage erreichen jeden großen Muskel zweimal. Mehr ist ein Tipp im Assistenten. Zu viel am Anfang ist der teurere Irrtum. |
| Keine Frage nach dem Können im Assistenten | Was jemand kann, zeigen die eingetragenen Sätze. |
| Klimmzüge mit Unterstützung steigern nur Wiederholungen | Mehr Kilo heißt dort mehr Hilfe. Im Plan-Assistenten kommen sie nicht vor. |
| Alle Bibliotheken in einer Datei, Bedien-Tests vor dem Veröffentlichen | Aufgeteilt brauchten sich zwei Dateien gegenseitig, die gebaute App blieb weiß. Alle Rechen-Tests und der Bau waren grün. Gefunden hat es nur ein Test, der die fertige App öffnet. |
| Übungslisten alphabetisch, Übungsnamen deutsch | Suchen dauerte zu lange, Namen waren gemischt. |
| Sicherung in die eigene Nextcloud über Klarheit, nur in eine Richtung | Nutzer: nichts von Hand sichern müssen. Kein Abgleich, damit nie ein alter Stand einen neuen überschreibt. |
| Hinweis auf die Sicherung höchstens einmal im Monat, unter einem erledigten Training | Davor stört er. Mit Nextcloud entfällt er. |
| Am Ende des Trainings klingt jeder Haken leise, der letzte tiefer | Belohnung mit etwas Hörbarem statt Lob. Was sich sofort gut anfühlt, sagt besser voraus, ob man dranbleibt, als das ferne Ziel ([Woolley und Fishbach](https://www.chicagobooth.edu/media-relations-and-communications/press-releases/implement-immediate-rewards-as-you-pursue-that-long-term-goal), fünf Untersuchungen, eine im Studio). Zu Tönen in Apps sagen sie nichts. In einem Spiel wirkten mittlere Effekte besser als keine und als übertriebene ([Kao 2020](https://www.researchgate.net/publication/339467686_The_Effects_of_Juiciness_in_an_Action_RPG), 3018 Personen). |
| Der Klang besteht aus Aufnahmen, weich und kurz: ein Klick je Übung, ein tieferer am Schluss | Nutzer: Gerechnete Klänge klangen künstlich, erst zu hell, dann zu dumpf, echte Hantelscheiben noch nicht rund genug. Sein eigenes Beispiel war ein kurzer, weicher Schlag. Der Schwerpunkt liegt bei 500 bis 1000 Hz: Als unangenehm gilt vor allem der Bereich von etwa 2000 bis 5000 Hz ([Kumar u. a. 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3505833)), und deutlich unter 1000 Hz werden Handylautsprecher leise. Jeder Klick ist etwas tiefer und voller als der vorige, sonst klingt es wie eine Maschine. Gemessen, am Handy noch nicht gehört. |
| Angeschnittene Scheibe statt einer ganzen | Vom Nutzer aus vier Entwürfen gewählt. Seit Januar 2027 steht sie nur noch [im Training](#ein-durchgang-durch-die-ganze-app-januar-2027). Verworfen: ganze Scheibe in der Mitte, räumlich gestapelte Scheiben, geprägter Schriftzug „KILO“. |
| Ein Tag zeigt nur, was auf ihm liegt | Nutzer: Am Tag mit BJJ stand das Training von heute, samt „Training starten“. Jetzt stehen dort Uhrzeit und Antworten der Sportart, an anderen Ruhetagen nichts. „Als Nächstes“ und „Heute nachholen“ gibt es nur noch heute, dort kann man damit etwas anfangen. |
| Fortschritt beginnt mit dem geschafften Satz statt mit dem geschätzten Maximum | Vom Nutzer gewählt. „160 kg“ groß zu sehen, ohne es je bewegt zu haben, war missverständlich. |
| Knöpfe antworten sofort auf den Finger (`press.ts`) | Gemessen mit einem Tipp von 60 ms: Vorher war in Chromium und Firefox nichts zu sehen. Am besten wirkt eine Antwort nach 30 bis 85 ms ([Kaaresoja 2016](https://theses.gla.ac.uk/7075/)). Vibrieren hilft hier nicht: Firefox für Android meldet es als möglich, tut aber nichts ([Fehler 1653318](https://bugzilla.mozilla.org/show_bug.cgi?id=1653318)). |

## Entfernt und warum

Mehr Funktionen wirken beim Aussuchen gut und stören beim Benutzen
([Thompson, Hamilton und Rust 2005](https://acawiki.org/Feature_Fatigue:_When_Product_Capabilities_Become_Too_Much_of_a_Good_Thing)).
Nicht wieder einbauen, außer der Nutzer will es. Alte Daten und Sicherungen bleiben gültig.

| Entfernt | Grund |
| :--- | :--- |
| 28-Tage-Quote und Kennzahlen dazu | sagte dasselbe wie die Woche, nur abstrakter |
| „Pausen und Urlaub“ eintragen | wirkte nur auf diese Quote |
| Wochenziel für BJJ | hatte keine Wirkung mehr |
| Notiz für einen einzelnen Tag | die dauerhafte Notiz pro Übung reicht; alte Tagesnotizen bleiben lesbar |
| Satz zwischen Aufwärm- und Arbeitssatz umschalten | Aufwärmsätze kommen von selbst oder werden direkt hinzugefügt |
| Hinweis „Gewicht senken?“ mitten im Satz | dieselbe Information steuert schon das nächste Training |
| Reihenfolge-Vorschlag im Plan | der Plan-Assistent sortiert bereits, einzelne Übungen lassen sich schieben |
| Tabelle „Das schaffst du etwa“ und Erklärtexte im Fortschritt | machte den Bildschirm voll |
| Kraftlinien und der Umschalter daneben | Nutzer: Fortschritt vereinfachen. Sie beantworteten dieselbe Frage wie der Zeitverlauf, nur schwerer zu lesen, und beruhten auf umgerechneten Sätzen, die niemand so gemacht hat. |
| „Weniger Ermüdung“ beim Ersetzen, „lässt nach“ und der Entlastungsrat bei einzelnen Übungen, „Schön, dass du wieder da bist“ | nicht belegbar oder ohne Aussage. Kilo sieht Zahlen, keine Müdigkeit. |
| Reserve vom letzten Mal in der Spalte „Vorher“ | zählt in der Berechnung weiter, stört aber beim Training |
| Große ganze Scheibe mit doppelter Zahl auf „Heute“, Satz über steigende Gewichte | wiederholte nur, was daneben stand |
| Ziehen von Trainings in der Woche | versteckte Geste, dasselbe wie „Verschieben“ |

„Studios“ und „Bildschirm anlassen“ stehen in den Einstellungen.

## Geprüft und verworfen
- **Serien, Punkte, Abzeichen, Ranglisten:** lenken vom Training ab, eine Pause wäre eine Strafe.
- **Reserve als Pflichtfeld:** kostet Zeit im Studio, und die Schätzung liegt ohnehin rund eine Wiederholung daneben.
- **Entlastung von selbst einschalten:** Der Nutzen ist nicht belegt (siehe unten), und nichts soll sich still ändern.
- **Quote in Prozent über 28 Tage:** sagte dasselbe wie die Woche, nur schwerer zu verstehen, und sah nach einer Pause wochenlang schlecht aus.
- **Tresor-App:** nicht mehr nötig, seit Klarheit alles sichert. Alte Tresor-Dateien lassen sich weiter laden.
- **APK sofort als Ersatz der PWA** Die private APK ist ein späteres Ziel. Erst nach geprüfter Datenübernahme und erfolgreichem Update auf die neue Installation umsteigen. Die öffentliche Verteilung ist eine eigene Entscheidung. Siehe [P3](UMSETZUNG.md#p3-android-und-veröffentlichung).
- **Maximalkrafttest beim Einstieg** Für die erste Last genügen vorsichtige Probesätze mit nachträglicher Korrektur. Das ist keine Messung der Maximalkraft.
- **Automatischer Studiowechsel, Standortpflicht und Handy sperren** Die manuelle Wahl schützt vor falsch zugeordneten Gewichten. Alternativen und Prüfbedingungen in [P2](UMSETZUNG.md#p2-ritual-und-alltag).
- **Strengere CSP nachrüsten:** vom Nutzer als zu viel Aufwand abgelehnt. Kilo lädt nichts von fremden Servern.
- **Klang beim Öffnen:** Gebaut und auf Wunsch des Nutzers wieder entfernt. Wer Kilo aus Versehen öffnet, etwa in einer stillen Umgebung, soll nicht überrascht werden. Der Klang gehört zum geschafften Training.
- **Eigener Knopf zum Löschen auf „Heute“ und Wischen bei alten Trainings:** Nutzer: Löschen soll gehen, aber nicht zu leicht, und „Heute“ nicht voller werden. Darum liegt es in „Übungen“ in der Eingabe eines Satzes, mit „Rückgängig“.
- **Ein Ton bei jedem Satz:** rund zwanzigmal im Training, über die eigene Musik. Das nervt, und der Haken sagt es schon.

## Studien und wofür sie stehen
- **Festhalten hilft:** Wer Fortschritt festhält, erreicht Ziele eher (138 Studien, d = 0,40, [Harkin u. a. 2016](https://eprints.whiterose.ac.uk/id/eprint/87431/)). Deshalb Eintragen mit einem Knopf und ein sichtbarer Verlauf.
- **Reserve:** Menschen unterschätzen im Schnitt um etwa eine Wiederholung, was noch ginge ([Halperin u. a. 2022](https://pubmed.ncbi.nlm.nih.gov/34542869/)). Gut zum Feinjustieren, nicht als Pflicht.
- **Sätze pro Muskel** [Pelland u. a.](https://pubmed.ncbi.nlm.nih.gov/41343037/) untersuchten in 67 Studien die Dosisbeziehung. Zusätzliche Sätze können bei abnehmendem Zusatznutzen helfen. Indirekte Sätze halb zu zählen ist eine Modellierung, keine exakte persönliche Dosis. 10 bis 16 Sätze sind kein Pflichtprogramm für Neue.
- **Auslassen und Nachholen:** Bei gleicher Zahl an Sätzen in der Woche macht es kaum einen Unterschied, auf wie viele Tage sie fallen ([Schoenfeld u. a. 2019](https://pubmed.ncbi.nlm.nih.gov/30558493/), 25 Studien). Drei Tage hintereinander brachten ähnlich viel wie drei verteilte ([Yang u. a. 2018](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC6015912/), nur 30 Männer, 12 Wochen). Es zählt also, dass kein Training wegfällt, nicht der Wochentag. Der freie Tag zwischen zwei gleichen Hälften ist eine vorsichtige Regel, kein Beweis. Zum Nachholen über die Woche hinaus gibt es keine eigene Studie.
- **Kraft wächst anfangs schnell, dann langsamer** ([Latella u. a. 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7448836/)). „Gleich geblieben“ ist kein Fehler.
- **Entlastung** [Coleman u. a. 2024](https://peerj.com/articles/16777) prüften eine Woche ganz ohne Krafttraining. Daraus lässt sich die Wirkung einer Woche mit weniger Gewicht und Sätzen nicht direkt ablesen. Entlastung bleibt ein Angebot.
- **Das geschätzte Maximum ist grob:** Wie viele Wiederholungen bei welchem Gewicht gehen, schwankt je Mensch und Übung ([Nuzzo u. a. 2024](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10933212/)).
- **Rückkehr** [Milkman u. a. 2021](https://pubmed.ncbi.nlm.nih.gov/34880497/) untersuchten 54 Programme mit 61.293 Mitgliedern einer Studiokette. Eine kleine Prämie für Rückkehr nach einem verpassten Besuch wirkte während der Intervention am stärksten. Nur 8 % der Programme hatten danach noch einen messbaren Effekt. Kein Beleg für die Wirkung eines App-Texts oder einer bestimmten Benachrichtigung.
- **Kraft nach einer Pause** [McMaster u. a. 2013](https://pubmed.ncbi.nlm.nih.gov/23529287/) untersuchten trainierte Sportler. Unsere Zeitgrenzen und 10 bzw. 20 % Abschlag sind Heuristiken. Für einen Gerätewechsel sind diese Daten keine Begründung.
- **Wenig Zeit** [Iversen u. a. 2021](https://pubmed.ncbi.nlm.nih.gov/34125411/) empfehlen große Übungen und einen überschaubaren Wochenumfang. [ACSM 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/) bündelt 137 Übersichten. Regelmäßiges anspruchsvolles Training der großen Muskelgruppen an mindestens zwei Tagen ist ein guter Ausgangspunkt. Keine Garantie für eine bestimmte Aufteilung, Dauer oder Übungsauswahl.
- **Aufwärmen:** Wie viel es für die Arbeitssätze bringt, ist umstritten ([Übersicht 2021](https://revistas.rcaap.pt/motricidade/article/view/21143), [Kniebeuge 2024](https://peerj.com/articles/17347): kein Unterschied, nur 14 Männer). Deshalb wenige Sätze und nur bei großen Übungen.
- **Reserve bei Neuen** [Steele u. a. 2017](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5712461/) deuten auf Unterschiede nach Erfahrung hin. Die [explorative Metaanalyse von Halperin u. a.](https://pubmed.ncbi.nlm.nih.gov/34542869/) fand keinen klaren Einfluss des Trainingsstatus auf die Schätzgenauigkeit. Freiwillig lassen und tatsächlich geschaffte Wiederholungen berücksichtigen.
- **Erwartung und Gewicht:** Wer glaubte, mehr zu heben als er tat, schaffte mehr (Wells u. a. 1993, nur aus zweiter Hand gelesen, [Überblick 2020](https://scholarworks.sfasu.edu/etds/293)). Schwacher Beleg.
- **Handy im Training:** Soziale Medien vor dem Training kosteten in einer kleinen Untersuchung Wiederholungen ([Gantois u. a. 2021](https://pubmed.ncbi.nlm.nih.gov/34000894/)). Schwacher Beleg, und kein Grund, in Kilo etwas zu sperren.
- **Wie man testet:** Tests mit Zufallsfällen fanden im Schnitt rund 50-mal so viele eingebaute Fehler wie ein gewöhnlicher Test ([OOPSLA 2025](https://doi.org/10.1145/3764068), 40 Projekte in Python). Zwei Bedingungen zusammen lösen rund 96 % der untersuchten Fehler aus ([NIST](https://csrc.nist.gov/projects/automated-combinatorial-testing-for-software/faqs)). Wie viel Code Tests berühren, sagt dagegen wenig darüber, wie gut sie sind ([Inozemtseva und Holmes 2014](https://cs.ubc.ca/~rtholmes/papers/icse_2014_inozemtseva.pdf)). Deshalb Zufall, Tabellen und absichtlich eingebaute Fehler statt einer Prozentzahl als Ziel.

## Neue Hypothesen und ihr Beleg

Die folgenden Ableitungen sind Vorschläge für [UMSETZUNG.md](UMSETZUNG.md). Eine Studie über Training belegt noch keine konkrete Oberfläche. Bei abweichenden Ergebnissen Quelle, Zielgruppe, Folgerung und Grenze an der passenden Stelle aktualisieren.

| Grundlage | Entscheidung für den nächsten Versuch | Grenze |
| --- | --- | --- |
| [Refalo u. a. 2024](https://pubmed.ncbi.nlm.nih.gov/38393985/) und [ACSM 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/) | Reserve als Orientierung. Kein Zwang, jeden Satz bis zum Scheitern zu führen. | Die Einzelstudie verglich bei Trainierten acht Wochen lang unter anderem ein bis zwei Wiederholungen in Reserve mit Muskelversagen beim Beintraining. Daraus folgt kein allgemeiner Sollwert von exakt eins für Anfänger. |
| [Singer u. a. 2024](https://pubmed.ncbi.nlm.nih.gov/39205815/) | Satzpausen anpassbar lassen. Längere Pausen als 60 Sekunden könnten Muskelaufbau leicht begünstigen. | Neun heterogene Studien. Kein Beleg für eine einzig richtige Dauer oder den besten Timer. |
| [Halonen u. a.](https://pubmed.ncbi.nlm.nih.gov/39364857/) | Nach einer Trainingspause ruhigen Wiedereinstieg ermöglichen. In der Studie wurden Einbußen rasch aufgeholt. | Keine medizinische Freigabe nach Krankheit. Die Kilo-Schwellen von 14, 28 und 84 Tagen sind Heuristiken. |
| [BJ Fogg, Tiny Habits](https://tinyhabits.com/wp-content/uploads/2020/10/TinyHabitsToolkit.pdf#page=9) | Eine winzige Handlung unmittelbar an einen bekannten Ablauf hängen, z. B. beim Ausräumen wieder ein Shirt einpacken. Erledigung darf sich sofort gut anfühlen. | Ein Gestaltungsmodell. Ob der Hinweis in Kilo hilft, ist offen. Die Scheibe am Trainingsende bestätigt nur das absolvierte Training. |
| [Wendy Wood, Good Habits, Bad Habits](https://us.macmillan.com/books/9781250159083/goodhabitsbadhabits/) und [Wood und Rünger](https://pubmed.ncbi.nlm.nih.gov/26361052/) | Wiederholung in stabilem Kontext erleichtern. Derselbe Startknopf und passende gespeicherte Einstellungen sparen jedes Mal Aufwand. | Kontext und Gewohnheit hängen zusammen. Die Wirkung einer bestimmten Knopfposition ist damit nicht bewiesen. |
| [Übersicht zur Planung körperlicher Aktivität](https://pubmed.ncbi.nlm.nih.gov/35742582/) | Selbst gewählten Wenn-dann-Plan und eine Ausweichmöglichkeit für kurze Tage testen. | Unterschiedliche Interventionen und Teilnehmende. Kein Beleg für tägliche Erinnerungen oder einen exakten Zeitpunkt. |

## Hinweise zum Einstieg und zur Bedienung

**Produktvergleich, Dezember 2026.** Öffentlich dokumentierte Funktionen. Daraus lässt sich weder die beste Reihenfolge noch eine höhere Bindung ableiten. Die Übertragung auf Kilo ist ein Entwurf für die [erste Seite](DESIGN.md#erste-seite-nur-auf-einem-neuen-handy).

| Beobachtung | Für Kilo prüfen |
| --- | --- |
| [MacroFactor Workouts](https://help.macrofactorapp.com/en/articles/370-what-information-does-macrofactor-workouts-use-to-generate-my-program) bezieht Erfahrung, Zeit und Ausstattung in die Planung ein. Ohne bisherige Trainings gibt es laut [Starthilfe](https://help.macrofactorapp.com/en/articles/377-how-do-i-know-what-weight-to-start-with) noch keine persönliche Gewichtsempfehlung. | Erfahrung kann Umfang und Anleitung ändern. Die Last am tatsächlichen Gerät finden. |
| [Fitbod](https://help.fitbod.me/hc/en-us/articles/30721771750039-Getting-Started-with-Fitbod-A-New-User-s-Guide) erlaubt die Angabe der Erfahrung auch nach übersprungener Einrichtung. | Hilfebedarf und vorhandenen Plan getrennt betrachten. Ein übersprungener Einstieg darf keine spätere Hilfe sperren. |
| [Alpha Progression](https://alphaprogression.com/en) bietet Empfehlungen für eigene und generierte Pläne und berücksichtigt verfügbare Lasten. | Wer einen Trainerplan mitbringt, sollte die gleiche Qualität der Gewichtshilfe bekommen und feste Vorgaben behalten können. |
| [Hevy](https://help.hevyapp.com/hc/en-us/articles/36011896355479-How-to-Use-Previous-Workout-Values-to-Improve-Performance-in-Hevy) zeigt frühere Werte und erlaubt die Beschränkung auf dieselbe Routine. | Frühere Leistung, heutiges Ziel und gespeichertes Ergebnis deutlich auseinanderhalten. Bei Maschinen auch die Vergleichbarkeit des Geräts prüfen. |

**Human Factors.** [Laborversuche zu Unterbrechungen](https://pubmed.ncbi.nlm.nih.gov/16938050/) zeigen die Bedeutung stabiler visueller Hinweise für den Wiedereinstieg. [Lyell und Coiera](https://pubmed.ncbi.nlm.nih.gov/27516495/) untersuchen, wann Menschen automatischen Vorschlägen zu sehr vertrauen und wie aufwendig die Kontrolle ist. Beides sind keine Tests von Kilo. Daraus leiten wir ab, den nächsten Satz am selben Ort sichtbar zu halten und die Grundlage der Last direkt am Wert überprüfbar zu machen. [Apples Leitfaden](https://developer.apple.com/design/human-interface-guidelines/onboarding) empfiehlt bei Bedarf einen kurzen Einstieg und situationsbezogene Hilfe. Prüfkriterien für die Bedienung liefern die W3C-Erläuterungen zu [mehrfacher Eingabe](https://www.w3.org/WAI/WCAG22/Understanding/redundant-entry.html), [Abbruch einer Berührung](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html) und [Alternativen zum Ziehen](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).

## Geprüft und nicht geprüft
- **Prüfumfang der CI** Chromium und Firefox testen unter anderem Training und Folgetermin, Tausch, Reihenfolge, Studios, Unterbrechungen und Zufallseingaben. `screens.test.ts` prüft 320 px bei 100 % sowie 360 px bei 200 % getrennt. axe und der Offline-Fall laufen in Chromium. [Zusätzliche Gegenproben](UMSETZUNG.md#trainingsansicht) decken Verdeckung und kombinierte Grenzen ab.
- **Einmal geprüft** mit erfundenen Daten (11 Wochen, 879 Sätze) in Chromium: Training von Anfang bis Ende, ersetzen, verschieben, nachtragen, Plan ändern, Sicherung in eine leere App laden,
  angefangenes Training aus der alten Version. Dazu 320, 360 und 384 px, 200 % Schrift, axe, offline, etwa zwei Jahre Daten bei vierfach gebremstem Prozessor.
- **Am echten Handy offen:** Signal mit Kopfhörern und gesperrtem Bildschirm, Einhandbedienung, helles Licht, TalkBack, Zurück-Geste, andere Menschen als Testpersonen.
