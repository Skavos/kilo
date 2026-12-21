# kilo

**kilo** ist eine 100 % lokale **Offline-First Progressive Web App (PWA)** für ambitioniertes Krafttraining. Sie läuft ohne Account, ohne Cloud und ohne Backend direkt im Browser (gehostet über GitHub Pages) und wird auf dem Smartphone über „Zum Startbildschirm hinzufügen“ im Vollbild genutzt.

Alle Daten liegen lokal in der **IndexedDB** des Geräts (Single Source of Truth) und lassen sich jederzeit per 1-Tap als JSON oder CSV exportieren und wiederherstellen.

---

## Dokumentation im Detail (`docs/`)

Für eine vollständige fachliche, psychologische und gestalterische Evaluation findest du alle Details in folgenden Dokumenten:

1. **[docs/PSYCHOLOGY_AND_UX_DESIGN.md](docs/PSYCHOLOGY_AND_UX_DESIGN.md)** — Verhaltenspsychologische Wirkmechanismen, SEEV-Modell (*Salience, Effort, Expectancy, Value*), C.R.A.P.-Designsystem, ruhiger nativer Dark Mode (`#0D0D0F`, native Systemschrift, WCAG 2.2 AA), Daumen-Ergonomie und bewusste Streichliste.
2. **[docs/ARCHITECTURE_AND_ENGINES.md](docs/ARCHITECTURE_AND_ENGINES.md)** — Datenmodell (Dexie.js / IndexedDB), alle sportwissenschaftlichen Engine-Module mit Formeln, Sonderfällen (Wdh.-Pivot >12 %, Gerätelimit `maxWeightKg`, Eigengewicht, passive RIR-Vorschläge, Haupt-/Nebengruppen, automatisches BJJ) sowie Offline- & Web-API-Architektur.
3. **[docs/CHANGELOG_AND_EVALUATION.md](docs/CHANGELOG_AND_EVALUATION.md)** — Vollständige Übersicht aller Iterationen (`v1.0` bis `v2.2`) sowie eine praxisnahe Test- & Evaluations-Checkliste fürs Gym.

---

## Funktionsübersicht (Stand v2.2)

### 1. Tab „Heute“ & 3-Tab-Navigation
- **Klarer grüner Charakter-Akzent (`#22C55E`):** Auf neutralem Dark-Mode-Anthrazit (`#0D0D0F` / `#18181B` / `#242429`) mit durchgehend einer nativen Systemschrift (`tabular-nums` auf Zahlen).
- **3 Bottom-Tabs + Einstellungen oben rechts:** Die untere Daumen-Navigation beschränkt sich auf `Heute` | `Pläne` | `Fortschritt`. Das Zahnrad-Icon oben rechts auf allen drei Tabs öffnet die Einstellungen mit `← Zurück`-Header.
- **Voll interaktiver 7-Spalten-Wochenplan (`Mo–So`, Drag & Drop + Zurückspringen):** Alle 7 Tage sind frei anwählbar (mit 1-Tap-`Heute`-Button zum Zurückspringen). Offene Gym-Einheiten lassen sich direkt per **Drag & Drop** (Touch & Maus, plus `Verschieben`-Fallback + Undo) für die laufende Woche auf jeden Wochentag schieben oder tauschen. Tippt man auf einen Ruhetag oder vergangenen Tag, lässt sich **BJJ für genau dieses Datum mit 1 Tap nachtragen** oder ändern.
- **SEEV-Abschluss-Hero statt „Nochmal trainieren“:** Wurde heute (oder am gewählten Tag) bereits ein Workout erledigt, stehen echte **Workout-Stats** (`Sätze`, `Übungen`, `+Gesteigert`/`Minuten`), ein ehrlicher datenbasierter Motivationssatz und die absolvierten Übungen im Fokus — die nächste Einheit steht nur als dezente 1-Zeilen-Vorschau darunter.
- **Positives Nudging (Goal Gradient & Kompetenz):** Vor einem offenen Training erscheint bei Bedarf ein ehrlicher 1-Zeilen-Nudge (z. B. *„Noch 1 Einheit bis zum Wochenziel (3/4)“* oder *„Steigerung eingeplant: Brustpresse auf 142,5 kg“*); unten in `Aktivität` visualisieren diskrete grüne Wochen-Segmente den Wochenfortschritt.
- **1-Tap-Deload:** Halbiert die Arbeitssätze (mind. 1–2 Sätze), senkt die Arbeitslast um ca. 10 % (gerundet auf reale Gerätestufen) und hebt das Ziel-RIR um +2 an. Übungen und Frequenz bleiben stabil.
- **Automatisches BJJ-Tracking (standardmäßig AUS):** Wenn aktiviert und feste Termine hinterlegt sind, zählen vergangene feste Termine automatisch mit der eingestellten Standard-Intensität (Default: `Sparring`) für Wochenzähler und Erholungslogik mit. Ab Terminbeginn und am Folgetag fragt eine kompakte Leiste einmal „BJJ heute/gestern – wie war's?“ (`Sparring | Technik | Ausgefallen`, gleichwertig; Bestätigung „BJJ So: Technik eingetragen“). Sobald geantwortet wurde, verschwindet sie endgültig – auch an Ruhetagen lässt sich gestern so nachtragen. Pro Tag gibt es genau einen BJJ-Eintrag (Doppel-Taps erzeugen keine Duplikate mehr); an anderen Tagen bleibt nur ein dezentes `+ BJJ`.
- **Maximal 1 ruhiger Erholungshinweis (wegklickbar, nach Priorität):** Beintag < 24 h vor BJJ > hartes Sparring < 24 h > ≥ 3 intensive Tage in Folge — schlicht mit dezentem Amber-Icon.
- **Rollierende Aktivität (Anti-Streak):** Große, klare System-Zahlen für `Diese Woche` (`1 / 4`) und `28 Tage` (`6 % · 1/16`) ohne überflüssigen Fortschrittsbalken und ohne strafende Tages-Streaks. Eingetragene Pausen (`Pause`, `Deload`, `Krank`, `Urlaub`) werden neutral aus dem Nenner ausgeklammert. Nach ≥ 14 Tagen ohne Training beginnt die Quote ab der Rückkehr neu (`Seit Rückkehr`) – eine alte Lücke zieht sie nicht wochenlang nach unten.
- **Wiedereinstieg:** Nach ≥ 14 Tagen Pause steht auf „Heute“ ruhig „Schön, dass du wieder da bist.“ mit dem Angebot `Leichter Einstieg` (weniger Sätze, etwa 10 % weniger Gewicht). Der Abschluss-Screen würdigt danach zuerst die Rückkehr (`Zurück im Training`).

### 2. Aktives Training (Fokus-Modus nach SEEV-Modell)
- **Strikte Trennung von Ausführung & Analyse:** Im aktiven Workout erscheinen keine Wochenvolumina, Gesamt-Tonnagen, Scores oder Defizite.
- **Flaches, vollbreites Layout ohne Karten-Boxen:** Jede Übung liegt frei auf `#0D0D0F`, getrennt durch großzügigen Abstand (`py-5`) und feine `1px`-Trennlinien. Im Kopf reicht `2 / 21 Sätze` ohne Fortschrittsbalken; die sachliche Zielbegründung liegt statt hinter `(i)`-Buttons direkt oben im `...`-Menü der Übung.
- **SEEV-Salienz:** Der **nächste offene Arbeitssatz** trägt die höchste visuelle Präsenz (klare weiße Zahlen auf `#242429` + klar sichtbarer Check-Button). **Abgehakte Sätze** treten ruhig in den Hintergrund (`#34C759`-Haken auf dezent dunklem `#16261B`, leicht abgedimmter Text `#A1A1AA`).
- **Eigengewicht ohne `0`-kg-Rauschen:** Bei reinen Eigengewichts-Übungen wird die `kg`-Spalte automatisch ausgeblendet; über `+ Zusatzgewicht` im `...`-Menü lässt sie sich bei Bedarf (z. B. mit Gürtel) einblenden.
- **Auto-Collapse:** Sobald alle Arbeitssätze einer Übung abgehakt sind, klappt sie automatisch auf eine einzige ruhige Zeile (`✓ Romanian Deadlift` · `3 × 80 kg`) zusammen und lässt sich per 1 Tap jederzeit wieder öffnen.
- **Satz-Typ wechseln & Sätze löschen (ohne Swipen):** Ein Tap auf die Satznummer links (`W1`, `1`, `2`, …) öffnet direkt darunter eine flache Aktionsleiste (`Als Aufwärmsatz` / `Als Arbeitssatz` und `Satz löschen` mit 4-Sekunden-Undo-Banner).
- **Optimistic UI ohne Toast-Rauschen:** Abhaken (`✓`) reagiert verzögerungsfrei (< 100 ms) und ist per 1 Tap direkt wieder aufhebbar — das Undo-Banner erscheint nur bei echten Löschaktionen.
- **Schlichter Text-Footer (`Notiz` | `+ Satz`):**
  - **RIR gehört immer sichtbar zu einem Satz:** Eingetragene RIR steht direkt in der Satznummer (`1` / `RIR 2`). Nachtragen oder ändern: auf die Satznummer tippen → `RIR: Wie viele Wdh. wären noch gegangen? 0 | 1 | 2 | 3+` für genau diesen Satz.
  - **RIR in der Pause:** Während der Pausen-Timer läuft, steht über „Satz fertig“ eine Zeile `RIR für Satz N  0 | 1 | 2 | 3+` für den gerade abgehakten Satz – ein Tap, jederzeit optional. Ohne Eintrag läuft die Steigerung ganz normal.
  - **`Notiz`** klappt kompakt die dauerhafte Geräte-/Technik-Notiz und optional eine einmalige Tages-Notiz auf.
  - **`+ Satz`** hängt spontan einen weiteren Arbeitssatz (markiert als `Zusatzsatz`) an.
- **RIR fürs nächste Training + rein passiver Live-Vorschlag:** Kein automatisches Überschreiben offener Satzgewichte. Nur bei starker Überforderung (`0` bei `Ziel-RIR >= 2`) erscheint ein wegklickbarer Chip (*„Satz war am Limit — nächsten Satz auf X kg reduzieren?“* mit `Übernehmen` / `×`).
- **Übungsmenü (`...`) im 2×2-Raster:** Zeigt oben die sachliche Zielbegründung und darunter ungekürzt im 2×2-Raster `Tauschen`, `Vorziehen`, `+ Aufwärmsatz` und (bei Eigengewicht) `+ Zusatzgewicht` — null horizontales Abschneiden auf 360 px.
- **Spontane Übungen (`+ Übung hinzufügen`):** Ganz unten oberhalb von `Einheit abschließen` lassen sich zusätzliche Übungen für die laufende Einheit hinzufügen, ohne den Stammplan zu verändern.
- **Daumen-Zone unten: „Satz fertig“ + Pausen-Timer:** Ein großer Knopf (56 px) hakt immer den aktuellen Satz ab und zeigt, was gespeichert wird (`✓ Satz 2 fertig · 140 kg × 11`) – immer an derselben Stelle, ohne Zielen. Läuft die Pause, stehen darüber ruhige Ziffern (`2:30`), `−15s` / `+15s` und `Beenden`, plus ein Signal, das man auch über Musik hört: 3-2-1-Ticks vor dem Ende, dann zweimal drei kräftige Pieptöne (Rechteckton mit Kompressor, auf die Audio-Uhr geplant, also auch bei gedimmtem Bildschirm pünktlich), dazu ein längeres Vibrationsmuster und optional eine Benachrichtigung. Ohne laufende Pause startet `Pause` die Pause der aktuellen Übung von Hand. Nach jedem Satz rückt der nächste Satz ins Bild, falls er hinter den Leisten läge – nur so weit wie nötig (knapp über der unteren Leiste).
- **Große `−` / `+` am aktuellen Satz:** Unter dem aktuellen Satz liegen große Tasten für `kg` (echte Gerätestufen des Studios, nie über dem Gerätelimit) und `Wdh.` (±1). Eine Abweichung braucht so 2–3 Tipps statt Tastatur; das Tippen ins Feld bleibt möglich.
- **Persistenz gegen Reloads:** Laufende Workouts werden automatisch zwischengespeichert, sodass ein App-Wechsel oder Reload im Keller-Gym keinen Satz verliert.

### 3. Abschluss-Screen
- **Nächstes Mal:** Unter den Highlights stehen die nächste Einheit (`Unterkörper 1 · morgen`) und, falls geplant, eine konkrete Steigerung für diesen Trainingstag (`Brustpresse (Maschine): 145 kg`).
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
- **Plateau- & Ermüdungserkennung:** Unterscheidet Reiz-Plateau (Leistung über 3–4 Einheiten flach) von Ermüdungs-Regression (sinkende, tatsächlich eingetragene RIR bei fallender Leistung – oder ohne RIR ein klarer Leistungsabfall → Deload-Vorschlag).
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
