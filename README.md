# kilo

**kilo** ist eine 100 % lokale **Offline-First Progressive Web App (PWA)** für ambitioniertes Krafttraining. Sie läuft ohne Account, ohne Cloud und ohne Backend direkt im Browser (gehostet über GitHub Pages) und wird auf dem Smartphone über „Zum Startbildschirm hinzufügen“ im Vollbild genutzt.

Alle Daten liegen lokal in der **IndexedDB** des Geräts (Single Source of Truth) und lassen sich jederzeit per 1-Tap als JSON oder CSV exportieren und wiederherstellen.

---

## Dokumentation im Detail (`docs/`)

Für eine vollständige fachliche, psychologische und gestalterische Evaluation findest du alle Details in folgenden Dokumenten:

1. **[docs/PSYCHOLOGY_AND_UX_DESIGN.md](docs/PSYCHOLOGY_AND_UX_DESIGN.md)** — Verhaltenspsychologische Wirkmechanismen (mit exakter Zuordnung zu Screens & Code), C.R.A.P.-Designsystem, strikte Monochrom-Ästhetik (Anthrazit + Off-White, WCAG 2.2 AA), Daumen-Ergonomie und bewusste Streichliste.
2. **[docs/ARCHITECTURE_AND_ENGINES.md](docs/ARCHITECTURE_AND_ENGINES.md)** — Datenmodell (Dexie.js / IndexedDB), alle 7 sportwissenschaftlichen Engine-Module mit Formeln, Sonderfällen (Rep-Pivot >12 %, Gerätelimit `maxWeightKg`, Bodyweight, passive RIR-Vorschläge, Haupt-/Nebengruppen) sowie Offline- & Web-API-Architektur.
3. **[docs/CHANGELOG_AND_EVALUATION.md](docs/CHANGELOG_AND_EVALUATION.md)** — Vollständige Übersicht aller Iterationen (`v1.0` bis `v1.4`) sowie eine praxisnahe Test- & Evaluations-Checkliste fürs Gym.

---

## Funktionsübersicht (Stand v1.4)

### 1. Tab „Heute“
- **„Heute erledigt“-Status & sichtbare Wochen-Rotation:** Wurde heute bereits trainiert, erscheint oben eine ruhige Bestätigung (`✓ Heute erledigt · Unterkörper 2 · 23 Sätze` mit Uhrzeit), während die nächste Einheit der Rotation darunter mit einem ruhigeren sekundären Button startbar bleibt. Die horizontale Tages-Leiste markiert alle in den letzten 7 Tagen absolvierten Tage mit einem dezenten grünen Häkchen (`✓`).
- **1-Tap-Trainingsstart direkt Above-the-Fold:** Zeigt automatisch die nächste geplante Einheit der Rotation; über den flachen Tages-Umschalter lässt sich jederzeit frei ein anderer Tag wählen.
- **1-Tap-Deload:** Halbiert die Arbeitssätze (mind. 1–2 Sätze), senkt die Arbeitslast um ca. 10 % (gerundet auf reale Gerätestufen) und hebt das Ziel-RIR um +2 an. Übungen und Frequenz bleiben stabil.
- **Automatisches BJJ-Tracking (Opt-out, standardmäßig AUS):** Wenn aktiviert und feste Termine hinterlegt sind, zählen vergangene feste Termine automatisch mit der eingestellten Standard-Intensität (Default: `Sparring`) für Wochenzähler und Erholungslogik mit. Nur am BJJ-Tag (ab Terminbeginn) oder am Folgetag erscheint eine kompakte Ausnahme-Leiste (`Leicht | Ausgefallen`); an anderen Tagen bleibt „Heute“ frei (nur dezentes `+ BJJ` neben der Konsistenz für außerplanmäßige Einheiten).
- **Maximal 1 ruhiger Erholungshinweis (wegklickbar, nach Priorität):** Beintag < 24 h vor BJJ > hartes Sparring < 24 h > ≥ 3 intensive Tage in Folge — schlicht monochrom mit dezentem Amber-Icon.
- **Rollierende Konsistenz (Anti-Streak):** Zeigt Einheiten der letzten 7 Tage und die rollierende 28-Tage-Quote ohne strafende Tages-Streaks. Eingetragene Auszeiten (`Pause`, `Deload`, `Krank`, `Urlaub`) werden neutral aus dem Nenner ausgeklammert.

### 2. Aktives Training (Fokus-Modus)
- **Strikte Trennung von Ausführung & Analyse:** Im aktiven Workout erscheinen keine Wochenvolumina, Gesamt-Tonnagen, Scores oder Defizite.
- **Small-Area-Fortschrittsbalken:** Zeigt bis `< 50 %` das Erreichte (`4 von 16 Sätzen geschafft`) und schaltet ab `≥ 50 %` auf die kürzere Restdistanz um (`Noch 5 Sätze bis zum Abschluss`).
- **Einheitliche Satzmatrix (`Satz | Vorher | kg | Reps | ✓`):** Zeilenhöhe ≥ 56 px, 48×48 px Touch-Targets, `tabular-nums`, klare Trennung von Warm-up (`W`-Badge) und Arbeitssätzen, kompakter `sticky`-Übungsheader beim Scrollen.
- **Satz-Typ wechseln & Sätze löschen (ohne Swipen):** Ein Tap auf das Satznummern-Badge links (`W1`, `1`, `2`, …) öffnet direkt darunter eine flache Aktionsleiste (`Als Warm-up` / `Als Arbeitssatz` und `Satz löschen` mit 4-Sekunden-Undo-Banner).
- **Optimistic UI ohne Toast-Rauschen:** Abhaken (`✓`) reagiert verzögerungsfrei (< 100 ms) und ist per 1 Tap direkt wieder aufhebbar — das Undo-Banner erscheint nur bei echten Löschaktionen.
- **Minimaler Footer (`RIR`, `Notiz`, `+ Satz`):**
  - **`RIR`** klappt eine kompakte einzeilige Pill-Reihe (`0 Limit | 1 | 2 | 3+`) für den zuletzt abgehakten bzw. aktuellen Arbeitssatz auf.
  - **`Notiz`** klappt kompakt die dauerhafte Geräte-/Technik-Notiz und optional eine einmalige Tages-Notiz auf.
  - **`+ Satz`** hängt spontan einen weiteren Arbeitssatz an.
- **RIR fürs nächste Training + rein passiver Live-Vorschlag:** Kein automatisches Überschreiben offener Satzgewichte mehr. Nur bei starker Überforderung (`0 Limit` bei `Ziel-RIR >= 2`) erscheint ein wegklickbarer Chip (*„Satz war am Limit — nächsten Satz auf X kg reduzieren?“* mit `Übernehmen` / `×`).
- **Schlanke Übungs-Aktionsleiste (`...`):** Klappt direkt unter dem Übungskopf eine einzeilige Leiste auf (`Tauschen` · `Vorziehen` · `+ Warm-up`). Im Tausch-Menü werden klare Alltagslabels wie `Griffschonend`, `zuletzt 100 kg × 10` oder `Weniger Ermüdung` angezeigt.
- **Spontane Übungen (`+ Übung hinzufügen`):** Ganz unten oberhalb von `Einheit abschließen` lassen sich zusätzliche Übungen für die laufende Einheit hinzufügen, ohne den Stammplan zu verändern.
- **Sticky Pausen-Timer in der Daumen-Zone:** Ersetzt im Training die Bottom-Navigation. Große `tabular-nums`-Ziffern, sauber gekürzte Übungsnamen (`truncate`), `-15s` / `+15s` / `Weiter`, Amber-Wechsel `< 10 s`, Ambient-Border-Pulse am Displayrand bei `00:00`, Web-Audio-Doppel-Sinuston, Vibration und optionale Hintergrund-Benachrichtigung.
- **Persistenz gegen Reloads:** Laufende Workouts werden automatisch zwischengespeichert, sodass ein App-Wechsel oder Reload im Keller-Gym keinen Satz verliert.

### 3. Abschluss-Screen („Silver Lining“)
- Hebt immer 1–3 ehrliche, datenbasierte positive Signale hervor (neuer 1RM-Bestwert, Gewichts- oder Rep-Steigerung gegenüber dem letzten Mal, Hauptmuskelgruppe im 10–16-Zielkorridor oder sauber durchgeführte Einheit).
- Erkennt nach **3 aufeinanderfolgenden Swaps** derselben Übung gegen denselben Ersatz den Musterwechsel und fragt dezent, ob die Ersatzübung dauerhaft in den Plan übernommen werden soll.

### 4. Tab „Pläne“
- **Mehrere Pläne speichern, wechseln & verwalten:** Über den kompakten Plan-Umschalter (`OK / UK 4-Tage-Split ▾`) lassen sich gespeicherte Pläne per 1 Tap aktivieren, duplizieren, umbenennen oder archivieren (mit Undo und Schutz für den letzten Plan). Neue Pläne aus dem Plan-Assistenten werden immer zusätzlich gespeichert, ohne bestehende Pläne zu überschreiben.
- **Eingeklappter Plan-Check mit 1-Zeilen-Zusammenfassung:** Zeigt kompakt `Plan-Check · X/Y Hauptmuskeln im Ziel`, sodass Trainingstage und Übungen sofort sichtbar sind. Aufgeklappt trennt der Plan-Check sauber zwischen **Hauptmuskelgruppen** (`0 | 10 | 16 | 20+`-Zielkorridor) und **Nebengruppen** (rein informativ ohne Defizit-Label).
- **Kompakter Akkordeon-Plan-Editor:** Jede Übung erscheint als ruhige 2-Zeilen-Zusammenfassung (`1. Brustpresse Maschine` / `3 × 8–12 · RIR 2 · 150s`) und klappt Bearbeitungsfelder erst bei Tap auf (max. eine Übung gleichzeitig offen). Prominentes `+ Übung hinzufügen` pro Tag (Such-Sheet + `+ Eigene Übung erstellen`), Satzzahl-Stepper (`−`/`+`), Verschieben (`Hoch`/`Runter`), Sortier-Vorschau und Entfernen mit Undo.
- **Flache Übungsbibliothek (~50+ Übungen):** Dichte Listen-Zeilen mit `1px`-Trennlinien, gesperrte Übungen (Blacklist) dezent ganz unten bzw. per Filter; Schnellformular für eigene Übungen inkl. **Gerätelimit `maxWeightKg`** (z. B. `Adduktoren` mit `105 kg`).
- **Gym-Profile:** Geräteverfügbarkeit, reale Gewichtsstufen, Min-Schritte und Gerätelimits (`maxWeightKg`) je Studio.

### 5. Tab „Fortschritt“
- **7-Tage-Wochenvolumen:** Gleiche zweigeteilte Darstellung (Hauptmuskelgruppen mit `10–16`-Korridor vs. informative Nebengruppen ohne Junk-Volume-Druck).
- **Kraftverlauf (1RM-Schätzung):** Sauber nach `exerciseId` getrennt (Swaps verfälschen niemals die Stammübung), inkl. Verlaufskurve und letzten Einheiten.
- **Plateau- & Ermüdungserkennung:** Unterscheidet Reiz-Plateau (stabile RIR über 3–4 Einheiten) von Ermüdungs-Regression (sinkende RIR bei fallender Leistung → Deload-Vorschlag).
- **Trainingshistorie:** Aufklappbare Chronologie aller Gym- und externen Einheiten (Löschen mit Undo).

### 6. Tab „Einstellungen“
- **Nach Häufigkeit strukturiert:** Wochenziel (Gym) und Externe Belastung (inkl. kompakter Termin-Chips `Do 17–19 ×`) direkt sichtbar; `Timer & Gerät`, `Auszeiten` und `Daten · Import & Backup` als aufklappbare Akkordeon-Zeilen mit Live-Kurzstatus.
- **Keine toten Schalter:** Nicht unterstützte Browser-Features (Vibration, Wake Lock, Benachrichtigungen) werden automatisch ausgeblendet.
- **Datenhoheit:** FitNotes-CSV-Importer (`lbs → kg`, Mapping-UI, bestätigbare `<75 %`-Warm-up-Heuristik), 1-Tap-JSON-Backup & -Restore sowie CSV-Export.

---

## Tech-Stack & Projektstruktur

- **Frontend:** React 19, TypeScript (`strict: true`), Vite 6, Tailwind CSS v4, `lucide-react`
- **Datenbank:** IndexedDB via Dexie.js (`dexie`, `dexie-react-hooks`)
- **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, Manifest, Offline-Precaching)
- **Tests:** Vitest (`src/engine/__tests__/engines.test.ts`)

```text
src/
├── config/appConfig.ts        # Zentraler App-Name, Farben (#111113), Locale
├── types/domain.ts            # Alle Typen & Konstanten (Haupt-/Nebengruppen, maxWeightKg)
├── db/
│   ├── database.ts            # Dexie-Schema v1 (7 Tabellen)
│   └── seed.ts                # ~50+ Übungen (inkl. Adduktoren maxWeightKg: 105), 4-Tage-OK/UK-Plan
├── engine/                    # Reine, testbare Logik-Module ohne UI-Abhängigkeiten
│   ├── progression.ts         # DP, DDP, RIR-Auto, passiver RIR-Vorschlag, maxWeightKg, >12%-Rep-Pivot, Bodyweight, Deload
│   ├── volume.ts              # Fraktionales Volumen (Haupt- vs. Nebengruppen), Plan-Check, 28-Tage-Konsistenz
│   ├── swap.ts                # 1-Tap-Swap, Vorziehen, 3-Swap-Erkennung, Reihenfolge-Optimierer
│   ├── plateau.ts             # RIR-e1RM, Plateau vs. Ermüdung, Silver-Lining-Generator
│   ├── recovery.ts            # Ruhetag- & Sparring-Erholungshinweise
│   ├── planBuilder.ts         # Geführter Plan-Assistent
│   └── fitnotesImport.ts      # FitNotes-CSV-Parser, JSON-Backup/Restore, CSV-Export
├── services/                  # Browser-Hardware-APIs mit graceful Fallback
│   ├── audio.ts               # Web Audio API Doppel-Sinuston
│   ├── haptics.ts             # Vibration API
│   ├── wakeLock.ts            # Screen Wake Lock API
│   └── notifications.ts       # Web Notifications API
├── hooks/                     # Reactive Dexie-Queries & Timestamp-Timer
├── components/                # Layout, VolumeCorridorList, ExercisePickerSheet, UndoBanner, InfoPopover, Sparkline
└── features/                  # today/, workout/, plans/, progress/, settings/
```

---

## Lokale Entwicklung & Deployment

### Lokal starten & testen
```bash
npm install
npm run dev      # Lokaler Dev-Server
npm run build    # TypeScript-Check (tsc -b) + Produktions-Build + Service Worker
npm test         # Engine-Unit-Tests (Vitest)
```

### GitHub Pages & Installation auf dem Smartphone
1. Repository auf GitHub unter **Settings → Pages → Source** auf **„GitHub Actions“** stellen.
2. Push auf `main` löst `.github/workflows/deploy.yml` aus und veröffentlicht nach `https://<username>.github.io/<repo>/`.
3. URL am Smartphone öffnen:
   - **iOS (Safari):** Teilen → **Zum Home-Bildschirm**
   - **Android (Chrome):** Menü `⋮` → **App installieren** / **Zum Startbildschirm hinzufügen**
