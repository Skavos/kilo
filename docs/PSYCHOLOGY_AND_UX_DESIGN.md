# Psychologische Architektur & UX-Design von „kilo“

Dieses Dokument beschreibt **warum** jede Funktion und jedes visuelle Detail in `kilo` genau so gestaltet ist. Es dient als Evaluationsgrundlage, um Design- und Verhaltensentscheidungen im realen Gym-Alltag kritisch zu prüfen.

---

## 1. Verhaltenspsychologische Wirkmechanismen

Trainings-Apps scheitern bei erfahrenen Trainierenden selten an fehlender Grundmotivation, sondern an **Eingabereibung**, **kognitiver Überlastung zwischen schweren Sätzen**, **Bevormundung** oder **Motivationsverlust durch gamifizierte Zahlen**. Jedes Prinzip unten ist direkt im Code und in der Oberfläche verankert:

### 1.1 Subtractive Design (Adams et al., *Nature*, 2021)
- **Hintergrund:** Menschen neigen unter Problem- und Zeitdruck reflexartig zu additiven Lösungen (noch ein Feld, noch ein Badge, noch ein Widget) statt Ballast zu streichen. Im Gym zwischen schweren Sätzen ist die Arbeitsgedächtnis-Kapazität extrem begrenzt.
- **Umsetzung in `kilo`:**
  - Jeder Screen zeigt ausschließlich Elemente mit direktem Handlungsnutzen.
  - Keine Landingpage, kein Onboarding-Karussell: Die App öffnet direkt auf dem **Heute**-Screen mit sofort erreichbarem Start-Button.
  - Zusatzwerkzeuge (RIR, Scheibenrechner, Gelenk-Flag, Notizen) sind im Workout standardmäßig eingeklappt (**Progressive Disclosure**).
  - Meta- und Erklärungstexte (z. B. architektonische Selbstbeschreibungen) wurden vollständig entfernt; vertiefende Erklärungen stehen nur bei Bedarf hinter einem diskreten `(i)`.

### 1.2 Strikte Trennung von Ausführung & Analyse (Etkin-Effekt, 2016)
- **Hintergrund:** Das permanente Sichtbarmachen abstrakter Output-Metriken während einer freiwilligen Tätigkeit (z. B. Gesamt-Tonnage, Wochen-Defizite, Performance-Scores) verschiebt die Wahrnehmung psychologisch von intrinsischer Aktivität hin zu „Arbeit“ und senkt nachweislich die Trainingsfreude.
- **Umsetzung in `kilo`:**
  - Im gesamten [ActiveWorkoutView.tsx](file:///c:/Users/user/devbr/kilo/src/features/workout/ActiveWorkoutView.tsx) existieren **keine** Wochenvolumina, keine Gesamt-Tonnagen, keine Scores und keine Defizit-Anzeigen.
  - Zu sehen sind ausschließlich der aktuelle Satz, der direkte Vorwert, die Zielwerte und der Pausen-Timer.
  - Sämtliche Charts, Volumen-Korridore, 1RM-Trends und Plateau-Analysen liegen strikt isoliert im Tab **Fortschritt**.

### 1.3 Self-Determination Theory (Deci & Ryan — Autonomie & Kompetenz)
- **Hintergrund:** Kontrollierende Sprache (*„Du musst heute trainieren!“*, erzwungene Pläne, nicht überschreibbare Automatismen) erzeugt psychologische Reaktanz. Informatives Kompetenz-Feedback stärkt dagegen intrinsische Motivation.
- **Umsetzung in `kilo`:**
  - Jeder Gewichts-, Rep-, Swap- und Deload-Vorschlag ist ein transparenter, mit 1 Tap überschreibbarer Default.
  - Auf **Heute** wird der nächste Tag der Rotation vorgeschlagen, aber jeder andere Trainingstag ist sofort per 1 Tap wählbar.
  - Ein Tap auf `(i)` an jeder Übung erklärt sachlich das *Warum* hinter dem Vorschlag (z. B. *„145 kg vorgeschlagen, weil alle 3 Sätze letzte Einheit mit 12 Reps @ 2 RIR geschafft wurden“*).
  - Kein Pflicht-RIR, keine Pflicht-Notizen, keine Zwangsdialoge am Workout-Ende.

### 1.4 Flow & Reaktionszeit-Schwellen (Csikszentmihalyi / Doherty-Schwelle)
- **Hintergrund:** Kognitiver Flow reißt bei Wartezeiten > 400 ms, Lade-Spinnern oder Bestätigungs-Modals ab.
- **Umsetzung in `kilo`:**
  - Satz abhaken (`✓`) führt zu einem sofortigen **Optimistic UI Update (< 100 ms)** inklusive Haptik und Timer-Start; das Schreiben in IndexedDB läuft asynchron im Hintergrund.
  - Fehlerhafte Eingaben werden nicht durch „Wirklich abhaken?“-Modals verhindert, sondern durch ein unaufdringliches **4-Sekunden-Undo-Banner** mit ablaufender Zeitlinie korrigierbar gemacht.

### 1.5 Fogg Behavior Model (B = MAP — Maximierung von Ability)
- **Hintergrund:** Bei ambitionierten Trainierenden ist Motivation vorhanden; entscheidend für langfristiges Tracking ist minimale Reibung (*Ability*).
- **Umsetzung in `kilo`:**
  - **1-Tap-Workout-Start** direkt Above-the-Fold auf „Heute“.
  - Alle Arbeits- und Aufwärmsätze sind intelligent mit dem nächsten realistischen Ziel vorausgefüllt.
  - Bei regulärer Ausführung genügt **1 einziger Tap auf `✓`** pro Satz — kein Tippen nötig.
  - Numerische Inputs öffnen direkt die mobile Zifferntastatur (`inputMode="decimal"` / `"numeric"`) und selektieren den Inhalt beim Fokus, sodass Überschreiben ohne Löschen funktioniert.

### 1.6 Digital Nudging ohne Habituation (Caraban et al., CHI 2019)
- **Hintergrund:** Häufige Push-Erinnerungen und tägliche Tipps führen binnen weniger Tage zur Abstumpfung (*Habituation*) oder zu Trotz.
- **Umsetzung in `kilo`:**
  - **Facilitate-Nudges** laufen lautlos im Hintergrund: kluge Standardwerte, automatische Sortierung, Ausblenden irrelevanter Optionen, automatische Priorisierung griffschonender Swaps nach hartem Sparring.
  - **Reinforce-Nudges** erscheinen selten und ausschließlich bei echten Zustandswechseln (z. B. ≥ 3 intensive Tage in Folge, Ermüdungs-Regression über ≥ 2 Einheiten, Plateau über 3–4 Einheiten, schwerer Beintag < 24 h vor geplantem BJJ-Termin) — immer sachlich und mit 1 Tap wegklickbar.
  - Keine täglichen Erinnerungs-Benachrichtigungen.

### 1.7 Anti-Streak-Falle (What-the-Hell-Effekt, Cochran & Tesser)
- **Hintergrund:** Starre Tages-Streaks brechen bei Krankheit, Urlaub oder Arbeitsspitzen zwangsläufig. Das Brechen eines Streaks löst empirisch den *What-the-Hell-Effekt* („Jetzt ist es eh egal“) und abrupte Abbrüche aus.
- **Umsetzung in `kilo`:**
  - **Keine** Tages-Streaks, keine Flammen, keine Verlustmeldungen.
  - Stattdessen eine **flexible Wochen- und rollierende 28-Tage-Konsistenz** (z. B. 4 Einheiten/Woche frei verteilbar).
  - Ein neutraler Auszeiten-Mechanismus (**Pause / Deload / Krank / Urlaub**) rechnet Pausentage sauber aus dem 28-Tage-Nenner heraus, sodass echte Erholung oder Krankheit die Quote niemals bestraft.

### 1.8 Small-Area Hypothesis (Koo & Fishbach, *J. Consumer Research*)
- **Hintergrund:** Menschen empfinden Motivation stärker durch den jeweils *kleineren* Bezugspunkt (den Anteil, bei dem jeder einzelne Schritt proportional größer wirkt).
- **Umsetzung in `kilo`:**
  - Bei `< 50 %` absolvierter Arbeitssätze zeigt der Fortschrittsbalken das **Erreichte** (`3 von 16 Sätzen geschafft`).
  - Ab `≥ 50 %` schaltet die Formulierung automatisch auf die kürzere **Restdistanz** um (`Noch 6 Sätze bis zum Abschluss`).

### 1.9 Peak-End-Rule („Silver Lining“-Abschluss, Kahneman)
- **Hintergrund:** Die rückblickende Bewertung einer gesamten Trainingseinheit wird überproportional vom emotionalen Höhepunkt und vom Abschluss geprägt.
- **Umsetzung in `kilo`:**
  - Der [WorkoutSummaryView.tsx](file:///c:/Users/user/devbr/kilo/src/features/workout/WorkoutSummaryView.tsx) identifiziert automatisch 1–3 ehrliche, datenbasierte positive Signale (z. B. neuer 1RM-Bestwert, +1 Rep gegenüber letzter Einheit, Muskelgruppe im 10–16-Zielkorridor, Deload sauber umgesetzt oder ehrlicher Abschluss-Fallback). Kein künstlicher Jubel, keine XP — nur echte Fakten.

---

## 2. Harte Streichliste (bewusst nicht implementiert)
- Kein Social-Feed, keine Leaderboards, keine Avatare, keine XP, Badges oder Streaks.
- Kein „Minimum-Dose“- oder „Leichtes-Workout“-Modus (ausschließlich gezielter Deload bei Ermüdung).
- Kein Schlaf-, Stimmungs-, Energie-, Kalorien-, Makro-, Wasser- oder Schritt-Tracking.
- Keine Pflichtabfragen pro Satz oder am Trainingsende.
- Keine Scroll-Picker-Wheels für Zahlen.
- Keine täglichen Push-Erinnerungen.

---

## 3. Visuelles Designsystem & UX-Prinzipien

### 3.1 Gestaltungsrichtung: Präzisions-Instrument statt KI-Standard
Typische generierte Fitness-UIs stapeln runde Schatten-Karten in runde Karten, nutzen zentrierte Hero-Texte, bunte Verläufe und dekorative Fülltexte. `kilo` folgt stattdessen einer ruhigen, funktionalen **Swiss-Instrument-Ästhetik** (inspiriert von kalibrierten Hantelscheiben und technischen Messgeräten):
- **Jeder Pixel hat eine Funktion:** Flache, vollbreite Sektionen auf `#0F172A`, getrennt durch klare `1px`-Haarlinien (`#334155/70`) und echten Weißraum.
- **Erhöhte Flächen (`#1E293B`) nur dort, wo Interaktion stattfindet:** Aktive Übungsblöcke im Training, Eingabefelder, primäre Trigger und der Sticky-Timer — niemals als dekorative Doppelrahmen (kein Card-in-Card).
- **Statuskodierung über linke 3px-Kante + Klartext/Icon:** Status wird niemals allein über Farbe kommuniziert (WCAG 2.2 AA).

### 3.2 C.R.A.P.-Regeln (Robin Williams)
1. **Contrast (Dark Slate statt Rein-Schwarz):**
   - Kein `#000000` (vermeidet Halation/Überstrahlung weißer Schrift unter hellem Studio-LED-Licht).
   - Palette:
     - Canvas: `#0F172A` (Slate 900)
     - Interaktive Surfaces: `#1E293B` (Slate 800)
     - Linien & Input-Rahmen: `#334155` (Slate 700)
     - Primärtext: `#F8FAFC` (Slate 50, Kontrast > 15:1)
     - Sekundärtext: `#94A3B8` (Slate 400, WCAG AA ≥ 4,5:1)
     - Aktiv / Fokus: `#38BDF8` (Sky 400 — Text auf Sky-Buttons stets in `#0F172A` für > 9:1 Kontrast)
     - Erledigt / Zielkorridor: `#22C55E` (Emerald 500)
     - Warnung / Timer < 10 s / Gelenk-Flag: `#F59E0B` (Amber 500)
2. **Repetition:**
   - Jede Übungskarte nutzt exakt dasselbe 5-Spalten-Raster (`Satz | Vorher | kg | Reps | ✓`).
   - Sowohl im Plan-Check als auch im Tab „Fortschritt“ kommt exakt dieselbe [VolumeCorridorList.tsx](file:///c:/Users/user/devbr/kilo/src/components/VolumeCorridorList.tsx) mit `0 | 10 | 16 | 20+`-Skala zum Einsatz.
3. **Alignment (Strenge linke Kante, nichts willkürlich zentriert):**
   - Einspaltiges Layout (`max-w-[480px]` auf Desktop sauber zentriert, intern streng linksbündig).
   - Primäre Buttons (`Training starten`, `Einheit abschließen`, `FitNotes-CSV importieren`) sind **linksbündig** mit rechtsbündigem Icon/Pfeil (`justify-between`).
   - Zahlenwerte in Tabellen, Balken und Timer nutzen durchgehend `font-variant-numeric: tabular-nums`, damit Ziffern vertikal fluchten und der Countdown nicht horizontal springt.
4. **Proximity:**
   - Großzügiger vertikaler Abstand zwischen Übungen (`space-y-5`) und Sektionen (`py-5` / `py-6`), enge Gruppierung zusammengehöriger Bedienelemente.
   - Mindestens 8 px Abstand (`gap-2`) zwischen benachbarten Touch-Zielen.

### 3.3 Mobile Ergonomie & Screen-Zonierung (Active Workout)
Orientiert an **Thumb Zone (Hoober)**, **Fitts's Law**, **Hick's Law** und **Miller's Law**:
- **Oberer Bereich (ruhiger Kontext & destruktive Aktionen):** Workout-Titel, Small-Area-Fortschrittsbalken, Overflow-Menü (`Workout verwerfen` existiert ausschließlich hier oben — niemals versehentlich mit dem Daumen erreichbar).
- **Bildschirmmitte (höchste Tipp-Präzision):** Inline-Satzmatrix mit ≥ 56 px Zeilenhöhe und 48×48 px Checkmark-Targets für schwitzige/zitternde Hände.
- **Unterer Bereich (Sticky Daumen-Zone):** Dauerhaft verankerter Pausen-Timer (ersetzt die Bottom-Navigation) mit 40 px `tabular-nums`-Ziffern (aus 2–3 Metern auf der Bank lesbar) sowie 48 px hohen Daumen-Buttons (`-15s`, `+15s`, `Weiter`). Bei `00:00` kombiniert die App einen **Ambient-Border-Pulse** am Displayrand mit Web-Audio-Ping und Vibration.
