# Kilo im Studio

Arbeitsauftrag für die nächste Weiterentwicklung. [PLAN.md](PLAN.md) führt den aktuellen Stand. Die Beispiele hier zeigen, woran eine Lösung gemessen wird. Sie sind keine fertige Oberfläche und keine Freigabe zur Veröffentlichung.

## Vorgehen

Bei einem Umsetzungsauftrag zuerst den aktuellen Code mit dem ersten offenen P0-Fall vergleichen. Einen Fehler mit einem kleinen Beispiel nachstellen, die Ursache beheben, denselben Fall erneut prüfen. Bereits gelöste Fälle mit Testverweis im Plan abhaken. Reihenfolge bei Abhängigkeiten anpassen. Im Anschluss P1 als zusammenhängenden Ablauf vom ersten bis zum zweiten Besuch prüfen. P2 und P3 brauchen zunächst einen erkennbaren Nutzen im Alltag.

**Eigene Vorschläge sind erwünscht.** Die Ergebnisse zu Datentreue, Sicherheit und Bedienbarkeit sind verbindlich. Für alles andere darfst du bessere Wege finden. Hinterfrage auch diese Doku. Falls ein vorhandenes Bedienelement die Aufgabe lösen kann, probiere diese Variante zuerst. Ein entfallener Schritt kann wertvoller sein als eine neue Funktion. Orientierung bei jeder Idee geben weniger Entscheidungen, weniger Fehler, verständliche Automatik und tatsächlicher Trainingsnutzen.

- **Bei Unsicherheit über Training** die konkrete Frage eingrenzen und bei Bedarf aktuelle Übersichten oder Originalstudien nachprüfen. Teilnehmer, Dauer, Ergebnis und Grenzen prüfen. In [ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md) knapp festhalten, was die Quelle für Kilo ändert. Eine präzise Geräte- oder Zeitschwelle bleibt eine Produktannahme, bis sie für diesen Zweck belegt ist.
- **Bei Unsicherheit über die Bedienung** dieselbe Aufgabe mit der bestehenden und einer eigenen, ruhigeren Variante auf kleinem Bildschirm prüfen. Den stärkeren Entwurf empfehlen und auch benennen, was die andere Variante besser kann. Vor größeren sichtbaren Änderungen Bilder nach [AGENTS.md](../AGENTS.md) zeigen. Wenn eine echte Präferenz, ein Eingriff in gewohnte Abläufe oder ein Datenrisiko bleibt, kurz mit konkreten Optionen fragen. Sichere Details selbst entscheiden.
- **Übergeben** mit einem knappen Vermerk im Plan. Was ist erledigt, welcher Test belegt es, was ist am echten Gerät offen, was folgt? Keine vollständigen Testprotokolle oder privaten Daten einchecken.

## P0-1 Eingabe und Speicherung

**Ziel** Auf dem großen Knopf steht genau der Satz, den Kilo dauerhaft speichert. Erst ein erfolgreicher Schreibvorgang darf als gespeichert bestätigt werden.

**Ausgangslage** In `ActiveWorkoutView.tsx` entstehen Vorschauwerte mit Zahlenparser und Ersatzwert 0. `enteredValues` in `workoutDraft.ts` ersetzt leere Felder durch den Vorschlag. Bei 60 kg und 10 Wiederholungen können so nach dem Leeren unten 0 und 0 stehen, während 60 und 10 gespeichert werden. `App.tsx` stößt das Schreiben des Satzes ohne Abwarten an. Fehlerpfad prüfen.

**Soll**

1. Möglichst eine gemeinsame Auswertung für Zeile, Abschlussknopf, gespeicherten Satz, Rückmeldung und nächste Empfehlung. Das editierbare Feld darf beim Tippen vorübergehend leer sein. Wird dann der Vorschlag übernommen, muss er beim Bestätigen eindeutig sichtbar sein. Bewusst eingegebene 0, fehlender Wert und ungültiger Text bleiben unterscheidbar.
2. `62,5` und `62.5` gleich behandeln. Unvollständige Eingaben beim Tippen zulassen. Mehrdeutiges wie `62,5,5` vor Übernahme direkt am Feld klären. Keine stillen Teilwerte. Eigengewicht ohne Zusatz bleibt möglich. Last pro Hantel, Gesamtlast, Zusatzlast und Unterstützung nicht vermischen.
3. **Vertipper ohne Historie.** Bei der ersten Brustpresse werden 600 kg statt 60 bisher mangels Vergleich nicht erkannt. Nach dem Speichern kann 600 wieder Ziel werden. Eingetragene Gerätegrenzen, tatsächliche Stufen, bestätigte Vorgaben und realistische Abweichungen prüfen. Keine universelle Kilogrenze. Bei grobem Widerspruch genau einmal den Wert zeigen und Korrektur oder bewusste Bestätigung ermöglichen. Bei einer tatsächlich anderen Maschine die Zuordnung prüfen. Ein verdächtiger, ungeklärter Wert darf keinen Rekord oder Folgeauftrag auslösen. Auch nachträgliche Bearbeitung abdecken.
4. Normale Sätze weiterhin mit einem Tipp. Sofortige Druckreaktion, gegen Doppeltippen absichern. Bei Schreibfehler Eingabe behalten, Speichern erneut anbieten und keinen Erfolg behaupten. Wiederholung desselben Schreibvorgangs erzeugt keinen zweiten Satz. Rückgängig, Pause, Anzeige und gespeicherter Stand müssen wieder zusammenpassen.

**Kleine Abnahme** Eine Tabelle für leer, explizite 0, Dezimaltrennzeichen, ungültige Zahl und erste Eingabe 600. Ein Bedienfall mit leeren Feldern vergleicht Knopf, IndexedDB und wieder geöffnetes Training. Einen abgewiesenen Schreibvorgang mit anschließendem Wiederholen in der Speicherprüfung simulieren.

## P0-2 Studio und Gerät

**Ziel** Eine Maschine erhält den richtigen Verlauf. Ein Wechsel darf keinen fremden Wert unterschieben. Bei einem Studio kein zusätzlicher Schritt. Bei mehreren Studios das zuletzt gewählte am Start erkennbar und direkt änderbar machen.

**Beispiel** An Brustpresse A sind 100 kg bestätigt, an B 60 kg. Für den Test jeweils im gleichen Wiederholungsbereich bleiben. Vor dem ersten Satz von A auf B wechseln, dann denselben Versuch nach genau einem Aufwärmsatz wiederholen. `refreshOpenSets` bricht bisher nach jedem erledigten Satz ab. `handleChangeGym` wechselt gleichzeitig das Studio für das gesamte Training. Dadurch können offene Arbeitssätze bei 100 kg bleiben, obwohl das Zielgerät nur 60 kg zulässt. Ein bestehender UI-Test schreibt das bisherige Verhalten fest. Erst die fachliche Erwartung korrigieren, dann gezielt die betroffene Assertion ersetzen.

| Situation | Erwartetes Ergebnis |
| --- | --- |
| Noch nichts erledigt | Offene automatische Werte samt Stufen, Grenzen, Aufwärmen, Vergleich und Begründung aus B neu berechnen. Keine doppelte Aufwärmzeile, wenn beim Runden eine Stufe entfällt. |
| Nur aufgewärmt | Tatsächlichen Aufwärmsatz behalten. Noch nicht begonnene Arbeitssätze auf B prüfen. Bestätigte Eingaben nicht still überschreiben. Unpassende manuelle Werte vor dem Abhaken klären. |
| Bereits gearbeitet | Falsche Studioauswahl korrigieren und tatsächlichen Gerätewechsel unterscheiden. Bei einer Korrektur den Umfang eindeutig zeigen. Bei einem echten Wechsel erledigte Leistungen bei A belassen. Solange das Datenmodell nur ein Studio je Training unterstützt, lieber den Wechsel der laufenden Zuordnung begrenzen und eine sichere Alternative anbieten. |
| Neue oder unbekannte Maschine | Kein automatisches Übertragen als gültiges Arbeitsgewicht. Auch 80 % des alten Geräts sind keine Kalibrierung. Leichten Probesatz oder selbst gewählten Wert anbieten. Am nächsten Besuch die bestätigte Einstellung verwenden. |
| Rückkehr nach A | Verlauf, Sitz und Gewichte von A wiederfinden. Kein falscher Bestwert, Kraftverlust oder Entlastungshinweis durch B. Gerätetausch innerhalb desselben Studios ebenfalls bedenken. |
| Aus Datei übernommen, Studio unbekannt | Historie behalten, Herkunft erkennbar machen und vor Verwendung als Maschinenreferenz zuordnen. Kein stiller Vergleich mit jedem Studio. |

**Umsetzungshinweise** `lastSession.ts`, `progression.ts`, `workoutDraft.ts`, `App.tsx` und `ExerciseCard.tsx` gemeinsam prüfen. Die bisherige Zuordnung über Namensbestandteile bei eigenen oder umbenannten Übungen hinterfragen. Für neue Fälle explizite Gerätemerkmale bevorzugen. Freie Gewichte nur bei gleicher Variante und Lastdefinition zusammenführen. Techniknotizen dürfen übungsspezifisch bleiben, Sitz, Polster, Gerätebezeichnung und Stufen gehören zum jeweiligen Gerät. Bestehende Notizen erhalten. Keine ungefragte Zuordnung alter Einträge.

**Abnahme** A, B, neues Studio, zurück nach A mit einer kleinen synthetischen Historie. Ein UI-Ablauf wechselt nach dem Aufwärmen, nimmt zurück, öffnet erneut und prüft das tatsächlich gespeicherte Studio. Für echte Studio- und Datenkorrekturen bei unklarer Absicht kurz fragen.

## P0-3 Erster Plan

**Befund am geprüften Stand** Der Startplan aus `seed.ts` enthält vier Tage mit 24, 21, 25 und 21 Arbeitssätzen. Das sind 91 Sätze und geschätzt 265 Minuten. Die früheren persönlichen Lasten sind entfernt. Der Umfang eignet sich noch nicht als allgemeiner Einstieg. Bestehende Installationen, eigene Pläne und erreichte Werte unangetastet lassen.

**Konkreter Fehler** Übungsliste wie `useAppData` auf Deutsch alphabetisch sortieren. Im Assistenten zwei Tage, 45 Minuten, Freihantel wählen. In diesem Fall erschien „Klimmzug einarmig“ mit drei Sätzen zu 8 bis 12. In anderer Reihenfolge kann „Klimmzug zum Aufwärmen“ als Arbeit auftauchen. `isAssisted` erfasst beides nicht.

**Soll** In `planBuilder.ts` und `swap.ts` zuerst Eignung prüfen, dann sortieren. Reine Aufwärmvarianten, gesperrte Übungen, unbekannte schwierige Varianten und fortgeschrittene Fertigkeiten nicht ungefragt einplanen. Manuelle Auswahl für Erfahrene erhalten. Eine Gerätepräferenz und eine harte Beschränkung unterscheiden. Keine passende Bewegung verfügbar? Eine andere bekannte Übung vorziehen oder die Lücke benennen. Keinen ungeeigneten Treffer erzwingen.

**Abnahme** Für zwei und vier Tage den Assistenten einmal in ursprünglicher und einmal in echter UI-Reihenfolge prüfen. Kein einarmiger Klimmzug, keine Aufwärmübung als Arbeit und kein ausgeschlossener Ersatz über einen Ausweichpfad. Bei bestehenden Installationen muss das Öffnen des Assistenten folgenlos bleiben.

## P0-4 Vertrauen in die Steigerung

Ein beobachteter Satz, ein vorgeschlagener Satz und eine Schätzung sind verschiedene Dinge. Beim Start, im Training, beim Abschluss und beim nächsten Öffnen muss die Begründung dieselben Eingaben verwenden.

- **Fehlversuch und Auslassen trennen.** Letztes Mal dreimal 60 kg mit 12 Wiederholungen, danach bei 65 kg keine Wiederholung geschafft. `latestReferenceLogs` lässt Nullwerte aus. Prüfen, ob dadurch wieder 65 kg empfohlen werden. Ein ausdrücklich gescheiterter Versuch muss eine Korrektur ermöglichen. Eine übersprungene Übung oder eine verkürzte Einheit ist kein Scheitern. Keine Fehlversuche als erfolgreiche Sätze oder Rekorde zählen.
- **Reserve freiwillig.** Fehlende Reserve als fehlend speichern. Der bisherige Zielwert kann für die Rechnung als Annahme dienen. Den Nutzer nie so zitieren, als hätte er diese Reserve gemeldet. Eine explizite Null bleibt Null. Aufwärm- und Entlastungssätze nicht wie normale Arbeit auswerten.
- **Erklärbare Grenzen.** Wenn der nächste Schritt zu groß ist, die Stufe fehlt oder die Obergrenze erreicht ist, Gewicht halten und eine machbare Aufgabe anbieten. Die bisherige 12-%-Regel ist eine Heuristik. Für Neue keinen großen Sprung allein aufgrund eines Zählers erzwingen. Wiederholte manuelle Korrekturen respektieren.
- **Versprechen prüfen.** Bei gleichen Bedingungen müssen `feedback.ts`, die Vorschau auf „Heute“ und der echte Folgetermin übereinstimmen. Andere Reihenfolge, Entlastung, längere Unterbrechung, anderes Gerät oder geänderte Stufen dürfen das Ergebnis ändern. Dann den wichtigsten Grund in Alltagssprache zeigen. Keine präzise Müdigkeitskorrektur erfinden.

**Abnahme** Einen bestehenden Vergleichstest um einen Fehlversuch, einen ausgelassenen Satz und eine geänderte Stufe erweitern. Erwartete Werte aus dem Fall ableiten. Die Produktionsfunktion darf nicht selbst den erwarteten Wert des Tests liefern.

## P1-1 Vom ersten Start bis zum zweiten Besuch

**Annahme für den Einstieg** Die meisten wollen einen Vorschlag, manche haben schon einen Plan. Beide Wege ohne Konto und offline zugänglich halten. Keine Tour, keine Frage nach Körperdaten oder Maximalgewicht. Wer schon trainiert, landet wie bisher direkt auf „Heute“.

1. **Einmal einrichten.** „Plan vorschlagen“ oder „Eigener Plan“. Im Vorschlag Tage pro Woche, typische Zeit und verfügbare Geräte. Vorhandene Auswahl mit 45, 60 und 75 Minuten als Ausgangspunkt prüfen. Dann einen konkreten Tag mit geschätzter Dauer und Übungen zeigen. Tage, Sätze und Wiederholungen bleiben im Plan anpassbar. Niemand muss erstmal alle Stufen, Sitze und Gewichte kennen. Wer einen Plan mitbringt, kann mit einer Übung starten und später ergänzen.
2. **Umfang erproben.** Für einen neuen Nutzer mit zwei bis drei Tagen einen überschaubaren Ganzkörperplan gegen den heutigen Einstieg testen. Beispiel für zwei Tage je 45 Minuten mit Maschinen siehe unten. Bekannte Bewegungen über mehrere Wochen behalten. Geräte mit wenig Einrichtungsaufwand und gut dosierbarer Last bevorzugen. Freie Gewichte nach Wunsch. Zeit, Erfahrung und Verträglichkeit gehen vor zusätzlichen Sätzen. Mehr Arbeit erst nach mehreren gut bewältigten Terminen und bei erkennbarem Bedarf anbieten.
3. **Am Gerät.** Name, knappe Hilfe zur Einrichtung auf Wunsch, heutiges Ziel. Bei unbekannter Last „Leicht anfangen“ und einen freiwilligen Probesatz anbieten. Einen vorhandenen Wert direkt übernehmen lassen. Nach der ersten bestätigten Eingabe die tatsächliche Last verwenden. Gerätestufen vorschlagen, z. B. 5 kg, nur bei Bedarf direkt korrigieren. Auch unregelmäßige Stufen, kg je Hantel und Sitzhöhe berücksichtigen. Keine Zahl als gemessene Kraft verkaufen.
4. **Beim zweiten Besuch.** Gleiches Gerät wiedererkennen. Vorherigen Satz und heutigen Auftrag klar unterscheiden. Die erste spürbare Erleichterung ist, dass Gewicht und Einstellung stimmen, bevor jemand etwas eintippt. Keine Einrichtung wiederholen. Wer sehen möchte, wie sich Kraft entwickelt, findet vergleichbare Leistungen im Verlauf. Eine Hochrechnung nur ausdrücklich als Schätzung und nur bei brauchbaren Daten zeigen.

| Beispiel | Tag A | Tag B |
| --- | --- | --- |
| Beine | Beinpresse | Beinpresse |
| Drücken | Brustpresse | Brustpresse |
| Ziehen | Rudern mit Brustpolster | Latzug |
| Beine hinten | Beinbeuger | Beinbeuger |
| Falls Zeit und Wunsch | eine passende Ergänzung | eine passende Ergänzung |

**Zu testende Startwerte, keine universellen Optima.** Zwei Arbeitssätze pro Hauptübung ergeben hier acht je Tag. Große Übungen etwa 8 bis 12, kleinere etwa 10 bis 15 Wiederholungen. Bei den ersten Begegnungen mit einer Übung ungefähr drei saubere Wiederholungen übrig lassen. Später meist zwei bei anspruchsvollen und ein bis zwei bei vertrauten, gut kontrollierbaren Übungen. Kein pauschales Ziel von exakt einer. Anstrengung verständlich machen, etwa „Zwei saubere Wiederholungen wären noch gegangen.“ Reserve bleibt optional. Einsteiger dürfen unsicher sein. Kein Satz bis zum Scheitern als Eintrittstest.

**Abnahme** Mit leerem Speicher starten, ersten passenden Plan erstellen, eine Übung einrichten, Training beenden, offline neu öffnen und die nächste Vorgabe samt Begründung prüfen. Zusätzlich mit einem bestehenden eigenen Plan öffnen. Keine ungefragte Neuerstellung.

## P1-2 Am Gerät

### Aufwärmen und Arbeit

Die vorhandene Regel als Ausgangspunkt nutzen. Bei der ersten großen Bewegung mit bestätigten 60 kg wären das 30 kg für 8 und 45 kg für 4 Wiederholungen, sofern vorhanden. Bei ähnlicher Folgeübung kann ein kurzer Satz reichen. Nach Brustpresse ist die erste schwere Beinübung ein anderer Fall. Prüfen, ob ein Wechsel der Bewegungsart die Aufwärmempfehlung besser bestimmt als die Position im Plan. Bei kleinen Übungen nicht automatisch zusätzliche Arbeit erzeugen.

- Beim Tauschen, Verschieben oder Ändern der Last nur zukünftige automatische Vorschläge neu prüfen. Tatsächlich absolvierte Sätze erhalten. Auf echte Stufen runden, gleiche Stufen zusammenfassen und keine Aufwärmlast in Höhe der Arbeit oder darüber erzeugen. Falls die kleinste Stufe schon Arbeitsgewicht ist, keinen fiktiven leichteren Satz zeigen.
- Eigene Aufwärmsätze erhalten und Hinzufügen oder Auslassen einfach lassen. Bei ungeklärtem Gewicht zuerst die Last finden. Aufwärmsätze verändern weder die Steigerung noch Bestwerte oder die Anzahl der Arbeitssätze.
- Beispiel für die letzte Kontrolle vor dem Abhaken bei einer Steigerung von 60 auf 65 kg und gleicher Wiederholungszahl in allen Sätzen. „65 kg. Letztes Mal hast du alle drei Sätze mit 12 geschafft.“ Nur verwenden, wenn das tatsächlich der Auslöser war. Bei unveränderten Werten reicht „Wie letztes Mal.“ Sind nur die Wiederholungen übernommen, das präzise so sagen. Bei einem neuen Gerät gibt es keinen scheinbaren Vergleich.

### Eine Korrektur nur einmal eingeben

Beim ersten Ermitteln einer Last wurde Satz 1 von 60 auf 65 kg korrigiert. Falls Satz 2 und 3 ebenfalls für 60 kg geplant und noch unangetastet sind, während der Pause einmal unaufdringlich „65 kg auch für Satz 2 und 3?“ anbieten. Keine Pflichtantwort, kein Fenster über der Uhr. Ohne Zustimmung bleibt der Rest unverändert. „Rückgängig“ stellt die offenen Werte wieder her, Satz 1 bleibt dokumentiert.

**Grenzfall** Satz 2 wurde bereits von Hand auf 62,5 geändert und Satz 3 soll absichtlich leichter sein. Dann entfällt das Angebot. Nie auf Aufwärmsätze, erledigte oder gerade bearbeitete Sätze, andere Geräte oder den dauerhaften Plan anwenden. Die tatsächlich betroffenen Satznummern nennen. Keine weiteren Angebote bei jeder kleinen Korrektur. Wenn das Angebot zu viel Platz braucht, eine ruhigere Alternative erproben.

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

## P1-3 Bedienung unter Belastung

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

**Gestaltung** Archivo, dunkle Fläche, klare Linien, Hantelscheiben und Tagesfarben behalten. Das gewünschte Apple-Gefühl zeigt sich an Präzision, Reaktion, ruhigem Verlauf und zuverlässigem Zurücknehmen. Keine fremde Optik darüberlegen. Die Tabelle gibt Prioritäten vor, keine Liste neuer Elemente.

- **SEEV und Fitts.** Aktueller Satz und häufigste Aktion im Blick und gut mit einem Daumen erreichbar. Knopf und Werte springen bei offener Tastatur, eingeblendeter Reserve und langer Gerätebezeichnung nicht aus dem Griff. Tippziele mindestens 44 px. Plus und Minus auch einhändig prüfen.
- **CRAP und Gestalt.** Zahlen spaltenweise ausrichten, kg und Wiederholungen räumlich zu ihrem Wert, Aufwärmen und Arbeit eindeutig unterscheiden. Pro Zustand ein Schwerpunkt. Farbe nie als einziges Signal. Kontrast mindestens 4,5 zu 1 für normalen Text und 3 zu 1 für relevante Bedienelemente vorsehen. Bei hellem Studiolicht prüfen.
- **Hick und vertraute Muster.** Der normale Fall braucht einen Tipp. Erst beim Bearbeiten öffnen sich weitere Möglichkeiten. Keine parallelen Wege für dieselbe Aktion. Zugeklappte Details dürfen geplante oder eingetragene Werte nicht verschleiern.
- **Rückmeldung.** Druck sofort sichtbar, Haken nach erfolgreichem Speichern. Kurze Bewegung verdeutlicht, wohin eine Übung wandert. Einstellung für reduzierte Bewegung beachten. Keine Animation blockiert die Eingabe. Scheibe und einzelner abschaltbarer Abschlussklang bleiben der besondere Moment.

### Besetztes Gerät

„Jetzt machen“ holt eine Übung vor. „Später machen“ stellt sie zurück. „Tauschen“ nimmt für heute eine andere Übung. Dauerhafte Planänderungen separat und ausdrücklich. Teste, ob die Reihenfolge mit noch weniger sichtbaren Aktionen verständlich bleibt. Bei teilweise absolvierter Übung bleiben Sätze erreichbar und ihrem Original zugeordnet.

Für einen Ersatz zuerst Eignung, verfügbare Ausrüstung, Ausschlüsse und Bewegungsmuster prüfen, dann Hauptmuskel, Bewegungsrichtung, Stabilität, Vertrautheit und Einrichtungsaufwand. Beispiel Brustpresse besetzt, passende bekannte horizontale Druckübung bevorzugen. Nicht allein nach „Brust“ sortieren. Eigene Historie der Alternative laden, keine Kilogramm zwischen Maschinen oder Hanteln umrechnen. Ohne guten Treffer lieber eine spätere Übung vorziehen.

**Abnahme** Während einer Pause eine Übung von weiter unten vorziehen, tauschen und wieder zurücknehmen. Reihenfolge, ursprüngliche Eingaben, Fokus, laufende Pause und fertig markierte Sätze kontrollieren. Danach schließen und fortsetzen. Nach mehreren gleichen Tauschaktionen allenfalls bei der Planpflege anbieten, die Alternative dauerhaft zu verwenden.

## P1-4 Zeit und Pausensignal

**Wenig Zeit.** Unter „Anpassen“ einmalig „Heute 30 Minuten“ als Entwurf prüfen. Vor dem Start knapp zeigen, was bleibt und was entfällt. Erst Ergänzungen, dann einzelne Sätze kürzen. Mehrere große Bewegungen, nötiges Aufwärmen und vernünftige Pausen erhalten. Bei einem laufenden Training nur den Rest anpassen. Gekürzte Sätze weder als Misserfolg noch als nachzuholende Schuld werten. Nächstes Training wieder normal.

**Gegenprobe** `fitToTime` kann bei 30 Minuten noch ungefähr 35 Minuten liefern. Besonders den ersten Oberkörpertag bei drei bis fünf Tagen prüfen. Reale Dauer mit Aufwärmen, Gerätewechseln und Pausen vergleichen. Keine vollständige Satzpause nach Trainingsende addieren. Falls es länger dauert, „Etwa 35 Minuten“ oder eine echte kürzere Alternative zeigen. Schätzung und Obergrenze nicht verwechseln.

**Zeitmessung.** Start und Ende automatisch erfassen. Nach Schließen und Öffnen dieselbe Startzeit verwenden. Ein vergessenes Ende darf keinen Rekord über viele Stunden erzeugen. Bei Bedarf Endzeit korrigierbar machen. Pausenende als Zeitpunkt speichern, nach Rückkehr neu berechnen. Bei neuen Plänen z. B. 2 bis 3 Minuten bei fordernden großen Übungen und 1 bis 2 bei kleineren als veränderbare Ausgangswerte erproben. Weder automatisch zum nächsten Satz drängen noch die Uhr bei einer Korrektur neu starten.

**Ton.** Das vorhandene Signal „tief, tief, hoch“ zuerst hören. Eingeschaltet einmal am Pausenende, nach Abbruch, Rücknahme oder deaktiviertem Ton kein verspätetes Läuten. Ton, sichtbarer Timer und optionale Vibration ergänzen sich. Mit Musik, Bluetooth, leisem Handy, gesperrtem Bildschirm und nach Aufgabenwechsel auf Android prüfen. Die Lautstärkekurve allein belegt keine Hörbarkeit. Eine PWA kann bei ausgesetztem Hintergrundprozess ein Signal verpassen. Einschränkungen offen dokumentieren. Keine ungefragte Musikpause.

## P2 Ritual und Alltag

**Hypothese** Fürs Dranbleiben könnte die Vorbereitung zu Hause wichtiger sein als noch ein Hinweis im Training. Zuerst mit wenigen Menschen ausprobieren, ob überhaupt eine Hürde besteht. Ein offenes Gespräch nach dem zweiten Besuch reicht oft. „Was hätte dich heute fast vom Training abgehalten?“ Wenn Anfahrt, fehlende Zeit oder Geräteunsicherheit der Engpass sind, hilft ein Taschenhinweis wenig.

| Zeitpunkt | Mögliche Hilfe | Wann Kilo schweigt |
| --- | --- | --- |
| Nach dem ersten gelungenen Training | Wer möchte, wählt eine kleine Vorbereitung für den nächsten Besuch. „Wenn ich meine Tasche ausräume, lege ich ein frisches Shirt hinein.“ | Wenn die Scheibe und der nächste Termin schon reichen. Kein zweiter Abschlussdialog. |
| Zu Hause | Ein eigener Anker, z. B. „Nach dem Zähneputzen stelle ich die Tasche an die Tür.“ Den nächsten realistischen Termin bei Bedarf selbst in den Kalender legen. | Keine Standortabfrage, kein Nachweis und kein tägliches Abhaken. |
| Beim nächsten Öffnen | Passender Trainingstag und ein stabiler Startknopf. Bei Zeitmangel den kurzen Weg leicht finden. | Kein Ritualtext über dem Training und keine tägliche Motivationskarte. |
| Nach einer Lücke | Direkt weiter. Bei Bedarf kürzer oder leichter. Am Ende darf „Zurück im Training“ stehen. | Kein verlorener Punktestand, kein Aufholen aller verpassten Sätze. |
| Nach einigen Wochen | Wenn ein echter Vergleich vorliegt, eine kleine Verbesserung zeigen, etwa mehr Wiederholungen mit derselben Last am selben Gerät. | Ohne vergleichbare Daten keine Erfolgsbehauptung. Bei Stagnation einen konkreten nächsten Schritt statt allgemeiner Sprüche. |

**Experiment** Die Variante ganz ohne neuen Hinweis gegen eine einmalige freiwillige Vorbereitung testen. Ein Anstoß höchstens an einem ohnehin ruhigen Übergang. Weggewischt heißt erledigt. Keine Push-Serie. Nach zwei Wochen fragen, ob die Handlung tatsächlich stattfand und ob der Hinweis gestört hat. In Woche vier und acht auf die Rückkehr nach einer Lücke achten. Selbstauskunft und freiwilliges Zeigen genügen. Keine versteckte Nutzungsanalyse. Wenn die Vorbereitung auch ohne Oberfläche funktioniert, die einfachere Variante behalten.

**Ablenkung** Zuerst mit Pausenton und ausgeschaltetem Display trainieren. Falls man trotzdem oft zum Handy greift, vorhandenen [Fokusmodus](https://support.google.com/android/answer/9346420?hl=de) ausprobieren. Eine Anbindung an Launcher oder Curbox erst bewerten, wenn Schnittstelle, Berechtigungen und sicherer Ausstieg geprüft sind. Kilo blockiert keine anderen Apps. Kein Standortzugriff für einen vermuteten Nutzen. Bei wiederholten Fehlstarts zuerst die manuelle Studiowahl verbessern. Eine spätere Erkennung dürfte nur vorschlagen und niemals den Gewichtsverlauf selbst umhängen.

## P3 Android und Veröffentlichung

Zwei getrennte Entscheidungen. Eine private Android-App kann sinnvoll sein, auch wenn Kilo noch nicht öffentlich erscheint. Ein öffentlicher Test braucht umgekehrt keine fertige Android-Hülle.

1. **Selbst im Gym prüfen.** Zwei bis drei Wochen mit echtem Zeitdruck, mindestens ein Studiowechsel, ein besetztes Gerät, einmal ohne Netz. Nur konkrete Störungen festhalten. Kritische Speicher- oder Gewichtsfehler haben Vorrang. Vor der Weitergabe Name und mögliche Verwechslungen, Anbieterangaben, Datenschutz, Rechte an Übungsmaterial und Datenflüsse einschließlich Hosting und optionaler Sicherung klären.
2. **Kleine Runde.** Drei bis fünf Personen, darunter zwei Neue. Zuschauen, die Bedienung nicht vorführen. Aufgaben siehe unten. Freiwillige Teilnahme, Testdaten verwenden. Bei einer falschen Lastübernahme den Fall zuerst absichern.
3. **Pilot mit insgesamt 10 bis 15 Einsteigern.** In zwei Runden testen und dazwischen ändern. Möglichst einen zweiten Besuch beobachten. Ziel für die zweite Runde z. B. vier von fünf schaffen den Kernablauf ohne Hilfe, niemand speichert unbemerkt eine falsche Last. Das ist ein Freigabekriterium für den nächsten Versuch, kein statistischer Beleg für den Markt.
4. **APK prüfen, wenn ein konkreter Vorteil bleibt.** Mit einer kleinen Android-Hülle, z. B. Capacitor, die gleiche Logik und Oberfläche wiederverwenden. Vorher Eingriff, Wartung und Nutzen mit der installierten PWA vergleichen. Eine Funktion zuerst beweisen, etwa das Pausensignal bei ausgeschaltetem Bildschirm. [Android-Audiofokus](https://developer.android.com/media/optimize/audio-focus) mit anderer Musik-App und Kopfhörern testen. Optional kurz leiser, Musik nur nach ausdrücklichem Wunsch pausieren. Kein Versprechen, beliebige Player steuern zu können. Sperrbildschirm, Vibration und Hintergrundbetrieb auf echten Zielgeräten prüfen.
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

## Prüfstrategie

**Klein anfangen.** Passenden bestehenden Test lesen, eine kaputte Erwartung mit möglichst wenigen Beispielen belegen, dann beheben. Bei gleicher Ursache mehrere Eingaben in einer Tabelle prüfen. Pro neuem Bedienrisiko möglichst einen realistischen Ablauf ergänzen. Keine zweite Sammlung beinahe gleicher Tests. Testfälle hier sind Aufträge, keine Aussage über bereits erfolgte Prüfungen.

| Bei Änderung an | Zuerst gezielt prüfen | Wichtiger Fehler, der auffallen muss |
| --- | --- | --- |
| Eingabe und Speichern | `workoutDraft`, `workoutModel`, `roundTrip` | Knopf, Datenbank und Wiederaufnahme unterscheiden sich. Wiederholen verdoppelt einen Satz. |
| Studio, Grenzen und Stufen | `weights`, `historyRules`, `trust` | A, B und Rückkehr nach A vermischen Leistungen. Eine gültige Stufe wird überschritten. |
| Empfehlung und Rückmeldung | `progressionRules`, `progressionTable`, `progressRules`, `progressionRir` | Eine Vorschau verspricht eine andere Last, ein Fehlversuch verschwindet oder eine fehlende Reserve wird als echte Null gezählt. |
| Plan, Austausch und Zeit | `planRules`, `weekRules`, `workoutModel` | Ungeeignete Variante, falsche Reihenfolge oder heutige Kürzung verändert den dauerhaften Plan. |
| Bedienung und Ton | `tests/ui/workout.test.ts`, `screens.test.ts`, `audio.test.ts` und echtes Handy | Doppeltipp, Tastatur, Zurück, Neuladen oder ein alter Timer löst die falsche Aktion aus. |

Beispiel für die kurze Schleife bei Gewichten und Studios.

```sh
npm test -- src/engine/__tests__/weights.test.ts src/engine/__tests__/historyRules.test.ts
```

Vor jedem Commit `npm test` und `npm run build`. Bei Änderungen an UI oder Training zusätzlich `npm run test:ui -- --project=chromium`. Bei Steigerung `npm run test:deep` und bei größeren Änderungen daran `npm run test:mutation` gemäß [AGENTS.md](../AGENTS.md). Nach dem Push die Ergebnisse einschließlich Firefox abwarten. Bei Speicheränderungen auch alte Sicherung und Rückweg kontrollieren.

**Kontext sparen** Nur die relevante Stelle, die fehlgeschlagene Erwartung und bei Zufallsfällen den Startwert ausgeben. Große Protokolle lokal lassen. Für UI-Änderungen die betroffenen Zustände bei 320 px und großer Schrift ansehen. Am echten Handy zusätzlich Daumenreichweite, Tastatur, TalkBack, Lautstärke und Hintergrund prüfen. Browserergebnisse ersetzen keinen Hörtest. Für den nächsten Durchgang reichen Status, Beleg und offene Frage in einer Zeile im Plan.
