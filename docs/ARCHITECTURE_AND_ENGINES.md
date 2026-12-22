# Architektur, Datenmodell & Sportwissenschaftliche Engines (v2.2)

> Stand vor v3.0. Für Aussehen, Wörter und Funktionsumfang gilt [DESIGN.md](DESIGN.md).

Dieses Dokument beschreibt die technische Struktur von `kilo` sowie die exakten Algorithmen der reinen Engine-Module unter `src/engine/`.

---

## 1. Datenmodell (IndexedDB / Dexie.js)

Definiert in [database.ts](file:///c:/Users/user/devbr/kilo/src/db/database.ts) und [domain.ts](file:///c:/Users/user/devbr/kilo/src/types/domain.ts). Alle Entitäten tragen client-generierte UUIDs (`crypto.randomUUID()`), ISO-UTC-Timestamps (`updatedAt`) und Soft-Deletes (`isDeleted: boolean`):

| Tabelle | Zweck & zentrale Felder |
| :--- | :--- |
| `exercises` | Übungsbibliothek (~50+ Seed-Übungen + eigene): `movementPattern`, `isCompound`, `isBodyweight`, `primaryMuscle`, `secondaryMuscles[]`, `sfrTier`, `gripDemand`, `defaultRestSec`, `minIncrementKg`, `weightStepsKg?`, `maxWeightKg?` (z. B. `105` bei `Adduktoren`), `pinnedNote?`, `isCustom`, `isExcluded`, `excludeReason?`. |
| `gymProfiles` | Studio-Profile: `name`, `exerciseOverrides` (Geräteverfügbarkeit, `minIncrementKg`, `weightStepsKg`, `maxWeightKg` pro Gerät). |
| `plans` | Trainingspläne (`name`, `isActive`). |
| `planDays` | Tage eines Plans mit `orderIndex`, optionalem `defaultWeekday?` (`1=Mo..0=So`, `null=Flexibel`), `shortLabel?` (`OK 1`, `UK 1`, …) und `exercises[]` (`exerciseId`, `warmupSets[]`, `targetSets`, `repMin`, `repMax`, `targetRir`, `progressionMode`, `defaultRestSec?`, `initialWeightKg?`). |
| `workoutSessions` | Protokollierte Einheiten (`dateUtc`, `type: 'gym' \| 'external_load'`, `planDayId?`, `gymProfileId?`, `externalIntensity?`, `isDeload`, `completedAt?`). |
| `setLogs` | Einzelne Sätze (`sessionId`, `exerciseId`, `plannedExerciseId`, `setIndex`, `setType: 'warmup' \| 'work'`, `weightKg`, `reps`, `rir?`, `e1rmEst`, `sessionNote?`). Das optionale Feld `jointFlag?` bleibt aus Kompatibilitätsgründen im Typ erhalten, hat aber keinerlei UI- oder Logik-Effekt. Die getrennte Speicherung von `exerciseId` und `plannedExerciseId` hält Swaps und Stammübungen in allen Auswertungen sauber auseinander. |
| `settings` | Globale Einstellungen (`weeklyGymTarget`, `enableExternalLoad`, `externalLoadLabel`, `weeklyExternalTarget`, `plannedExternalSchedule[]`, `pauseRanges[]`, Audio/Haptik/WakeLock/Notifications, Standard-Pausenzeiten). |

---

## 2. Sportwissenschaftliche Engine-Module (`src/engine/`)

### 2.1 Adaptive Progression (`src/engine/progression.ts`)
Steuert die Zielwerte beim Start einer Einheit sowie optionale passive Hinweise während des Trainings:

1. **Geräte-Auflösung (`resolveDeviceWeightSpec`):**
   - Prüft zuerst studio-spezifische Overrides im aktiven `GymProfile` (`weightStepsKg` / `minIncrementKg` / `maxWeightKg`), danach die Werte der Übung.
   - Reale Steckgewichts-Listen (z. B. `[141, 157, 173, 189, 205]` oder `[3.75, 6.25, 8.75, 11.25, 13.75, 16.25]`) haben stets Vorrang vor linearen Inkrementen.
   - Übungen ohne eigene Stufe (Eigengewicht): Zusatzgewicht geht in 2,5-kg-Schritten. Sätze ohne Zusatzgewicht steigern nur Wiederholungen.
   - **Ausgangspunkt (`src/engine/lastSession.ts`):** eine einzige Regel für Vorschlag, „Steigerung eingeplant“ und Fortschritt. Es zählt das letzte abgeschlossene Training mit der Übung. Eine **Entlastung ist ein Umweg**: danach geht es beim letzten normalen Training weiter, außer dieses liegt ≥ 28 Tage zurück. Hat dieselbe Übung an zwei Plantagen verschiedene Wiederholungsbereiche, behält jeder Tag seine eigenen Gewichte. Sätze mit 0 Wiederholungen zählen nicht.
2. **Drei Progressionsmodi pro Übung (für die nächste Einheit):**
   - **Standard Double Progression (`standard_dp`, Default für Isolationen & Maschinen):** Gewicht bleibt konstant, bis *alle* Arbeitssätze der letzten Einheit `>= repMax` bei `>= targetRir` (ohne RIR-Eingabe wird `targetRir` angenommen) erreicht haben → Gewicht auf nächste reale Stufe anheben, Rep-Ziel auf `repMin` zurücksetzen. Das gemeinsame Gewicht ist das meistgenutzte (`sharedWeight`), ein korrigierter erster Satz zählt also nicht.
   - **Dynamic Double Progression (`dynamic_dp`, Default für schwere Verbundübungen):** Jeder Arbeitssatz wird individuell gesteuert. Erreicht Satz 1 `repMax @ targetRir`, steigt nur Satz 1. Fällt Satz 3 unter `repMin`, sinkt nur Satz 3 um eine reale Gerätestufe (nie auf 0 kg; nicht, wenn die eingetragene Reserve zeigt, dass es gereicht hätte).
   - **RIR-Autoregulation (`rir_auto`):** Satzweise Doppelprogression wie DDP; nur wenn für einen Satz eine RIR eingetragen wurde, die vom Ziel abweicht, wird die Last um `(lastRir - targetRir) × 3 %` angepasst (auf reale Geräteschritte gerundet; bei RIR ≥ 2 unter Ziel mindestens eine Stufe leichter). Ohne RIR-Eingabe oder bei getroffenem Ziel bleibt die normale Steigerung (+1 Wdh. bzw. +kg an der Obergrenze) – der Modus bleibt also nie stehen.
   - **RIR ist in allen Modi optional:** Ohne Eintrag gilt der Satz als „im Ziel“ (+1 Wdh.). Eine eingetragene RIR ≥ Ziel + 2 („war viel leichter“) gibt +2 Wdh. (gedeckelt bei der Obergrenze), eine RIR unter Ziel hält die Wiederholungen.
3. **Gerätelimit (`maxWeightKg`):**
   - Würde der nächste Progressionsschritt `maxWeightKg` überschreiten (z. B. `Adduktoren` mit Seed-Wert `105 kg`), bleibt das vorgeschlagene Gewicht für das nächste Training auf `maxWeightKg` und die Engine schaltet automatisch auf **+1 Wiederholung** um — ohne künstliche Obergrenze bei `repMax` und ohne Swap-Zwang.
   - Im `(i)`-Info-Text steht sachlich: *„Gerätelimit (105 kg) erreicht — +1 Wdh. vorgeschlagen.“*
4. **Rein passiver Live-RIR-Vorschlag (`computePassiveRirSuggestion`):**
   - Im laufenden Workout werden offene Folgesätze beim Antippen von RIR **niemals automatisch überschrieben**.
   - Nur bei deutlicher Überforderung (`loggedRir === 0` bei `targetRir >= 2`) erzeugt die Engine rein abgeleitet einen optionalen Chip: *„Satz war am Limit — nächsten Satz auf X kg reduzieren?“* (`Übernehmen` / `×`).
   - Erst ein bewusster Tap auf `Übernehmen` ändert das Gewicht des nächsten offenen Satzes. Wechselt man RIR wieder weg von `0`, verschwindet der Hinweis sofort und kein Wert wurde verändert.
5. **Rep-Pivot (> 12-%-Regel):**
   - Würde der nächste verfügbare Gewichtsschritt am Gerät einen relativen Sprung von **> 12 %** verursachen (z. B. Kurzhantel 8 kg → 10 kg = +25 %), wechselt die Engine automatisch von Gewichtssteigerung auf **+1 Wiederholung** – bis die Wiederholungen 3 über der Obergrenze liegen (`PIVOT_MAX_EXTRA_REPS`); dann trägt das Wiederholungs-Polster den großen Schritt, statt endlos weiter Wiederholungen zu stapeln.
6. **Bodyweight (`isBodyweight: true` & `weightKg === 0`):**
   - Steuert reine Wiederholungs-Progression (z. B. Klimmzüge, One Arm Pullup) ohne falsche kg-Anhebungen.
7. **1-Tap-Deload:**
   - Halbiert die Arbeitssätze (`Math.max(1, Math.min(2, Math.round(targetSets * 0.5)))`), reduziert die Arbeitslast um ~10 % (reale Gerätestufe; ist die nächste mehr als 20 % leichter, bleibt das Gewicht, und der Text sagt es) und erhöht das Ziel-RIR um `+2`.

### 2.2 Volumen (Haupt- vs. Nebengruppen) & Rollierende Konsistenz (`src/engine/volume.ts`)
- **Fraktionale Wochensätze:** Nur Arbeitssätze (`setType === 'work'`). Primärmuskel zählt **1,0**, jeder beteiligte Hilfsmuskel **0,5**.
- **Trennung in zwei Gruppen (`tier: 'main' | 'secondary'`):**
  - **Hauptmuskelgruppen (Zielkorridor `10–16`):** `Brust`, `Rücken (Lat)`, `Oberer Rücken`, `Oberschenkel vorn`, `Beinbeuger`, `Gesäß`, `Vordere Schulter`, `Seitliche Schulter`, `Hintere Schulter`, `Bizeps`, `Trizeps`. Status: `below` (`< 10`, Neutralgrau), `optimal` (`10–16`, Botanik-Grün), `high` (`> 16`, Amber).
  - **Nebengruppen (rein informativ, `status: 'info'`):** `Unterarme`, `Waden`, `Rumpf`, `Adduktoren`, `Unterer Rücken`. Keine Defizit-Labels, kein 10–16-Korridor, kein Junk-Volume-Druck.
- **Plan-Check Session-Stacking:** Warnt im Plan-Editor, wenn eine einzelne Trainingseinheit **> 11 fraktionale Sätze** desselben Muskels stapelt.
- **28-Tage-Konsistenz (Anti-Streak):**
  - Faire Anlaufphase: Das Fenster beginnt am Tag der ersten geloggten Gym-Session (min. 7, max. 28 Tage; Label `7 Tage` → `Seit Start` → `28 Tage`).
  - Zieht alle Tage aus `settings.pauseRanges` innerhalb des Fensters ab (`activeDays = windowDays - pausedDays`) und berechnet das Soll proportional (`round(weeklyGymTarget / 7 × activeDays)`).
  - Muskelnamen sind durchgehend deutsch; Altdaten (`Quads`, `Hamstrings`, `Glutes`, `Core`) werden per Dexie-Migration v2 und beim Backup-Restore normalisiert.

### 2.3 Swap, Vorziehen & Reihenfolge-Optimierer (`src/engine/swap.ts`)
- **1-Tap-Swap (`findSwapCandidates`):**
  - Filtert strikt nach `!isDeleted`, `!isExcluded` (Blacklist), identischem `movementPattern`, identischem `isCompound`-Typ und Verfügbarkeit im aktiven `GymProfile`.
  - Sortiert Alternativen mit vorhandener eigener Historie sowie bei aktivem `preferLowGrip` (nach hartem Sparring) griffschonende Varianten (`gripDemand: 'low'`) und hohe SFR-Varianten nach oben.
- **3-Swap-Übernahme (`detectRepeatedSwaps`):**
  - Prüft beim Workout-Abschluss, ob ein `plannedExerciseId` in den letzten 3 Einheiten in Folge gegen dieselbe Ersatzübung getauscht wurde, und bietet 1-Tap-Übernahme in den Plan an.
- **Vorziehen mit Vorermüdungswarnung (`evaluatePullForwardOptions`):**
  - Prüft beim Vorziehen einer späteren Übung, ob deren Haupt- oder Hilfsmuskel einen Zielmuskel der übersprungenen Verbundübung vorermüdet.
- **Reihenfolge-Optimierer (`optimizeExerciseOrder`):**
  - Sortiert mit Vorschau vor Übernahme: ZNS-/technisch schwere Verbundübungen (Squat/Hinge) → sekundäre Verbundübungen → Isolationen → Core. Reine Aufwärmübungen (`targetSets === 0`) bleiben unmittelbar vor ihrem zugehörigen Bewegungsmuster.

- **Änderungen im laufenden Training (`src/engine/workoutDraft.ts`):** Was auf dem Bildschirm steht, ist gespeichert, nicht mehr und nicht weniger. Beim Tauschen bleiben erledigte Sätze bei ihrer Übung, die neue übernimmt nur die offenen; Aufwärmgewichte werden umgerechnet. „Rückgängig“ setzt nur das Gelöschte wieder ein. Ein leeres Feld heißt „wie vorgeschlagen“, nie 0. Wird das Beenden vergessen (> 60 Min. nach dem letzten Satz), endet das Training mit diesem Satz.
- **Sicherung laden:** ersetzt alles, deshalb mit Rückfrage, sobald Trainings auf dem Handy sind. Unvollständige Dateien werden abgelehnt.

### 2.4 Kraftverlauf, Plateau vs. Ermüdung & Silver Lining (`src/engine/plateau.ts`)
- **RIR-adjustiertes e1RM (Epley):**
  $$\text{e1RM} = \text{weightKg} \cdot \left(1 + \frac{\text{reps} + (\text{rir} \ ?? \ 2)}{30}\right)$$
  Primär kalibriert an Arbeitssätzen mit `reps <= 10` und `(rir ?? 2) <= 3` (Fallback auf alle gewichteten Arbeitssätze für Übungen im 12–20-Rep-Bereich).
- **Ermüdungs-Regression:** Über ≥ 2 Übergänge stagniert/fällt das e1RM bei gleichzeitig *sinkender* RIR → Deload-Vorschlag. Verglichen wird nur **tatsächlich eingetragene** RIR (`avgRir` ist leer, wenn keine eingetragen wurde) – ein einzelnes „RIR 0“ nach Einheiten ohne RIR täuscht keine Ermüdung mehr vor. Ohne RIR genügt nur ein klarer Abfall (zweimal in Folge, insgesamt ≥ 3 %). Kein Hinweis, wenn das Gewicht gestiegen ist, seitdem eine Entlastung war oder die Übung ≥ 28 Tage nicht trainiert wurde.
- **Reiz-Plateau:** Über 3–4 Einheiten weder mehr Gewicht noch mehr Wiederholungen und e1RM (`< +1 %`) (mehr Gewicht mit weniger Wiederholungen ist Doppelprogression, kein Stillstand) bei konstanter oder steigender RIR → Hinweis auf +2 Wochensätze, Rep-Range-Wechsel oder Variation.
- **Silver-Lining-Generator:** Priorisiert neue Bestwerte (e1RM, ab 1 % und 1 kg, `isNewBest`) → Last-/Rep-Steigerungen → Hauptmuskelgruppe im 10–16-Korridor. Entlastung bestätigt die Überschrift, sonst nichts.

### 2.5 Automatisches BJJ / Externe Belastung & Erholungs-Nudges (`src/engine/externalLoad.ts`, `src/engine/recovery.ts`)
- **Opt-out-Automatik (`resolveEffectiveExternalEvents`):** Feste Termine in `settings.plannedExternalSchedule`, deren Startzeitpunkt vergangen ist, zählen automatisch mit `settings.defaultExternalIntensity ?? 'hard_sparring'` für Wochenzähler und Erholungslogik — sofern am jeweiligen Tag kein Ausnahme-Eintrag (`light_tech` oder `skipped`) vorliegt.
- **Kontextabhängige Ausnahme-Leiste (`getRecentScheduledExternalBanner`):** Erscheint auf „Heute“ nur am BJJ-Tag ab Terminbeginn oder am Folgetag (`Leicht | Ausgefallen`); an anderen Tagen bleibt der Screen ruhig.
- **Strikte Prioritätsreihenfolge (maximal 1 Hinweis auf „Heute“):**
  1. Schwerer Beintag (`squat`/`hinge` compound) vor einem externen Termin, der heute noch kommt oder morgen ist.
  2. ≥ 3 aufeinanderfolgende intensive Tage (abgeschlossene Non-Deload-Gym-Einheiten + ggf. hartes Sparring).
  3. Mindestens zwei Übungen mit Ermüdungs-Regression → bietet 7 Tage Entlastung an (`settings.deloadWeek`, `src/engine/deload.ts`).
  - Hartes Sparring in den letzten 24 h setzt nur `recentHardExternalLoad`; gesagt wird es bei Übungen mit viel Griffkraft.

### 2.6 Geführter Plan-Assistent (`src/engine/planBuilder.ts`)
- Baut stabile 2- bis 6-Tage-Splits (`GK`, `OK/UK`, `OK/UK/PPL`, `PPL ×2`), ignoriert strikt gesperrte Übungen, gewichtet nach Equipment-Präferenz (`maschinen_kabel | gemischt | freihantel`).
- Wochentage per vollständiger Suche (`assignBlueprintWeekdays`) mit harten Constraints: nie zwei UK- oder zwei OK-Tage direkt hintereinander (inkl. So→Mo), kein UK-Tag am Kalendertag direkt vor einem festen externen Termin; weich: keine Gym-Tage auf Terminen, keine 3 Tage in Folge.
- Start-Wochenvolumen des 4-Tage-Splits liegt für die meisten Hauptmuskeln im `10–16`-Korridor.

### 2.7 FitNotes-CSV-Importer & Backup (`src/engine/fitnotesImport.ts`)
- **FitNotes-Importer:** Parst das Standard-CSV, konvertiert `lbs → kg` (auf 0,25 kg gerundet), überspringt defekte Zeilen sauber, mappt bekannte Übungen über Normalisierung + Alias-Tabelle, bietet Mapping-UI für unbekannte Namen und schlägt Sätze mit `< 75 %` des Tages-Maximalgewichts derselben Übung als bestätigbare Warm-ups vor.
- **JSON-Backup/Restore & CSV-Export:** Vollständiger Dump aller 7 IndexedDB-Tabellen (inkl. 1-Tap-Restore mit Struktur-Validierung) sowie flacher CSV-Export aller Sätze.

---

## 3. Offline-PWA & Web-Hardware-APIs (mit Graceful Fallbacks)

- **Workbox Service Worker:** Pre-Caching aller JS-, CSS-, HTML- und Icon-Assets (`dist/sw.js`) mit Manifest-Farbe `#0D0D0F` und nativer Systemschrift ohne externe Font-Requests.
- **Laufendes Training (`src/db/activeWorkoutRepo.ts`):** liegt in der eigenen kleinen IndexedDB `kilo-active-workout`, nicht mehr in `localStorage`: Das schreibt Chrome verzögert, ein beendetes Training kam nach schnellem Schließen zurück. Beim Öffnen entscheiden die Trainingsdaten (`resumeWorkout`): Beendetes oder Verworfenes kommt nie zurück, gespeicherte Sätze sind immer abgehakt. Der alte Schlüssel `kilo_active_workout_v1` wird nur noch einmal gelesen und dann entfernt.
- **Web Audio API (`src/services/audio.ts`):** Synthetisiert zwei reine Sinustöne (880 Hz → 1174,66 Hz) ohne MP3-Abhängigkeit; entsperrt den `AudioContext` im User-Gesture beim Satz-Tap (iOS Safari) und spielt sauber über laufende Musik-Apps hinweg.
- **Vibration API (`src/services/haptics.ts`):** Kurzes Bestätigungs-Feedback (25 ms) & Pausenende-Muster (`[120, 70, 160]`); stiller No-op auf iOS/Desktop.
- **Screen Wake Lock API (`src/services/wakeLock.ts`):** Hält das Display während aktiver Workouts wach, fordert den Lock nach Tab-Wechsel (`visibilitychange`) sauber neu an und gibt ihn beim Beenden/Verwerfen frei.
- **Web Notifications API (`src/services/notifications.ts`):** Feuert ausschließlich, wenn der Timer im Hintergrund abläuft und explizit aktiviert wurde.
