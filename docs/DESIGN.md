# Gestaltung „Hantelscheibe“

Wie Kilo aussieht und wo was steht. Was entfernt wurde, die Studien und was geprüft ist: [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md).

## Die Idee

Jeder Trainingstag ist eine Hantelscheibe, die Woche ist die Stange. Beim Abschluss rollen die Sätze auf den Rand, die Scheibe wird voll und fährt auf die Stange. Das ist der besondere Moment.

**Zwei Maßstäbe auseinanderhalten.** In der Woche steht eine Scheibe für einen Trainingstag. Auf der großen Scheibe ist ein rotes Stück am Rand ein Satz. Im Training steht eine Gruppe für eine Übung und eine kleine Scheibe für einen Satz. Alle Scheiben einer Stange sind gleich groß, die Stange läuft durch.

## Bausteine

Die Werte stehen in `src/index.css` und `src/features/workout/workout.css`, das ist die einzige Quelle. Kontraste prüft `design.test.ts`.

| Aussehen | Bedeutung |
| --- | --- |
| Mit Weinrot gefüllt | die eine Hauptaktion der Seite (`btn-primary`) |
| Ruhige Fläche | jede andere Aktion (`btn-secondary`, `btn-text`, `tiles`) |
| Leiste, ein Teil hell | Auswahl aus wenigen (`Choice`) |
| Pfeil nach unten | öffnet etwas |
| Drei Linien rechts | Griff zum Ziehen |
| Kreis | zum Abhaken, leer oder voll (`Tick`) |
| Scheibe mit Rand, Scheibe gefüllt | geplant, geschafft |
| Gold | ein Rekord, sonst nichts |

- **Farbe.** Eisen `#191816`, Kreide `#f2eee4`, Stahl `#8e897d`, dazu genau eine Farbe: Weinrot `#b33856`, tiefer `#841f3a` und `#3a141f` für Flächen und die Pause. Alle Tage haben dieselbe Farbe, unterschieden werden sie durch Namen, Platz und Rand oder Füllung. Dunkler als `#b33856` verschwindet ein dünner Rand auf dem Eisen (3 zu 1).
- **Schrift.** TeX Gyre Heros, die freie Helvetica, normal und fett, lokal in `src/fonts` samt Lizenz (GUST Font License). Zahlen und Namen groß, fett und eng. Text ab 13 px, Tippziele ab 44 px.
- **Navigation.** Drei Wörter: Heute, Plan, Fortschritt. Der aktuelle Bereich ist hell und für Vorleser markiert.
- **Große Schrift.** Was nebeneinander steht, rutscht untereinander (`pair`, `flex-wrap`). Geprüft bei 320 px Breite mit 200 % Schrift.

## Erste Seite (nur auf einem neuen Handy)

Eine Frage: An welchen Tagen? Dieselbe Stange wie auf „Heute“, jeder Tipp hängt eine Scheibe auf. So ist das Bild der Woche schon bekannt, bevor es gebraucht wird.
Zwei Wege: vorschlagen lassen oder den eigenen Plan eintragen. Der Vorschlag steht sofort fertig da und ändert sich mit Minuten und Geräten, statt erst nach einem Fragebogen zu kommen.
Keine Tour, keine Körperdaten, keine Frage nach der Erfahrung. Mit den voreingestellten Tagen gelangt man über „Plan vorschlagen“ und „Plan nutzen“ zu „Heute“. Der eigene Plan führt in die Bearbeitung.

## „Heute“ (SEEV und CRAP, auf Wunsch entschlackt)

Oben Tag, Zahl der Übungen und Dauer, darunter die Woche als Stange, in der Mitte die Scheibe, unten „Übungen“, „Anpassen“ und der Start.

Die Scheibe ist rechts vom Bildschirm angeschnitten, flach und nicht räumlich. Auf ihr steht die Zahl der Sätze. Jedes rote Stück am Rand ist ein Satz, zwischen zwei Übungen ist die Lücke breiter, und links stehen die Übungen in derselben Reihenfolge, in gleichem Abstand und ohne das Gerät in Klammern, außer zwei hießen dann gleich. Reicht der Platz nicht für alle Namen, steht keiner da, „Übungen“ zeigt sie weiter (`rim.ts`, `Plate.tsx`).

Ein Tag zeigt nur, was auf ihm liegt. Bei der zweiten Sportart ist das eine kleinere, helle Scheibe wie in der Woche, gefüllt, sobald sie zählt. Was als Nächstes dran oder noch offen ist, steht nur heute da.

- **Wert und Erwartung:** Der Startknopf steht immer an derselben Stelle ganz unten. Ein Hinweis steht darüber und nimmt der Scheibe den Platz, nie dem Knopf. Ist es zu eng, rollt der Hinweis hinter den Knöpfen. Höchstens einer auf einmal.
- **Aufwand:** „Übungen“ zeigt alles zum Training, auch welches Gewicht steigt. Ist es geschafft, stehen dort die Sätze, wie sie waren. Ein Tipp auf einen Satz öffnet dieselbe Eingabe wie im Training (`SetSheet.tsx`): Gewicht, Wiederholungen, Reserve. Gespeichert wird erst mit „Satz 2 ändern“, Schließen verwirft. „Löschen“ steht dort klein an derselben Stelle wie im Training, weit weg vom Speichern. In der Liste selbst kommt kein Knopf dazu. Ganz unten steht „Training löschen“. Danach ist der Tag wieder offen und lässt sich nachtragen. Sind nur Aufwärmsätze übrig, steht „Nur aufgewärmt“ da, und „Übungen“ führt weiter zu ihnen. Dasselbe Fenster öffnet sich unter Fortschritt, Wochen (`SessionSheet.tsx`). „Anpassen“ enthält Verschieben, Wenig Zeit und Entlastung, alles selten. Wenig Zeit und Entlastung haben dieselben Schalter, und immer gilt nur eines.
- **Grenzfall:** Beim Start am Dienstag kann das Wochenziel drei betragen, obwohl nur noch zwei Termine geplant sind. Prüfen, ob Ziel, tatsächliche Termine und bereits absolvierte Trainings klar auseinanderzuhalten sind.

## Fortschritt, Kraft

**Ziel:** Die letzte vergleichbare Leistung erkennen, danach die nächste Vorgabe und ihren Grund. Geschaffte Sätze und geschätzte Werte klar auseinanderhalten. Eine einzelne Leistung ist ein Ausgangspunkt. Wo kein Vergleich möglich ist, bleiben Übungswahl und Protokoll trotzdem erreichbar.

Groß steht der beste Satz vom letzten Mal, wie er wirklich war. Darunter der erste Satz des gezeigten Zeitraums und die nächste Vorgabe. Sie ist genau das, was das nächste Training mit dieser Übung verlangt, auch in einer Entlastung („Nächstes Mal, mit Entlastung“) und in einem anderen Studio. Das geschätzte Maximum steht klein über der Kurve, zu der es gehört. Ein früheres Training nennt die Zeile unter der Kurve erst nach einem Tipp, ihr Platz bleibt frei. Der Rekord nennt nur das Gewicht.

Es gibt nur ein Bild, den Zeitverlauf. Er beginnt mit dem zweiten Training. Davor stehen nur der geschaffte Satz, die nächste Vorgabe und ein Satz, wann der Verlauf kommt. Bei Eigengewicht zeigt er Wiederholungen, bei Klimmzügen mit Hilfe die Hilfe. [Berechnung](TECHNIK.md#kraftverlauf-plateauts), [Gegenproben](UMSETZUNG.md#frühere-fehlerfälle).

Wird eine Übung schwächer, zeigt das die Kurve, und sie steht unter „Zuletzt kein Fortschritt“. Einen Rat gibt es dort nicht.

## Die Reihenfolge läuft weiter

Was trainiert wurde, zählt vor dem, was geplant war. Wer etwas auslässt, macht beim nächsten Mal genau dort weiter, auch in der neuen Woche.
Wer einen Tag vorzieht, macht den geplanten Tag frei. Wer zwei Tage vertauscht, sieht sie vertauscht, aber nur dieses eine Mal.
„Offen“ steht an einem vergangenen Tag, bis das Training nachgeholt ist. Was diese Woche keinen Platz mehr hat, steht unter „Anpassen“ bei „Kommt erst nächste Woche“.
An einem freien Tag, an dem ein Training die Woche zurück auf den Plan bringt, steht dort „Dann passt die Woche wieder zum Plan.“

## Trainingsansicht

Eine Übung, ein Satz, ein Knopf. Oben zeigt die Stange das ganze Training. Ein Tipp darauf oder auf den Namen der Übung öffnet die Liste aller Übungen, dort liegt alles Seltene.

- **Vor dem Satz** stehen Name, „Aufwärmen 1“ oder „Satz 2“, Gewicht und Wiederholungen groß da, das letzte Mal leiser. Ein Tipp auf die Zahl öffnet eigene große Tasten, die Handytastatur kommt nie.
- **Eintragen:** „Satz 2 eintragen“ speichert genau das, was dasteht. Wer weniger geschafft hat, tippt vorher die Zahl an. Auswählen allein speichert nichts.
- **Pause:** Der ganze Grund ist weinrot und sinkt mit der Zeit. Darauf die Uhr, der letzte Satz mit freiwilliger Reserve und was danach kommt. Beides lässt sich antippen und ändern. „Pause beenden“ ist ein eigener Knopf, niemand trägt in der Pause aus Versehen einen Satz ein. Fast niemand lässt das Handy in der Pause offen: Die Uhr ist Stilmittel, der [Ton](ENTSCHEIDUNGEN.md#was-gilt) zählt. Hier nichts weiter ausbauen.
- **Zweimal getippt** zählt einmal: Nach jedem Wechsel ruht der große Knopf 0,7 s. Wer weitertippt, verlängert das höchstens auf 2 s (`useHold.ts`).
- **Marke nach dem Satz:** „+10 kg“ oder „+1 Wdh.“ steht neben dem eingetragenen Satz, bis der nächste kommt. „Rekord“ in Gold nur beim schwersten Gewicht überhaupt, siehe [Rekorde](TECHNIK.md#rekorde-recordsts). Vor dem Satz steht nur mehr Gewicht.
- **Liste der Übungen:** eine Zeile je Übung, die offene zeigt ihre Sätze mit Kreis und Zahlen. Darunter „Ersetzen“, „Noch ein Satz“ und „Mehr“ mit Jetzt oder Später machen, Notiz, Stufen und Aufwärmsatz.
- **Ziehen und Ersetzen** sind zweierlei: Ziehen am Griff ändert nur die Reihenfolge, auch mit den Pfeiltasten. „Ersetzen“ nimmt eine andere Übung, etwa wenn das Gerät besetzt ist.
- **Löschen:** nach links wischen oder antippen und „Löschen“. Danach steht immer „Rückgängig“ da. Eintragen lässt sich durch Wischen nichts.
- **Überblick:** „Training abschließen“ zeigt erst alle Sätze und was noch offen ist. Ist nichts eingetragen, heißt der Knopf „Training verwerfen“, sonst zählte ein leeres Training als erledigt.
- **Abschluss:** Die Sätze rollen einzeln auf den Rand und stapeln sich von unten, jeder mit einem weichen Klick, die Zahl zählt mit. Mit dem letzten Schlag ist die Scheibe voll weinrot und liegt im selben Moment auf der Stange der Woche. Bild und Klang rechnen mit denselben Zeiten (`stacking` in `rim.ts`). Bei 13 Sätzen dauert es gut 2 Sekunden, warten muss niemand darauf. Darunter, was besser war als letztes Mal. Wer mehr gemacht hat als geplant, kann es einzeln „In den Plan übernehmen“.

**Woran sich Änderungen messen:** Falsche Einträge, unbemerkte Gewichtswechsel und verlorene Korrekturen wiegen schwerer als ein Tipp weniger.

## Bewegung

Was der Finger trifft, antwortet sofort (`src/services/press.ts`). Sonst bewegt sich nur, was gerade kommt oder geht, und nur einmal. Fenster gleiten in 0,22 s von unten herein, der Hintergrund wird in 0,16 s dunkel, „Rückgängig“ kommt in 0,18 s.
Beim Öffnen von Kilo und beim Wechsel des Tages rollen die Sätze in unter einer Sekunde herein, stumm und nicht bei jedem Seitenwechsel. [Warum stumm](ENTSCHEIDUNGEN.md#geprüft-und-verworfen).
Wer auf dem Handy weniger Bewegung eingestellt hat, sieht keine davon.

## Wörter

„Training“ statt Einheit, „in Reserve“ statt RIR, „geschätztes Maximum“ statt 1RM, „Entlastung“ statt Deload, „Sätze pro Muskel“ statt Volumen.
„Sicherung“ heißt überall so, auch in den Einstellungen. Aktionen stehen als Wort da, nicht als Symbol zum Raten.
Keine Pfeile, Punkte oder Haken als Satzzeichen. Hinweise höchstens ein, zwei Zeilen.

## Nichts ändert sich still

Ein Knopf tut nur, was darauf steht. Ändert sich noch etwas mit, steht es am Knopf, daneben oder in der Rückmeldung.

- **Entlastung** heißt überall so und steht an einer Stelle, unter „Anpassen“: „Aus“, „Nur jetzt“ oder „7 Tage“. Solange die
  sieben Tage laufen, steht das Ende bei jedem Training. Von selbst schaltet Kilo sie nie ein. „Heute“ bietet sie nur an, wenn mindestens ein Drittel der Übungen klar schwächer wurde ([Regel](TECHNIK.md#zweite-sportart-und-erholung-externalloadts-recoveryts)), und nennt die Beobachtung, keine Ursache. Bei einer einzelnen Übung gibt es keinen Rat.
  Die Wirkung der konkreten Kilo-Entlastung auf den Muskelaufbau ist offen. Keine Garantie geben.
- **Anderes Gewicht als letztes Mal:** Der Grund steht direkt beim Satz. Sonst steht er in der Liste unter „Mehr“.
- **Wochentag im Plan:** Ist er belegt, tauschen beide Tage, mit „Rückgängig“. Vorher verlor einer still seinen festen Tag,
  und alles, was diese Woche verschoben war, sprang zurück.
- **Neuer Plan:** „Trainingstage pro Woche“ setzt auch das Wochenziel, und das steht dort. Die Einstellung nennt die Tage des Plans.
- **Zweite Sportart:** An einem Tag ohne festen Termin nimmt ein zweiter Tipp auf „Sparring“ oder „Technik“ den Eintrag wieder weg. Bei einem festen Termin gibt es dafür „Ausgefallen“. Der Hinweis auf schwere Beine erscheint nur, solange der Termin noch kommt. Dass Sparring den Griff ermüdet, steht bei der Übung, die es betrifft.
- **Hinweis ausblenden** gilt auch nach dem Schließen der App: 2 Tage (Trainingstage in Folge), 14 Tage (Entlastung), 28 Tage (Termin).
- **Bestwert** heißt es erst ab einem Prozent und einem Kilo mehr. Darunter schwankt die Schätzung von Tag zu Tag.

## Hinweis auf die Sicherung

Höchstens einmal im Monat, nur unter einem erledigten Training, nie davor. „Hinweis ausblenden“ gibt 30 Tage Ruhe. „Sicherung ansehen“ führt zu
den Einstellungen (`src/engine/backupHint.ts`). Sichert Klarheit Kilo in Nextcloud, kommt der Hinweis nicht mehr.

Oben neben den Einstellungen steht dann ein Symbol: Pfeile = sichert gerade, Wolke mit Haken = gesichert, durchgestrichene Wolke = offline
oder es klappt nicht. Ein Tipp darauf öffnet die Einstellungen, dort steht es in Worten.
