# Technik: Daten und Berechnungen

Was Kilo speichert und wie es rechnet, mit allen Schwellen. Aussehen und Wörter stehen in [DESIGN.md](DESIGN.md), die Gründe in
[ENTSCHEIDUNGEN.md](ENTSCHEIDUNGEN.md). Wer hier etwas ändert, ändert die Vorschläge für das nächste Training: erst einen Test schreiben, dann die Regel.

## 1. Datenmodell

IndexedDB über Dexie (`src/db/database.ts`), Datenbank `kilo-strength-db`, Schema 3. Typen: `src/types/domain.ts`.
Datensätze haben eine Zeichenkette als `id` (etwa `default` bei den Einstellungen), `updatedAt` (ISO, UTC) und `isDeleted`. Reguläres Löschen setzt eine Markierung. Beim Wiederherstellen ersetzt die Sicherung den Bestand.

| Tabelle | Inhalt |
| :--- | :--- |
| `exercises` | Übungen: Bewegungsmuster, Muskel (Haupt- und mittrainierte), Verbundübung, Eigengewicht, Griffkraft, Pausenzeit, Gewichtsstufen, Gerätelimit, feste Notiz, selbst angelegt, gesperrt |
| `gymProfiles` | Studios: welche Geräte es gibt, abweichende Stufen, Limits und Notiz je Übung |
| `plans`, `planDays` | Pläne und ihre Tage. Ein Tag hat Reihenfolge, festen Wochentag (`1` = Mo bis `6` = Sa, `0` = So, `null` = flexibel) und Übungen mit Sätzen, Wiederholungsbereich, Ziel-Reserve und Steigerungsart |
| `workoutSessions` | Trainings (`gym`) und Termine der zweiten Sportart (`external_load`), mit `isDeload` und `completedAt` |
| `setLogs` | Sätze. `exerciseId` = trainiert, `plannedExerciseId` = geplant, damit ein Tausch beide Verläufe sauber lässt |
| `settings` | Einstellungen, zweite Sportart, laufende Entlastung (`deloadWeek`), Verschiebungen dieser Woche |

- Schema 2 hat Muskelnamen, Schema 3 die mitgelieferten Übungsnamen auf Deutsch umgestellt. Beim Laden alter Sicherungen passiert dasselbe.
- Für alte Daten erhalten bleiben `jointFlag`, `pauseRanges` und `weeklyExternalTarget`. Satznotizen (`sessionNote`) zeigt `SessionSheet.tsx` im Verlauf. `fitnotesImport.ts` liest und schreibt sie.
- **Laufendes Training:** eigene kleine Datenbank `kilo-active-workout` (`src/db/activeWorkoutRepo.ts`), weil Chrome `localStorage` verzögert schreibt und ein beendetes
  Training sonst zurückkam. Beim Öffnen entscheiden die Trainingsdaten (`resumeWorkout`): Beendetes und Verworfenes ist vorbei, gespeicherte Sätze sind abgehakt.
  Abgehakte Sätze, die nie ankamen, werden dabei nachgetragen (`missingLogs`).
  Der alte Schlüssel `kilo_active_workout_v1` wird einmal gelesen und entfernt.
  Daneben liegt die laufende Pause mit ihrem Endzeitpunkt (`rest`), damit sie nach einem Neustart weiterläuft (`resume` in `useRestTimer.ts`).
- **Gewicht übernehmen** (`carryOver.ts`) bietet eine geänderte Last der ersten offenen oder letzten erledigten Arbeitszeile in Listenreihenfolge an. Passende offene Sätze haben dieselbe geplante Last (`carriedKg` vor `targetWeightKg`) und keinen davon abweichenden Gewichtswert. Die Prüfung per Wert erkennt keine bewusst erneut eingegebene gleiche Zahl. Auch frühere Lücken können erfasst sein. Der ursprüngliche Vorschlag bleibt erhalten.
- **Schreiben im Training** `writeQueue.ts` wiederholt fehlgeschlagene Log-Schreibvorgänge in Reihenfolge. Den Entwurf schreibt `DraftKeeper` (`activeWorkoutRepo.ts`): Der neueste Stand gewinnt, ein Fehler bleibt sichtbar („Noch nicht gespeichert“) und wird wiederholt. Lässt sich beim Öffnen nichts lesen, versucht Kilo es nach 0,1, 0,4 und 1 s erneut und zeigt dann eine eigene Seite. Geschrieben wird bis dahin nichts: Unbekannt ist nicht leer.
- **Zwei Fenster:** Der Entwurf trägt einen Zähler (`rev`). Ein Fenster schreibt nur, wenn es den letzten Stand kennt, sonst übernimmt es ihn beim nächsten Blick darauf (`BroadcastChannel`, `focus`). Kommt während des Lesens noch eine Nachricht, liest es danach noch einmal. Ein Satz hat in beiden dieselbe Log-Kennung, ein doppelter Haken ergibt deshalb einen Eintrag.
- **Wo man gerade ist** (`place` im Entwurf, freiwillig): die Übung in der Hand und der zuletzt abgehakte Satz. Welche Übung dran ist, sagt `currentExercise`, für die Anzeige und für die Mitteilung am Ende der Pause.
- **Wiederherstellung** `checkBackup` prüft Version, Tabellen, eindeutige Kennungen und Typen, bevor `restoreDatabaseFromJson` in einer Transaktion ersetzt. Verweise ins Leere sind erlaubt und werden genannt, damit alte Dateien lesbar bleiben. Der laufende Entwurf gehört nicht zur Sicherung.
- `localStorage`: nur ausgeblendete Hinweise (`kilo.hints`) und, gemeinsam mit den anderen Apps, der Stand der Nextcloud-Sicherung (`nextcloud-sicherung`, schreibt nur Klarheit).

## 2. Berechnungen (`src/engine`)

### Ausgangspunkt für den Vorschlag (`lastSession.ts`)
Vorschlag und „steigt“-Anzeige nutzen die letzte vergleichbare Arbeit. Verlauf und Abschluss haben eigene Vergleiche über mehrere Trainings.
- Eine **Entlastung ist ein Umweg**: Danach geht es beim letzten normalen Training weiter, außer das liegt mindestens 28 Tage zurück.
- Kommt eine Übung an zwei Plantagen mit verschiedenen Wiederholungsbereichen vor, behält jeder Tag seine eigenen Gewichte.
- **Fehlversuch** Ein abgehakter Satz mit 0 Wiederholungen bleibt als Versuch für die weitere Lastplanung erhalten, bis das Gewicht oder mehr gelingt. Nur positive Wiederholungen sind gehoben (`wasLifted`). Abschluss, Woche, Verlauf und Sätze pro Muskel zählen nur sie.
- **Ausgelassen:** Es gibt keinen Eintrag, und daraus folgt nichts. Jeder Satz behält seinen Platz (`ownSets`): Satz 3 bleibt Satz 3, auch wenn Satz 2 fehlt.
- **Studio** (`gymOfLogs`, `dependsOnGym`): Maschinen und Kabel haben je Studio einen eigenen Verlauf, Hanteln, Stangen und Eigengewicht gelten überall. Womit eine Übung gemacht wird, sagt `equipmentOf` (`equipment.ts`): bei eigenen Übungen die Auswahl „Womit?“, sonst der Name, im Zweifel Maschine. An einem neuen Gerät steht rund 80 % vom anderen (`OTHER_GYM_SHARE`) als Wert zum Ausprobieren, ohne „letztes Mal“ und ohne Vergleich. Trainings ohne Studio (übernommen, als es nur eins gab) gehören zum ersten Studio (`FIRST_GYM_ID`), „Weiß ich nicht mehr“ (`UNKNOWN_GYM_ID`) zu keinem. Fortschritt vergleicht ebenso nur innerhalb eines Studios (`comparableLogs`).
- **Pause** (`trainingBreakDays`): die längste Zeit ganz ohne Training seit diesen Sätzen, nicht das Alter der Übung. Gezählt werden überall Kalendertage (`calendarDays` in `days.ts`), damit der Hinweis auf „Heute“ und das Gewicht dasselbe sagen. Ab 14 Tagen keine Steigerung, ab 28 Tagen 90 %, ab 84 Tagen 80 % des Gewichts, immer auf einer echten Stufe und mit Grund im Text (`planCarefully`).

### Steigerung (`progression.ts`)
| Art | Regel | Vorgabe für |
| :--- | :--- | :--- |
| `standard_dp` | Erst wenn alle Arbeitssätze die obere Wiederholungszahl erreichen, steigt das Gewicht um eine Stufe, die Wiederholungen beginnen wieder unten. Es zählt das meistgenutzte Gewicht (`sharedWeight`). | Isolationsübungen |
| `dynamic_dp` | Jeder Satz steigt und sinkt für sich. Unter der unteren Grenze: eine Stufe leichter, außer die Reserve zeigt, dass mehr gegangen wäre. | Verbundübungen |
| `rir_auto` | Wie `dynamic_dp`. Weicht die eingetragene Reserve vom Ziel ab, ändert sich das Gewicht um 3 % je Wiederholung Abweichung. | wählbar |

- **Reserve ist in jeder Art freiwillig.** Ohne Eintrag gilt das Ziel als getroffen (+1 Wiederholung). Mindestens 2 über dem Ziel: +2. Unter dem Ziel: halten.
- **Gerätestufen:** Zuerst zählt das Studio, dann die Übung. Eine Liste echter Stufen geht vor einem festen Schritt. Eigengewicht mit Zusatzgewicht: 2,5 kg.
- **Großer Sprung:** Wäre die nächste Stufe mehr als 12 % schwerer, gibt es erst mehr Wiederholungen, bis zu 3 über der Obergrenze (`PIVOT_MAX_EXTRA_REPS`), dann den Sprung.
- **Gerätelimit** Oberhalb von `maxWeightKg` sollen nur Wiederholungen steigen. Widersprechen sich Stufen und Limit, gilt der Eintrag dieses Studios vor dem allgemeinen. Stehen beide am selben Ort, gilt keiner: Welcher stimmt, weiß nur der Nutzer. Beim Eintragen wird der Widerspruch genannt.
- **Reines Eigengewicht:** nur Wiederholungen.
- **Klimmzug unterstützt** (`isAssisted`): Mehr Kilo ist mehr Hilfe. Nur die Wiederholungen steigen, die Hilfe stellt man selbst ein. Auch beim ersten Training senkt eine Entlastung die Hilfe nicht. Fehlt die Stufe am Gerät, gilt die nächstleichtere Stufe (mehr Hilfe), höchstens die größte verfügbare. Mehr Hilfe gilt nie als Steigerung.
- **Stufen des Studios** (`fitToGym`): Gibt es ein Gewicht hier nicht, kommt die nächste leichtere Stufe, und der Text sagt es. Was in diesem Studio schon gehoben wurde, gilt als vorhanden, außer die Stufen wurden danach eingetragen (`changedAt`).
- **Anderer Wiederholungsbereich:** Fehlen mindestens vier Wiederholungen bis zur unteren Grenze, wird das Gewicht aus dem gemachten Satz neu gerechnet (dieselbe Formel wie beim geschätzten Maximum) statt nur um eine Stufe gesenkt.
- **Untergrenze:** nie unter der leeren Stange, nie auf 0 kg.
- **Ausgelassener Satz:** bekommt nicht mehr Gewicht und richtet sich nach dem Satz danach. Was müder ging, geht auch hier. Fehlt der letzte, zählt der davor.
- **Nach einem Fehlversuch** (`respectFailures`): zurück zum schwersten Gewicht darunter, das ging, mit denselben Wiederholungen. Gibt es keins, eine Stufe leichter. War noch nie ein Gewicht geschafft, rechnet die Formel mit 0 Wiederholungen (rund ein Viertel leichter). Klappt das leichtere, kommt der nächste Schritt wieder dran. Bei `standard_dp` entscheidet, was die meisten Sätze geschafft haben.

### Startgewicht und Aufwärmen (`startWeight.ts`)
- Ohne Verlauf ein leichtes Gewicht nach Art der Übung (`roughStart`), eine eigene Schätzung und keine Aussage über jemandes Kraft.
- **Wie viele Aufwärmsätze** (`warmupCount`): zwei bei der ersten großen Übung des Tages (50 % × 8, 75 % × 4), einer mit 75 % bei einer späteren großen Übung, deren Muskel an dem Tag noch nichts getan hat, sonst keiner. Warm ist ein Muskel, wenn eine Übung davor denselben Hauptmuskel hat oder ihn als große Übung mitbenutzt: Schulterdrücken nach Brustpresse und Rudern nach Latzug brauchen keinen, Rumänisches Kreuzheben nach Beinpresse schon. Mit dem eigenen Körper oder mit Hilfe gibt es keine.
- **Woher sie kommen** (`warmupsOf`): Stehen welche im Plan, gelten diese. Ist `warmupSets` leer, setzt Kilo die passenden ein, auch in älteren Plänen und bei Übungen, die im Training dazukommen. `noWarmup` heißt: im Plan bewusst 0 gewählt. Das Feld ist freiwillig, ältere Fassungen übergehen es. „Aufwärmsatz hinzufügen“ nimmt zuerst den empfohlenen, der fehlt, und legt den leichteren vor den schwereren (`oneMoreWarmup`).
- Aufwärmsätze behalten ihren Anteil am Arbeitsgewicht (`warmupsForToday`). Wäre einer so schwer wie der Arbeitssatz, entfällt er.
- Beim **Ersetzen** (`warmupsAfterSwap`) gilt dieser Anteil nur zwischen Übungen, bei denen das Gewicht die ganze Last ist. Mit dem eigenen Körper oder mit Hilfe sagt er nichts: 40 kg Aufwärmen am Latzug wären am Klimmzug 40 kg Zusatzgewicht. Dann gelten die Aufwärmsätze, die ein neuer Plan für die Übung vorsähe. Für heute und dauerhaft im Plan rechnet dieselbe Funktion. Beim Zurückwechseln zur ursprünglichen Übung gelten wieder ihr Startgewicht und ihre Pausenzeit aus dem Plan.
- Die Erklärung zum Startwert verschwindet, sobald man ein eigenes Gewicht einträgt (`startIsReplaced`).

### Was Kilo dazu sagt (`feedback.ts`)
- `takenOverLine`: „Wie letztes Mal, eine Wiederholung mehr.“ Ist das Gewicht anders, steht dort der Grund aus der Steigerung.
- `nextTime`: „Nächstes Mal 70 kg“ nach dem letzten Satz, mit derselben Funktion gerechnet wie der nächste Vorschlag. Nichts nach einer Entlastung, einem Tausch und bei Übungen nur für heute.
- **Entlastung:** halbe Sätze (mindestens 1, höchstens 2), rund 10 % weniger Gewicht, Ziel-Reserve + 2. Wäre die nächste Stufe über 20 % leichter, bleibt das Gewicht, und der Text sagt es.

### Kraftverlauf (`plateau.ts`)
- Geschätztes Maximum nach Epley mit Reserve für positive Last und Wiederholungen: `Gewicht × (1 + (Wiederholungen + Reserve) / 30)`. Bei nur einer effektiven Wiederholung gilt das Gewicht selbst. Ohne Reserveeintrag rechnet diese Schätzung mit 2. Die Regeln für den nächsten Trainingsvorschlag sind davon getrennt.
- Bei gewichteten Sätzen ohne Unterstützung nimmt `analyzeExerciseTrend` je Termin den besten Satz. Sätze mit mehr als 3 in Reserve sind zu grob geschätzt und zählen nur, wenn es keinen anderen gibt. Eine Grenze bei den Wiederholungen gibt es nicht: Wer von 10 auf 12 kam, fiel sonst heraus und ließ einen schwächeren Satz zurück ([Beispiel](UMSETZUNG.md#frühere-fehlerfälle)). Ob sich die Reserve ändert, vergleicht `reserveChange` immer Satz 1 mit Satz 1, Satz 2 mit Satz 2, und nur, wo beide Male etwas eingetragen ist.
- **Bestwert** erst ab 1 % **und** 1 kg mehr. Diese Schwelle ist eine Produktregel.
- **Nicht geschafft** (0 Wiederholungen) ist nirgends ein Erfolg: kein Lob, kein Bestwert, kein Satz pro Muskel. Er steht im Protokoll und bremst den nächsten Vorschlag. Der Tag selbst zählt als trainiert, die Reihenfolge geht weiter: Wer da war und es versucht hat, soll denselben Tag nicht noch einmal bekommen.
- **Mit letztem Mal vergleichen:** Bei denselben Gewichten zählen alle Wiederholungen, sonst nur die mit dem schwersten. Bei mehr Sätzen als letztes Mal zählen nur so viele, wie es damals waren: Nach 3 × 8 sind 4 × 7 „Ein Satz mehr“ und nicht vier Wiederholungen mehr.
- **Klimmzug mit Hilfe** (`isAssisted`): Weniger Kilo sind schwerer. Ein geschätztes Maximum gibt es nicht, weil Kilo das Körpergewicht nicht kennt. Der Verlauf zeigt die Hilfe, und für einen Rückgang zählen nur Sätze mit der auf der Kurve gezeigten Hilfe.
- **„Seit 4 Trainings gleich“** (`isStandingStill`): 3 bis 4 Trainings, die sich wirklich gleichen. Gleich viele Sätze, gleiches Gewicht, derselbe beste Satz, im Schnitt höchstens eine halbe Wiederholung und eine halbe Stufe Reserve Unterschied. Auf und ab (8, 10, 12, 8) ist nicht gleich. Kilo nennt nur die Beobachtung und rät nichts: Schlaf, Essen und der übrige Plan sind ihm unbekannt.
- **Lange Pause:** Nach 14 Tagen ohne Krafttraining (`sinceBreak`) beginnt der Vergleich neu, für „gleich“ wie für den Rückgang. Kilo nimmt dann selbst Gewicht herunter.
- **Rückgang** (`isFalling`): Die letzten beiden Trainings der Übung liegen beide mindestens 3 % unter dem mittleren der drei davor, mit und ohne eingetragene Reserve gerechnet. So entscheidet ein fehlender Eintrag nie. Nie nach mehr Gewicht, nach einer Entlastung oder langen Pause, nach 28 Tagen ohne die Übung oder über mehr als 84 Tage. Er zählt für den Hinweis auf „Heute“. Unter „Fortschritt“ steht die Übung dann bei „Zuletzt kein Fortschritt“, ohne Deutung und ohne Rat.
- **Nächstes Mal** (`nextWorkoutWith`, `plannedSets` in `nextSets.ts`): Erst wird gesucht, an welchem Trainingstag die Übung das nächste Mal wirklich dran ist, dann rechnet dieselbe Funktion wie beim Start des Trainings. Darum stimmen Tag, Wiederholungsbereich, Studio, Pause und Entlastung überein. Fehlt die Übung im Plan, steht nichts da.

### Rekorde (`records.ts`)
- **Rekord:** das schwerste je bewegte Gewicht einer Übung, bei Maschinen im selben Studio. Bei Klimmzügen mit Hilfe zählt weniger Hilfe. Erst ab drei früheren Trainings der Übung (`WORKOUTS_BEFORE_RECORD`), je Training ein Satz, Entlastung und Fehlversuche zählen nicht. Schätzwerte zählen nie.
- **Marke nach dem Satz** (`gainOf`): mehr Gewicht als derselbe Satz letztes Mal, sonst bei gleichem Gewicht mehr Wiederholungen. Weniger Gewicht mit mehr Wiederholungen bekommt keine.

### Mehr als geplant (`planEdit.ts`)
`planAdditions` nennt am Ende eines Trainings nur, was über den Plantag hinausging: mehr geschaffte Arbeitssätze derselben Übung oder eine zusätzliche Übung. Übernommen werden Satzzahl oder Übung, nie die heutigen Gewichte und Wiederholungen. Gerechnet wird jedes Mal am aktuellen Plan: Zweimal ist einmal, und was inzwischen im Plan geändert wurde, bleibt. Zurückgenommen wird nur die Zeile, die dieser Abschluss angelegt hat (`rowId`).

### Sätze pro Muskel (`volume.ts`)
Der Hauptmuskel zählt 1, mittrainierte je 0,5. Orientierung für elf Hauptmuskeln: 10 bis 16 in sieben Tagen. Unterarme, Waden, Rumpf, Adduktoren und unterer Rücken
stehen ohne Richtwert da. „Reicht das für jeden Muskel?“ (`describePlanVolume`) nennt zuerst Muskeln, die ganz fehlen. In der Übersicht stehen sie mit 0 am Ende, ab drei zusammen in einer Zeile (`musclesLeftOut`). Liegt mehr als die Hälfte unter 10 Sätzen, sind aber Brust, Lat, Oberschenkel vorn und Beinbeuger mit mindestens 4 dabei (jeder Satz ganz gezählt, wie bei Iversen u. a. 2021), heißt es „Ein guter Anfang“. Der Plan warnt, wenn ein Tag mehr als 11 Sätze für denselben Muskel hat. Ab 14 Tagen Pause (`RE_ENTRY_GAP_DAYS`) begrüßt „Heute“ ruhig, ohne Vorwurf.

### Woche (`weekSchedule.ts`)
Alles wird jedes Mal aus den Trainings gerechnet (`placeWeek`), gespeichert ist nur, was der Nutzer verschoben hat.
- **Was ansteht** (`workoutsOfWeek`): von der ersten Woche an, Woche für Woche. Erst der Rest der alten Runde, dann die ganze Runde einmal. Eine fertige Runde beginnt wieder von vorn.
- **Was mitkommt** (`takenOver`): nur, was am längsten liegt. Wer eines mit Absicht auslässt und den Rest macht, bekommt es wieder an seinem Tag. Eine ganz ausgelassene Woche zählt nicht doppelt.
- **Wohin** (`layOnDays`): der Reihe nach auf die Trainingstage, die noch kommen. Ist weniger übrig als Tage da sind, behält jedes seinen eigenen Wochentag. Wäre es dieselbe Körperhälfte wie am Tag davor, ist erst das nächste dran. Hat der Plan selbst solche Tage oder hat der Nutzer verschoben, gilt das nicht.
- **Neuer Plan:** `since` am Trainingstag ist das Datum, seit dem es ihn gibt. Davor war nichts dran: In der ersten Woche gelten nur die Tage, die noch kommen, jeder mit seinem eigenen Training, danach beginnt die Runde von vorn. Fehlt es (alte Pläne), ändert sich nichts.
- **Kein Platz mehr:** `laterPlanDays` mit dem Wochentag der nächsten Woche. `catchesUpToday` heißt: heute ist frei, und ein Training heute bringt die Woche auf den Plan.
- `movePlanDayForWeek` verschiebt oder tauscht nur für diese Woche und merkt sich die Anordnung (`weekScheduleOverrides.arrangement`). Einträge älterer Fassungen ohne dieses Feld gelten weiter.

### Ersetzen und Reihenfolge (`swap.ts`, `workoutDraft.ts`)
- Vorschläge zum Ersetzen: Übungen für denselben Muskel, im Studio vorhanden, nicht gesperrt. Verbundübungen nur mit gleichem Bewegungsmuster, kleine Übungen für genau diesen Muskel, notfalls eine Verbundübung dafür. Oben steht, was man schon trainiert hat. Aufwärmübungen und Kunststücke (einarmiger Klimmzug) nur, wenn man sie schon trainiert hat (`isNoStandIn`). Nach hartem Sparring zuerst griffschonende Übungen.
- „Rückgängig“ nach dem Ersetzen (`undoSwapInDraft`) behält, was inzwischen abgehakt wurde.
- Anderes Studio oder andere Stufen mitten im Training (`refreshOpenSets`, zurück mit `restoreOpenSets`): Bis zum ersten Arbeitssatz einer Übung wird alles Offene neu gerechnet, abgehakte Aufwärmsätze bleiben. Von Hand Eingetragenes bleibt auch, wird aber am neuen Gerät geprüft. Ab dem ersten Arbeitssatz ändert sich die Übung nicht mehr. Ein Training gehört immer ganz zu einem Studio (`gymProfileId`), im Training zählt dieses und nicht das eingestellte. Nachträglich ändern: „Übungen“ an einem geschafften Tag oder Fortschritt, Wochen, Training öffnen.
- Notiz: mit mehreren Studios je Gerät (`GymExerciseOverride.note`), sonst an der Übung (`pinnedNote`, `noteOf`).
- **Eingabe** (`entry.ts`): eine Auswertung für Anzeige, großen Knopf, Speicher und Folgevorschlag. Leer heißt „wie vorgeschlagen“, 0 ist eine Zahl, „62,5,5“ ist unklar und muss erst geklärt werden.
- **Grober Widerspruch** (`entryIssue`): mindestens vierfach oder höchstens ein Viertel von allem, was letztes Mal und heute gehoben wurde (und 10 kg Unterschied), ohne Verlauf das Achtfache des Vorschlags, über dem eingetragenen Gerätelimit, oder über 50 und das Achtfache der üblichen Wiederholungen. Eine bestätigte Zahl gilt für die Übung im laufenden Training (`checkedKg`, `checkedReps`). Bestätigt wird nur mit „Ja, …“ an der Frage. Eine Korrektur im erledigten Satz wird erst mit „Satz 1 ändern“ gespeichert.
- **Ungewöhnlich** (`looksLikeTypo`): mindestens doppelt oder höchstens halb so schwer, oder über 50 Wiederholungen. Gespeichert wird sofort, mit „Rückgängig“.
- Dreimal in Folge durch dieselbe Übung ersetzt: Angebot, den Plan zu ändern.
- „Jetzt machen“ sagt, wenn dadurch ein Muskel vorermüdet, der später gebraucht wird.
- Ziehen am Griff (`reorderExercises`, `useDragOrder.ts`) gibt es in der Liste der Übungen und im Plan. Gespeichert wird bei jedem Loslassen. Ein Ziehen, das unterbrochen wird (Anruf, zweiter Finger, Zurück), ändert nichts.
- Erledigte Arbeitssätze bleiben beim Ersetzen bei ihrer Übung. Wurde nur aufgewärmt, entfallen die bisherigen Aufwärmsätze. Rückgängig stellt sie wieder her.
- **Nachträglich berichtigen** (`correctSet` in `sessionRepo.ts`): nur Gewicht, Wiederholungen und Reserve dieses Satzes, dazu der gespeicherte Schätzwert `e1rmEst`. Zeitpunkt, Studio, Notiz und alle anderen Sätze bleiben. Ohne Eintrag bleibt die Reserve leer. Rekord, Verlauf und nächster Vorschlag rechnen ohnehin aus den Sätzen. Klappt das Speichern nicht, bleibt die Eingabe offen stehen.
- **Nachträglich löschen** (`sessionRepo.ts`): Die Sätze danach rücken auf, wie im Training. Geht der letzte Satz, geht das Training mit, sonst zählte ein leeres als erledigt. Aufwärmsätze sind auch Sätze: Bleiben nur sie, bleibt das Training und der Tag gilt als erledigt. Für Kraft, Rekorde und Sätze pro Muskel zählt es nicht. Beides nur markiert (`isDeleted`), mit „Rückgängig“.
- Wird das Beenden vergessen (mehr als 60 Minuten nach dem letzten Satz), endet das Training mit diesem Satz.

### Zweite Sportart und Erholung (`externalLoad.ts`, `recovery.ts`)
- Vergangene feste Termine zählen von selbst als hartes Training, bis man „Technik“ oder „Ausgefallen“ sagt. Gefragt wird am Termintag oder am Tag danach, je Tag ein Eintrag.
- Höchstens ein Hinweis auf „Heute“, in dieser Reihenfolge: schwerer Beintag vor einem Termin, der heute noch kommt oder morgen ist. Mindestens drei harte Tage in Folge und mehr, als der Plan selbst hat. Rückgang bei mindestens einem Drittel der zuletzt trainierten Übungen, mindestens zwei (`findWeakerExercises`, mit Angebot: 7 Tage Entlastung).
- Der Anteil ist mit Absicht keine feste Zahl: Bei sechs Übungen in der Woche fällt vier zusammen fast nie, bei dreißig ständig. Wie die Regeln im Vergleich abschnitten: [ENTSCHEIDUNGEN](ENTSCHEIDUNGEN.md#dritte-prüfung-30122026). Das ist eine Rechenprobe, keine Studie.

### Plan-Assistent (`planBuilder.ts`)
Ein bis sechs Tage, gewählt oder selbst gesucht, mit einem Zeitbudget von 45, 60 oder 75 Minuten (Schätzung): Ganzkörper, Oberkörper und Unterkörper, dazu Drücken, Ziehen, Beine. Nie zwei gleiche Körperhälften direkt hintereinander, kein Beintag am Tag vor einem festen Termin,
möglichst nicht am Termintag und nicht drei Tage in Folge.
- **Was hineinkommt** (`exerciseChoice.ts`): zuerst Eignung, dann Rangfolge. Ungefragt kommen nur Übungen aus einer festen Liste (`FIRST_CHOICE`) und eigene Übungen mit Gewicht. Klimmzüge, Dips und anderes mit dem eigenen Körper erst, wenn sie einmal mit 8 Wiederholungen eingetragen sind (`provenExercises`), Aufwärmvarianten, Kunststücke und unterstützte Klimmzüge nie. Von Hand bleibt alles wählbar.
- **Rangfolge:** gewünschtes Gerät, Muskel, an keinem anderen Tag dabei, griffschonend (nur mit zweiter Sportart), schon trainiert, Liste. „Am liebsten mit“ ist ein Wunsch: Gibt es nichts Passendes, kommt ein anderes Gerät. Was es im Studio nicht gibt oder gesperrt ist, kommt nie. Bleibt ein Muskel ganz ohne Übung, sagt es die Vorschau (`missing`).
- **Startwert:** `startIsGuess` an der Übung im Plan heißt „von Kilo geschätzt“. Fehlt es (alte Pläne), weiß niemand, woher die Zahl kommt, und der Text sagt nur, dass sie im Plan steht.
- **Neue Installation:** Solange `settings.setupOpen` steht, kommt zuerst die Startseite (`StartView.tsx`). Der mitgelieferte Plan trägt nur bis dahin, `savePlan` (`planRepo.ts`) ersetzt ihn. Fehlt das Feld (jede ältere Installation, jede alte Sicherung), erscheint die Seite nie. Bestehende Pläne ändert Kilo nie.
- Brust, Rücken, Oberschenkel vorn und Beinbeuger an mindestens zwei Tagen und mit mindestens vier Sätzen in der Woche, in den Kombinationen mit zwei bis sechs Tagen und vollständigem Katalog aus `planRules.test.ts`.
- Zu lang (`fitToTime` in `dayLength.ts`): erst fallen vierte Sätze weg, dann dritte Sätze kleiner Übungen, dann kleine Übungen, zuletzt dritte Sätze der großen. Die Dauer ist geschätzt (40 s je Satz, 90 s Wechsel, dazu die Pausen). „Heute“ zeigt sie, bis der Tag einmal ganz trainiert wurde (mindestens 80 % der Sätze), danach die mittlere der letzten drei echten Zeiten.
- **Wenig Zeit** (`shortenDay`): dieselben Regeln mit 30 Minuten, nur für dieses eine Training. Weggelassene Sätze gelten als ausgelassen, nicht als Fehlversuch. Das Angebot erscheint erst ab 10 Minuten Ersparnis und nicht in einer Entlastungswoche. Die Wahl gehört zum Training, nicht zum Wochentag (`onlyNow` in `TodayView.tsx`), auch bei „Entlastung, nur jetzt“. Sonst ginge sie nach Verschieben und „Rückgängig“ auf das Training über, das dann dort liegt.

### Übernahme und Sicherung (`fitnotesImport.ts`)
- FitNotes-CSV: Pfund werden umgerechnet, bekannte Namen erkannt, unbekannte zugeordnet, leichte erste Sätze (unter 75 % des Tageshöchsten) als Aufwärmen vorgeschlagen. Mehrzeilige Notizen in Anführungszeichen bleiben zusammen, ungültige Kalendertage zählen als unlesbar. Die Prüfung auf bereits importierte Tage und das Speichern laufen in derselben Transaktion. Schon importierte Tage bleiben unverändert, und die Meldung sagt es. Neues aus einem ergänzten Tag kommt nicht dazu, sonst kämen in Kilo gelöschte oder berichtigte Sätze zurück. Unbekannte Übungen werden zu eigenen, der Muskel kommt aus der Kategorie, sonst aus dem Namen, notfalls Brust.
- Die Sicherung enthält alle sieben Tabellen (`schemaVersion: 1`). `checkBackup` prüft Struktur, Version, Kennungen und erforderliche Felder vor dem Ersetzen. Auch Kilos Teil aus einer Tresor-Datei lässt sich laden. Die Prüfung deckt nicht jede fachliche Beziehung ab, etwa die Reihenfolge von Wiederholungsgrenzen.
- **Rückfrage vor dem Laden:** `SettingsView.tsx` prüft die Datei zuerst und fragt dann immer, auch ohne ein einziges Training. Nur auf der ersten Seite lädt Kilo direkt, dort gibt es noch nichts zu verlieren.

## 3. Browser

- **Offline:** Workbox speichert alles vorab, keine fremden Anfragen. Eine neue Version (`appUpdate.ts`) wartet, bis Kilo im Hintergrund ist, kein Training läuft und kein Fenster offen ist, sonst bis zum nächsten Start. Gesucht wird sie beim Öffnen und bei jeder Rückkehr.
- **Pausensignal** (`audio.ts`): 3, 2, 1 als leises C, dann G und das C darüber (785 und 1047 Hz) im Abstand von 0,2 s. Alle Töne sind derselbe Klang (`ding.wav`), nur schneller oder langsamer: „tone-ding-low“ aus dem SFX Kit von Wyzowl (CC0 1.0, npm `@fastmotion/sfx` 0.7.0), ohne seinen schiefen Oberton bei 2163 Hz, 24 kHz. Kein Kompressor. Ein Test prüft, dass sich beide Töne nicht übersteuern. Der Klang steckt im Code (`?inline`), damit das Planen nie auf eine Datei wartet. Gerechnet in Chromium: 97 % der Energie zwischen 500 und 2000 Hz, 2 % zwischen 2 und 5 kHz, lauteste 0,2 s −10,3 dB(A) (Glocke davor −9,7). Vorab auf der Audio-Uhr geplant. Eine angehaltene PWA kann das Signal verpassen. [Hörtest](UMSETZUNG.md#hörtest-am-handy). Kommt es nicht durch, wird es nach 5 Sekunden verworfen (`pingNow`). Schläft der Ton nach dem Neuöffnen, plant die nächste Berührung neu.
- **Klang am Ende des Trainings** (`plateSound.ts`, `plate.wav`): Aufnahmen „click-rocker-soft“ und „impact-light-firm“ aus dem SFX Kit von Wyzowl (CC0 1.0, npm `@fastmotion/sfx` 0.7.0), geglättet und gekürzt. Vorn 0,15 s für einen Satz (Schwerpunkt 608 Hz), dahinter 0,45 s für die volle Scheibe (523 Hz). Die Zeiten kommen aus `stacking` in `rim.ts`. Dauert das Laden, fällt aus, was schon vorbei ist, statt verspätet zu klingen. `finishSoundEnabled` ist freiwillig, ohne Eintrag gilt `soundEnabled`.
- **Mitteilung „Pause vorbei“** (`notifications.ts`): läuft über den Service Worker. `new Notification()` wirft in Chrome auf Android einen Fehler. Antippen öffnet Kilo (`public/notification-click.js`).
- **Bildschirm an** (`wakeLock.ts`): während des Trainings, nach einem Wechsel der App neu angefordert.
- **Zurück-Geste** (`useBack.ts`): schließt erst Fenster und Einstellungen, dann die App.

**Private APK nach dem MVP.** Technische Wahl offen, siehe [Android und Veröffentlichung](UMSETZUNG.md#p3-android-und-veröffentlichung). Für eine kleine Hülle etwa mit Capacitor zuerst einen Ablauf auf dem Zielgerät prüfen.

- Rechenlogik beibehalten. In der WebView Speicherung, Dateizugriff und Updates prüfen. Nur nachgewiesene Lücken über schmale Schnittstellen zu Android schließen.
- Pausensignal und Mitteilung bei App-Wechsel und gesperrtem Bildschirm mit Musik testen. Auch verweigerte Berechtigungen prüfen. Verlässlichkeit im Hintergrund ist offen.
- Getrennte Speicher einplanen. Training vor dem Umzug beenden, der laufende Entwurf fehlt in der Datei. Erst nach geprüfter Wiederherstellung und einem Update über den Wechsel entscheiden. Die PWA erhalten. Klarheits eingebettete Seite (`/klarheit/sichern.html#kilo`) setzt den gemeinsamen Webursprung voraus. Die optionale Sicherung für die APK gesondert klären.

## 4. Tests

Gewicht und Verlauf müssen stimmen, deshalb vier Arten, die Verschiedenes finden.

| Art | Was sie findet | Wo |
| :--- | :--- | :--- |
| Beispiele und Tabellen | Grenzen und jede Kombination der Bedingungen, mit erwartetem Ergebnis | `src/**/__tests__`, vor allem `progressionTable.test.ts`, `weights.test.ts` |
| Zufallsfälle mit Regeln, die immer gelten | Fälle, an die niemand gedacht hat, zum Beispiel „nie ein Gewicht, das es im Studio nicht gibt“ | `progressionRules`, `historyRules`, `weekRules`, `planRules`, `workoutModel` (ein ganzes Training in beliebiger Reihenfolge) |
| Absichtlich eingebaute Fehler | Stellen, an denen ein Fehler niemandem auffiele | `npm run test:mutation` |
| Bedienen der fertigen App | ob das Bild zum Speicher passt, ob alles hinpasst, ob die App überhaupt startet | `tests/ui` |

- `npm test` führt Vitest für `src/**/*.test.ts` aus. Für den vollständigen Lauf `ONLY` nicht setzen. Der normale Startwert ist reproduzierbar. Bei asynchronen Eigenschaften `fc.assert` mit `return` oder `await` auswerten (`awaited.test.ts`).
- `npm run build` prüft die referenzierten TypeScript-Projekte mit `tsc -b` und baut die App. `npm run typecheck` allein erfasst in der aktuellen Konfiguration keine Dateien (`files: []` in der Hauptkonfiguration, nachprüfbar mit `npx tsc --noEmit --listFilesOnly`).
- `npm run test:deep` setzt `CASES=20000` und `SEED=new`. Einzelne Tests begrenzen die Fallzahl. Nach Änderungen an der Steigerung einmal laufen lassen.
- `npm run test:ui` baut die App und bedient sie in Chromium und Firefox. Einzelner Browser etwa mit `-- --project=chromium`. `anything.test.ts` vergleicht nach zufälligen Eingaben Anzeige und Speicher.
- `tests/ui/screens.test.ts` prüft 320 × 568 bei 100 % und 360 × 640 bei 200 % getrennt. 320 px bei 200 % zusätzlich am Bild ansehen. axe läuft dort nur in Chromium ohne `label-content-name-mismatch`. Sichtbare und vorgelesene Namen sowie TalkBack am Gerät prüfen.
- `npm run test:mutation` prüft laut `stryker.config.json` derzeit nur `src/engine/progression.ts`. `ONLY=progressionTable,trust` beschränkt die mitlaufenden Tests. Bei neuen Regeln gezielt prüfen, ob eine falsche Vergleichsrichtung oder ein entfernter Filter auffällt.
- **Auf GitHub** (`.github/workflows/check.yml`) laufen Rechen- und Bedien-Tests bei jedem Push und vor jedem Veröffentlichen. Schlägt einer fehl, geht nichts online.
