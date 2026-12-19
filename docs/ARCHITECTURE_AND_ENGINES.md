# Architektur, Datenmodell & Sportwissenschaftliche Engines

Dieses Dokument beschreibt die technische Struktur von `kilo` sowie die exakten Algorithmen der reinen Engine-Module unter `src/engine/`.

---

## 1. Datenmodell (IndexedDB / Dexie.js)

Definiert in [database.ts](file:///c:/Users/user/devbr/kilo/src/db/database.ts) und [domain.ts](file:///c:/Users/user/devbr/kilo/src/types/domain.ts). Alle Entitäten tragen client-generierte UUIDs (`crypto.randomUUID()`), ISO-UTC-Timestamps (`updatedAt`) und Soft-Deletes (`isDeleted: boolean`):

| Tabelle | Zweck & zentrale Felder |
| :--- | :--- |
| `exercises` | Übungsbibliothek (~50+ Seed-Übungen + eigene): `movementPattern`, `isCompound`, `isBodyweight`, `primaryMuscle`, `secondaryMuscles[]`, `sfrTier`, `gripDemand`, `defaultRestSec`, `minIncrementKg`, `weightStepsKg?`, `pinnedNote?`, `isCustom`, `isExcluded`, `excludeReason?`. |
| `gymProfiles` | Studio-Profile: `barWeightKg` (Default 20), `availablePlatesKg[]`, `exerciseOverrides` (Verfügbarkeit, `minIncrementKg`, `weightStepsKg` pro Gerät). |
| `plans` | Trainingspläne (`name`, `isActive`). |
| `planDays` | Tage eines Plans mit `orderIndex` und `exercises[]` (`exerciseId`, `warmupSets[]`, `targetSets`, `repMin`, `repMax`, `targetRir`, `progressionMode`, `defaultRestSec?`, `initialWeightKg?`). |
| `workoutSessions` | Protokollierte Einheiten (`dateUtc`, `type: 'gym' \| 'external_load'`, `planDayId?`, `gymProfileId?`, `externalIntensity?`, `isDeload`, `completedAt?`). |
| `setLogs` | Einzelne Sätze (`sessionId`, `exerciseId`, `plannedExerciseId`, `setIndex`, `setType: 'warmup' \| 'work'`, `weightKg`, `reps`, `rir?`, `jointFlag?`, `e1rmEst`, `sessionNote?`). Die getrennte Speicherung von `exerciseId` und `plannedExerciseId` hält Swaps und Stammübungen in allen Auswertungen sauber auseinander. |
| `settings` | Globale Einstellungen (`weeklyGymTarget`, `enableExternalLoad`, `externalLoadLabel`, `weeklyExternalTarget`, `plannedExternalSchedule[]`, `pauseRanges[]`, Audio/Haptik/WakeLock/Notifications, Standard-Pausenzeiten). |

---

## 2. Sportwissenschaftliche Engine-Module (`src/engine/`)

### 2.1 Adaptive Progression (`src/engine/progression.ts`)
Steuert die Zielwerte beim Start einer Einheit sowie live während des Trainings:

1. **Geräte-Auflösung (`resolveDeviceWeightSpec`):**
   - Prüft zuerst studio-spezifische Overrides im aktiven `GymProfile` (`weightStepsKg` / `minIncrementKg`), danach die Werte der Übung.
   - Reale Steckgewichts-Listen (z. B. `[141, 157, 173, 189, 205]` oder `[3.75, 6.25, 8.75, 11.25, 13.75, 16.25]`) haben stets Vorrang vor linearen Inkrementen.
2. **Drei Progressionsmodi pro Übung:**
   - **Standard Double Progression (`standard_dp`, Default für Isolationen & Maschinen):** Gewicht bleibt konstant, bis *alle* Arbeitssätze der letzten Einheit `>= repMax` bei `>= targetRir` (ohne RIR-Eingabe wird `targetRir` angenommen) erreicht haben → Gewicht auf nächste reale Stufe anheben, Rep-Ziel auf `repMin` zurücksetzen.
   - **Dynamic Double Progression (`dynamic_dp`, Default für schwere Verbundübungen):** Jeder Arbeitssatz wird individuell gesteuert. Erreicht Satz 1 `repMax @ targetRir`, steigt nur Satz 1. Fällt Satz 3 unter `repMin`, sinkt nur Satz 3 um eine reale Gerätestufe.
   - **RIR-Autoregulation (`rir_auto`):** Passt die letzte Arbeitslast um `(lastRir - targetRir) × 3 %` an und rundet auf den nächsten realen Geräteschritt.
3. **Live Mid-Workout RIR-Anpassung (`computeLiveNextSetAdjustment`):**
   - Sobald im laufenden Workout auf einem Arbeitssatz ein `rir` abweichend vom `targetRir` gesetzt oder abgehakt wird (`delta = loggedRir - targetRir`), passt die Engine das Gewicht des **nächsten offenen Arbeitssatzes** sofort live um `delta × 3 %` an (gerundet auf reale Gerätestufen; bei `|delta| >= 2` mindestens 1 realer Geräteschritt, sofern kein >12-%-Sprung entsteht).
   - Das Ergebnis erscheint sofort als transparenter Hinweis direkt in der Übungskarte.
4. **Rep-Pivot (> 12-%-Regel):**
   - Würde der nächste verfügbare Gewichtsschritt am Gerät einen relativen Sprung von **> 12 %** verursachen (z. B. Kurzhantel 8 kg → 10 kg = +25 %), wechselt die Engine automatisch von Gewichtssteigerung auf **+1 Wiederholung**.
5. **Bodyweight (`isBodyweight: true` & `weightKg === 0`):**
   - Steuert reine Wiederholungs-Progression (z. B. Klimmzüge, One Arm Pullup) ohne falsche kg-Anhebungen.
6. **Gelenk-Flag-Schutz:**
   - War in der vorherigen Einheit derselben Übung ein `jointFlag` (`knee | shoulder | elbow`) gesetzt, friert die Engine Laststeigerungen vorübergehend ein (`jointFrozen: true`) und schlägt im 1-Tap-Swap bevorzugt gelenkschonende Alternativen vor.
7. **1-Tap-Deload:**
   - Halbiert die Arbeitssätze (`Math.max(1, Math.min(2, Math.round(targetSets * 0.5)))`), reduziert die Arbeitslast um ~10 % (gerundet auf reale Gerätestufen) und erhöht das Ziel-RIR um `+2`.

### 2.2 Volumen & Rollierende Konsistenz (`src/engine/volume.ts`)
- **Fraktionale Wochensätze:** Nur Arbeitssätze (`setType === 'work'`). Primärmuskel zählt **1,0**, jeder beteiligte Hilfsmuskel **0,5**.
- **Zielkorridor:** `10–16` fraktionale Sätze pro Muskelgruppe und Woche (`< 10`: Aufbau/Noch X bis 10, `10–16`: Im Ziel, `> 16`: Über 16).
- **Plan-Check Session-Stacking:** Warnt im Plan-Editor, wenn eine einzelne Trainingseinheit **> 11 fraktionale Sätze** desselben Muskels stapelt.
- **28-Tage-Konsistenz (Anti-Streak):**
  - Zählt absolvierte Gym-Einheiten in den letzten 7 und 28 Tagen.
  - Zieht alle Tage, die in `settings.pauseRanges` liegen, vom 28-Tage-Fenster ab (`activeDays = 28 - pausedDays`) und berechnet das Soll proportional (`round(weeklyGymTarget / 7 × activeDays)`).

### 2.3 Swap, Vorziehen & Reihenfolge-Optimierer (`src/engine/swap.ts`)
- **1-Tap-Swap (`findSwapCandidates`):**
  - Filtert strikt nach `!isDeleted`, `!isExcluded` (Blacklist), identischem `movementPattern`, identischem `isCompound`-Typ und Verfügbarkeit im aktiven `GymProfile`.
  - Sortiert Alternativen mit vorhandener eigener Historie sowie bei aktivem `preferLowGrip` (nach hartem Sparring) griffschonende Varianten (`gripDemand: 'low'`) und bei Gelenk-Flag besonders stabile Geräte (`sfrTier: 'high'`) nach oben.
- **3-Swap-Übernahme (`detectRepeatedSwaps`):**
  - Prüft beim Workout-Abschluss, ob ein `plannedExerciseId` in den letzten 3 Einheiten in Folge gegen dieselbe Ersatzübung getauscht wurde, und bietet 1-Tap-Übernahme in den Plan an.
- **Vorziehen mit Vorermüdungswarnung (`evaluatePullForwardOptions`):**
  - Prüft beim Vorziehen einer späteren Übung, ob deren Haupt- oder Hilfsmuskel einen Zielmuskel der übersprungenen Verbundübung vorermüdet (z. B. Trizeps vor Brustpresse).
- **Reihenfolge-Optimierer (`optimizeExerciseOrder`):**
  - Sortiert mit Vorschau vor Übernahme: ZNS-/technisch schwere Verbundübungen (Squat/Hinge, niedrige/mittlere SFR) → sekundäre Verbundübungen (Maschinen/Kabel) → Isolationen → Core. Reine Aufwärmübungen (`targetSets === 0`) bleiben unmittelbar vor ihrem zugehörigen Bewegungsmuster.

### 2.4 Kraftverlauf, Plateau vs. Ermüdung & Silver Lining (`src/engine/plateau.ts`)
- **RIR-adjustiertes e1RM (Epley):**
  $$\text{e1RM} = \text{weightKg} \cdot \left(1 + \frac{\text{reps} + (\text{rir} \ ?? \ 2)}{30}\right)$$
  Primär kalibriert an Arbeitssätzen mit `reps <= 10` und `(rir ?? 2) <= 3` (Fallback auf alle gewichteten Arbeitssätze für Übungen im 12–20-Rep-Bereich).
- **Ermüdungs-Regression:** Über ≥ 2 Übergänge stagniert/fällt das e1RM bei gleichzeitig *sinkender* RIR (mehr Anstrengung für gleiche oder geringere Leistung) → Deload-Vorschlag.
- **Reiz-Plateau:** Über 3–4 Einheiten stagniert das e1RM (`< +1 %`) bei konstanter oder steigender RIR → Hinweis auf +2 Wochensätze, Rep-Range-Wechsel oder Variation.
- **Silver-Lining-Generator:** Priorisiert neue Bestwerte (e1RM) → Last-/Rep-Steigerungen → Muskelgruppe im 10–16-Korridor → Deload-Bestätigung → ehrlichen Abschluss-Fallback.

### 2.5 Erholungs-Nudges (`src/engine/recovery.ts`)
- Zählt aufeinanderfolgende intensive Tage (abgeschlossene Non-Deload-Gym-Einheiten + ggf. hartes Sparring) → Hinweis ab ≥ 3 Tagen (Deload-Hinweis ab ≥ 4 Tagen).
- Erkennt hartes Sparring in den letzten 24 h → aktiviert `recentHardExternalLoad` für griffschonende Swaps & Warnhinweis bei grifflastigen Übungen.
- Erkennt schweren Beintag (`squat`/`hinge` compound) < 24 h vor einem geplanten externen Wochentermin.

### 2.6 Geführter Plan-Assistent (`src/engine/planBuilder.ts`)
- Baut stabile 2- bis 6-Tage-Splits (`GK`, `OK/UK`, `OK/UK/PPL`, `PPL ×2`), ignoriert strikt `isExcluded`-Übungen, gewichtet nach Equipment-Präferenz (`maschinen_kabel | gemischt | freihantel`), optimiert die Tagesreihenfolge und entkoppelt bei aktiven externen Terminen schwere Beintage sowie grifflastige Übungen.

### 2.7 FitNotes-CSV-Importer, Backup & Scheibenrechner (`fitnotesImport.ts`, `plates.ts`)
- **FitNotes-Importer:** Parst das Standard-CSV (`Date,Exercise,Category,Weight,Weight Unit,Reps,Distance,Distance Unit,Time,Comment`), konvertiert `lbs → kg` (auf 0,25 kg gerundet), überspringt defekte Zeilen sauber, mappt bekannte Übungen über Normalisierung + Alias-Tabelle, bietet Mapping-UI für unbekannte Namen und schlägt Sätze mit `< 75 %` des Tages-Maximalgewichts derselben Übung als bestätigbare Warm-ups vor.
- **JSON-Backup/Restore & CSV-Export:** Vollständiger Dump aller 7 IndexedDB-Tabellen (inkl. 1-Tap-Restore mit Struktur-Validierung) sowie flacher CSV-Export aller Sätze.
- **Scheibenrechner (`plates.ts`):** Greedy-Berechnung pro Seite ab `barWeightKg` auf Basis von `availablePlatesKg` inkl. Abweichungshinweis.

---

## 3. Offline-PWA & Web-Hardware-APIs (mit Graceful Fallbacks)

- **Workbox Service Worker:** Pre-Caching aller JS-, CSS-, HTML- und Icon-Assets (`dist/sw.js`).
- **Active-Workout-Persistenz:** Laufende Einheiten werden parallel in `localStorage` (`kilo_active_workout_v1`) zwischengespeichert.
- **Web Audio API (`src/services/audio.ts`):** Synthetisiert zwei reine Sinustöne (880 Hz → 1174,66 Hz) ohne MP3-Abhängigkeit; entsperrt den `AudioContext` im User-Gesture beim Satz-Tap (iOS Safari) und spielt sauber über laufende Musik-Apps hinweg.
- **Vibration API (`src/services/haptics.ts`):** Kurzes Bestätigungs-Feedback (25 ms) & Pausenende-Muster (`[120, 70, 160]`); stiller No-op auf iOS/Desktop.
- **Screen Wake Lock API (`src/services/wakeLock.ts`):** Hält das Display während aktiver Workouts wach, fordert den Lock nach Tab-Wechsel (`visibilitychange`) sauber neu an und gibt ihn beim Beenden/Verwerfen frei.
- **Web Notifications API (`src/services/notifications.ts`):** Feuert ausschließlich, wenn der Timer im Hintergrund abläuft und explizit aktiviert wurde.
