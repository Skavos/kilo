# kilo

**kilo** ist eine 100 % lokale **Offline-First Progressive Web App (PWA)** für ambitioniertes Krafttraining. Sie läuft ohne Account, ohne Cloud und ohne Backend direkt im Browser (gehostet über GitHub Pages) und wird auf dem Smartphone über „Zum Startbildschirm hinzufügen“ im Vollbild genutzt.

Alle Daten liegen lokal in der **IndexedDB** des Geräts (Single Source of Truth) und lassen sich jederzeit per 1-Tap als JSON oder CSV exportieren und wiederherstellen.

---

## Dokumentation im Detail (`docs/`)

Für eine vollständige fachliche, psychologische und gestalterische Evaluation findest du alle Details in folgenden Dokumenten:

1. **[docs/PSYCHOLOGY_AND_UX_DESIGN.md](docs/PSYCHOLOGY_AND_UX_DESIGN.md)** — Verhaltenspsychologische Wirkmechanismen, SEEV-Modell (*Salience, Effort, Expectancy, Value*), C.R.A.P.-Designsystem, ruhiger nativer Dark Mode (`#0D0D0F`, native Systemschrift, WCAG 2.2 AA), Daumen-Ergonomie und bewusste Streichliste.
2. **[docs/ARCHITECTURE_AND_ENGINES.md](docs/ARCHITECTURE_AND_ENGINES.md)** — Datenmodell (Dexie.js / IndexedDB), alle sportwissenschaftlichen Engine-Module mit Formeln, Sonderfällen (Wdh.-Pivot >12 %, Gerätelimit `maxWeightKg`, Eigengewicht, passive RIR-Vorschläge, Haupt-/Nebengruppen, automatisches BJJ) sowie Offline- & Web-API-Architektur.
3. **[docs/CHANGELOG_AND_EVALUATION.md](docs/CHANGELOG_AND_EVALUATION.md)** — Vollständige Übersicht aller Iterationen (`v1.0` bis `v2.1`) sowie eine praxisnahe Test- & Evaluations-Checkliste fürs Gym.

---

## Funktionsübersicht (Stand v2.1)

### 1. Tab „Heute“ & 3-Tab-Navigation
- **Klarer grüner Charakter-Akzent (`#22C55E`):** Auf neutralem Dark-Mode-Anthrazit (`#0D0D0F` / `#18181B` / `#242429`) mit durchgehend einer nativen Systemschrift (`tabular-nums` auf Zahlen). Ein einziges Grün (`#22C55E`) für primäre CTAs (`Training starten`), aktiven Bottom-Tab, aktive Zustände, abgehakte Sätze (auf dezentem Tint `rgba(34, 197, 94, 0.14)`) und Wochenvolumen im Zielkorridor.
- **3 Bottom-Tabs + Einstellungen oben rechts:** Die untere Daumen-Navigation beschränkt sich auf `Heute` | `Pläne` | `Fortschritt`. Das Zahnrad-Icon oben rechts auf allen drei Tabs öffnet die Einstellungen mit `← Zurück`-Header.
- **Flexibler 7-Spalten-Wochenplan (`Mo–So`, ohne horizontales Scrollen):** Zeigt vollbreit alle 7 Wochentage mit Kurzlabels (`OK 1`, `UK 1`, `—`, `BJJ`, `UK 2`, `OK 2`, `BJJ`), heutigem Tag und grünen `✓`-Häkchen. Jeder Trainingstag ist per 1 Tap auswählbar und über **`Verschieben`** für die laufende Woche mit 1 Tap auf einen anderen Wochentag verschieb- bzw. tauschbar (ohne den dauerhaften Grundplan zu ändern).
- **Smarter Ruhetag / BJJ-Tag:** Fällt „Heute“ auf einen freien Tag oder BJJ-Tag, zeigt „Heute“ ruhig den Tagesstatus (z. B. `Heute: BJJ · 12:00–14:00` oder `Ruhetag`) und direkt darunter die nächste anstehende Gym-Einheit zum Vorziehen per 1 Tap.
- **„Heute erledigt“-Status:** Wurde heute bereits trainiert, erscheint oben eine ruhige Bestätigung (`✓ Heute erledigt · Unterkörper 2 · 23 Sätze` mit Uhrzeit), während `Weitere Einheit starten` darunter ruhig sekundär bleibt.
- **1-Tap-Deload:** Halbiert die Arbeitssätze (mind. 1–2 Sätze), senkt die Arbeitslast um ca. 10 % (gerundet auf reale Gerätestufen) und hebt das Ziel-RIR um +2 an. Übungen und Frequenz bleiben stabil.
- **Automatisches BJJ-Tracking (standardmäßig AUS):** Wenn aktiviert und feste Termine hinterlegt sind, zählen vergangene feste Termine automatisch mit der eingestellten Standard-Intensität (Default: `Sparring`) für Wochenzähler und Erholungslogik mit. Nur am BJJ-Tag (ab Terminbeginn) oder am Folgetag erscheint eine kompakte Ausnahme-Leiste (`Leicht | Ausgefallen`); an anderen Tagen bleibt „Heute“ frei (nur dezentes `+ BJJ` neben der Aktivität für außerplanmäßige Einheiten).
- **Maximal 1 ruhiger Erholungshinweis (wegklickbar, nach Priorität):** Beintag < 24 h vor BJJ > hartes Sparring < 24 h > ≥ 3 intensive Tage in Folge — schlicht mit dezentem Amber-Icon.
- **Rollierende Aktivität (Anti-Streak):** Große, klare System-Zahlen für `Diese Woche` (`1 / 4`) und `28 Tage` (`6 % · 1/16`) ohne überflüssigen Fortschrittsbalken und ohne strafende Tages-Streaks. Eingetragene Pausen (`Pause`, `Deload`, `Krank`, `Urlaub`) werden neutral aus dem Nenner ausgeklammert.

### 2. Aktives Training (Fokus-Modus nach SEEV-Modell)
- **Strikte Trennung von Ausführung & Analyse:** Im aktiven Workout erscheinen keine Wochenvolumina, Gesamt-Tonnagen, Scores oder Defizite.
- **Flaches, vollbreites Layout ohne Karten-Boxen:** Jede Übung liegt frei auf `#0D0D0F`, getrennt durch großzügigen Abstand (`py-5`) und feine `1px`-Trennlinien. Im Kopf reicht `2 / 21 Sätze` ohne Fortschrittsbalken; die sachliche Zielbegründung liegt statt hinter `(i)`-Buttons direkt oben im `...`-Menü der Übung.
- **SEEV-Salienz:** Der **nächste offene Arbeitssatz** trägt die höchste visuelle Präsenz (klare weiße Zahlen auf `#242429` + klar sichtbarer Check-Button). **Abgehakte Sätze** treten ruhig in den Hintergrund (`#34C759`-Haken auf dezent dunklem `#16261B`, leicht abgedimmter Text `#A1A1AA`).
- **Eigengewicht ohne `0`-kg-Rauschen:** Bei reinen Eigengewichts-Übungen wird die `kg`-Spalte automatisch ausgeblendet; über `+ Zusatzgewicht` im `...`-Menü lässt sie sich bei Bedarf (z. B. mit Gürtel) einblenden.
- **Auto-Collapse:** Sobald alle Arbeitssätze einer Übung abgehakt sind, klappt sie automatisch auf eine einzige ruhige Zeile (`✓ Romanian Deadlift` · `3 × 80 kg`) zusammen und lässt sich per 1 Tap jederzeit wieder öffnen.
- **Satz-Typ wechseln & Sätze löschen (ohne Swipen):** Ein Tap auf die Satznummer links (`W1`, `1`, `2`, …) öffnet direkt darunter eine flache Aktionsleiste (`Als Aufwärmsatz` / `Als Arbeitssatz` und `Satz löschen` mit 4-Sekunden-Undo-Banner).
- **Optimistic UI ohne Toast-Rauschen:** Abhaken (`✓`) reagiert verzögerungsfrei (< 100 ms) und ist per 1 Tap direkt wieder aufhebbar — das Undo-Banner erscheint nur bei echten Löschaktionen.
- **Schlichter Text-Footer (`RIR` · `Notiz` | `+ Satz`):**
  - **`RIR`** klappt eine kompakte einzeilige Pill-Reihe (`0 | 1 | 2 | 3+`) für den zuletzt abgehakten bzw. aktuellen Arbeitssatz auf.
  - **`Notiz`** klappt kompakt die dauerhafte Geräte-/Technik-Notiz und optional eine einmalige Tages-Notiz auf.
  - **`+ Satz`** hängt spontan einen weiteren Arbeitssatz (markiert als `Zusatzsatz`) an.
- **RIR fürs nächste Training + rein passiver Live-Vorschlag:** Kein automatisches Überschreiben offener Satzgewichte. Nur bei starker Überforderung (`0` bei `Ziel-RIR >= 2`) erscheint ein wegklickbarer Chip (*„Satz war am Limit — nächsten Satz auf X kg reduzieren?“* mit `Übernehmen` / `×`).
- **Übungsmenü (`...`) im 2×2-Raster:** Zeigt oben die sachliche Zielbegründung und darunter ungekürzt im 2×2-Raster `Tauschen`, `Vorziehen`, `+ Aufwärmsatz` und (bei Eigengewicht) `+ Zusatzgewicht` — null horizontales Abschneiden auf 360 px.
- **Spontane Übungen (`+ Übung hinzufügen`):** Ganz unten oberhalb von `Einheit abschließen` lassen sich zusätzliche Übungen für die laufende Einheit hinzufügen, ohne den Stammplan zu verändern.
- **Ruhiger Pausen-Timer in der Daumen-Zone:** Ohne farbige Balkenlinie, nur mit feiner `1px`-Trennlinie. Im Leerlauf flach (`Pause` · `1:00` · `2:30`); im Lauf große ruhige System-Ziffern (`2:59`), `-15s` / `+15s` und ein schlichter `Weiter`-Button, plus Web-Audio-Ping, Vibration und optionale Benachrichtigung.
- **Persistenz gegen Reloads:** Laufende Workouts werden automatisch zwischengespeichert, sodass ein App-Wechsel oder Reload im Keller-Gym keinen Satz verliert.

### 3. Abschluss-Screen
- Hebt ohne künstliche Überschrift 1–3 ehrliche, datenbasierte Fortschritte hervor (neuer 1RM-Bestwert, Gewichts- oder Wdh.-Steigerung gegenüber dem letzten Mal, Hauptmuskelgruppe im 10–16-Zielkorridor oder sauber durchgeführte Einheit).
- Erkennt nach **3 aufeinanderfolgenden Tauschen** derselben Übung gegen denselben Ersatz den Musterwechsel und fragt dezent, ob die Ersatzübung dauerhaft in den Plan übernommen werden soll.

### 4. Tab „Pläne“
- **Mehrere Pläne speichern, wechseln & verwalten:** Über den kompakten Plan-Umschalter (`OK / UK 4-Tage-Split ▾`) lassen sich gespeicherte Pläne per 1 Tap aktivieren, duplizieren, umbenennen oder archivieren (mit Undo und Schutz für den letzten Plan). `+ Neuer Plan` oben rechts ist schlicht als Text-/Icon-Aktion gestaltet.
- **Eingeklappte Wochenvolumen-Vorschau:** Zeigt kompakt `Wochenvolumen · X/Y im Ziel`, sodass Trainingstage und Übungen sofort sichtbar sind. Aufgeklappt werden schlanke Balken für Hauptmuskelgruppen gezeigt; weitere Muskeln liegen eingeklappt hinter `Weitere Muskeln anzeigen`.
- **Kompakter Akkordeon-Plan-Editor:** Jede Übung erscheint als ruhige 2-Zeilen-Zusammenfassung (`1. Brustpresse Maschine` / `3 × 8–12 Wdh. · RIR 2 · 150s`) und klappt Bearbeitungsfelder erst bei Tap auf (max. eine Übung gleichzeitig offen).
- **Flache Übungsbibliothek (~50+ Übungen):** Dichte Listen-Zeilen mit `1px`-Trennlinien, gesperrte Übungen dezent ganz unten bzw. per Filter; Schnellformular für eigene Übungen inkl. **Gerätelimit `maxWeightKg`** (z. B. `Adduktoren` mit `105 kg`).
- **Gym-Profile:** Geräteverfügbarkeit, reale Gewichtsstufen, Min-Schritte und Gerätelimits (`maxWeightKg`) je Studio.

### 5. Tab „Fortschritt“
- **Ruhige Typografie & großzügiger Rhythmus (`space-y-8`):** Drei klar getrennte Bereiche (`Wochenvolumen`, `Kraftverlauf`, `Verlauf`) ohne `(i)`-Buttons und ohne überladene Achsen.
- **Wochenvolumen (`7 Tage · Ziel 10–16`):** Dünne, ruhige Balken mit sauberer Zahl rechts und grünem `Im Ziel`-Marker. Weitere Muskeln (`Waden`, `Core`, `Adduktoren`, `Unterarme`, `Unterer Rücken`) sind standardmäßig hinter `Weitere Muskeln anzeigen` eingeklappt.
- **Kraftverlauf:** Sauber nach `exerciseId` getrennt, inkl. Verlaufskurve, `1RM`-Wert und normal lesbaren Zeilen (`19.12.26 · 189 kg × 10` links, `264,6 kg` rechts).
- **Plateau- & Ermüdungserkennung:** Unterscheidet Reiz-Plateau (stabile RIR über 3–4 Einheiten) von Ermüdungs-Regression (sinkende RIR bei fallender Leistung → Deload-Vorschlag).
- **Verlauf:** Aufklappbare Chronologie aller Gym- und externen Einheiten (Löschen mit Undo).

### 6. Einstellungen (über Zahnrad oben rechts)
- **Kompakt nach Häufigkeit:** `Wochenziel (Gym)` direkt sichtbar (`2×`–`6×`); `Externe Belastung (z. B. BJJ)` (mit Inline-Switch & Kurzstatus `BJJ · Do & So · Sparring`), `Timer & Gerät`, `Pausen & Urlaub` und `Daten & Backup` als standardmäßig eingeklappte Akkordeon-Zeilen.
- **Keine toten Schalter:** Nicht unterstützte Browser-Features (Vibration, Wake Lock, Benachrichtigungen) werden automatisch ausgeblendet.
- **Datenhoheit:** FitNotes-CSV-Importer (`lbs → kg`, Mapping-UI, bestätigbare `<75 %`-Aufwärmsatz-Heuristik), 1-Tap-JSON-Backup & -Restore sowie CSV-Export.

---

## Tech-Stack & Projektstruktur

- **Frontend:** React 19, TypeScript (`strict: true`), Vite 6, Tailwind CSS v4, `lucide-react` (100 % native Systemschrift ohne Font-Bündelung)
- **Datenbank:** IndexedDB via Dexie.js (`dexie`, `dexie-react-hooks`)
- **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, Manifest `#0D0D0F`, 100 % Offline-Precaching)
- **Tests:** Vitest (`src/engine/__tests__/engines.test.ts`)

```text
src/
├── config/appConfig.ts        # Zentraler App-Name, Farben (#0D0D0F), Locale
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
