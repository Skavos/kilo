# Änderungsprotokoll & Evaluations-Checkliste

Dieses Dokument protokolliert sowohl den initialen Aufbau als auch die gezielte UX-/C.R.A.P.-Überarbeitung auf Basis deiner ersten Live-Evaluation und bietet eine strukturierte Prüf-Checkliste für echte Gym-Sessions.

---

## 1. Änderungsprotokoll (Changelog)

### Version 1.0 — Erstaufbau (Core-PWA, Datenbasis & Engines)
- **Setup & Deployment:** React 19, TypeScript (`strict: true`), Tailwind CSS v4, Vite 6 (`base: './'`), `vite-plugin-pwa` (Workbox Pre-Caching + SVG/PNG-Icons), GitHub-Actions-Workflow (`.github/workflows/deploy.yml`).
- **IndexedDB & Seed:** Vollständiges Dexie-Schema (7 Tabellen, UUIDs, ISO-UTC, Soft-Deletes), ~50+ getaggte deutsche Übungen, der vollständige 4-Tage-OK/UK-Seed-Plan (inkl. Steckgewichten, Warm-ups, Bodyweight-Übungen und ausgeschlossener Langhantel-Kniebeuge) sowie Standard-Gym-Profil.
- **8 Engine-Module + 14 Unit-Tests:** Progression (Standard DP, Dynamic DP, RIR-Auto, Live-RIR, >12-%-Rep-Pivot, Bodyweight, Gelenk-Flag, Deload), Volumen & 28-Tage-Konsistenz, 1-Tap-Swap/Vorziehen/Reihenfolge-Optimierer, Plateau vs. Ermüdung & Silver Lining, Recovery-Nudges, Plan-Assistent, FitNotes-CSV-Importer/Backup und Scheibenrechner.
- **UI & Hardware-APIs:** Alle 4 Tabs, Active Workout, Sticky Rest Timer mit Web-Audio-Ping, Vibration, Wake Lock, Ambient-Border-Pulse und 4-Sekunden-Undo-Banner.

---

### Version 1.1 — UX-, C.R.A.P.- & Verständlichkeits-Überarbeitung (nach erstem Review)

Basierend auf konkretem Feedback und Screenshots der ersten Version wurden folgende Probleme gezielt behoben:

| Problem in v1.0 | Ursache | Lösung in v1.1 | Betroffene Dateien |
| :--- | :--- | :--- | :--- |
| **„KI-generierter“ Look durch Card-in-Card-Stapelung** | Verschachtelte runde Rahmenboxen (`Konsistenz` mit zwei Boxen darin; Hero-Card mit Boxen darin; Einstellungen als einzelne Box-Stapel). | Umstellung auf flache, vollbreite Sektionen auf `#0F172A` mit klaren `1px`-Haarlinien (`border-b border-[#334155]/70`). `#1E293B` nur noch für echte interaktive Oberflächen. | `TodayView.tsx`, `PlansView.tsx`, `ProgressView.tsx`, `SettingsView.tsx` |
| **Zentrierte Buttons verletzten C.R.A.P.-Alignment** | `Einheit starten`, `Einheit abschließen` und `Zurück zu Heute` waren horizontal zentriert. | Strenge linke Kante durchgängig auf allen Screens; primäre Buttons linksbündig mit rechtsbündigem Pfeil/Icon (`justify-between px-4`). | `TodayView.tsx`, `ActiveWorkoutView.tsx`, `WorkoutSummaryView.tsx` |
| **„Einheit starten“ lag auf Mobilgeräten unter dem Fold** | Die lange 6-Zeilen-Übungsvorschau im oberen Kasten drückte den Start-Button aus dem ersten Sichtfeld. | Flacher Tages-Umschalter, Titel und **Training starten** sitzen direkt oben im sofort erreichbaren Sicht- und Daumenbereich; Übungsliste klappt bei Bedarf sauber auf. | `TodayView.tsx` |
| **Zielkorridor (10–16) optisch nicht sofort verständlich** | Schwache Trennlinien ohne Zahlenachse und unklare Labels (`Aufbau` statt Klartext). | Neue gemeinsame Komponente `VolumeCorridorList` mit expliziter Skala **`0 \| 10 \| 16 \| 20+`**, klar markiertem grünem Korridor und eindeutigem Text-Status (`Im Ziel`, `Noch X bis 10`, `Über 16`). | `VolumeCorridorList.tsx`, `PlansView.tsx`, `ProgressView.tsx` |
| **Zu viel Meta-Text & Fachjargon** | Spezifikationstexte im UI (*„Analyse strikt getrennt…“*, *„100 % lokal (IndexedDB)…“*, *„keine starren Tages-Streaks“*) und Fachbegriffe (*Fraktionales Volumen*, *High-SFR*, *RIR-adjustiertes e1RM*). | Alle Meta-Sätze entfernt. Alltagsnahe Begriffe eingeführt (`Wochenvolumen`, `Kraftverlauf (1RM-Schätzung)`, `Griffschonend` / `Gelenkschonend`, `Satzweise steigern`). Hintergründe nur noch auf Wunsch im `(i)`-Popover. | `ProgressView.tsx`, `PlansView.tsx`, `SettingsView.tsx`, `domain.ts`, `swap.ts` |
| **Live-RIR-Anpassung im Workout kaum spürbar & RIR-Skala nicht selbsterklärend** | RIR-Buttons zeigten nur Ziffern (`0 \| 1 \| 2 \| 3+`) und die Live-Gewichtsanpassung des Folgesatzes erschien still ohne Hinweis in der Karte. | RIR-Chips zeigen kompakt Bedeutung (`0 Limit`, `1 +1 Wdh`, `2 +2 Wdh`, `3+ Locker`) inkl. `(i)`-Kurzinfo; bei Live-Anpassung erscheint sofort ein klarer Hinweis direkt in der Übung (z. B. *„Live-Anpassung (0 statt 2 RIR, −6 %): Folgesatz auf 135 kg gesetzt.“*). | `ExerciseCard.tsx`, `App.tsx`, `domain.ts` |

---

## 2. Praxis-Evaluations-Checkliste (zum Selbsttest)

Mit dieser Checkliste kannst du die App strukturiert im Alltag testen und bewerten:

### A. Installation & Offline-Tauglichkeit
- [ ] Über GitHub Pages im mobilen Browser geöffnet und per „Zum Home-Bildschirm / App installieren“ hinzugefügt.
- [ ] Flugmodus aktiviert → App startet im Vollbild ohne Fehlermeldung, Plan & Verlauf laden sofort.
- [ ] Während einer laufenden Einheit App geschlossen / Seite neu geladen → angefangene Einheit ist noch exakt da.

### B. Training im Gym (Ergonomie, Flow & Timer)
- [ ] **Heute → 1 Tap:** `Training starten` ist ohne Scrollen sofort erreichbar.
- [ ] **Satz-Logging:** 1 Tap auf `✓` hakt ohne Verzögerung ab, startet automatisch den Pausen-Timer und blendet das 4-Sekunden-Undo-Banner ein.
- [ ] **Etkin-Check:** Während der gesamten Einheit ist keinerlei Wochenvolumen, Gesamt-Tonnage oder Score zu sehen.
- [ ] **Small-Area-Bar:** Unter 50 % steht `X von Y Sätzen geschafft`, ab 50 % schaltet der Text auf `Noch Z Sätze bis zum Abschluss`.
- [ ] **Live-RIR-Anpassung:** Bei einer Übung `RIR · Scheiben · Gelenk · Notiz` öffnen, auf Satz 1 `0 Limit` (bei Ziel-RIR 2) antippen → Satz 2 reduziert sein Gewicht sofort live und zeigt den blauen Hinweis oben in der Übung.
- [ ] **Pausen-Timer:** Ziffern sind aus Armlänge/Bankabstand klar lesbar; `-15s`, `+15s` und `Weiter` treffen sich sicher mit dem Daumen; unter 10 s wechselt die Farbe auf Amber; bei `00:00` pulsiert der Displayrand und der Doppel-Sinuston erklingt.
- [ ] **Maschine besetzt:** Menü (`...`) an einer Übung → `1-Tap-Swap` zeigt nur nicht-ausgeschlossene Übungen desselben Musters & Typs (Langhantel-Kniebeuge taucht bei Leg Press *niemals* auf).

### C. Progression, Volumen & Auswertung
- [ ] **Nächste Einheit:** Nach Abschluss einer Einheit mit vollen Reps im Ziel-RIR schlägt dieselbe Übung beim nächsten Start automatisch die nächste reale Gerätestufe vor (bei > 12 % Sprung stattdessen +1 Rep).
- [ ] **Gelenk-Flag:** Flag bei einem Satz setzen → in der nächsten Einheit ist die Laststeigerung eingefroren und ein amberfarbener Hinweis erscheint.
- [ ] **Zielkorridor (Fortschritt & Plan-Check):** Skala `0 | 10 | 16 | 20+` macht auf einen Blick klar, welche Muskeln unter 10, im grünen Zielbereich (10–16) oder über 16 liegen.
- [ ] **Anti-Streak & Pause:** In Einstellungen eine Auszeit (`Urlaub` / `Krank`) eintragen → auf „Heute“ erscheint der neutrale Pause-Status und die 28-Tage-Quote sinkt dadurch nicht.
- [ ] **Datenhoheit:** JSON-Backup exportieren, FitNotes-CSV testen, CSV-Export öffnen.
