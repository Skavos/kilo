# kilo

**kilo** ist eine 100 % lokale **Offline-First Progressive Web App (PWA)** für ambitioniertes Krafttraining. Sie läuft ohne Account, ohne Cloud und ohne Backend direkt im Browser (gehostet über GitHub Pages) und wird auf dem Smartphone über „Zum Startbildschirm hinzufügen“ im Vollbild genutzt.

Alle Daten liegen lokal in der **IndexedDB** des Geräts (Single Source of Truth) und lassen sich jederzeit per 1-Tap als JSON oder CSV exportieren und wiederherstellen.

---

## Dokumentation im Detail (`docs/`)

Für eine vollständige fachliche, psychologische und gestalterische Evaluation findest du alle Details in folgenden Dokumenten:

1. **[docs/PSYCHOLOGY_AND_UX_DESIGN.md](docs/PSYCHOLOGY_AND_UX_DESIGN.md)** — Verhaltenspsychologische Wirkmechanismen (mit exakter Zuordnung zu Screens & Code), C.R.A.P.-Designsystem, Warm-Graphit- & Signalorange-Ästhetik (Braun / Dieter Rams, WCAG 2.2 AA), lokal gebündelte Typografie (`Plus Jakarta Sans` + `JetBrains Mono`), Daumen-Ergonomie und bewusste Streichliste.
2. **[docs/ARCHITECTURE_AND_ENGINES.md](docs/ARCHITECTURE_AND_ENGINES.md)** — Datenmodell (Dexie.js / IndexedDB), alle sportwissenschaftlichen Engine-Module mit Formeln, Sonderfällen (Wdh.-Pivot >12 %, Gerätelimit `maxWeightKg`, Eigengewicht, passive RIR-Vorschläge, Haupt-/Nebengruppen, automatisches BJJ) sowie Offline- & Web-API-Architektur.
3. **[docs/CHANGELOG_AND_EVALUATION.md](docs/CHANGELOG_AND_EVALUATION.md)** — Vollständige Übersicht aller Iterationen (`v1.0` bis `v1.5`) sowie eine praxisnahe Test- & Evaluations-Checkliste fürs Gym.

---

## Funktionsübersicht (Stand v1.5)

### 1. Tab „Heute“
- **Braun / Dieter-Rams-Instrumenten-Ästhetik:** Warmes Graphit (`#141312` / `#1C1B19` / `#242320`), warmes Kreide-Weiß (`#EDEAE4`), lokal gebündelte Offline-Schriften (`Plus Jakarta Sans` + `JetBrains Mono` für alle Zahlen) und sparsame Signalorange-Hardware-Indikatoren (`#E85D2A`, u. a. der Punkt in `kilo.`).
- **„Heute erledigt“-Status & sichtbare Wochen-Rotation:** Wurde heute bereits trainiert, erscheint oben eine ruhige Bestätigung (`✓ Heute erledigt · Unterkörper 2 · 23 Sätze` mit Uhrzeit), während die nächste Einheit der Rotation darunter mit einem ruhigeren sekundären Button startbar bleibt. Die horizontale Tages-Leiste markiert alle in den letzten 7 Tagen absolvierten Tage mit einem dezenten grünen Häkchen (`✓`).
- **1-Tap-Trainingsstart direkt Above-the-Fold:** Zeigt automatisch die nächste geplante Einheit der Rotation; über den flachen Tages-Umschalter lässt sich jederzeit frei ein anderer Tag wählen.
- **1-Tap-Deload:** Halbiert die Arbeitssätze (mind. 1–2 Sätze), senkt die Arbeitslast um ca. 10 % (gerundet auf reale Gerätestufen) und hebt das Ziel-RIR um +2 an. Übungen und Frequenz bleiben stabil.
- **Automatisches BJJ-Tracking (standardmäßig AUS):** Wenn aktiviert und feste Termine hinterlegt sind, zählen vergangene feste Termine automatisch mit der eingestellten Standard-Intensität (Default: `Sparring`) für Wochenzähler und Erholungslogik mit. Nur am BJJ-Tag (ab Terminbeginn) oder am Folgetag erscheint eine kompakte Ausnahme-Leiste (`Leicht | Ausgefallen`); an anderen Tagen bleibt „Heute“ frei (nur dezentes `+ BJJ` neben der Aktivität für außerplanmäßige Einheiten).
- **Maximal 1 ruhiger Erholungshinweis (wegklickbar, nach Priorität):** Beintag < 24 h vor BJJ > hartes Sparring < 24 h > ≥ 3 intensive Tage in Folge — schlicht mit dezentem Amber-Icon.
- **Rollierende Aktivität (Anti-Streak):** Zeigt Einheiten der letzten 7 Tage und die rollierende 28-Tage-Quote ohne strafende Tages-Streaks. Eingetragene Pausen (`Pause`, `Deload`, `Krank`, `Urlaub`) werden neutral aus dem Nenner ausgeklammert.

### 2. Aktives Training (Fokus-Modus)
- **Strikte Trennung von Ausführung & Analyse:** Im aktiven Workout erscheinen keine Wochenvolumina, Gesamt-Tonnagen, Scores oder Defizite.
- **Small-Area-Fortschrittsbalken (`2px` Signalorange):** Zeigt bis `< 50 %` das Erreichte (`4 von 16 Sätzen geschafft`) und schaltet ab `≥ 50 %` auf die kürzere Restdistanz um (`Noch 5 Sätze bis zum Abschluss`).
- **Beruhigte Satzmatrix ohne Box-in-Box (`Satz | Vorher | kg | Wdh. | ✓`):** Rahmenlose `JetBrains Mono`-Satznummern (`W1`, `1`, `2`, …), weiche rahmenlose Eingabeflächen (`#242320`, Rahmen erst im Fokus), kompakte Zielzeile (`10–12 Wdh. · RIR 1 · 75s`), `Zusatzsatz`-Markierung für spontane Sätze und 48×48 px Touch-Targets.
- **Einzel-Fokus & Auto-Collapse:** Nur die aktuell aktive Übung trägt die dünne `2px`-Signalorange-Kante links. Sobald alle Arbeitssätze einer Übung abgehakt sind, klappt die Karte automatisch auf eine einzige kompakte Zeile (`✓ Romanian Deadlift` · `3 × 80 kg`) zusammen und lässt sich per 1 Tap jederzeit wieder öffnen.
- **Satz-Typ wechseln & Sätze löschen (ohne Swipen):** Ein Tap auf die Satznummer links (`W1`, `1`, `2`, …) öffnet direkt darunter eine flache Aktionsleiste (`Als Aufwärmsatz` / `Als Arbeitssatz` und `Satz löschen` mit 4-Sekunden-Undo-Banner).
- **Optimistic UI ohne Toast-Rauschen:** Abhaken (`✓`) reagiert verzögerungsfrei (< 100 ms) und ist per 1 Tap direkt wieder aufhebbar — das Undo-Banner erscheint nur bei echten Löschaktionen.
- **Minimaler Footer (`RIR`, `Notiz`, `+ Satz`):**
  - **`RIR`** klappt eine kompakte einzeilige Pill-Reihe (`0 | 1 | 2 | 3+`) mit `(i)`-Erklärung für den zuletzt abgehakten bzw. aktuellen Arbeitssatz auf.
  - **`Notiz`** klappt kompakt die dauerhafte Geräte-/Technik-Notiz und optional eine einmalige Tages-Notiz auf.
  - **`+ Satz`** hängt spontan einen weiteren Arbeitssatz (markiert als `Zusatzsatz`) an.
- **RIR fürs nächste Training + rein passiver Live-Vorschlag:** Kein automatisches Überschreiben offener Satzgewichte. Nur bei starker Überforderung (`0` bei `Ziel-RIR >= 2`) erscheint ein wegklickbarer Chip (*„Satz war am Limit — nächsten Satz auf X kg reduzieren?“* mit `Übernehmen` / `×`).
- **Schlanke Übungs-Aktionsleiste (`...`):** Klappt direkt unter dem Übungskopf eine einzeilige Leiste auf (`Tauschen` · `Vorziehen` · `+ Aufwärmsatz`). Im Tausch-Menü werden klare Alltagslabels wie `Griffschonend`, `zuletzt 100 kg × 10` oder `Weniger Ermüdung` angezeigt.
- **Spontane Übungen (`+ Übung hinzufügen`):** Ganz unten oberhalb von `Einheit abschließen` lassen sich zusätzliche Übungen für die laufende Einheit hinzufügen, ohne den Stammplan zu verändern.
- **Schlanker Pausen-Timer in der Daumen-Zone:** Im Leerlauf eine flache einzeilige Leiste (`Pause` links, Schnellstart `1:00` / `2:30` rechts). Sobald ein Timer läuft: großer `JetBrains Mono`-Countdown, `2px`-Signalorange-Fortschrittslinie am oberen Rand (Amber `< 10 s`), `-15s` / `+15s` / `Weiter`, Ambient-Border-Pulse bei `00:00`, Web-Audio-Ping, Vibration und optionale Benachrichtigung.
- **Persistenz gegen Reloads:** Laufende Workouts werden automatisch zwischengespeichert, sodass ein App-Wechsel oder Reload im Keller-Gym keinen Satz verliert.

### 3. Abschluss-Screen
- Hebt ohne künstliche Überschrift 1–3 ehrliche, datenbasierte Fortschritte hervor (neuer 1RM-Bestwert, Gewichts- oder Wdh.-Steigerung gegenüber dem letzten Mal, Hauptmuskelgruppe im 10–16-Zielkorridor oder sauber durchgeführte Einheit).
- Erkennt nach **3 aufeinanderfolgenden Tauschen** derselben Übung gegen denselben Ersatz den Musterwechsel und fragt dezent, ob die Ersatzübung dauerhaft in den Plan übernommen werden soll.

### 4. Tab „Pläne“
- **Mehrere Pläne speichern, wechseln & verwalten:** Über den kompakten Plan-Umschalter (`OK / UK 4-Tage-Split ▾`) lassen sich gespeicherte Pläne per 1 Tap aktivieren, duplizieren, umbenennen oder archivieren (mit Undo und Schutz für den letzten Plan). Neue Pläne aus dem Plan-Assistenten werden immer zusätzlich gespeichert, ohne bestehende Pläne zu überschreiben.
- **Eingeklappte Wochenvolumen-Vorschau:** Zeigt kompakt `Wochenvolumen · X/Y im Ziel`, sodass Trainingstage und Übungen sofort sichtbar sind. Aufgeklappt werden Hauptmuskelgruppen (`0 | 10 | 16 | 20+`) gezeigt; weitere Muskeln liegen standardmäßig eingeklappt hinter `Weitere Muskeln anzeigen ▾`.
- **Kompakter Akkordeon-Plan-Editor:** Jede Übung erscheint als ruhige 2-Zeilen-Zusammenfassung (`1. Brustpresse Maschine` / `3 × 8–12 · RIR 2 · 150s`) und klappt Bearbeitungsfelder erst bei Tap auf (max. eine Übung gleichzeitig offen). Ruhiger sekundärer `+ Übung hinzufügen`-Button pro Tag (Such-Sheet + `+ Eigene Übung erstellen`), Satzzahl-Stepper (`−`/`+`), Verschieben (`Hoch`/`Runter`), Sortier-Vorschau und Entfernen mit Undo.
- **Flache Übungsbibliothek (~50+ Übungen):** Dichte Listen-Zeilen mit `1px`-Trennlinien, gesperrte Übungen dezent ganz unten bzw. per Filter; Schnellformular für eigene Übungen inkl. **Gerätelimit `maxWeightKg`** (z. B. `Adduktoren` mit `105 kg`).
- **Gym-Profile:** Geräteverfügbarkeit, reale Gewichtsstufen, Min-Schritte und Gerätelimits (`maxWeightKg`) je Studio.

### 5. Tab „Fortschritt“
- **Ruhige Typografie & großzügiger Rhythmus (`space-y-8`):** Drei klar getrennte Bereiche (`Wochenvolumen`, `Kraftverlauf`, `Verlauf`) ohne gestapelte Großbuchstaben-Untertitel.
- **Wochenvolumen (`7 Tage · Ziel 10–16`):** Hauptmuskelgruppen mit `0 | 10 | 16 | 20+`-Skala, ruhiger Mono-Zahl und grünem `Im Ziel`-Marker (ohne wiederholendes `Noch X bis 10`). Weitere Muskeln (`Waden`, `Core`, `Adduktoren`, `Unterarme`, `Unterer Rücken`) sind standardmäßig hinter `Weitere Muskeln anzeigen ▾` eingeklappt.
- **Kraftverlauf:** Sauber nach `exerciseId` getrennt (Tausch-Übungen verfälschen niemals die Stammübung), inkl. Verlaufskurve und kompaktem `1RM`-Wert in `JetBrains Mono`.
- **Plateau- & Ermüdungserkennung:** Unterscheidet Reiz-Plateau (stabile RIR über 3–4 Einheiten) von Ermüdungs-Regression (sinkende RIR bei fallender Leistung → Deload-Vorschlag).
- **Verlauf:** Aufklappbare Chronologie aller Gym- und externen Einheiten (Löschen mit Undo).

### 6. Tab „Einstellungen“
- **Nach Häufigkeit strukturiert:** Wochenziel (Gym) und Externe Belastung (inkl. kompakter Termin-Chips `Do 17–19 ×`, `Standard-Intensität`) direkt sichtbar; `Timer & Gerät`, `Pausen & Urlaub` und `Daten & Backup` als aufklappbare Akkordeon-Zeilen mit Live-Kurzstatus.
- **Keine toten Schalter:** Nicht unterstützte Browser-Features (Vibration, Wake Lock, Benachrichtigungen) werden automatisch ausgeblendet.
- **Datenhoheit:** FitNotes-CSV-Importer (`lbs → kg`, Mapping-UI, bestätigbare `<75 %`-Aufwärmsatz-Heuristik), 1-Tap-JSON-Backup & -Restore sowie CSV-Export.

---

## Tech-Stack & Projektstruktur

- **Frontend:** React 19, TypeScript (`strict: true`), Vite 6, Tailwind CSS v4, `lucide-react`, `@fontsource/plus-jakarta-sans`, `@fontsource/jetbrains-mono`
- **Datenbank:** IndexedDB via Dexie.js (`dexie`, `dexie-react-hooks`)
- **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, Manifest `#141312`, 100 % Offline-Precaching inkl. `.woff2`-Schriften)
- **Tests:** Vitest (`src/engine/__tests__/engines.test.ts`)

```text
src/
├── config/appConfig.ts        # Zentraler App-Name, Farben (#141312), Locale
├── types/domain.ts            # Alle Typen & Konstanten (Haupt-/Nebengruppen, maxWeightKg)
├── db/
│   ├── database.ts            # Dexie-Schema v1 (7 Tabellen)
│   └── seed.ts                # ~50+ Übungen (inkl. Adduktoren maxWeightKg: 105), 4-Tage-OK/UK-Plan
├── engine/                    # Reine, testbare Logik-Module ohne UI-Abhängigkeiten
│   ├── progression.ts         # DP, DDP, RIR-Auto, passiver RIR-Vorschlag, maxWeightKg, >12%-Wdh.-Pivot, Eigengewicht, Deload
│   ├── volume.ts              # Fraktionales Volumen (Haupt- vs. Nebengruppen), Wochenvolumen, 28-Tage-Aktivität
│   ├── externalLoad.ts        # Automatische feste Termine & Ausnahme-Overrides
│   ├── workoutDraft.ts        # Satz-Typ wechseln & Sätze löschen
│   ├── swap.ts                # Tauschen, Vorziehen, 3-Tausch-Erkennung, Reihenfolge-Optimierer
│   ├── plateau.ts             # RIR-e1RM, Plateau vs. Ermüdung, Abschluss-Highlights
│   ├── recovery.ts            # Ruhetag- & Sparring-Erholungshinweise
│   ├── planBuilder.ts         # Plan-Assistent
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
