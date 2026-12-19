# Psychologische Architektur & UX-Design von „kilo“ (v1.5)

Dieses Dokument beschreibt **warum** jede Funktion und jedes visuelle Detail in `kilo` genau so gestaltet ist. Es dient als Evaluationsgrundlage, um Design- und Verhaltensentscheidungen im realen Gym-Alltag kritisch zu prüfen.

---

## 1. Verhaltenspsychologische Wirkmechanismen

Trainings-Apps scheitern bei erfahrenen Trainierenden selten an fehlender Grundmotivation, sondern an **Eingabereibung**, **kognitiver Überlastung zwischen schweren Sätzen**, **Bevormundung** oder **Motivationsverlust durch gamifizierte Zahlen**. Jedes Prinzip unten ist direkt im Code und in der Oberfläche verankert:

### 1.1 Subtractive Design (Adams et al., *Nature*, 2021)
- **Hintergrund:** Menschen neigen unter Problem- und Zeitdruck reflexartig zu additiven Lösungen (noch ein Feld, noch ein Badge, noch ein Widget) statt Ballast zu streichen. Im Gym zwischen schweren Sätzen ist die Arbeitsgedächtnis-Kapazität extrem begrenzt.
- **Umsetzung in `kilo`:**
  - Jeder Screen zeigt ausschließlich Elemente mit direktem Handlungsnutzen.
  - Keine Landingpage, kein Onboarding-Karussell: Die App öffnet direkt auf dem **Heute**-Screen mit sofort erreichbarem Start-Button.
  - Nicht benötigte Alltagslast (Gelenk-Tracking, Hantelscheiben-Rechner, riesige RIR-Kacheln, Satz-Switcher-Leiste) wurde konsequent gestrichen.
  - Im Übungs-Footer verbleiben exakt zwei flache Detail-Trigger (**`RIR`** als kompakte Einzeilen-Pill-Reihe und **`Notiz`**) sowie **`+ Satz`**.
  - Meta- und Erklärungstexte sind entfernt; Hintergründe erscheinen nur auf Wunsch hinter einem diskreten `(i)`.

### 1.2 Strikte Trennung von Ausführung & Analyse (Etkin-Effekt, 2016)
- **Hintergrund:** Das permanente Sichtbarmachen abstrakter Output-Metriken während einer freiwilligen Tätigkeit (z. B. Gesamt-Tonnage, Wochen-Defizite, Performance-Scores) verschiebt die Wahrnehmung psychologisch von intrinsischer Aktivität hin zu „Arbeit“ und senkt nachweislich die Trainingsfreude.
- **Umsetzung in `kilo`:**
  - Im gesamten [ActiveWorkoutView.tsx](file:///c:/Users/user/devbr/kilo/src/features/workout/ActiveWorkoutView.tsx) existieren **keine** Wochenvolumina, keine Gesamt-Tonnagen, keine Scores und keine Defizit-Anzeigen.
  - Sämtliche Charts, Volumen-Korridore, 1RM-Trends und Plateau-Analysen liegen strikt isoliert im Tab **Fortschritt**.

### 1.3 Self-Determination Theory (Deci & Ryan — Autonomie & Kompetenz)
- **Hintergrund:** Kontrollierende Sprache, unerwartetes Überschreiben eigener Eingaben oder erzwungene Automatismen erzeugen psychologische Reaktanz. Informatives Kompetenz-Feedback stärkt dagegen intrinsische Motivation.
- **Umsetzung in `kilo`:**
  - **Kein automatisches Live-Überschreiben:** Das Antippen von RIR verändert niemals ungefragt offene Folgesätze. Bei starker Überforderung (`0 Limit` bei `Ziel-RIR >= 2`) erscheint lediglich ein passiver, wegklickbarer Vorschlag (*„Satz war am Limit — nächsten Satz auf X kg reduzieren?“*).
  - Jeder Gewichts-, Rep-, Swap- und Deload-Vorschlag ist ein transparenter, mit 1 Tap überschreibbarer Default.
  - Ein Tap auf `(i)` an jeder Übung erklärt sachlich das *Warum* (inkl. `Gerätelimit (105 kg) erreicht — +1 Wdh. vorgeschlagen.`).
  - Kein Pflicht-RIR, keine Pflicht-Notizen, keine Zwangsdialoge am Workout-Ende.

### 1.4 Flow & Reaktionszeit-Schwellen (Csikszentmihalyi / Doherty-Schwelle)
- **Umsetzung in `kilo`:**
  - Satz abhaken (`✓`) führt zu einem sofortigen **Optimistic UI Update (< 100 ms)** inklusive Haptik und Timer-Start; das Schreiben in IndexedDB läuft asynchron im Hintergrund.
  - Korrekturen funktionieren ohne Modals über ein unaufdringliches **4-Sekunden-Undo-Banner** mit ablaufender Zeitlinie.

### 1.5 Fogg Behavior Model (B = MAP — Maximierung von Ability)
- **Umsetzung in `kilo`:**
  - **1-Tap-Workout-Start** direkt Above-the-Fold auf „Heute“.
  - Alle Sätze sind mit dem nächsten realistischen Ziel vorausgefüllt — bei regulärer Ausführung genügt **1 Tap auf `✓`** pro Satz.
  - Im Plan-Editor sind Trainingstage sofort sichtbar (Plan-Check standardmäßig eingeklappt), mit 1-Tap-Steppern (`−`/`+`) für Sätze und direktem Such-Sheet zum Hinzufügen eigener oder vorhandener Übungen.

### 1.6 Digital Nudging ohne Habituation (Caraban et al., CHI 2019)
- **Facilitate-Nudges** laufen lautlos im Hintergrund (kluge Defaults, automatische Sortierung, griffschonende Swaps nach hartem Sparring, Rep-Umstellung am Gerätelimit).
- **Reinforce-Nudges** erscheinen selten und ausschließlich bei echten Zustandswechseln (≥ 3 intensive Tage in Folge, Ermüdungs-Regression, Plateau, schwerer Beintag < 24 h vor BJJ) — immer wegklickbar.

### 1.7 Anti-Streak-Falle (What-the-Hell-Effekt, Cochran & Tesser)
- **Keine** Tages-Streaks, keine Flammen, keine Verlustmeldungen.
- Stattdessen **flexible Wochen- und rollierende 28-Tage-Konsistenz** mit neutraler Ausklammerung von Auszeiten (**Pause / Deload / Krank / Urlaub**).

### 1.8 Small-Area Hypothesis (Koo & Fishbach, *J. Consumer Research*)
- Bei `< 50 %` absolvierter Arbeitssätze zeigt der Fortschrittsbalken das **Erreichte** (`3 von 16 Sätzen geschafft`), ab `≥ 50 %` die kürzere **Restdistanz** (`Noch 6 Sätze bis zum Abschluss`).

### 1.9 Peak-End-Rule („Silver Lining“-Abschluss, Kahneman)
- Der [WorkoutSummaryView.tsx](file:///c:/Users/user/devbr/kilo/src/features/workout/WorkoutSummaryView.tsx) identifiziert 1–3 ehrliche, datenbasierte positive Signale (Bestwert, Last-/Rep-Steigerung, Hauptmuskelgruppe im Zielkorridor oder sauberer Abschluss).

---

## 2. Harte Streichliste (bewusst nicht implementiert bzw. entfernt)
- Kein Social-Feed, keine Leaderboards, keine Avatare, keine XP, Badges oder Streaks.
- Kein Gelenk-Tracking (`jointFlag`) und kein Hantelscheiben-Rechner (in v1.2 zugunsten maximaler Klarheit entfernt).
- Kein „Minimum-Dose“-Modus (ausschließlich gezielter Deload bei Ermüdung).
- Kein Schlaf-, Stimmungs-, Energie-, Kalorien-, Makro-, Wasser- oder Schritt-Tracking.
- Kein künstlicher Zielkorridor-Druck auf Nebengruppen (`Unterarme`, `Waden`, `Core`, `Adduktoren`, `Unterer Rücken`).
- Keine Pflichtabfragen, keine Scroll-Picker-Wheels, keine täglichen Push-Erinnerungen.

---

## 3. Visuelles Designsystem & UX-Prinzipien

### 3.1 Gestaltungsrichtung: Braun / Dieter Rams (Warmes Graphit + Signalorange-Details)
`kilo` folgt einer ruhigen, präzisen Instrumenten-Ästhetik statt generischer Dark-Mode-Templates:
- **Flache Struktur:** Vollbreite Sektionen auf warmem Graphit (`#141312`), getrennt durch feine `1px`-Haarlinien (`#2C2B27`) und großzügigen Weißraum.
- **Ohne Box-in-Box:** Rahmenlose Satznummern in `JetBrains Mono`, weiche Eingabeflächen (`#242320`) ohne harte Rahmen im Ruhezustand, schärfere präzise Radien (`rounded-lg` 8 px für Karten/primäre Buttons, `rounded-md` 6 px für Inputs/Chips).
- **Einzel-Fokus & Auto-Collapse:** Immer nur die aktuell aktive Übung erhält eine `2px`-Signalorange-Kante links; fertig abgehakte Übungen klappen automatisch auf eine kompakte Einzelzeile (`✓ Übung` · `3 × 80 kg`) zusammen.
- **Lokal gebündelte Offline-Typografie:** `Plus Jakarta Sans` (400–700, Überschriften mit `tracking-[-0.02em]`) für UI-Texte und `JetBrains Mono` (400–600, `tabular-nums`) ausschließlich für alle numerischen Werte — 100 % offline über Vite & Workbox precached.

### 3.2 C.R.A.P.-Regeln & Farbpalette (v1.5)
1. **Contrast (Warmes Graphit + Kreide-Weiß + Signalorange-Indikatoren):**
   - Canvas / App-Hintergrund: `#141312` (warmes Graphit, kein reines Schwarz)
   - Oberflächen / Karten / Header / Timer-Leiste: `#1C1B19`
   - Inputs / Sekundärflächen: `#242320`
   - Haarlinien & Trenner: `#2C2B27`
   - Primärtext & Primär-CTA-Fläche: **`#EDEAE4`** (Hover `#DDD9D0`, Text/Icons auf `#EDEAE4` in `#141312`)
   - Sekundärtext: `#918E86` (WCAG AA ≥ 4,5:1), Muted / Platzhalter: `#5E5C56`
   - **Signature-Akzent Signalorange (`#E85D2A`) — strikt sparsam an genau 4 Hardware-Indikatoren:**
     1. Punkt im Wortmarken-Logo `kilo.`
     2. `2px`-Fokuslinie links an der einen aktuell aktiven Übung im Workout
     3. `2px`-Fortschrittslinie am oberen Rand des laufenden Pausen-Timers und der Workout-Progressbar
     4. `2px`-Indikator am aktiven Bottom-Tab *(niemals als ausgefüllte Button-Fläche)*
   - **Warmes semantisches Grün (`#3FA36C`)** ausschließlich für abgehakte Sätze (`✓`) und Volumen-Balken im Zielkorridor (`10–16`).
   - **Gedämpftes Amber (`#D97706`)** ausschließlich für Timer `< 10 s` und dezente kleine Warn-Icons.
2. **Repetition:**
   - Einheitliches 5-Spalten-Raster (`Satz | Vorher | kg | Wdh. | ✓`) in jeder Übungskarte.
   - Einheitliche [VolumeCorridorList.tsx](file:///c:/Users/user/devbr/kilo/src/components/VolumeCorridorList.tsx) (Hauptmuskeln mit `0 | 10 | 16 | 20+`-Skala, weitere Muskeln eingeklappt hinter `Weitere Muskeln anzeigen ▾`) in Wochenvolumen-Vorschau und Fortschritt.
3. **Alignment:**
   - Einspaltiges Layout (`max-w-[480px]`), strenge linke Kante, primäre CTAs linksbündig mit rechtsbündigem Icon, durchgängig `font-mono tabular-nums` auf allen Zahlen.
4. **Proximity:**
   - Großzügiger Abstand zwischen Sektionen (`space-y-8` im Tab „Fortschritt“) und Übungen, enge Kopplung zusammengehöriger Kontrollen, ≥ 8 px (`gap-2`) zwischen Touch-Targets.

### 3.3 Mobile Ergonomie & Screen-Zonierung (Active Workout)
- **Oberer Bereich:** Ruhiger Kontext, Small-Area-Fortschrittsbalken (`2px` `#E85D2A`), Overflow-Menü (`Workout verwerfen` ausschließlich hier oben). Darunter rastet der kompakte **Sticky-Header** jeder Übungskarte bündig ein.
- **Bildschirmmitte:** Ruhige Inline-Satzmatrix ohne Box-in-Box mit ≥ 56 px Zeilenhöhe und 48×48 px Checkmark-Targets; abgeschlossene Übungen klappen automatisch zusammen.
- **Unterer Bereich (Sticky Daumen-Zone):** Im Leerlauf eine schmale Leiste (`Pause` + `1:00` / `2:30`); im aktiven Countdown große `JetBrains Mono`-Ziffern, `2px`-Fortschrittslinie und drei luftige 48-px-Daumen-Buttons (`-15s`, `+15s`, `Weiter`).
