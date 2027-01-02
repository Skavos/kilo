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

### Trainingsansicht

Geprüft in `tests/ui/workout.test.ts`, Bildschirme von 360 × 640 bis 412 × 915. Jeder Test vergleicht Anzeige und Speicher. Bei Änderungen dieselben Fälle wieder grün bekommen.

| Fall | Erwartung |
| --- | --- |
| Vorschlag 130 kg × 8, erst 7 wählen, dann eintragen | Auswählen speichert nichts. Danach steht genau 130 × 7 da. |
| Nach dem Eintragen mehrmals schnell weitertippen | Kein zweiter Satz, kein ungewolltes Ende der Pause. Eine absichtliche Eingabe geht bald wieder. |
| Satz 1 auf 140 kg korrigieren, in der Pause Satz 2 auf 120 kg vorbereiten | Ein Eintrag je Satz. Satz 2 ist offen, Satz 3 bleibt. |
| Gewicht für offene Sätze übernehmen, einen Satz eintragen, dann „Rückgängig“ | Der spätere Eintrag bleibt. |
| Meldung sichtbar | Gewicht, Wiederholungen und Hauptaktion bleiben lesbar und erreichbar. |
| Mehr gemacht als geplant | Nichts ist vorausgewählt. Übernommen wird genau das Gewählte, auch bei doppeltem Tippen. |

**Offen am Gerät:** Einhandbedienung, helles Licht, TalkBack, Zurück-Geste, sehr große Systemschrift. [Beobachtungstest](#kurzer-beobachtungstest-im-studio) mit wechselnder Reihenfolge.

### Einstieg

**P1-6 · Vorschlag** Den ersten Geräteversuch ohne Einweisung beobachten. Reicht der geschätzte Startwert oder hilft eine knappe Anleitung zum leichten Ausprobieren? Dauer als Schätzung kennzeichnen. Vier Tage mit 75 Minuten und Maschinenpräferenz ergaben im Rechentest 24, 21, 25 und 21 Arbeitssätze. Zeitbudget allein belegt keinen Bedarf. Kürzeren Einstieg gegen den Bestand bis zum zweiten Besuch prüfen.

### Frühere Fehlerfälle

Alle vier waren am Stand `2743589` nachstellbar und sind behoben. Die Fälle bleiben als Gegenprobe.

1. **Sicherung ohne Training.** Ein eigener Plan wurde beim Laden ohne Frage ersetzt. Jetzt fragt Kilo immer, sobald etwas eingerichtet ist. Abbrechen lässt alles, wie es war (`tests/ui/start.test.ts`, vergleicht alle Tabellen).
2. **Wiederholungsbereich.** 15 bis 12 ließ sich speichern. Jetzt gilt der alte Bereich weiter, bis beide Zahlen zusammenpassen, und das steht am Feld. Alte Pläne mit solchen Werten bleiben lesbar (`planEdit.test.ts`, `start.test.ts`).
3. **Nur Fehlversuche.** Die Übungswahl unter „Kraft“ verschwand. Jetzt bleibt sie, mit einem Satz, warum nichts gezeichnet ist (`start.test.ts`).
4. **Wechselnder Vergleichssatz.** Drei Termine mit 2, 2 und 1 in Reserve:

| Termin | Satz 1 | Satz 2 | Satz 3 |
| --- | --- | --- | --- |
| zweimal | 120 × 11 | 120 × 10 | 120 × 9 |
| danach | 120 × 12 | 120 × 11 | 110 × 10 |

Zwei Sätze waren besser, trotzdem hieß es „Du schaffst weniger“: Über zehn Wiederholungen fiel ein Satz heraus, und nur der leichte dritte blieb übrig. Jetzt zählt der beste Satz, und die Reserve wird Satz für Satz verglichen (`progressRules.test.ts`). Ein wirklicher Rückgang muss weiter auffallen.

**Am Stand `720cc75` nachgestellt und behoben (29.12.2026):**

| Fall | Vorher | Gegenprobe |
| --- | --- | --- |
| 3 × 120 kg × 8, dreimal oder zweimal gleich | keine Linie | `axis.test.ts`, `tests/ui/progress.test.ts` |
| 120 × 9 mit 1 in Reserve | „Zuletzt 120 × 8“ | `setText.test.ts`, auch fehlende Reserve |
| 8, 10, 12, 8 Wiederholungen | „Seit 4 Trainings gleich“ mit Rat | `standstill.test.ts`, 19 Verläufe von Hand |
| Leichter nach sechs Wochen Pause | „Du schaffst weniger“, Entlastung empfohlen | `standstill.test.ts` |
| Studio von Hand gewählt | Meldung fehlte | `tests/ui/progress.test.ts` |
| Dieselbe Übung im anderen Fenster in den Plan gelegt | verschwand beim Zurücknehmen mit | `tests/ui/workout.test.ts`, `planEdit.test.ts` |

**Am Stand `2076de9` nachgestellt und behoben (30.12.2026):**

| Fall | Vorher | Gegenprobe |
| --- | --- | --- |
| Latzug mit Aufwärmsätzen gegen Klimmzug ersetzt | 45 kg zum Aufwärmen, als Zusatz oder als Hilfe | `swapWarmups.test.ts`, `tests/ui/correct.test.ts` |
| Sieben Tage Entlastung | Fortschritt nannte 130 kg × 8, das Training verlangte weniger | `nextWorkout.test.ts`, `tests/ui/correct.test.ts` für alle Übungen des Tages |
| Einziger Arbeitssatz gelöscht, zwei Aufwärmsätze übrig | „Geschafft“, und von „Heute“ kam man nicht mehr an die Sätze | `tests/ui/correct.test.ts` |
| Beinheben 15 Wiederholungen, 1 in Reserve bei Ziel 2 | nächstes Mal 12, obwohl „unter dem Ziel: halten“ gilt | `nextWorkout.test.ts` |
| Eigenes Startgewicht eingetragen | „40 kg sind nur ein Startwert“ blieb stehen | von Hand, `startIsReplaced` |
| Kategorie „Bizeps“ aus FitNotes | wurde Brust | `roundTrip.test.ts` |

**Am Stand `162ac8c` nachgestellt und lokal behoben (30.12.2026)**

| Fall | Vorher | Gegenprobe |
| --- | --- | --- |
| Latzug ohne Verlauf nach Rücktausch über „Ersetzen“ | Aus 40 kg Aufwärmen und 60 kg Arbeit wurden 12,5 und 20 kg | `tests/ui/correct.test.ts` |
| Klimmzug mit 40 kg Hilfe | Entlastung beim ersten Mal oder fehlende Gerätestufe ergab weniger Hilfe, obwohl mehr verfügbar war | `trust.test.ts` |
| 20 kg Hilfe × 8 bleibt, leichterer Zusatzsatz entfällt | Falscher Abwärtstrend | `achievement.test.ts` |
| Zwei Arbeitssätze und ein Fehlversuch | Die Wochenscheibe zählte drei Sätze | `design.test.ts` |
| FitNotes | Gleichzeitige Importe verdoppelten Tage, mehrzeilige Notizen brachen ab, unmögliche Daten kamen in die Sicherung | `roundTrip.test.ts` |

**Weitere UX-Aufgaben für Plan und Fortschritt.** Einen Dienstag verschieben und erklären lassen, was nächste Woche gilt. Eine Übung im Plan ändern, Gerätedaten finden und die nächste Last begründen lassen. Bei einem, mehreren und sehr vielen Terminen einen Eintrag wiederfinden. In der langen Testreihe waren einzelne Trefferflächen des Diagramms bei 360 px nur rund 2,6 px breit. Zeitraumauswahl oder zugängliche Liste gegen den Bestand testen. Bei „Muskeln“ fragen, wie halbe Sätze zustande kommen und ob der Orientierungsbereich als Pflicht verstanden wird.

### Grenzfälle

**P2 · bei Bedarf** Erledigt: Pausen zählen Kalendertage, und der CSV-Export nennt auch kurz nach Mitternacht den richtigen Tag (`days.test.ts`). FitNotes mit ergänztem Tag und mit unbekannter Übung (`roundTrip.test.ts`). Offen: Vor Umbauten an `useAppData` oder Wake Lock Eingabe und Sperrwechsel mit langer Historie messen.

## Hörtest am Handy

Das kann nur der Nutzer prüfen. Das ist die wichtigste offene Prüfung: In der Pause liegt das Handy meist weg. Den Ton mit Musik, über Kopfhörer, bei leisem Handy, mit gesperrtem Bildschirm und nach einem Wechsel zu einer anderen App anhören. Nach Überspringen oder bei ausgeschaltetem Ton darf nichts nachläuten. Keine ungefragte Musikpause einbauen.

**Im Browser mit nachgestelltem Ton geprüft** (`tests/ui/rest.test.ts`): einmal pünktlich, nach „Pause beenden“ still, nach „+15“ später, bei gebremster Seite nicht doppelt, nach weggenommenem Ton kein Nachläuten, nach langem Schlaf still, nach dem Neuöffnen reicht eine Berührung.

**Erster Bericht vom Handy (30.12.2026, noch mit dem alten Ton):** erst gar kein Ton, dann einmal, danach jedes Mal, wenn Kilo geschlossen war. Ursache offen, im Browser ließ es sich nicht nachstellen. Android-Version und Akku-Einstellung von Firefox sind noch nicht bekannt.

**Nur aus der Dokumentation, am Handy offen:**
- **Ab Android 17** wird Ton aus dem Hintergrund stumm geschaltet, ohne Fehlermeldung, wenn die App weder sichtbar ist noch einen Vordergrunddienst hat ([Android](https://developer.android.com/about/versions/17/changes/bg-audio)). Das gilt für alle Apps, also auch für Firefox. Ob Firefox für eine Seite wie Kilo so einen Dienst hält, ist nicht belegt. Beim Hörtest darum die Android-Version notieren. Bleibt es bei gesperrtem Bildschirm still, liegt es wahrscheinlich hieran und nicht an Kilo.
- Android friert Apps im Hintergrund ein ([Android](https://source.android.com/docs/core/perf/cached-apps-freezer)). Dann laufen weder Uhr noch Mitteilung.
- **Bis das geklärt ist,** hilft nur: Mitteilung in den Einstellungen einschalten, sie nutzt den Ton von Android, braucht aber eine laufende Seite. Sicher ist der Ton nur bei sichtbarem Kilo.

**Was eine APK dafür braucht:** Eine Hülle um die Webseite reicht nicht. Nötig ist einer von zwei Wegen, beide am Gerät zu prüfen: ein Vordergrunddienst, der beim Eintragen startet und die Pause als Mitteilung zeigt, oder ein genauer Wecker mit dem Tonkanal für Wecker. Die Erlaubnis dafür ist bei [neu installierten Apps meist aus](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms), `USE_EXACT_ALARM` erlaubt Google Play nur Wecker- und Timer-Apps. In beiden Fällen darf der Ton die Musik nur kurz leiser machen, nie anhalten.

## Leitplanken für Änderungen am Training

### Blicktest

Eine gute Variante besteht den Blicktest zwischen zwei Sätzen. Was mache ich gerade, mit welcher Last, was tippe ich jetzt? Zum Vergleich ein Bildschirmfoto der bisherigen und einer vereinfachten Ansicht verwenden. Mehrere neue Funktionen dürfen den Platzbedarf im Normalfall nicht vergrößern.

| Moment | Was zuerst ins Auge fallen soll | Was warten kann |
| --- | --- | --- |
| Heute | Tag, Dauer, Start oder Fortsetzen | Planpflege, seltene Änderungen unter „Anpassen“ |
| Plan | Wochentage, Umfang beim Öffnen eines Tages | Reserve, Steigerungsart, Stufen und weitere Details am passenden Ort |
| Vor dem Satz | Gewicht, dann Wiederholungen und Übung, Aufwärmen oder Arbeit | Der Unterschied zum letzten Mal nur, wenn es einen gibt. Höchstens ein relevanter Grund. Keine zweite Erklärung derselben Zahl. |
| Pause | Der nächste Satz, dazu die Restzeit. Meist schaut niemand hin, der Ton zählt. | Zeit ändern oder Pause beenden. Reserve eindeutig dem gerade erledigten Satz zuordnen. |
| Übung fertig | Kurz die nächste Vorgabe für diese Übung und dann der nächste Schritt | „Nächster Satz“ und „Nächstes Mal“ sprachlich trennen. Kein zusätzlicher Bestätigungsbildschirm. |
| Training fertig | abgehakte Übungen, tatsächliches Ergebnis | Ein hilfreicher Vergleich oder Ausblick, falls belastbar. Keine Abfrage nach jedem Besuch. |
| Fortschritt | Werde ich stärker, bei jeder Übung auf einen Blick | Details und geschätztes Maximum nach Öffnen. Ohne Vergleich „Erster Eintrag“ statt Rekord. |

**Gestaltung** [Bestehende Ansicht](DESIGN.md#trainingsansicht) als Ausgangspunkt verwenden. Präzise Reaktion, ruhige Übergänge und zuverlässiges Zurücknehmen zählen. Die Tabelle gibt Prioritäten vor und fordert keine zusätzlichen Elemente.

- **SEEV und Fitts.** Aktueller Satz und häufigste Aktion im Blick und gut mit einem Daumen erreichbar. Knopf und Werte springen bei offener Tastatur, eingeblendeter Reserve und langer Gerätebezeichnung nicht aus dem Griff. Tippziele mindestens 44 px. Plus und Minus auch einhändig prüfen.
- **CRAP und Gestalt.** Zahlen spaltenweise ausrichten, kg und Wiederholungen räumlich zu ihrem Wert, Aufwärmen und Arbeit eindeutig unterscheiden. Pro Zustand ein Schwerpunkt. Farbe nie als einziges Signal. Kontrast mindestens 4,5 zu 1 für normalen Text und 3 zu 1 für notwendige visuelle Erkennungsmerkmale vorsehen. Bei hellem Studiolicht prüfen.
- **Hick und vertraute Muster.** Der normale Fall braucht einen Tipp. Erst beim Bearbeiten öffnen sich weitere Möglichkeiten. Keine parallelen Wege für dieselbe Aktion. Zugeklappte Details dürfen geplante oder eingetragene Werte nicht verschleiern.
- **Rückmeldung.** Druck sofort sichtbar. Bei verzögertem Speichern den ausstehenden Zustand erkennbar halten, bei Fehler bis zur Klärung warnen. Kurze Bewegung verdeutlicht, wohin eine Übung wandert. Einstellung für reduzierte Bewegung beachten. Keine Animation blockiert die Eingabe. Scheibe und abschaltbarer Klang am Trainingsende bleiben der besondere Moment.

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
| Nach dem ersten gelungenen Training | Wer möchte, wählt eine kleine Vorbereitung für den nächsten Besuch. „Wenn ich meine Tasche ausräume, lege ich ein frisches Shirt hinein.“ | Wenn die abgehakte Liste und der nächste Termin schon reichen. Kein zweiter Abschlussdialog. |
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
