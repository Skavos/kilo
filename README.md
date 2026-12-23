# kilo

**kilo** ist eine 100 % lokale **Offline-First Progressive Web App (PWA)** für ambitioniertes Krafttraining. Sie läuft ohne Account und ohne Backend direkt im Browser (gehostet über GitHub Pages) und wird auf dem Smartphone über „Zum Startbildschirm hinzufügen“ im Vollbild genutzt.

Alle Daten liegen lokal in der **IndexedDB** des Geräts (Single Source of Truth) und lassen sich jederzeit per 1-Tap als JSON oder CSV exportieren und wiederherstellen.

---

## Dokumentation

- **[docs/DESIGN.md](docs/DESIGN.md)**: Design „Hantelscheibe“, Wörter, was entfernt wurde und warum, Quellen. Maßgeblich seit v3.0.
- [docs/ARCHITECTURE_AND_ENGINES.md](docs/ARCHITECTURE_AND_ENGINES.md): Datenmodell und Berechnungen.

---

## Was Kilo kann (v3.0)

- **Heute:** die Woche als Hantelstange, das nächste Training als Scheibe, ein Knopf zum Starten. Verschieben, nachtragen, leichter trainieren.
- **Training:** Gewichte sind vorausgefüllt und steigen nach Plan. Ein großer Knopf hakt den Satz ab und startet die Pause. Reserve eintragen ist freiwillig. Übungen lassen sich tauschen oder später machen.
- **Fortschritt:** Zeitverlauf und Kraftlinien je Übung, Sätze pro Muskel, alle Wochen im Rückblick.
- **Plan:** mehrere Pläne, Assistent für 2 bis 6 Tage, eigene Übungen.
- **Sicherung in der eigenen Nextcloud:** geht von selbst, wenn Klarheit im selben Browser verbunden ist (Symbol oben auf „Heute“). Nur in eine Richtung, geladen wird nie von selbst. Kilo spricht selbst mit keinem Server, das macht Klarheits Seite `sichern.html` (`src/services/cloudSync.ts`).
- **Einstellungen:** Wochenziel, zweite Sportart (z. B. BJJ), Pausen und Töne, Studios, Sicherung, Übernahme aus FitNotes.

---

## Tech-Stack & Projektstruktur

- **Frontend:** React 19, TypeScript (`strict: true`), Vite 6, Tailwind CSS v4, `lucide-react` ; Schrift Archivo, lokal gebündelt
- **Datenbank:** IndexedDB via Dexie.js (`dexie`, `dexie-react-hooks`)
- **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, Manifest `#191816`, 100 % Offline-Precaching)
- **Tests:** Vitest (`src/engine/__tests__/`)

```text
src/
├── config/appConfig.ts        # Zentraler App-Name, Farben (#191816), Locale
├── types/domain.ts            # Alle Typen & Konstanten (Haupt-/Nebengruppen, maxWeightKg)
├── db/
│   ├── database.ts            # Dexie-Schema v1 (7 Tabellen)
│   └── seed.ts                # ~50+ Übungen (inkl. Adduktoren maxWeightKg: 105), 4-Tage-OK/UK-Plan
├── engine/                    # Reine, testbare Logik-Module ohne UI-Abhängigkeiten
│   ├── progression.ts         # DP, DDP, RIR-Auto, maxWeightKg, >12%-Wdh.-Pivot, Eigengewicht, Deload
│   ├── volume.ts              # Fraktionales Volumen (Haupt- vs. Nebengruppen), Wochenvolumen
│   ├── externalLoad.ts        # Automatische feste Termine & Ausnahme-Overrides
│   ├── workoutDraft.ts        # Sätze löschen
│   ├── swap.ts                # Tauschen, Vorziehen, 3-Tausch-Erkennung, Reihenfolge-Optimierer
│   ├── plateau.ts             # RIR-e1RM, Plateau vs. Ermüdung, Abschluss-Highlights
│   ├── strengthMap.ts         # Kraftlinien
│   ├── weekHistory.ts         # Wochen im Rückblick
│   ├── recovery.ts            # Ruhetag- & Sparring-Erholungshinweise
│   ├── planBuilder.ts         # Plan-Assistent
│   └── fitnotesImport.ts      # FitNotes-CSV-Parser, JSON-Backup/Restore, CSV-Export
├── design/                    # Tagesfarben, Scheibe, Stange
├── services/                  # Browser-Hardware-APIs mit graceful Fallback
│   ├── audio.ts               # Web Audio API Doppel-Sinuston
│   ├── haptics.ts             # Vibration API
│   ├── wakeLock.ts            # Screen Wake Lock API
│   └── notifications.ts       # Mitteilung „Pause vorbei“ über den Service Worker (Antippen: public/notification-click.js)
├── hooks/                     # Reactive Dexie-Queries & Timestamp-Timer
├── components/                # Layout, Sheet, VolumeCorridorList, ExercisePickerSheet, UndoBanner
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
