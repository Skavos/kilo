# Kilo – UX- und Verhaltens-Evaluation (Dezember 2026)

> Stand vor v3.0. Für Aussehen, Wörter und Funktionsumfang gilt [DESIGN.md](DESIGN.md).

Geprüft gegen die Kriterien aus „UX- und App-Design für mobile Apps: was belegt ist und warum“
(Krug, Norman, Nielsen, Fitts/Hick, Hoober, WCAG, Fogg, SDT, Lally, Sharif & Shu, Milkman, Peak-End).

## Wie geprüft wurde

- **Code-Durchsicht** aller Screens und der Logik in `src/engine`.
- **Cognitive Walkthrough** der fünf Kernaufgaben in der echten App (Chromium, 412 px und 360 px breit):
  drei simulierte Trainingswochen, ein verpasster Tag, danach drei Wochen Pause und Rückkehr.
- **Kontrast** aller wichtigen Farbpaare nachgerechnet (WCAG-Formel).
- **Lighthouse** (Mobil-Profil, Produktions-Build).
- **Große Schrift** als Näherung: alle Schriftgrößen ×1,5 und ×2 per Skript.

Grenzen: Das ist eine Ein-Personen-Prüfung ohne echte Nutzer. Nach Nielsen findet eine Person allein etwa ein Drittel der Probleme.
TalkBack und die Android-Schriftskalierung wurden nicht am Gerät getestet. Der Prüfplan dafür steht unten.

## Kernaufgaben: Tipps vorher → nachher

| Kernaufgabe | Vorher | Jetzt |
| :--- | :--- | :--- |
| Training starten | 1 Tipp („Training starten“) | unverändert 1 Tipp |
| Satz wie geplant eintragen | 1 Tipp auf ✓ in der Zeile; die Zeile wandert nach unten, ab und zu scrollen | 1 Tipp auf **„Satz fertig“** unten, 56 px, immer an derselben Stelle; der nächste Satz rückt von selbst ins Bild |
| Satz mit 2 Wdh. weniger | ca. 5 Tipps (Feld, 2× löschen, Zahl, ✓) und Tastatur | **3 Tipps** (2× `−`, „Satz fertig“), ohne Tastatur |
| Eine Gewichtsstufe mehr | ca. 6–8 Tipps über die Tastatur | **2 Tipps** (`+`, „Satz fertig“) mit echter Gerätestufe |
| Übung tauschen | 3 Tipps (… → Tauschen → Übung) | unverändert |
| Einheit beenden | 1 Tipp, ohne Hinweis auf offene Sätze | 1 Tipp, der Knopf nennt offene Sätze („5 Sätze offen“) |
| Fortschritt ansehen | 1 Tipp (Tab „Fortschritt“) | unverändert |

## Ergebnis nach Kriterien

**Grün = erfüllt, geändert = in diesem Schritt angepasst.**

| Kriterium | Befund |
| :--- | :--- |
| Selbsterklärend, Sprache der Nutzer (Krug, Nielsen 2) | Erfüllt. Deutsch, kurz, ohne Entwicklerbegriffe. „RIR“ und „1RM“ bleiben als gängige Fachkürzel für Kraftsportler. |
| Status sichtbar, Feedback < 100 ms (Nielsen 1, Norman) | Erfüllt. Abhaken ist sofort sichtbar. **Geändert:** Der Knopf unten zeigt vor dem Tippen, was gespeichert wird („Satz 2 fertig · 140 kg × 11“). |
| Kontrolle & Rückgängig (Nielsen 3) | Erfüllt. Löschen und Verwerfen mit 4-s-Rückgängig, Abhaken mit 1 Tipp umkehrbar. **Geändert:** „Einheit abschließen“ nennt offene Sätze statt stumm zu beenden. |
| Fitts, Daumenzone, Zielgrößen (Hoober, Parhi, 48 dp) | **Geändert.** „Satz fertig“ jetzt 56 px groß unten. `−`/`+` 56 × 52 px. Fast alle anderen Ziele sind ≥ 44 px. |
| Hick: eine Hauptaktion pro Screen | Erfüllt. Ein grüner Knopf pro Screen. Seltenes liegt im „…“-Menü. |
| Wiedererkennen statt Erinnern | Erfüllt. Gewicht und Wdh. sind aus der Steigerungslogik vorausgefüllt, die Spalte „Vorher“ zeigt das letzte Mal. |
| Kontrast (WCAG) | Text überall ≥ 5,3:1 (Primärtext 17,8:1, Sekundärtext 6,0–7,6:1, Text auf Grün 8,6:1). Einzige Schwäche: Der Rahmen der Satznummer hat 1,9:1. Die Nummer selbst ist gut lesbar, der Rahmen ist nur Deko. |
| Lighthouse | Performance 97, Barrierefreiheit 100 (vorher 93: Wochenstreifen war als Liste ohne Listeneinträge markiert, behoben), Best Practices 100. CLS 0. |
| Große Schrift | Kein seitliches Überlaufen. **Geändert:** Die untere Leiste bricht bei großer Schrift jetzt um, statt abzuschneiden. Im Wochenstreifen werden die Kürzel („OK 1“) bei 200 % gekürzt, die Wochentage bleiben lesbar. |
| Wake Lock, Pause-Timer automatisch, offline | Erfüllt. |
| Fortschritt in der Einheit (Zielgradient) | Erfüllt („3 / 23 Sätze“, gegen Ende „Noch 2 Sätze bis zum Abschluss“). **Geändert:** dazu „noch N Übungen“. |
| Wochenziel statt Tagesserie (Lally, Silverman & Barasch) | Erfüllt. Keine Tages-Streaks, Wochenziel „1 / 4“, eingetragene Pausen zählen nicht. |
| Fresh Start (Dai, Milkman & Riis) | **Geändert.** Die Aktivitätsquote rechnet nach ≥ 14 Tagen Lücke ab der Rückkehr („Seit Rückkehr“). Vorher stand nach drei Wochen Pause wochenlang „19 %“ auf dem Startscreen. |
| Wiedereinstieg belohnen (Milkman 2021) | **Geändert.** Nach ≥ 14 Tagen Pause: „Schön, dass du wieder da bist.“ mit dem Angebot „Leichter Einstieg“ (weniger Sätze, etwa 10 % weniger Gewicht). Der Abschluss würdigt zuerst „Zurück im Training“. Vorher gab es keinerlei Reaktion, und die Vorgaben liefen nach der Pause einfach vom letzten Training aus weiter. |
| Kompetenz zeigen (SDT) | Erfüllt. Bestwerte und Steigerungen am Ende, Kraftverlauf je Übung, Wochenvolumen je Muskel, nur Vergleich mit sich selbst. |
| Gutes Ende (Peak-End) | Highlights waren schon da. **Geändert:** „Nächstes Mal“ mit nächster Einheit („Unterkörper 1 · morgen“) und, falls geplant, einer konkreten Steigerung. Das ist ein Wenn-dann-Plan für das nächste Training. |
| Feste Trainingstage (Wenn-dann-Plan) | Erfüllt. Wochentage pro Trainingstag in „Pläne“, Abweichen nur über „Verschieben“. |
| Autonomie, keine Schuld (SDT, Dark Patterns) | Erfüllt. Alle Vorschläge sind abwählbar. Verpasstes bleibt „offen“ statt rot, keine Badges, keine Bestenliste. |

## Bewusst nicht geändert

- **Joker-Tage (Sharif & Shu):** Joker schützen eine Serie. Kilo hat bewusst keine Serie, also gibt es nichts zu schützen.
  Ein weiterer Begriff würde nur Erklärung brauchen. Eine Woche mit 3 von 4 Einheiten wird nirgends als „gescheitert“ markiert.
- **Hörbuch/Podcast nur fürs Training (Temptation Bundling):** Das gehört nicht in eine Offline-Tracking-App und lässt sich mit einer Playlist selbst lösen.
- **Eigene Liste persönlicher Rekorde:** Bestwerte stehen im Abschluss und im Kraftverlauf. Eine zusätzliche Liste wäre ein weiterer Bereich ohne klaren neuen Nutzen.
- **Rahmen der Satznummer heller machen:** Das würde die ruhige Matrix unruhiger machen. Die Nummer selbst ist ausreichend kontrastreich.

## Was nur mit echten Menschen geht

1. **3 Personen**, die Kilo nicht kennen, je 5 Aufgaben: Training starten, Satz mit weniger Wdh. eintragen, Übung tauschen, Einheit beenden, Bestwert finden.
   Nichts erklären, laut denken lassen, den **ersten Tipp** notieren. Nach jeder Aufgabe **SEQ** (1–7), am Ende **SUS**.
2. **Am S24 FE:** TalkBack einmal durch ein Training, Android-Schriftgröße auf Maximum, einmal draußen bei Sonne.
3. **2 Wochen Tagebuch** zur eigenen Nutzung: Wo hat es gehakt? Habe ich „Satz fertig“ unten oder das ✓ in der Zeile benutzt?
4. **Nach 4 Wochen:** Bin ich noch dabei? Fühle ich mich nach dem Training klarer oder gestresster? Nicht die Nutzungsdauer messen.
