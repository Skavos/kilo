# Änderungsprotokoll & Evaluations-Checkliste (v1.5)

Dieses Dokument protokolliert alle Ausbaustufen (`v1.0` bis `v1.5`) auf Basis realer Praxistests und bietet eine strukturierte Prüf-Checkliste fürs Gym.

---

## 1. Änderungsprotokoll (Changelog)

### Version 1.0 — Erstaufbau (Core-PWA, Datenbasis & Engines)
- **Setup & Deployment:** React 19, TypeScript (`strict: true`), Tailwind CSS v4, Vite 6 (`base: './'`), `vite-plugin-pwa` (Workbox Pre-Caching + Icons), GitHub-Actions-Workflow.
- **IndexedDB & Seed:** Dexie-Schema v1 (7 Tabellen, UUIDs, ISO-UTC, Soft-Deletes), ~50+ deutsche Übungen, 4-Tage-OK/UK-Seed-Plan und Standard-Gym-Profil.
- **Engine-Module & UI:** Adaptive Progression, Volumen & 28-Tage-Konsistenz, 1-Tap-Swap/Vorziehen/Sortieren, Plateau vs. Ermüdung & Silver Lining, Recovery-Nudges, Plan-Assistent, FitNotes-CSV-Importer/Backup sowie alle 4 Tabs + Active Workout + Sticky Rest Timer.

---

### Version 1.1 — UX-, C.R.A.P.- & Verständlichkeits-Überarbeitung
- Flache vollbreite Sektionen statt Card-in-Card-Stapelung; strenge linke Kante auf allen primären Buttons.
- `Training starten` direkt Above-the-Fold; gemeinsame `VolumeCorridorList` mit expliziter `0 | 10 | 16 | 20+`-Skala; Abbau von Fachjargon und Meta-Texten.

---

### Version 1.2 — Farbpalette, Subtractive Design, passive RIR-Logik, Gerätelimit & Plan-Komfort

Basierend auf dem ersten echten Praxistest wurden 7 gezielte Verbesserungen umgesetzt:

| Bereich | Problem in v1.1 | Lösung in v1.2 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. Farbpalette** | Blaustichiges Slate (`#0F172A` / `#1E293B`) + grelles Sky-Blue (`#38BDF8`) wirkten nach Tech-Dashboard. | Komplette Umstellung auf **neutrales Anthrazit** (`#111113` / `#1A1A1E` / `#222228` / `#2E2E36`, Text `#F4F4F5` / `#9A9AA6`), **mattes Salbeigrün (`#84A98C`)** als Primär-Akzent, **Botanik-Grün (`#52B788`)** für Erledigt/Im Ziel und gedämpftes **Amber (`#F59E0B`)** für Warnungen. Alle Slate-/Sky-Farben restlos aus Code, `index.html`, `icon.svg`, `appConfig.ts` und Manifest entfernt. | Alle Views & Komponenten, `index.css`, `index.html`, `appConfig.ts`, `icon.svg` |
| **2. Radikales Entschlacken** | Gelenk-Tracking, Hantelscheiben-Rechner und ein überhohes Detail-Panel mit Satz-Switcher & Riesenkacheln blähten das Active Workout auf und schoben den Übungsnamen aus dem Viewport. | Gelenk-Tracking und Hantelscheiben-Rechner vollständig entfernt (`plates.ts` & `PlateCalcPanel.tsx` gelöscht; Gym-Profile schlank auf Verfügbarkeit/Stufen/Limits fokussiert). Kompakter Footer mit **`RIR`** (einzeilige Pill-Reihe `Satz X \| 0 Limit \| 1 \| 2 \| 3+` für den zuletzt abgehakten/aktuellen Satz), **`Notiz`** (mit Indikator) und **`+ Satz`**; Übungsname bleibt per `sticky`-Header unter der Progressbar sichtbar. | `ExerciseCard.tsx`, `ActiveWorkoutView.tsx`, `GymProfilesView.tsx`, `progression.ts`, `swap.ts`, `domain.ts` |
| **3. Passive RIR-Logik & Bugfix** | Antippen von RIR überschrieb ungefragt offene Folgesätze; Zurückstellen von `0` auf `2` stellte das Gewicht nicht wieder her. | Automatisches Live-Überschreiben vollständig entfernt. RIR steuert sauber das **nächste Training** sowie die Plateau-/Ermüdungsanalyse. Live erscheint nur bei `loggedRir === 0` & `targetRir >= 2` ein rein passiver Chip (*„Satz war am Limit — nächsten Satz auf X kg reduzieren?“* mit `Übernehmen` / `×`), der beim Zurückwechseln spurlos verschwindet. | `progression.ts`, `ExerciseCard.tsx`, `App.tsx` |
| **4. Gerätelimit (`maxWeightKg`)** | Maschinen mit festem Maximalgewicht (z. B. `Adduktoren` max. `105 kg`) schlugen unerreichbares Gewicht (`110 kg`) vor. | Optionales `maxWeightKg?: number` an `Exercise` und `GymExerciseOverride` ergänzt (Seed-Wert `105` bei `Adduktoren`). Bei Erreichen schaltet die Engine auf **+1 Wdh.** ohne `repMax`-Deckel um und erklärt sachlich: *„Gerätelimit (105 kg) erreicht — +1 Wdh. vorgeschlagen.“* | `domain.ts`, `seed.ts`, `progression.ts`, `ExerciseLibraryView.tsx`, `GymProfilesView.tsx` |
| **5. Übungen & Sätze hinzufügen** | Plan-Editor und spontanes Ergänzen im Workout waren zu versteckt; Plan-Check nahm zu viel Raum ein. | Plan-Check standardmäßig eingeklappt (`Plan-Check · X/Y Hauptmuskeln im Ziel`). Prominentes **`+ Übung hinzufügen`** pro Plan-Tag (Such-Sheet + `+ Eigene Übung erstellen`), Satzzahl-Stepper (`−`/`+`), Hoch/Runter-Buttons und Entfernen mit Undo. Im aktiven Workout: **`+ Satz`** im Karten-Footer (per `×` oder Undo entfernbar) und **`+ Übung hinzufügen`** am Workout-Ende (verändert Stammplan nicht). | `ExercisePickerSheet.tsx`, `PlansView.tsx`, `ActiveWorkoutView.tsx`, `ExerciseCard.tsx`, `App.tsx` |
| **6. Haupt- vs. Nebengruppen** | Nebengruppen (`Unterarme`, `Waden`, `Core`, `Adduktoren`, `Unterer Rücken`) erzeugten mit `Noch X bis 10` falschen Junk-Volume-Druck. | `VolumeCorridorList` in zwei Blöcke geteilt: 11 **Hauptmuskelgruppen** mit `0 \| 10 \| 16 \| 20+`-Skala (Neutralgrau `< 10`, `#52B788` `10–16`, Amber `> 16`) und 5 **Nebengruppen** rein informativ ohne Defizit-Label. | `domain.ts`, `volume.ts`, `VolumeCorridorList.tsx`, `plateau.ts` |
| **7. Feinschliff** | Letzte Felder in Einstellungen klebten an der Bottom-Nav; lange Übungsnamen quetschten den Sticky-Timer. | `pb-28` Scroll-Padding in `SettingsView.tsx`; sichere Kürzung (`min-w-0 flex-1` + `truncate`) im `RestTimerBar.tsx`, sodass Ziffern und Daumen-Buttons stets luftig bleiben. | `SettingsView.tsx`, `RestTimerBar.tsx` |

---

### Version 1.3 — Strikte Monochrom-Ästhetik, ruhiger Start-Screen, BJJ-Toggle & schlanke Menüs

| Bereich | Problem in v1.2 | Lösung in v1.3 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. Monochrom-Palette** | Salbeigrün (`#84A98C`) wirkte auf Anthrazit staubig und biss sich mit dem zweiten Grün (`#52B788`) und grellem Amber. | Umstellung auf striktes Monochrom (`#111113` Canvas, `#18181B` Surface, `#27272A` Borders, `#F4F4F5` Primär-Akzent & Text, `#A1A1AA` Sekundärtext). Ein einziges Grün (`#34D399`) ausschließlich für abgehakte `✓` und Volumen `10–16`; gedämpftes Amber (`#D97706`) nur für Timer `< 10 s` und dezente Warn-Icons. | Alle Views & Komponenten, `index.css`, `index.html`, `icon.svg` |
| **2. Ruhiges „Heute“ & BJJ-Toggle** | Zwei große orange Warnboxen übereinander (inkl. „High-SFR“), BJJ-Buttons ohne Aktiv-Zustand verleiteten zu Doppel-Logs. | Maximal 1 ruhiger, monochromer Hinweis nach Priorität (Beintag vor BJJ > Sparring < 24 h > 3+ Tage), „High-SFR“ entfernt. BJJ als kompakter 1-Zeilen-Toggle (`BJJ heute` + `Technik \| Sparring`) mit eindeutigem Aktiv-Zustand (1 Eintrag/Tag, umschaltbar/abwählbar, kein Toast). | `TodayView.tsx`, `recovery.ts`, `planBuilder.ts`, `App.tsx` |
| **3. Undo nur bei Löschaktionen** | 4-Sekunden-Undo-Toast beim normalen Abhaken von Sätzen und BJJ-Log störte und verdeckte Inhalte. | Undo-Banner komplett von Satz-Checkmarks und BJJ-Toggle entfernt; erscheint ausschließlich bei echten Löschaktionen (Satz löschen, Übung entfernen, Workout verwerfen, Auszeit/Historie löschen). | `App.tsx`, `SettingsView.tsx`, `ProgressView.tsx`, `PlansView.tsx` |
| **4. Schlanke Menüs & Listen** | Plan-Editor zeigte dauerhaft 6 Felder pro Übung + separate 0-Satz-Pullup-Aufwärmübung; Übungsbibliothek bestand aus schweren Karten mit hervorgehobener Blacklist oben; Einstellungen zeigten nicht unterstützte Features; Workout-`...`-Menü war ein großer Kasten. | **Plan-Editor:** 2-Zeilen-Akkordeon (max. 1 Übung offen); `Pull Up (Aufwärmen)` als normaler Warm-up in `One Arm Pullup` zusammengeführt (exakt 8 Übungen in Heute & Pläne). **Bibliothek:** flache `1px`-Listen-Zeilen, Gesperrte dezent ganz unten. **Einstellungen:** nicht unterstützte Browser-Features ausgeblendet; Wochenziel + BJJ (mit Termin-Chips) direkt sichtbar, Rest als 3 Akkordeon-Zeilen. **Workout `...`:** schlanke 1-Zeilen-Leiste (`Tauschen · Vorziehen · + Warm-up`). | `PlansView.tsx`, `seed.ts`, `ExerciseLibraryView.tsx`, `SettingsView.tsx`, `ExerciseCard.tsx` |

---

### Version 1.4 — „Heute erledigt“-Status, automatisches BJJ (Opt-out), Satz-Menü & Multi-Plan-Manager

| Bereich | Problem in v1.3 | Lösung in v1.4 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. „Heute erledigt“ & Wochen-Rotation** | Nach Abschluss einer Einheit erschien sofort wieder ein grellweißer `Training starten`-Button; erledigte Rotationstage der Woche waren unsichtbar. | `evaluateTodayGymStatus` erkennt abgeschlossene Einheiten heute → ruhiger `✓ Heute erledigt · Tag · X Sätze (HH:mm)`-Status oben, sekundärer Start-Button darunter, plus dezente grüne `✓` in der Tages-Leiste für alle in den letzten 7 Tagen absolvierten Tage. | `volume.ts`, `TodayView.tsx`, `App.tsx` |
| **2. Automatisches BJJ (Opt-out)** | Trotz fester BJJ-Termine musste man jedes Mal manuell loggen; die dauerhafte BJJ-Zeile drückte `Konsistenz` nach unten. | Neues Modul `externalLoad.ts`: vergangene feste Termine zählen automatisch mit konfigurierbarer Standard-Intensität (Default `Sparring`) für Wochenzähler und `recentHardExternalLoad`. Auf „Heute“ erscheint nur am BJJ-Tag (ab Startzeit) oder Folgetag die Ausnahme-Leiste (`Leicht \| Ausgefallen`); an anderen Tagen nur ein dezentes `+ BJJ` neben der Konsistenz. | `externalLoad.ts`, `recovery.ts`, `volume.ts`, `TodayView.tsx`, `SettingsView.tsx`, `ProgressView.tsx`, `App.tsx` |
| **3. Sätze löschen & Typ wechseln** | Sätze konnten nicht gezielt gelöscht oder zwischen Warm-up und Arbeitssatz umgestellt werden (ohne riskantes Swipen). | Antippbares Satznummern-Badge (`W1`, `1`, `2`, …) öffnet direkt darunter eine flache 1-Zeilen-Leiste (`Als Warm-up` / `Als Arbeitssatz` + `Satz löschen` mit 4-Sekunden-Undo inkl. DB-Sync). | `workoutDraft.ts`, `ExerciseCard.tsx`, `ActiveWorkoutView.tsx`, `App.tsx` |
| **4. Mehrere Pläne verwalten** | Kein sichtbarer Plan-Umschalter; unklar, ob `Neuer Plan` den Stammplan überschreibt. | Kompakter Umschalter (`OK / UK 4-Tage-Split ▾`) oben in `Pläne → Plan` öffnet Plan-Manager-Sheet: 1-Tap-Aktivieren, Duplizieren, Umbenennen und Archivieren mit Undo (letzter Plan geschützt). | `PlansView.tsx`, `PlanWizardModal.tsx`, `App.tsx` |
| **5. Klare Tausch-Labels** | „Stabil & effizient“ im Tausch-Menü war unklar. | Ersetzt durch `Griffschonend`, echte letzte Leistung (`zuletzt 100 kg × 10` / `Historie vorhanden`) und `Weniger Ermüdung`. | `swap.ts`, `App.tsx`, `ExerciseCard.tsx` |
| **6. Feinschliff** | `Sparkles`-Icon wirkte nach KI-Gimmick; `Konsistenz` klebte auf kleinen Displays nah an der Bottom-Nav. | `Sparkles` durch `+` / `SlidersHorizontal` ersetzt; `pb-10` zusätzliches Scroll-Padding auf „Heute“; 4 neue Unit-Test-Suiten (19/19 grün). | `PlansView.tsx`, `PlanWizardModal.tsx`, `TodayView.tsx`, `engines.test.ts` |

---

### Version 1.5 — Design-, Typografie- & Reduktions-Pass (Braun / Dieter Rams)

| Bereich | Problem in v1.4 | Lösung in v1.5 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. Warmes Graphit + Signalorange + Offline-Fonts** | Kaltes Zink-Schwarz/Rein-Weiß und System-Fonts wirkten nach generischem Template. | Umstellung auf warmes Graphit (`#141312` / `#1C1B19` / `#242320` / `#2C2B27`), warmes Kreide-Weiß (`#EDEAE4`), warmes semantisches Grün (`#3FA36C`) und sparsames Signalorange (`#E85D2A`) an exakt 4 Hardware-Indikatoren (`kilo.`-Punkt, `2px`-Fokuslinie aktive Übung, `2px`-Progress-/Timer-Linie, `2px`-Tab-Indikator). Lokale Offline-Bündelung von `@fontsource/plus-jakarta-sans` (UI) & `@fontsource/jetbrains-mono` (alle Zahlen) + `rounded-lg`/`rounded-md`. | Alle Views & Komponenten, `main.tsx`, `index.css`, `index.html`, `appConfig.ts`, `icon.svg` |
| **2. Beruhigtes Active Workout** | Box-in-Box-Raster mit 4 gerahmten Kästchen pro Zeile, alle Übungen trugen gleichzeitig eine linke Kante, fertige Übungen blieben aufgeklappt, großer `00:00`-Leerlauf-Timer. | Rahmenlose Mono-Satznummern, weiche `#242320`-Inputs ohne harten Ruhe-Rahmen, kompakte Zielzeile (`10–12 Wdh. · RIR 1 · 75s`), `Zusatzsatz` erhalten. Einzel-Fokus (`#E85D2A` nur auf der einen aktiven Übung), **Auto-Collapse** abgeschlossener Übungen auf 1 klickbare Zeile (`✓ Name` · `3 × 80 kg`), schmale Leerlauf-Timer-Leiste (`Pause` + `1:00` / `2:30`). | `ExerciseCard.tsx`, `ActiveWorkoutView.tsx`, `RestTimerBar.tsx` |
| **3. Fortschritt & Pläne entschlackt** | Gestapelte Großbuchstaben-Untertitel, repetitives `Noch X bis 10` auf jeder Zeile, offene Nebengruppen und überdominanter `+ Übung hinzufügen`-Button. | Ruhige Sektions-Titel (`Wochenvolumen`, `Kraftverlauf` mit inline `1RM`, `Verlauf`) mit `space-y-8`, `Noch X bis 10` entfernt, weitere Muskeln eingeklappt hinter `Weitere Muskeln anzeigen ▾`. In `Pläne`: ruhiger sekundärer `+ Übung hinzufügen`-Button (`#242320`) und kurzes `Wochenvolumen · X/Y im Ziel`. | `ProgressView.tsx`, `VolumeCorridorList.tsx`, `PlansView.tsx` |
| **4. Einheitliches Standard-Deutsch** | Denglisch & künstliche Labels (`Reps`, `Warm-up`, `0 Limit`, `POSITIVES SIGNAL`, `KONSISTENZ`, `Opt-out`, `1-Tap-Swap`, `Auszeiten`). | Durchgängig knappes Standard-Deutsch (`Wdh.`, `Aufwärmen` / `Aufwärmsatz`, `0 \| 1 \| 2 \| 3+`, ohne `POSITIVES SIGNAL`-Kopfzeile, `Aktivität`, `Feste Termine zählen automatisch mit.`, `Standard-Intensität`, `Pausen & Urlaub`, `Daten & Backup`, `Tauschen`). | Alle Views, `progression.ts`, `plateau.ts`, `workoutDraft.ts` |

---

## 2. Praxis-Evaluations-Checkliste (v1.5)

### A. Optik, Typografie & Hardware-Indikatoren
- [ ] **Farbpalette:** Warmes Graphit (`#141312` / `#1C1B19` / `#242320`), Kreide-Weiß (`#EDEAE4`), Grün (`#3FA36C`) nur bei `✓` & `10–16`, Signalorange (`#E85D2A`) strikt nur an den 4 Indikator-Stellen (`kilo.`-Punkt, aktive Übungskante, Timer-/Workout-Progress-Linie, aktiver Bottom-Tab).
- [ ] **Offline-Typografie:** `Plus Jakarta Sans` für UI-Texte und `JetBrains Mono` (`tabular-nums`) für alle Zahlen laden auch im Flugmodus ohne Netzwerkzugriff.
- [ ] **Schlanker Leerlauf-Timer:** Im Leerlauf kompakte Zeile (`Pause` + `1:00` / `2:30`); im laufenden Countdown großer Mono-Timer mit `2px`-Signalorange-Linie.

### B. Beruhigtes Active Workout & RIR
- [ ] **Ohne Box-in-Box:** Rahmenlose Satznummern (antippbar für `Als Aufwärmsatz` / `Als Arbeitssatz` / `Satz löschen`), weiche rahmenlose Eingabefelder bis zum Fokus, `Zusatzsatz`-Label bei `+ Satz`.
- [ ] **Einzel-Fokus & Auto-Collapse:** Nur eine Übung hat die `2px`-Signalorange-Kante links; nach Abhaken des letzten Arbeitssatzes klappt die Übung auf eine Zeile (`✓ Name` · `3 × 80 kg`) zusammen und lässt sich per Tap wieder öffnen.
- [ ] **Passive RIR-Logik:** RIR-Pills `0 | 1 | 2 | 3+` (mit `(i)`-Info) ändern offene Sätze niemals automatisch; bei `0` & `Ziel-RIR >= 2` erscheint nur der optionale Chip (`Übernehmen` / `×`).
- [ ] **Gerätelimit (`maxWeightKg`):** Bei `Adduktoren` (105 kg) nach Erreichen von `repMax` schlägt die nächste Einheit weiterhin `105 kg` mit `+1 Wdh.` vor.

### C. Pläne, Fortschritt & Alltagssprache
- [ ] **Einheitliches Deutsch:** Nirgends `Reps`, `Warm-up`, `0 Limit`, `POSITIVES SIGNAL`, `Opt-out` oder `High-SFR` in der Oberfläche.
- [ ] **Fortschritt luftig:** Drei ruhige Sektionen (`Wochenvolumen`, `Kraftverlauf`, `Verlauf`), kein `Noch X bis 10`, weitere Muskeln standardmäßig eingeklappt (`Weitere Muskeln anzeigen ▾`).
- [ ] **Pläne & Einstellungen:** `Wochenvolumen · X/Y im Ziel`, ruhiger sekundärer `+ Übung hinzufügen`-Button, Multi-Plan-Umschalter, Einstellungen mit `Pausen & Urlaub`, `Daten & Backup` und `Feste Termine zählen automatisch mit.`
