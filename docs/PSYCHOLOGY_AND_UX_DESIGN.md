# Psychologische Architektur & UX-Design von „kilo“ (v2.2)

> Stand vor v3.0. Für Aussehen, Wörter und Funktionsumfang gilt [DESIGN.md](DESIGN.md).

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

### 3.1 Gestaltungsrichtung: Klassische native Fitness-App (SEEV-Modell, Nudging & C.R.A.P.)
`kilo` orientiert sich bewusst an ruhigen, bewährten nativen Trainings-Apps (Stil: Strong / FitNotes / iOS Dark Mode) und kalibriert Präsenz & Größe streng nach Alltagshäufigkeit (SEEV: *Salience, Effort, Expectancy, Value*):
- **Eine einzige native Systemschrift:** `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif` mit `tabular-nums` auf Zahlen und großzügiger Lesbarkeit (Seitentitel `25–26 px`, Übungstitel `19 px`, Eingaben `18 px` bei `48 px` Höhe, Text/Buttons `15–16 px`, Sekundärtext mind. `13 px`).
- **SEEV auf „Heute“ & im Active Workout:**
  - *Nach erledigtem Training:* Da zweimaliges Training am selben Tag fast nie vorkommt, gehört der Hero den echten **Workout-Stats** (`Sätze`, `Übungen`, `+Gesteigert`/`Minuten`) samt ehrlichem Motivationssatz — der nächste Tag steht nur noch leise als 1-Zeilen-Ausblick darunter.
  - *Vor einem offenen Training:* Maximal 1 positiver, datenbasierter Nudge (Wochenziel-Endspurt `Noch 1 Einheit bis zum Wochenziel` oder konkrete geplante Gewichtssteigerung), diskrete Wochen-Segmente in `Aktivität` (Goal Gradient) und ruhige Text-Links für seltene Optionen (`Deload`, `Verschieben`).
  - *Im Active Workout:* Die am häufigsten genutzten Targets (`kg`, `Wdh.`, `✓`) sind am größten (`48–50 px`), genau EIN Fokus-Satz (chronologisch der erste offene Satz, Warm-ups inklusive) trägt einen `2px`-Streifen links und einen neutralen offenen Check-Button, jeder abgehakte Satz eine ruhig grüne Zeile mit grünem Haken, der Header zeigt im Endspurt grün `Noch 2 Sätze bis zum Abschluss`, und `Einheit abschließen` leuchtet erst bei 100 % Abschluss satt grün.
- **Flach & ohne Box-in-Box:** Keine äußeren Rahmenkarten um Übungen im Workout, keine verstreuten `(i)`-Buttons (Begründungen stehen ruhig oben im 2×2-`...`-Menü der Übung), antippbarer `Mo–So`-Wochenstreifen + BJJ-Nachtragen; Verschieben nur über den Button „Verschieben“ (kein Drag & Drop).
- **Eigengewicht ohne `0`-kg-Rauschen:** Bei reinen Eigengewichts-Übungen wird die `kg`-Spalte ausgeblendet und nur bei Bedarf über `+ Zusatzgewicht` eingeblendet.

### 3.2 C.R.A.P.-Regeln & Farbpalette (v2.1)
1. **Contrast (Neutrales Dark-Mode-Anthrazit + EIN eindeutiger grüner Akzent `#22C55E`):**
   - Canvas / App-Hintergrund: `#0D0D0F`
   - Subtile Eingabefelder & Sekundärflächen: `#18181B`
   - Aktive Input-Fläche (nächster offener Satz): `#242429`
   - Feine Trennlinien: `#26262B`
   - Primärtext: `#F5F5F7`, Sekundärtext & Labels: `#A1A1AA` (nie dunkler als `#8E8E93` für gedämpfte Icons/Tabs; `#71717A` ist verboten), erledigte Sätze: `#A1A1AA`
   - **Farb-Budget Grün (`#22C55E`):** pro Screen/Modal maximal EIN vollflächiger Primär-CTA (`btn-primary`: `Training starten`, `Einheit abschließen`, `Speichern`, `Vorschau erzeugen`, `Plan aktivieren`, `Zurück zu Heute`) plus echte Toggle-Switches. Alle ausgewählten Segmente/Tabs/Chips nutzen das zentrale Token `seg-on` (`#26262C`, Text `#F5F5F7`, Kontur `#22C55E` 60 %), neutrale Aktionen `btn-secondary`. Destruktive/Sperr-Aktionen sind nie grün. Grün-Tint nur für abgehakte Sätze, Wochenstreifen-Auswahl und den Zielkorridor `10–16`.
   - **Amber (`#F59E0B`)** ausschließlich für Timer `< 10 s` und dezente Warn-Icons.
2. **Repetition („Gleiches gleich, Unterschiedliches unterschiedlich“) & null horizontales Abschneiden:**
   - Vollbreiter 7-Spalten-Wochenstreifen (`Mo–So`, `grid-cols-7`), 2×2-Raster im Workout-`...`-Menü (`grid-cols-2`), 3-Tab-Bottom-Navigation plus einheitliches Zahnrad-Icon oben rechts für Einstellungen.
3. **Alignment:**
   - Einspaltiges Layout (`max-w-[480px]`), strenge linke Kante, primäre CTAs linksbündig mit rechtsbündigem Icon, durchgängig `tabular-nums`.
4. **Proximity:**
   - Großzügiger Abstand zwischen Übungen (`py-5`) und Sektionen (`space-y-8`), enge Kopplung zusammengehöriger Kontrollen, ≥ 8 px zwischen Touch-Targets.

### 3.3 Mobile Ergonomie & Screen-Zonierung (Active Workout)
- **Oberer Bereich:** Ruhiger Kontext (`Tag` + `2 / 21 Sätze` ohne Fortschrittsbalken), Overflow-Menü (`Training verwerfen` ausschließlich hier oben). Darunter rastet der flache **Sticky-Übungskopf** bündig ein.
- **Bildschirmmitte:** Flache, vollbreite Satzmatrix auf `#0D0D0F` mit `54 px` Zeilenhöhe, SEEV-Salienz auf dem nächsten offenen Satz, schlichtem Text-Footer (`RIR · Notiz` | `+ Satz`) und Auto-Collapse nach Abschluss.
- **Unterer Bereich (Sticky Daumen-Zone):** Großer grüner Knopf `✓ Satz 2 fertig · 140 kg × 11` (56 px, immer an derselben Stelle) für den aktuellen Satz; darüber bei laufender Pause ruhige Ziffern (`2:30`) mit `−15s`, `+15s` und `Beenden`. Ohne Pause links daneben `Pause` (startet die Pause der aktuellen Übung). Bei 100 % Abschluss verschwindet die Leiste, `Einheit abschließen` ist dann der einzige grüne CTA; vorher nennt der Knopf die offenen Sätze (`5 Sätze offen`) statt eines Bestätigungsdialogs.

## Sprache & Vorziehen (Ergänzung)

- **Begriffe:** Deutsch, schlicht, ohne Floskeln. Englisch nur für etablierte Fachkürzel (RIR, 1RM) und Übungen ohne gängigen deutschen Namen (Hip Thrust, Face Pull, Pallof Press). „Deload“ heißt **Entlastung**, „Plateau“ heißt **Stillstand**.
- **Übungsnamen:** Muster „Übung [Variante] (Gerät)“, z. B. *Rudern sitzend (Kabel)*, *Seitheben (Kurzhantel)*. Zentrale Quelle: `src/db/exerciseNames.ts` (Seed, DB-Migration v3, Backup-Restore, FitNotes-Aliase). Vom Nutzer umbenannte Übungen bleiben unangetastet.
- **Nächstes Training:** immer der nächste Tag im Plan – ein durchschaubarer Mechanismus, keine versteckte Umsortierung.
- **Vorziehen:** wird nur angeboten, wenn gestern (oder heute) nicht dieselbe Körperregion trainiert wurde (gleiche Regel wie im Plan-Assistenten). Sonst steht dort ruhig: „Gestern schon Oberkörper trainiert – heute besser Pause.“

## Wochenplan: einmal festlegen, nur bei Bedarf abweichen

- **Normalfall:** Reihenfolge und Wochentage legst du einmal unter *Pläne* fest (Wenn-dann-Plan: feste Tage erhöhen die Umsetzung).
- **Abweichen:** nur über den Button „Verschieben“. Er zeigt nur heute und die kommenden Tage dieser Woche, jeweils mit Belegung („UK 2“ / „frei“); ein belegter Tag wird getauscht. Kein Drag & Drop mehr (versteckte Geste, kleine Ziele, doppelter Weg).
- **Verpasst = offen, nicht weg:** An einem Ruhetag zeigt *Heute* zuerst das älteste verpasste Training dieser Woche („Offen seit Di · Heute nachholen“), sofern es nicht dieselbe Körperregion wie gestern trifft. Mit der neuen Woche verfällt es still – keine Schuld, die sich aufstaut.

## Übungsreihenfolge im Workout

- Umsortieren passiert **an der Übung, die man meint** (Erwartung des Nutzers): offene spätere Übung → „…“ → **Jetzt machen** (rückt vor die aktuelle Übung), aktuelle Übung → **Später machen** (Maschine belegt; tauscht mit der nächsten offenen). Ein Vorermüdungs-Hinweis erscheint ruhig im selben Menü.

## Evaluation Dezember 2026

Die Prüfung gegen die UX- und Verhaltenskriterien steht in [UX_EVALUATION.md](UX_EVALUATION.md). Daraus umgesetzt:
große `−`/`+` am aktuellen Satz, „Satz fertig“ unten in der Daumen-Zone, Wiedereinstieg nach ≥ 14 Tagen Pause,
Neustart der Aktivitätsquote ab der Rückkehr, „Nächstes Mal“ auf dem Abschluss-Screen, „noch N Übungen“ im Workout-Kopf.
