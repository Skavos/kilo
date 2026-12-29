# Kilo im Studio

Arbeitsauftrag für die nächste Weiterentwicklung. [PLAN.md](PLAN.md) führt den aktuellen Stand. Die Beispiele hier zeigen, woran eine Lösung gemessen wird. Sie sind keine fertige Oberfläche und keine Freigabe zur Veröffentlichung.

## Vorgehen

Der [nächste Schritt im Plan](PLAN.md#nächster-schritt) bestimmt die Reihenfolge. Laufende Arbeit erhalten. Bei einem Fehler den kleinsten Fall am aktuellen Code nachstellen, Ursache beheben und denselben Fall mit einer Gegenprobe prüfen. P1 vom ersten bis zum zweiten Besuch als durchgängigen Ablauf betrachten.

**Eigene Vorschläge sind erwünscht.** Die Ergebnisse zu Datentreue, Sicherheit und Bedienbarkeit sind verbindlich. Für alles andere darfst du bessere Wege finden. Hinterfrage auch diese Doku. Falls ein vorhandenes Bedienelement die Aufgabe lösen kann, probiere diese Variante zuerst. Ein entfallener Schritt kann wertvoller sein als eine neue Funktion. Orientierung bei jeder Idee geben weniger Entscheidungen, weniger Fehler, verständliche Automatik und tatsächlicher Trainingsnutzen.

- **Bei Unsicherheit über Training** die konkrete Frage eingrenzen und bei Bedarf aktuelle Übersichten oder Originalstudien nachprüfen. Teilnehmer, Dauer, Ergebnis und Grenzen prüfen. In [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md) knapp festhalten, was die Quelle für Kilo ändert. Eine präzise Geräte- oder Zeitschwelle bleibt eine Produktannahme, bis sie für diesen Zweck belegt ist.
- **Bei Unsicherheit über die Bedienung** dieselbe Aufgabe mit der bestehenden und einer eigenen, ruhigeren Variante auf kleinem Bildschirm prüfen. Den stärkeren Entwurf empfehlen und auch benennen, was die andere Variante besser kann. Vor größeren sichtbaren Änderungen Bilder nach [AGENTS.md](../AGENTS.md) zeigen. Wenn eine echte Präferenz, ein Eingriff in gewohnte Abläufe oder ein Datenrisiko bleibt, kurz mit konkreten Optionen fragen. Sichere Details selbst entscheiden.
- **Übergeben** mit einem knappen Vermerk im Plan. Was ist erledigt, welcher Test belegt es, was ist am echten Gerät offen, was folgt? Keine vollständigen Testprotokolle oder privaten Daten einchecken.

**Unabhängig prüfen.** Bei konkurrierenden Ideen je eine kleine Aufgabe mit dem heutigen Stand und dem Entwurf lösen. Vorab festlegen, woran die neue Variante scheitern würde. Beispiel „Ein Tipp weniger, aber eine Person übernimmt unbemerkt das Gewicht der falschen Maschine“ ist eine Verschlechterung. Bei einem Fehler möglichst zuerst einen Gegenversuch zur eigenen Erklärung machen. Besonders bei Berechnungen darf der Test die Implementierung nicht nacherzählen. Die Wünsche im Chat geben das Ziel vor. Ein Vorschlag von Claude oder aus dieser Datei kann sich als unnötig erweisen.

**Frischer Blick.** Bei einer langen, aber schlüssigen Bearbeitung reicht ein Zwischenstand. Wenn zwei Korrekturen dasselbe Problem nicht lösen, frühere Annahmen der aktuellen Aufgabe widersprechen oder ein unabhängiger Blick auf eine riskante Änderung hilft, einen neuen Chat anbieten. Übergabe in höchstens fünf Zeilen mit Ziel und Grenzen, Zweig und Commit samt ungesicherten Änderungen, kleinstem Beispiel mit Soll und Ist, ausgeführten Prüfungen und nächstem offenen Punkt. Für eine unabhängige Prüfung zuerst den Fall beurteilen lassen, bevor die bevorzugte Lösung gezeigt wird. Neue Sitzung liest den aktuellen Stand. Keine Gesprächsprotokolle, Zugangsdaten oder privaten Angaben ins Repository. Hintergrund bei [Anthropic](https://code.claude.com/docs/en/best-practices).

## Abnahme der Trainingsrunde

### Fassung 1 im Hochformat

**P1-3, Bedienung prüfen.** Die jüngste weinrote Fassung mit gefüllten Scheiben ist die Arbeitsgrundlage. Vor dem Fortsetzen feststellen, wo der bearbeitbare Stand liegt. Lokale Änderungen erhalten. Die Bilder zeigen die Gestaltung, der Stand `2743589` enthält noch die Tabelle. Bei einer Abweichung genau angeben, welche Version geprüft wurde.

**Zuerst den normalen Ablauf durchspielen.** 390 × 844 CSS-Pixel, Standardschrift, erfundene Daten. Dieselbe Runde bei 360 × 640 und 412 × 915 wiederholen. Erst ohne Anleitung, beim zweiten Mal mit einer Abweichung. Je Aufgabe tatsächliche Eingabe, gespeicherte Werte und nächsten Vorschlag abgleichen. Eine automatisierte Wiederholung belegt keine Erstverständlichkeit.

| Versuch mit Beispieldaten | Erwartetes Ergebnis |
| --- | --- |
| Beinpresse, drei Arbeitssätze, Vorschlag 130 kg × 8. Erst 7 wählen, dann eintragen. | Vor dem Eintragen ist der Satz offen. Ziel 8 und Auswahl 7 bleiben unterscheidbar. Ein Tipp auf die Hauptaktion speichert genau 130 kg × 7. Bei unverändertem Vorschlag genügt ein Tipp. |
| Nach dem Eintragen zweimal schnell und nochmals nach einer halben Sekunde an dieselbe Stelle tippen. Anschließend die Pause bewusst beenden. | Kein zweiter Satz, kein ungewolltes Pausenende. Eine absichtliche Eingabe bleibt zeitnah möglich. Prüfen, ob wiederholte Tipps eine Sperre immer weiter verlängern. |
| Nur Satz 1 auf 140 kg korrigieren, wieder öffnen und erneut eintragen. In der Pause Satz 2 auf 120 kg vorbereiten. | Beim Öffnen bleiben 140 kg und 7 erhalten. Danach steht im Protokoll genau ein Satz. Satz 2 ist offen, Satz 3 bleibt bei 130 kg. Die [Übernahme](#gewicht) getrennt prüfen. |
| Eine Gewichtsänderung für offene Folgesätze übernehmen, anschließend einen Satz speichern und die frühere Änderung zurücknehmen, falls noch angeboten. | Die spätere Buchung bleibt erhalten. Nach Unterbrechung stimmen Übung, Satz, letzte Leistung und nächste Last. Der Timer allein speichert nichts. |

**Dann die seltenen Wege prüfen.** „Das Gerät ist besetzt. Mach etwas anderes und komm danach zurück.“ Erst beobachten, wo die Person tippt. Tausch, Später machen, Sortieren und Zusatzsatz über den Übungsnamen ausprobieren. Eine begonnene Übung behält alle Einträge. Nur offene Übungen am Griff verschieben, dieselbe Aufgabe auch ohne Ziehen lösen. Links und rechts wischen darf keinen Satz speichern oder löschen. [Alternative zum Ziehen](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html).

**Danach nur gezielt verfeinern.**

- **Rückmeldung zuerst.** Die helle Meldung kann große Werte verdecken. Solange sie sichtbar ist, müssen Gewicht, Einheit, Wiederholungen und die Hauptaktion lesbar und erreichbar bleiben. Bei Platzmangel eine verzichtbare Hinweiszeile ersetzen. Die Hauptaktion darf dabei nicht unter dem Daumen wegrutschen.
- **Werte prüfen.** Gleiche Vorgabe im Normalfall, danach 130 × 8, 120 × 12 und 110 × 10 für drei aufeinanderfolgende Sätze. Wird die Last vor jedem Satz richtig erkannt? Korrektur des letzten Satzes, Änderungen am nächsten und Übernahme für mehrere Sätze unterscheiden. Bei Fehlbuchungen prüfen, ob Werte im Knopf nur bei einer Abweichung helfen.
- **Übergänge prüfen.** Auf „Heute“ freien, geplanten, nachgeholten und erledigten Tag unterscheiden. Training starten, unterbrechen, zurückkehren, abschließen und im Verlauf wiederfinden. Auf der Stange laufenden Satz, erledigte und offene Sätze erkennen. Kontrast auch bei halb abgelaufener Pause sowie aktiver und vorübergehend gesperrter Taste prüfen.

**Ergebnis festhalten.** Ein bedienbarer Durchlauf mit Satz, Pause, Korrektur und Rückkehr genügt für die Entwurfsabnahme. Bei Problemen die kleinste passende Änderung prüfen. Vor Integration folgt die [Belastungsprüfung](#belastung) mit Dezimalgewicht je Hantel, Eigengewicht ohne irreführende „0 kg“, sechs Sätzen und Querformat. Offene Geräteprüfungen im Plan belassen.

### Belastung

**P1-3** [Entwurfsrichtung](DESIGN.md#trainingsansicht) mit derselben Aufgabe gegen den Bestand prüfen. In Firefox bei 360 × 640 wuchs die untere Leiste von 94 auf 207 px. Bei 320 × 568 mit 200 % Grundschrift belegte sie nach Reload in einer Pause 564 px. Bei simulierten 360 × 360 war das fokussierte Gewicht verdeckt. Das sind Browsermessungen ohne echte Android-Tastatur.

- 320 × 568 und 360 × 640 jeweils mit 100 und 200 %, langem Namen und 2, 3 und 5 Arbeitssätzen. Aufwärmen, Timerende, Reserve, Undo, Abbruch und Rückkehr. Bei knapper Höhe fixierte Bereiche auflösen. Fokussierter Wert, Einheit und Übernahme müssen erreichbar bleiben.
- Zusätzlich zu Mindestmaßen und Seitenbreite echte Sichtbarkeit und Treffer prüfen, etwa mit `elementFromPoint` nach dem Scrollen. Kein Sprung unter dem Daumen. Einhandbedienung, Licht, TalkBack, Systemtastatur und Bluetooth am Gerät offen. [Beobachtungstest](#kurzer-beobachtungstest-im-studio) mit wechselnder Reihenfolge durchführen.

### Gewicht

**P1-2** Beinpresse mit 40, 40, 40 kg. Satz 1 abhaken, Satz 2 auf 50 ändern und abschließen. „50 kg auch für Satz 3“ funktionierte. Angebot nahe dem aktiven Satz erreichbar halten. Übernehmen ändert nur den offenen Zielwert, erst Abhaken erzeugt das Log. Rückgängig darf spätere eigene Eingaben nicht löschen. Gegenprobe 60, 60, 55 sowie früherer offener Satz, eigene Änderung, Zusatzsatz und Aufwärmen. Keine ungenannten Ziele verändern.

### Planübernahme

**P1-5 · beschlossen** Im Abschluss „Plan anpassen“ nur bei passenden Ergänzungen anbieten. Beispiel „Brustpresse künftig 4 statt 3 Sätze“ und „Rudern mit 2 Sätzen ergänzen“. Beide einzeln wählbar, zunächst nichts markiert. Normales Beenden lässt den Plan unverändert. Bestehenden Vorschlag für wiederholten Tausch erhalten.

- Keine Auswahl, eine oder beide wählen. Danach exakt die gewählten Ergänzungen nur im zugehörigen Plantag. Keine automatischen Kürzungen durch Auslassen, „Wenig Zeit“, Entlastung oder andere Reihenfolge. Keine heutigen Ist-Werte, Fehlversuche oder Reserve als fixe Vorgabe. Die echte Leistung bleibt Grundlage der normalen Progression.
- Doppeltipp, bereits enthaltene Übung, zwischenzeitlich geänderter Plan, Abbruch und Schreibfehler. Keine Duplikate oder verlorenen Planänderungen. Ein gespeichertes Training bleibt auch bei gescheiterter Planänderung erhalten. Nach Reload Plan, Verlauf und nächste Vorgabe getrennt vergleichen.

### Einstieg

**P1-6 · Vorschlag** Den ersten Geräteversuch ohne Einweisung beobachten. Reicht der geschätzte Startwert oder hilft eine knappe Anleitung zum leichten Ausprobieren? Dauer als Schätzung kennzeichnen. Vier Tage mit 75 Minuten und Maschinenpräferenz ergaben im Rechentest 24, 21, 25 und 21 Arbeitssätze. Zeitbudget allein belegt keinen Bedarf. Kürzeren Einstieg gegen den Bestand bis zum zweiten Besuch prüfen.

### Gegenproben zum Bestand

Alle vier Fälle am App-Stand `2743589` lokal mit erfundenen Daten in Chromium und Firefox nachgestellt. Vor der Korrektur am jeweiligen Arbeitsstand wiederholen. Einen vorhandenen Test möglichst erst am Fehler scheitern lassen, dann die Ursache beheben und die Gegenprobe prüfen.

1. **Sicherung ohne Training.** Eigenen Plan mit einer Übung anlegen, noch kein Training abschließen. Unter Einstellungen eine gültige Datei mit anderem Plan auswählen. Der vorhandene Plan wurde ohne zweite Bestätigung ersetzt. Auch eigene Übungen, Studiowerte und andere schützenswerte Änderungen berücksichtigen. Abbrechen muss alles erhalten. Nach dem Import von 74 Trainings erschien beim zweiten Versuch die Rückfrage. Nach Abbrechen blieben 74 Trainings. In `tests/ui/start.test.ts` auch den Planinhalt vergleichen und den Direktimport bei leerer Ersteinrichtung prüfen. Siehe `SettingsView.tsx` und `countWorkouts`.
2. **Wiederholungsbereich.** Beinpresse von 8 bis 12 auf 15 bis 12 ändern, Feld verlassen, neu laden. Die ungültige Spanne blieb sogar nach Export und Rückspiel erhalten. In `PlansView.tsx` beide Grenzen zusammen prüfen. Das Tippen von 15 bis 20 in beliebiger Reihenfolge muss möglich bleiben. Widersprüche am Feld nennen. Alte Pläne mit solchen Werten müssen weiter lesbar und korrigierbar sein.
3. **Fehlversuche.** Eine Übung mit gültigen Arbeitssätzen und eine mit ausschließlich null Wiederholungen anlegen. Unter Kraft die zweite wählen. Die Übungswahl verschwand zusammen mit der Kurve, der Text verwies auf das erste Training. In `ProgressView.tsx` einen leeren Verlauf der gewählten Übung von einer leeren Datenbank unterscheiden. Die andere Übung muss erreichbar bleiben. Bei neun erfolglosen Sätzen Beinpresse und drei gültigen Sätzen Brustpresse fehlte die Auswahl schon beim Öffnen. `trainedIds` zählt auch Fehlversuche, bei leerer Zeitreihe endet die Ausgabe vor der Auswahl. Zusätzlich reine Entlastung prüfen.
4. **Wechselnder Referenzsatz.** Beinpresse im selben Studio, drei normale Termine im Wochenabstand, an jedem Termin 2, 2 und 1 Wiederholungen in Reserve für Satz 1, 2 und 3. Auswertung am 29. Dezember 2026 mit festgesetzter Testuhr wiederholen. Den Vergleich unten mit `plateau.ts`, `strengthMap.ts`, Protokoll und Trainingsvorschlag abgleichen.

| Termin | Satz 1 | Satz 2 | Satz 3 | Verwendeter Satz und Schätzung |
| --- | --- | --- | --- | --- |
| 8. und 15. Dezember 2026, jeweils | 120 × 11 | 120 × 10 | 120 × 9 | Satz 2, 168 kg |
| 22. Dezember 2026 | 120 × 12 | 120 × 11 | 110 × 10 | Satz 3, 150,3 kg |

An den ersten beiden Positionen gelang bei gleicher Last und Reserve je eine Wiederholung mehr. Für die Schätzung bleibt zuletzt nur der leichtere dritte Satz übrig. Kilo meldete „Du schaffst weniger“, die Kraftlinien zeigten „Zuletzt 110 × 9“ und das Training schlug zuerst 130 × 8 vor. Der auf zwei Reservewiederholungen umgerechnete Punkt ist kein Protokolleintrag. Der Wechsel der berücksichtigten Sätze verändert auch die mittlere Reserve.

**Zwei getrennte Gegenproben.** Jeweils nur einen Wert am 22. Dezember gegenüber der Tabelle ändern, die Schätzung für den geänderten Satz neu berechnen.

- Satz 3 auf **120 × 10** setzen. Jetzt ist jeder Satz bei gleicher Last und gleicher Reserve um eine Wiederholung besser. Trotzdem meldete Kilo bei 164 kg „Du schaffst weniger, obwohl du dich mehr anstrengst.“ Der Filter bis zehn Wiederholungen lässt nur noch Satz 3 zu. Dadurch fällt die mittlere berücksichtigte Reserve von 1,5 auf 1.
- Stattdessen nur Satz 2 auf **120 × 10** setzen, Satz 3 bleibt bei 110 × 10. Die Warnung verschwand, Schätzung 168 kg.

In `progressRules.test.ts` für `analyzeExerciseTrend` die Reserve je Satz mit `log` setzen. Der Helfer `history` verwendet eine Reserve pro Termin. Prüfkriterium für den ersten Fall ist das Ausbleiben der falschen Warnung. Die angezeigten Schätzwerte oben beschreiben den bisherigen Stand.

**Erwartung:** Tatsächliche Werte, Schätzung und Vorschlag erkennbar trennen. Aus dem Wechsel des Referenzsatzes allein keine Ermüdung ableiten. Gegenproben mit wirklichem Leistungsrückgang, fehlender Reserve, zweitem Studio, Unterstützung, Eigengewicht und Entlastung. Den Algorithmus zur Steigerung separat beurteilen.

**Weitere UX-Aufgaben für Plan und Fortschritt.** Einen Dienstag verschieben und erklären lassen, was nächste Woche gilt. Eine Übung im Plan ändern, Gerätedaten finden und die nächste Last begründen lassen. Bei einem, mehreren und sehr vielen Terminen einen Eintrag wiederfinden. Prüfen, ob beim Wechsel Kraft, Wochen, Kraft die gesuchte Übung erhalten bleiben sollte. In der langen Testreihe waren einzelne Trefferflächen des Diagramms bei 360 px nur rund 2,6 px breit. Zeitraumauswahl oder zugängliche Liste gegen den Bestand testen. Bei „Muskeln“ fragen, wie halbe Sätze zustande kommen und ob der Orientierungsbereich als Pflicht verstanden wird.

### Grenzfälle

**P2 · bei Bedarf** Berlin 22.03. bis 05.04.2026 je 18 Uhr ergab in `trainingBreakDays` 13 volle 24-Stunden-Tage, lokal sind es 14 Kalendertage. Hinweise und Vorschläge an den Grenzen 14, 28 und 84 abgleichen. CSV kurz nach lokaler Mitternacht und FitNotes mit ergänzt importiertem Tag sowie unbekannter Übung prüfen. Vor Umbauten an `useAppData` oder Wake Lock Eingabe und Sperrwechsel mit langer Historie messen.

## Hörtest am Handy

Das kann nur der Nutzer prüfen. Das vorhandene Signal „tief, tief, hoch“ mit Musik, über Bluetooth, bei leisem Handy, mit gesperrtem Bildschirm und nach einem Wechsel zu einer anderen App anhören. Nach Überspringen oder bei ausgeschaltetem Ton darf nichts nachläuten. Eine PWA kann ein Signal verpassen, wenn Android sie im Hintergrund anhält. Das offen dokumentieren, keine ungefragte Musikpause einbauen.

## Leitplanken für Änderungen am Training

### Blicktest

Eine gute Variante besteht den Blicktest zwischen zwei Sätzen. Was mache ich gerade, mit welcher Last, was tippe ich jetzt? Zum Vergleich ein Bildschirmfoto der bisherigen und einer vereinfachten Ansicht verwenden. Mehrere neue Funktionen dürfen den Platzbedarf im Normalfall nicht vergrößern.

| Moment | Was zuerst ins Auge fallen soll | Was warten kann |
| --- | --- | --- |
| Heute | Tag, Dauer, Start oder Fortsetzen | Planpflege, seltene Änderungen unter „Anpassen“ |
| Plan | Wochentage, Umfang beim Öffnen eines Tages | Reserve, Steigerungsart, Stufen und weitere Details am passenden Ort |
| Vor dem Satz | Übung, Aufwärmen oder Arbeit, aktueller Satz, kg und Wiederholungen | Vorherige Werte leiser, höchstens ein relevanter Grund. Keine zweite Erklärung derselben Zahl. |
| Pause | Restzeit und bereits der nächste Satz | Zeit ändern oder Pause beenden. Reserve eindeutig dem gerade erledigten Satz zuordnen. |
| Übung fertig | Kurz die nächste Vorgabe für diese Übung und dann der nächste Schritt | „Nächster Satz“ und „Nächstes Mal“ sprachlich trennen. Kein zusätzlicher Bestätigungsbildschirm. |
| Training fertig | Scheibe auf die Stange, tatsächliches Ergebnis | Ein hilfreicher Vergleich oder Ausblick, falls belastbar. Keine Abfrage nach jedem Besuch. |
| Fortschritt | Eine verständliche Veränderung unter gleichen Bedingungen | Details und geschätztes Maximum nach Öffnen. Ohne Vergleich „Erster Eintrag“ statt Rekord. |

**Gestaltung** [Gewählte Fassung](DESIGN.md#trainingsansicht) als Ausgangspunkt verwenden. Präzise Reaktion, ruhige Übergänge und zuverlässiges Zurücknehmen zählen. Die Tabelle gibt Prioritäten vor und fordert keine zusätzlichen Elemente.

- **SEEV und Fitts.** Aktueller Satz und häufigste Aktion im Blick und gut mit einem Daumen erreichbar. Knopf und Werte springen bei offener Tastatur, eingeblendeter Reserve und langer Gerätebezeichnung nicht aus dem Griff. Tippziele mindestens 44 px. Plus und Minus auch einhändig prüfen.
- **CRAP und Gestalt.** Zahlen spaltenweise ausrichten, kg und Wiederholungen räumlich zu ihrem Wert, Aufwärmen und Arbeit eindeutig unterscheiden. Pro Zustand ein Schwerpunkt. Farbe nie als einziges Signal. Kontrast mindestens 4,5 zu 1 für normalen Text und 3 zu 1 für notwendige visuelle Erkennungsmerkmale vorsehen. Bei hellem Studiolicht prüfen.
- **Hick und vertraute Muster.** Der normale Fall braucht einen Tipp. Erst beim Bearbeiten öffnen sich weitere Möglichkeiten. Keine parallelen Wege für dieselbe Aktion. Zugeklappte Details dürfen geplante oder eingetragene Werte nicht verschleiern.
- **Rückmeldung.** Druck sofort sichtbar. Bei verzögertem Speichern den ausstehenden Zustand erkennbar halten, bei Fehler bis zur Klärung warnen. Kurze Bewegung verdeutlicht, wohin eine Übung wandert. Einstellung für reduzierte Bewegung beachten. Keine Animation blockiert die Eingabe. Scheibe und einzelner abschaltbarer Abschlussklang bleiben der besondere Moment.

### Empfehlung berechnen

Bestehende Verfahren gemäß [TECHNIK.md](TECHNIK.md) beibehalten, bis Vergleichsfälle einen Wechsel begründen. Im einfachen Plan zunächst Wiederholungen innerhalb des Bereichs steigern, danach eine reale Stufe. Bei satzweiser Steigerung jeden Satz gegen seinen eigenen Vorgänger prüfen. Kein Zwang, dass alle Sätze gleichzeitig steigen. Keine KI für Zahlen oder Gründe.

```text
bestimme Übung, Lastart, Gerät und Verfahren
hole letzte vergleichbare Arbeit und getrennt davon den letzten echten Versuch
falls unbekannt oder unplausibel → leicht erproben oder Wert klären
falls zuletzt ausdrücklich gescheitert → machbare frühere Stufe oder neu erproben
sonst → vorhandene Steigerungsregel mit Ist-Werten und optionaler Reserve auswerten
prüfe Unterbrechung und Entlastung anhand der letzten normalen Arbeit
begrenze auf echte Stufen und respektiere Schutz vor großen Sprüngen
falls kein sinnvoller Wert bleibt → neu erproben
gib Ziel und den ausschlaggebenden Grund zusammen zurück
```

Beispiel für klassische Doppelprogression mit Ziel 8 bis 12, Zielreserve erreicht und Schritt 2,5 kg. Bei 60 kg und 12, 12, 11 bleibt das Gewicht, Ziel im letzten Satz ist 12. Erst bei 12, 12, 12 kommen 62,5 kg in Frage. Bei fehlender Stufe, ungeklärtem Gerät oder langer Pause ist der Ausgang anders. Eine spätere Korrektur muss auch die Vorschau berichtigen.

**Tagesform** Bei wenig Schlaf leichter starten oder kürzen lassen. Ein einzelner schwächerer Tag ändert keinen Wochenplan. Nach einer Woche Pause keinen automatischen Abschlag einführen. Die bestehenden Schwellen ab 14, 28 und 84 Tagen ohne Training zunächst als vorsichtige Produkthypothesen prüfen. Keine doppelte Reduktion bei neuem Gerät und Pause. Eine leichtere Woche bleibt freiwillig. Bei Schmerzen keine Ferndiagnose und keine Aufforderung, eine schmerzhafte Bewegung zu erzwingen.

## P2 Ritual und Alltag

**Hypothese** Fürs Dranbleiben könnte die Vorbereitung zu Hause wichtiger sein als noch ein Hinweis im Training. Zuerst mit wenigen Menschen ausprobieren, ob überhaupt eine Hürde besteht. Ein offenes Gespräch nach dem zweiten Besuch reicht oft. „Was hätte dich heute fast vom Training abgehalten?“ Wenn Anfahrt, fehlende Zeit oder Geräteunsicherheit der Engpass sind, hilft ein Taschenhinweis wenig.

| Zeitpunkt | Mögliche Hilfe | Wann Kilo schweigt |
| --- | --- | --- |
| Nach dem ersten gelungenen Training | Wer möchte, wählt eine kleine Vorbereitung für den nächsten Besuch. „Wenn ich meine Tasche ausräume, lege ich ein frisches Shirt hinein.“ | Wenn die Scheibe und der nächste Termin schon reichen. Kein zweiter Abschlussdialog. |
| Zu Hause | Ein eigener Anker, z. B. „Nach dem Zähneputzen stelle ich die Tasche an die Tür.“ Den nächsten realistischen Termin bei Bedarf selbst in den Kalender legen. | Keine Standortabfrage, kein Nachweis und kein tägliches Abhaken. |
| Beim nächsten Öffnen | Passender Trainingstag und ein stabiler Startknopf. Bei Zeitmangel den kurzen Weg leicht finden. | Kein Ritualtext über dem Training und keine tägliche Motivationskarte. |
| Nach einer Lücke | Direkt weiter. Bei Bedarf kürzer oder leichter. Am Ende darf „Zurück im Training“ stehen. | Kein verlorener Punktestand, kein Aufholen aller verpassten Sätze. |
| Nach einigen Wochen | Wenn ein echter Vergleich vorliegt, eine kleine Verbesserung zeigen, etwa mehr Wiederholungen mit derselben Last am selben Gerät. | Ohne vergleichbare Daten keine Erfolgsbehauptung. Bei Stagnation einen konkreten nächsten Schritt statt allgemeiner Sprüche. |

**Versuch nach dem MVP.** Den bisherigen Abschluss mit einem einmaligen, freiwillig gewählten Hinweis vergleichen. Beispiel „Wenn du zu Hause die Tasche ausräumst, pack gleich ein frisches Shirt ein.“ Nur nach dem Ergebnis, wenn keine wichtigere Rückmeldung oder Planentscheidung ansteht. Kein zweiter Dialog, kein Nachweis, kein täglicher Hinweis. Beim Verwerfen bleibt es ruhig. Nach zwei Wochen fragen, ob die Vorbereitung stattgefunden und den nächsten Besuch erleichtert hat oder nur gestört hat. Bei Bedarf später die Rückkehr nach einer Lücke besprechen. Keine versteckte Nutzungsanalyse. Ohne erkennbaren Vorteil den einfachen Abschluss behalten.

**Zurückgestellt.** Keine App-Sperre, Fokusintegration oder Standortabfrage im MVP. Sollte Ablenkung wiederholt stören, zuerst Pausenton bei ausgeschaltetem Display und vorhandenen [Fokusmodus](https://support.google.com/android/answer/9346420?hl=de) ausprobieren. Eine künftige Geräteerkennung darf Gewichtsverläufe nie eigenmächtig einem Studio zuordnen.

## P3 Android und Veröffentlichung

**Ziel nach dem MVP ist eine private, signierte APK.** Die PWA bleibt bis zur geprüften Übernahme nutzbar. Technologie und Vertrieb sind offen. Die Nutzertests können auf der PWA beginnen und sind keine Voraussetzung für einen privaten technischen Versuch. Öffentliche Veröffentlichung separat entscheiden.

1. **Selbst im Gym prüfen.** Zwei bis drei Wochen mit echtem Zeitdruck, mindestens ein Studiowechsel, ein besetztes Gerät, einmal ohne Netz. Nur konkrete Störungen festhalten. Kritische Speicher- oder Gewichtsfehler haben Vorrang. Vor der Weitergabe Name und mögliche Verwechslungen, Anbieterangaben, Datenschutz, Rechte an Übungsmaterial und Datenflüsse einschließlich Hosting und optionaler Sicherung klären.
2. **Kleine Runde.** Drei bis fünf Personen, darunter zwei Neue. Zuschauen, die Bedienung nicht vorführen. Aufgaben siehe unten. Freiwillige Teilnahme, Testdaten verwenden. Bei einer falschen Lastübernahme den Fall zuerst absichern.
3. **Pilot mit insgesamt 10 bis 15 Einsteigern.** In zwei Runden testen und dazwischen ändern. Möglichst einen zweiten Besuch beobachten. Ziel für die zweite Runde z. B. vier von fünf schaffen den Kernablauf ohne Hilfe, niemand speichert unbemerkt eine falsche Last. Das ist ein Freigabekriterium für den nächsten Versuch, kein statistischer Beleg für den Markt.
4. **Private APK erproben.** Vorhandene Logik und Oberfläche möglichst weiterverwenden. Für die technische Wahl Aufwand, Wartung und Nutzen einer kleinen Android-Hülle (etwa Capacitor) mit der PWA vergleichen. Eine Funktion zuerst beweisen, etwa das Pausensignal bei ausgeschaltetem Bildschirm. [Android-Audiofokus](https://developer.android.com/media/optimize/audio-focus) mit anderer Musik-App und Kopfhörern testen. Optional kurz leiser, Musik nur nach ausdrücklichem Wunsch pausieren. Kein Versprechen, beliebige Player steuern zu können. Sperrbildschirm, Vibration und Hintergrundbetrieb auf echten Zielgeräten prüfen.
5. **Migration absichern.** Browser und App-Hülle können getrennte Speicher haben. Vorher exportieren, in einem leeren Testprofil importieren, Übungen, Studiozuordnung, Stufen, letzte Vorgaben und Verlauf vergleichen. Alte Installation erhalten. Klarheits Sicherung und Wiederherstellung getrennt testen. Signierte Testversion, sauberes Update mit denselben Daten und sicher verwahrte Schlüssel. Für eine private Verteilung Obtainium prüfen. [Aktuelle Android-Vorgaben](https://developer.android.com/developer-verification/) für Land, Geräte und Vertriebsweg zum Zeitpunkt der Entscheidung prüfen.
6. **Erst vor öffentlichem Start** Zielgruppe, Name, Store-Texte und Supportweg, Datenschutzerklärung, Löschung und Export, Gesundheitsbezug, Berechtigungen und sichere Updates klären. Keine Therapie- oder Erfolgsgarantien. Zunächst ohne Konto und Bezahlschranke testen. Für ein späteres Abo zuerst wiederkehrenden Nutzen und Zahlungsbereitschaft nachweisen. Zugriff auf die eigenen Daten erhalten. Kein Merge auf `main`, kein Release, keine Verteilung oder externe Einladung allein aufgrund dieses Plans.

### Aufgaben für den Pilotversuch

Jeweils die Aufgabe vorlesen, keine Schaltfläche nennen. Notieren, wo jemand zögert, was er erwartet, was wirklich gespeichert wurde und ob er das nächste Gewicht erklären kann.

- „Du hast zweimal pro Woche 45 Minuten. Fang dein erstes Training an.“
- „Du hast 10 Wiederholungen mit 62,5 kg geschafft. Trage das ein. Was passiert jetzt?“
- „Das nächste Gerät ist besetzt. Mach etwas anderes und komm danach zurück.“
- „Du bist heute in einem anderen Studio. Hier steht eine andere Brustpresse. Zeig, wie du starten würdest.“ Mit simulierten Beispieldaten, keine riskanten Gewichte ausprobieren lassen.
- „Du musst die App kurz schließen. Mach weiter, beende das Training und zeig mir, was beim nächsten Mal dran ist.“
- „Zurück im ersten Studio hast du heute nur eine halbe Stunde. Was würdest du tun?“

### Kurzer Beobachtungstest im Studio

Eine Person mit Trainerplan und eine ohne Plan starten lassen. Zwei weitere starten mit etwas Erfahrung, eine davon an einer unbekannten Maschine. Aufgaben beobachten, nicht gleichzeitig erklären. Erst nachher fragen „Woher kam das vorgeschlagene Gewicht?“ und „Was hat Kilo sich jetzt gemerkt?“ Prüfen, ob die Antworten mit dem Speicherstand übereinstimmen. Bei mehreren Varianten die Reihenfolge wechseln, für den echten ersten Eindruck verschiedene Personen einsetzen.

- Einen verkehrten Vorschlag nur im Prototyp mit erfundenen Daten einbauen, ohne dass jemand hebt. Beispiel „Du bist heute an Maschine B“ und auf dem Bildschirm steht noch A. Wird das vor der Bestätigung bemerkt und ohne Hilfe korrigiert? Erst danach den Zweck erklären.
- Nach dem ersten Satz für ein kurzes Gespräch unterbrechen. Bei der Rückkehr den nächsten Schritt und mögliche Doppeleingabe beobachten. Zusätzlich prüfen, ob eine falsche Wiederholungszahl nach Ende des kurzen Rückgängig-Hinweises korrigiert werden kann.
- Je Aufgabe festhalten, ob sie ohne Hilfe gelang, ob ein Wert falsch übernommen oder unnötig neu eingegeben wurde und wie lange es bis zur richtigen Aktion dauerte. Zeit erst bei gleichem Erfolg vergleichen. Beim ersten Start nur Bedienzeit bis zur ersten sinnvollen Übung messen, nie die Zeit zum Heben minimieren. Kleine Pilotgruppen zeigen Probleme, aber keine belastbaren Marktquoten.

## Prüfstrategie

**Nach Risiko.** Vorrang haben falsche Lasten, verlorene Sätze und unbedienbare Seiten. Ein instabiler Test braucht eine reproduzierbare Ursache. Doppelte Prüfungen zusammenführen, wenn die Abdeckung erhalten bleibt.

**Klein anfangen.** Passenden bestehenden Test lesen, eine kaputte Erwartung mit möglichst wenigen Beispielen belegen, dann beheben. Bei gleicher Ursache mehrere Eingaben in einer Tabelle prüfen. Pro neuem Bedienrisiko möglichst einen realistischen Ablauf ergänzen. Keine zweite Sammlung beinahe gleicher Tests. Testfälle hier sind Aufträge, keine Aussage über bereits erfolgte Prüfungen.

| Bei Änderung an | Zuerst gezielt prüfen | Wichtiger Fehler, der auffallen muss |
| --- | --- | --- |
| Eingabe und Speichern | `workoutDraft`, `workoutModel`, `roundTrip` | Knopf, Datenbank und Wiederaufnahme unterscheiden sich. Wiederholen verdoppelt einen Satz. |
| Studio, Grenzen und Stufen | `weights`, `historyRules`, `trust` | A, B und Rückkehr nach A vermischen Leistungen. Eine gültige Stufe wird überschritten. |
| Empfehlung und Rückmeldung | `progressionRules`, `progressionTable`, `progressRules`, `progressionRir` | Eine Vorschau verspricht eine andere Last, ein Fehlversuch verschwindet oder eine fehlende Reserve wird als echte Null gezählt. |
| Plan, Austausch und Zeit | `planRules`, `weekRules`, `workoutModel` | Ungeeignete Variante, falsche Reihenfolge oder heutige Kürzung verändert den dauerhaften Plan. |
| Bedienung und Ton | `tests/ui/workout.test.ts`, `screens.test.ts`, `audio.test.ts` und echtes Handy | Doppeltipp, Tastatur, Zurück, Neuladen oder ein alter Timer löst die falsche Aktion aus. |

**Drei gezielte Ergänzungen bei der jeweiligen Änderung**

1. **Einstieg als Zustandsfolge.** Leere Installation, Vorschlag, zurück, eigener Plan, Schließen und Öffnen. Keine doppelte Anlage. Eine alte Sicherung ohne Trainingsverlauf darf nicht als frische Installation behandelt werden. Zusätzlich mit einem laufenden Training prüfen.
2. **Nur eine Eingabe variieren.** Zur gültigen A-Historie beliebig viele fremde Maschinensätze in B ergänzen. Für denselben Zeitpunkt, gleiche Unterbrechungsdauer und gleiche sonstige Faktoren bleibt die nächste Maschinenlast an A gleich. Ein zusätzlicher Aufwärmsatz verändert keine Arbeitsleistung. Als kleinen Tabellenfall in bestehende Tests aufnehmen.
3. **Zwei Schreibvorgänge absichtlich vertauschen.** Satz speichern künstlich verzögern, dann den Satz korrigieren oder zurücknehmen. Das ältere Ergebnis zuletzt eintreffen lassen. Bei serialisiertem Schreiben die Reihenfolge prüfen. Erneut öffnen und echten Speicherstand, genau einen korrigierten Satz oder seine Löschung, Timer und Folgevorschlag vergleichen. Kontrollierte Uhr und auflösbare Promises statt fester Wartezeiten verwenden.

Beispiel für die kurze Schleife bei Gewichten und Studios.

```sh
npm test -- src/engine/__tests__/weights.test.ts src/engine/__tests__/historyRules.test.ts
```

Vor jedem Commit `npm test` und `npm run build`. Bei Änderungen an UI oder Training zusätzlich `npm run test:ui -- --project=chromium`. Bei Steigerung `npm run test:deep` und bei größeren Änderungen daran `npm run test:mutation` gemäß [AGENTS.md](../AGENTS.md). Nach dem Push die Ergebnisse einschließlich Firefox abwarten. Bei Speicheränderungen auch alte Sicherung und Rückweg kontrollieren.

**Kontext sparen** Nur die relevante Stelle, die fehlgeschlagene Erwartung und bei Zufallsfällen den Startwert ausgeben. Große Protokolle lokal lassen. Für UI-Änderungen die betroffenen Zustände bei 320 px und großer Schrift ansehen. Am echten Handy zusätzlich Daumenreichweite, Tastatur, TalkBack, Lautstärke und Hintergrund prüfen. Browserergebnisse ersetzen keinen Hörtest. Für den nächsten Durchgang reichen Status, Beleg und offene Frage in einer Zeile im Plan.
