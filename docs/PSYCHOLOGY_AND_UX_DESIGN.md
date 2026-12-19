# Psychologische Architektur & UX-Design von „kilo“ (v1.2)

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

### 3.1 Gestaltungsrichtung: Neutrales Präzisions-Instrument (ohne Tech-Blau)
`kilo` verzichtet bewusst auf blaustichige Dashboard-Paletten, Schatten-Stapel und Verläufe. Die ruhige **Neutral-Anthrazit + Salbeigrün**-Ästhetik wirkt sachlich, entspannt die Augen unter grellem Studio-Licht und lenkt den Fokus vollständig auf Gewicht, Wiederholungen und Pausenzeit:
- **Flache Struktur:** Vollbreite Sektionen auf `#111113`, getrennt durch klare `1px`-Haarlinien (`#2E2E36`) und großzügigen Weißraum.
- **Erhöhte Flächen (`#1A1A1E`, Hover `#222228`)** nur dort, wo Interaktion stattfindet (Übungskarten, Inputs, Timer-Bar).
- **Statuskodierung über linke 3px-Kante + Klartext/Icon** (WCAG 2.2 AA).

### 3.2 C.R.A.P.-Regeln & Farbpalette (v1.2)
1. **Contrast (Neutrales Anthrazit statt Rein-Schwarz — keine Halation):**
   - Canvas / App-Hintergrund: `#111113`
   - Interaktive Oberflächen / Inputs / Timer-Bar: `#1A1A1E`
   - Subtile Elevated- / Hover-Fläche: `#222228`
   - Haarlinien & Input-Rahmen: `#2E2E36`
   - Primärtext: `#F4F4F5` (Zinc 100)
   - Sekundärtext: `#9A9AA6` (kontrastsicher WCAG AA ≥ 4,5:1)
   - Primär-Akzent: **Mattes Salbeigrün `#84A98C`** (Hover `#95B89C`; Kontrast zu `#111113` > 7:1; Text & Icons auf `#84A98C` stets in `#111113`; dezente Flächen-Tints in `#84A98C` mit 12–15 % Opazität)
   - Erledigt / Hauptmuskeln „Im Ziel“: **Botanik-Grün `#52B788`** (Text/Icon `#111113`)
   - Hauptmuskeln unter 10 & informative Nebengruppen: ruhiges Neutralgrau (`#71717A` / `#52525B`)
   - Warnungen, Timer `< 10 s`, `Hartes Sparring` & Volumen `> 16`: gedämpftes **Amber `#F59E0B`**
2. **Repetition:**
   - Einheitliches 5-Spalten-Raster (`Satz | Vorher | kg | Reps | ✓`) in jeder Übungskarte.
   - Einheitliche zweigeteilte [VolumeCorridorList.tsx](file:///c:/Users/user/devbr/kilo/src/components/VolumeCorridorList.tsx) (Hauptmuskeln mit `0 | 10 | 16 | 20+`-Skala vs. informative Nebengruppen) in Plan-Check und Fortschritt.
3. **Alignment:**
   - Einspaltiges Layout (`max-w-[480px]`), strenge linke Kante, primäre CTAs linksbündig mit rechtsbündigem Icon, durchgängig `tabular-nums`.
4. **Proximity:**
   - Großzügiger Abstand zwischen Übungen (`space-y-5`), enge Kopplung zusammengehöriger Kontrollen, ≥ 8 px (`gap-2`) zwischen Touch-Targets.

### 3.3 Mobile Ergonomie & Screen-Zonierung (Active Workout)
- **Oberer Bereich:** Ruhiger Kontext, Small-Area-Fortschrittsbalken, Overflow-Menü (`Workout verwerfen` ausschließlich hier oben). Darunter rastet der kompakte **Sticky-Header** jeder Übungskarte bündig ein, sodass der Übungsname beim Scrollen stets zuordenbar bleibt.
- **Bildschirmmitte:** Inline-Satzmatrix mit ≥ 56 px Zeilenhöhe und 48×48 px Checkmark-Targets.
- **Unterer Bereich (Sticky Daumen-Zone):** Pausen-Timer mit großen `tabular-nums`-Ziffern, sauber gekürztem Übungsnamen (`truncate`) und drei luftigen 48-px-Daumen-Buttons (`-15s`, `+15s`, `Weiter`).
