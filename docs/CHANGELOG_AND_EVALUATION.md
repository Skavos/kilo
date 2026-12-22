# Änderungsprotokoll & Evaluations-Checkliste (v2.2)

Dieses Dokument protokolliert alle Ausbaustufen (`v1.0` bis `v2.2`) auf Basis realer Praxistests und bietet eine strukturierte Prüf-Checkliste fürs Gym.

---

## 1. Änderungsprotokoll (Changelog)

### Version 3.0.1: Woche folgt dem Training, Fortschritt ruhiger
- Behoben: Nach einem alten Tausch zeigte die Woche einen falschen Namen unter der erledigten Scheibe und meldete ein Training als offen.
- Behoben: Schon das Starten eines Trainings verschob die Woche, auch wenn man es verworfen hat.
- Ein neu gewählter Wochentag im Plan gilt sofort, auch für die laufende Woche.
- Fortschritt: weniger Text, ein Knopf weniger, keine Doppelungen.

---

### Version 3.0: Design „Hantelscheibe“, weniger Funktionen
- Neues Aussehen, neue Schrift, neue Wörter, Kraftlinien, Wochen im Rückblick. Entferntes und Gründe: [DESIGN.md](DESIGN.md).
- Behoben: Übungen nur mit Eigengewicht hatten gar keinen Verlauf. Sie zählen jetzt nach Wiederholungen.
- Behoben: Eine Entlastung sah im Kraftverlauf wie ein Rückschritt aus. Sie zählt dort nicht mehr mit.
- Behoben: Jeder Bildschirm beginnt oben, Aufgeklapptes verschwindet nicht mehr hinter der unteren Leiste.

---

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

### Version 2.0 — Klassische native Fitness-App (SEEV-Modell & C.R.A.P.)

| Bereich | Problem in v1.5 | Lösung in v2.0 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. Eine native Systemschrift** | Gemischte Schriften (Monospace-Code-Font mitten in deutschen Zeilen) und zu kleine Mikrotexte wirkten technisch. | `@fontsource/jetbrains-mono` und `@fontsource/plus-jakarta-sans` vollständig entfernt. Einheitliche native Systemschrift (`-apple-system, SF Pro Text, Segoe UI, Roboto`) mit `tabular-nums` auf Zahlen und entspannteren Schriftgrößen (`25–26 px` Titel, `19 px` Übungen, `17 px` Inputs, `15–16 px` Text/Buttons, `≥ 13 px` Sekundärtext). | `package.json`, `main.tsx`, `index.css`, alle Views & Komponenten |
| **2. Farbdisziplin & SEEV-Salienz** | Orange + Grün + Weiß konkurrierten; abgehakte Sätze schrien mit leuchtend grünen Quadraten lauter als der nächste offene Satz. | Signalorange (`#E85D2A`) restlos entfernt; neutraler nativer Dark Mode (`#0D0D0F` / `#1A1A1E` / `#242429` / `#26262B` / `#F5F5F7` / `#8E8E93`). SEEV korrigiert: **nächster offener Satz** hebt sich klar ab (`#242429` + helles Weiß), **abgehakte Sätze** treten ruhig zurück (`#34C759` auf `#16261B`, Text `#A1A1AA`). | Alle Views & Komponenten, `appConfig.ts`, `index.html`, `icon.svg` |
| **3. Flaches Active Workout & Eigengewicht** | Äußere Übungs-Kartenboxen, Progressbar oben, `(i)`-Buttons an jeder Übung, `0`-kg-Spalte bei Eigengewicht und Balken auf Timer-Leiste. | Flaches, vollbreites Layout direkt auf `#0D0D0F` mit `1px`-Trennlinien, schlicht `2 / 21 Sätze` im Header, Zielbegründung sauber oben im `...`-Menü (alle `(i)`-Buttons entfernt), `kg`-Spalte bei reinem Eigengewicht ausgeblendet (mit `+ Zusatzgewicht` im `...`-Menü), ruhiger Text-Footer und balkenfreier Timer (`2:59`). | `ActiveWorkoutView.tsx`, `ExerciseCard.tsx`, `RestTimerBar.tsx`, `App.tsx` (`InfoPopover.tsx` entfernt) |
| **4. Heute, Fortschritt, Pläne & Bottom-Nav** | Balken unter `Aktivität`, gemischte Tages-Unterstriche, farbige Bottom-Tab-Linie, überladene Volumen-Skalen und grelles `+ Neuer Plan`. | Aktivitäts-Balken entfernt, einheitliche Tages-Pills auf „Heute“, native Bottom-Nav (weiß aktiv / grau inaktiv ohne Linie), dünne Volumen-Balken ohne Zahlenachse, normal lesbare Kraftverlauf-Zeilen, schlichtes `+ Neuer Plan` als Text-/Icon-Button. | `TodayView.tsx`, `ProgressView.tsx`, `VolumeCorridorList.tsx`, `PlansView.tsx`, `Layout.tsx` |

---

### Version 2.1 — Grüner Charakter-Akzent (`#22C55E`), 3 Bottom-Tabs, `Mo–So`-Wochenplan & kein horizontales Abschneiden

| Bereich | Problem in v2.0 | Lösung in v2.1 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. Ein grüner Akzent (`#22C55E`)** | Reines Grau/Weiß wirkte blutleer und nutzte zwei verschiedene Grüntöne (`#34C759`/`#2EA043`). | Ein einziges klares Grün (`#22C55E`, Hover `#16A34A`, Tint `rgba(34, 197, 94, 0.14)`) für `Training starten`, aktiven Bottom-Tab, aktive Toggles/Segmente/Wochentag, abgehakte Sätze (SEEV-konform gedämpft) und Volumen im Zielkorridor. | Alle Views & Komponenten, `index.css`, `icon.svg` |
| **2. 3 Bottom-Tabs + Zahnrad oben rechts** | Einstellungen belegten permanent den 4. Bottom-Tab; BJJ-Felder waren dauerhaft aufgeklappt. | Bottom-Nav auf 3 Tabs (`Heute \| Pläne \| Fortschritt`) reduziert; Zahnrad-Icon oben rechts auf allen 3 Tabs öffnet Einstellungen mit `← Zurück`-Header; `Externe Belastung (z. B. BJJ)` als kompakte, eingeklappte Akkordeon-Zeile mit Inline-Switch. | `Layout.tsx`, `App.tsx`, `TodayView.tsx`, `PlansView.tsx`, `ProgressView.tsx`, `SettingsView.tsx` |
| **3. Flexibler `Mo–So`-Wochenplan** | Horizontaler Pill-Slider wurde rechts abgeschnitten und zeigte nicht, wann Gym & BJJ diese Woche liegen. | Neues Modul `weekSchedule.ts` + `defaultWeekday`/`shortLabel` an `PlanDay` (Seed: `Mo OK 1`, `Di UK 1`, `Fr UK 2`, `Sa OK 2`; im Plan-Editor frei wählbar inkl. `Flexibel`). Vollbreiter `grid-cols-7`-Wochenstreifen auf „Heute“ mit 1-Tap-Auswahl, 1-Tap-`Verschieben` für die laufende Woche und Ruhetag-/BJJ-Status. | `domain.ts`, `seed.ts`, `weekSchedule.ts`, `planBuilder.ts`, `TodayView.tsx`, `PlansView.tsx`, `App.tsx` |
| **4. Null horizontales Abschneiden** | `Oberkör…` auf „Heute“ und `+ Zusatzgew…` im Workout-`...`-Menü schnitten auf 360 px ab. | Workout-`...`-Menü als sauberes 2×2-Raster (`grid-cols-2`), `grid-cols-7`-Wochenstreifen, 0 `overflow-x-auto`-Leisten in der gesamten App. | `ExerciseCard.tsx`, `TodayView.tsx`, `PlansView.tsx`, `SettingsView.tsx` |

---

### Version 2.2 — SEEV-Präsenz-Feinschliff, Abschluss-Stats-Hero, Drag-&-Drop-Wochenplan & Nudging

| Bereich | Problem in v2.1 | Lösung in v2.2 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. Abschluss-Hero statt „Nochmal trainieren“** | Nach einem abgeschlossenen Training dominierte noch der nächste Start-Block (`Weitere Einheit starten`), obwohl man fast nie zweimal am selben Tag trainiert. | Erledigte Tage zeigen einen motivierenden **Workout-Stats-Hero** (3 Kacheln: `Sätze`, `Übungen`, `+Gesteigert`/`Minuten`), einen ehrlichen datenbasierten Motivationssatz (Bestwert, Steigerung oder Wochenziel) und aufklappbare Übungen. Die nächste Einheit steht nur noch als ruhige 1-Zeilen-Vorschau darunter. | `weekSchedule.ts`, `TodayView.tsx` |
| **2. Alle 7 Tage wählbar, Drag & Drop & BJJ nachtragen** | Im `Mo–So`-Streifen waren nur Gym-Tage klickbar; BJJ ließ sich auf vergangenen Tagen nicht direkt nachtragen; Verschieben ging nur über einen Extra-Tap. | Alle 7 Tage (`Mo–So`) sind frei wählbar inkl. `Heute`-Zurücksprung-Pill. Auf Ruhe-/BJJ-Tagen (vergangen & heute) lässt sich **BJJ für exakt dieses Datum mit 1 Tap nachtragen oder ändern**. Offene Gym-Tage lassen sich direkt per **Drag & Drop** (Touch & Maus, inkl. Undo) im Streifen verschieben/tauschen. | `weekSchedule.ts`, `TodayView.tsx`, `App.tsx` |
| **3. SEEV-Häufigkeits-Kalibrierung & Nudging** | Seltene Optionen (`Deload`, `Stamm-Gym`-Text bei 1 Gym) beanspruchten zu viel visuelle Fläche; häufigste Workout-Targets (`kg`/`Wdh.`/`✓`) konnten noch griffiger sein. | `Stamm-Gym` im Header nur bei >1 Gym; `Deload`/`Verschieben` als ruhige Text-Aktionen (Ausnahme: Deload-Empfehlung); ehrlicher 1-Zeilen-Pre-Workout-Nudge (Wochenziel-Endspurt oder geplante Steigerung) + diskrete Wochen-Segmente in `Aktivität`. Im Workout: `48 px` Inputs (`18 px` Ziffern), `50×48 px` Check-Button mit feinem grünem Fokus auf dem nächsten Satz, Endspurt-Text (`Noch 2 Sätze`) und grüner Abschlussbutton erst bei 100 % Abschluss. Im `Kraftverlauf`: positives `%`-Delta in `#22C55E`. | `TodayView.tsx`, `ActiveWorkoutView.tsx`, `ExerciseCard.tsx`, `ProgressView.tsx` |

---

### Version 2.3 — BJJ-Abfrage repariert, hörbarer Pausen-Ton, RIR optional & nützlich, Fortschritts-Logik geprüft, Zugänglichkeit (C.R.A.P.)

| Bereich | Problem in v2.2 | Lösung in v2.3 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **1. BJJ-Abfrage** | Die Leiste bot nur die *Alternative* (`Technik`/`Ausgefallen`), nie die Standard-Intensität; ein Tap auf den Standard löschte den Eintrag; nach der Antwort fragte sie weiter; Wochenplan und Erholung lasen bei Doppel-Einträgen verschiedene Einträge; an Ruhetagen ließ sich gestern nicht beantworten; „· Sparring“ stand schon vor Terminbeginn da. | Eine Frage „BJJ heute/gestern – wie war's?“ mit drei gleichwertigen Antworten und Bestätigung; nach der Antwort nie wieder; genau ein Eintrag pro Tag (Schreiben in einer Dexie-Transaktion, Duplikate werden bereinigt); überall gilt der neueste Eintrag; Ruhetage zeigen „+ BJJ“ nur als Text-Button. | `externalLoad.ts`, `externalLoadRepo.ts`, `weekSchedule.ts`, `TodayView.tsx`, `App.tsx` |
| **2. Pausen-Ton** | Ein leiser Sinus-Ping (Spitze −13 dBFS) ging bei Musik unter und wurde erst nach dem Aufwachen des Timers abgespielt. | 3-2-1-Ticks + 2 × 3 kräftige Rechteck-Pieptöne über Kompressor (≈ 20 dB lauter, Spitze knapp unter 0 dBFS), im Voraus auf der Audio-Uhr geplant; −15s/+15s planen neu, `Beenden` bricht ab. Vibration länger (`220-90-220-90-420`). | `audio.ts`, `useRestTimer.ts`, `haptics.ts` |
| **3. RIR** | „Nach RIR anpassen“ blieb ohne RIR-Eingabe oder bei getroffenem Ziel komplett stehen; sporadische RIR (fehlend = 2 angenommen) erzeugte falsche „Ermüdung“-Hinweise. | RIR ist überall optional und verfeinert nur: ≥ Ziel + 2 → +2 Wdh., unter Ziel → halten; RIR-Modus = satzweise Steigerung + Lastkorrektur bei eingetragener Abweichung. Plateau-/Ermüdungslogik vergleicht nur echte Einträge. Neu: RIR-Schnellwahl in der Pause (`RIR · Satz N  0 1 2 3+`), Erklärzeile im RIR-Panel. | `progression.ts`, `plateau.ts`, `RestTimerBar.tsx`, `ActiveWorkoutView.tsx`, `ExerciseCard.tsx` |
| **4. Fortschritts-Logik** | Bei groben Gerätestufen (> 12 % Sprung) wuchsen die Wiederholungen endlos; „vs. letzte Einheit“ im Abschluss sortierte nach Bearbeitungszeit statt Trainingsdatum. | Großer Schritt wird genommen, sobald 3 Wdh. über der Obergrenze erreicht sind; Abschluss-Vergleich nach Trainingsdatum, gelöschte Einheiten ignoriert. Reihenfolge (ermüdende Grundübungen → Maschinen-Verbund → Isolation → Rumpf) und Volumen (Nebenmuskel 0,5, 10–16 Sätze/Woche) geprüft und beibehalten. | `progression.ts`, `plateau.ts`, `App.tsx` |
| **5. Modus-Wahl verständlich** | Die Steigerungslogik war ein unbeschrifteter, abgeschnittener Auswahl-Kasten ohne Erklärung. | Eigene Zeile „Steigerung“ mit Empfehlung je Übungstyp (`(empfohlen)`) und einer Erklärzeile direkt darunter. Standard bleibt vordefiniert: Grundübungen satzweise, Isolation „alle Sätze voll → +kg“. | `PlansView.tsx`, `domain.ts` |
| **6. Zugänglichkeit (C.R.A.P.)** | `RIR`/`Notiz` 22/35 px breit, Satz-Chips 40 px, Texte mit 11–12 px, Wochentag-Auswahl im Plan im Flattersatz neben dem Namen (zwei Pfeile nebeneinander nach dem Umbau), Pause-Feld ohne Label, „1 Übungen“. | Alle Ziele ≥ 44 px, nichts unter 13 px, Wochentag-Auswahl rechtsbündig in einer Spalte mit Kalender-Symbol, Pause-Feld beschriftet, `Entlastung` mit Symbol wie `Verschieben`, korrekter Singular. axe-core: 0 Verstöße auf allen Screens. | `ExerciseCard.tsx`, `TodayView.tsx`, `PlansView.tsx`, `Layout.tsx`, `RestTimerBar.tsx`, `VolumeCorridorList.tsx`, `WorkoutSummaryView.tsx` |

**Nachtrag 2.3.1:** RIR gab es doppelt (Footer-Button `RIR` + Pause), und beim Footer war unklar, für welchen Satz sie gilt. Jetzt: ein Weg je Situation, immer am Satz – in der Pause `RIR für Satz N`, nachträglich über die Satznummer (Satz-Menü); der Wert steht in der Satznummer (`RIR 2`). Auto-Scroll nach „Satz fertig“ nur noch so weit wie nötig (misst die echte Höhe der unteren Leiste statt fest 170 px und schob den Satz vorher auf 35 % der Bildschirmhöhe hoch).

---

## 2. Praxis-Evaluations-Checkliste (v2.1)

- [ ] **Ein Grün (`#22C55E`):** Primär-CTA `Training starten`, aktiver Bottom-Tab, aktive Toggles/Segmente, abgehakte Sätze (auf dunklem Tint) und Volumen `10–16` nutzen konsistent `#22C55E`; SEEV-Fokus liegt weiterhin klar auf dem nächsten offenen Satz.
- [ ] **3 Bottom-Tabs + Zahnrad:** Unten nur `Heute | Pläne | Fortschritt`; Zahnrad oben rechts öffnet Einstellungen mit `← Zurück` und eingeklapptem BJJ-Akkordeon.
- [ ] **`Mo–So`-Wochenplan:** Alle 7 Tage passen ohne Scrollen auf 360 px (`OK 1`, `UK 1`, `—`, `BJJ`, `UK 2`, `OK 2`, `BJJ`); Tippen wählt den Tag, `Verschieben` verschiebt/tauscht ihn für diese Woche ohne den Grundplan zu ändern; im Plan-Editor pro Tag einstellbar.
- [ ] **Null horizontales Abschneiden:** Auf 360 px und 390 px schneidet weder der Wochenstreifen noch das 2×2-Workout-Menü (`Tauschen | Vorziehen | + Aufwärmsatz | + Zusatzgewicht`) ab.
