# Änderungsprotokoll & Evaluations-Checkliste (v1.4)

Dieses Dokument protokolliert alle Ausbaustufen (`v1.0` bis `v1.4`) auf Basis realer Praxistests und bietet eine strukturierte Prüf-Checkliste fürs Gym.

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

## 2. Praxis-Evaluations-Checkliste (v1.4)

### A. Optik & Ergonomie
- [ ] **Farbpalette:** Neutrales Anthrazit (`#111113` / `#1A1A1E`) + Salbeigrün (`#84A98C`) + Botanik-Grün (`#52B788`) — nirgends mehr Slate-Blau oder Sky-Blue.
- [ ] **Sticky Übungsheader:** Beim Scrollen innerhalb einer Übung bleibt der Übungsname klar sichtbar unter dem Fortschrittsbalken.
- [ ] **Sticky Timer:** Auch bei langen Übungsnamen (z. B. *Schrägbank-Brustpresse Maschine*) bleiben Ziffern und `-15s` / `+15s` / `Weiter` unverzerrt und gut greifbar.
- [ ] **Einstellungen:** Ganz nach unten scrollen — letzte Eingabefelder & Buttons haben reichlich Luft zur Bottom-Navigation.

### B. RIR, Gerätelimit & Subtractive Design
- [ ] **Keine Ballast-Elemente:** Kein Gelenk-Tracking und kein Hantelscheiben-Rechner mehr in der App.
- [ ] **Kompakter Footer:** Nur `RIR` (einzeilige Pill-Reihe `Satz X | 0 Limit | 1 | 2 | 3+`), `Notiz` (mit Punkt-Indikator bei vorhandener Notiz) und `+ Satz`.
- [ ] **Passive RIR-Logik:** Bei einer Übung mit Ziel-RIR `2` auf Satz 1 `0 Limit` tippen → Satz 2 bleibt unverändert, stattdessen erscheint der optionale Chip (*„Satz war am Limit — nächsten Satz auf … kg reduzieren?“*). Zurück auf `2` tippen → Chip verschwindet spurlos, Satz 2 bleibt unverändert.
- [ ] **Gerätelimit (`maxWeightKg`):** Bei `Adduktoren` (105 kg) nach Erreichen von `repMax` schlägt die nächste Einheit weiterhin `105 kg` mit `+1 Wdh.` vor und zeigt im `(i)` *„Gerätelimit (105 kg) erreicht — +1 Wdh. vorgeschlagen.“*

### C. Pläne, Volumen & Spontanes Hinzufügen
- [ ] **Plan-Check eingeklappt:** Tab „Pläne“ zeigt oben nur `Plan-Check · X/Y Hauptmuskeln im Ziel`; Trainingstage sind sofort sichtbar.
- [ ] **Haupt- vs. Nebengruppen:** Im Plan-Check und in „Fortschritt“ erscheinen `Unterarme`, `Waden`, `Core`, `Adduktoren`, `Unterer Rücken` getrennt ohne `Noch X bis 10`-Label.
- [ ] **Übung hinzufügen:** Im Plan-Tag über `+ Übung hinzufügen` suchen oder direkt `+ Eigene Übung erstellen` testen; Sätze per `−`/`+`, Reihenfolge per `↑`/`↓` und Entfernen per Undo testen.
- [ ] **Im aktiven Workout:** `+ Satz` (inkl. Entfernen per `×` oder Undo) und ganz unten `+ Übung hinzufügen` testen und prüfen, dass der Stammplan unverändert bleibt.
