# Geschmeidig

Web-App für kurze Mobilitätsroutinen im Büroalltag: Morgens, im Bett, tagsüber
am Arbeitsplatz und abends – je Slot höchstens etwa 5 Minuten. Gebaut mit Vite
und TypeScript, die Datenbasis liegt als YAML vor und wird beim Build
validiert und nach JSON konvertiert.

## Entwicklung

Voraussetzung ist Node 26 LTS.

```bash
npm install
npx playwright install --with-deps chromium # einmalig für Browser-Tests
npm run dev        # Daten konvertieren + Dev-Server
npm test           # Unit-Tests mit node:test
npm run typecheck  # App, Tests, Skripte und Vite-Konfigurationen prüfen
npm run test:e2e   # Browser-Abläufe mit Playwright auf 127.0.0.1
npm run build      # Daten konvertieren + Produktions-Build nach dist/
```

## Zustand und Statistik

- Der Nutzerzustand liegt versioniert unter `geschmeidig.v2` im localStorage;
  ein vorhandener `geschmeidig.v1`-Stand wird beim ersten Laden migriert.
- Der Verlauf wird auf die letzten 90 Kalendertage begrenzt. Die kumulierten
  Zähler für die gleichmäßige Rotation bleiben darüber hinaus erhalten.
- Registriert wird eine Übung beim Verlassen nach vorn – durch Countdown oder
  „Weiter“. „Stop“ und „Zurück“ zählen die aktuelle Übung nicht.

## Datenpflege

- `data/wissensbasis.yaml` ist die einzige inhaltliche Quelle (72 Übungen,
  22 Quellen, Routinen-Logik, Sicherheitshinweise, Kernbotschaften).
- `scripts/build-data.ts` validiert beim Build: eindeutige IDs, bekannte
  Quellen-Referenzen, bekannte Übungs-IDs in den Routinen, die Übungsanzahl,
  `platzbedarf`-Werte gegen das Vokabular aus `meta.platzbedarf_werte` sowie
  die Büro-Eignung aller Übungen im Tagsüber-Slot.
- Alle Anleitungs-, Hinweis- und Botschafter-Texte sind eigenständige
  Formulierungen. Die genannten Quellen dienen nur als Nachweis; Bewegungen
  selbst sind nicht schutzfähig. Eigene Grafiken verwenden.
- `platzbedarf` nutzt nur die Werte aus `meta.platzbedarf_werte`. Übungen, die
  ausschließlich `boden`/`bett` brauchen, erscheinen nie im Tagsüber-Slot.

## Deployment (GitHub Pages)

Der Workflow `.github/workflows/deploy.yml` führt bei jedem Push auf `main`
Unit-Tests, Typechecks, Produktions-Build und Playwright-Browser-Tests aus und
deployed anschließend nach GitHub Pages. Einmalig im Repository unter
**Settings → Pages → Source** die Option **GitHub Actions** aktivieren.
Die App liegt dann unter `https://<owner>.github.io/geschmeidig/` (der
Base-Pfad ist in `vite.config.ts` auf `/geschmeidig/` eingestellt).

## Funktionsumfang (MVP)

- Vier Modi: Morgens, Morgens im Bett, Tagsüber, Abends
- Feste Basis plus rotierende Übungen, keine Wiederholung vom Vortag,
  möglichst gleichmäßige Durchrotation des Pools
- Theraband-Schalter (TAG-39 erst mit Band), Ausschluss einzelner Übungen
- Anzeige mit Vorab-Hinweisen, Atem-Cues, Quellen je Übung,
  Sicherheitssatz und Kernbotschaft des Tages
- Übungs-Player: „Routine abspielen“ oder „Ab hier abspielen“ startet eine
  Vollbild-Ansicht, die die Übungen nacheinander mit Countdown abspielt
  (Dauer aus dem `dauer`-Feld geschätzt), mit Pause, Stop, Zurück und
  Weiter, 5 Sekunden Übergang zwischen den Übungen sowie optionalen
  Signaltönen (WebAudio) und gekürzten Sprachansagen (SpeechSynthesis,
  Deutsch; Name, Dauer und Kernaussagen bis zur Satzgrenze, siehe
  `ansageTextFuer` in `src/sound.ts`)
- Wake Lock hält das Display während des geöffneten Players nach Möglichkeit
  wach. Browser ohne Unterstützung oder mit abgelehnter Anforderung fallen
  ohne Fehlermeldung auf die bisherige Darstellung zurück.
- Ton-Einstellungen **vor dem Start**: Im Einstellungsbereich lassen sich
  die Signale einzeln schalten (Startton, Countdown-Piepser, Endsignal,
  Übungswechsel, Fertig-Melodie, Pause) sowie Sprachansagen; die Auswahl
  wird gespeichert. Ein **Testton-Button** spielt eine Demo unabhängig von
  den Einstellungen, um den Audio-Pfad des Geräts zu prüfen. Im Player gibt
  es zusätzlich einen Stumm-Schalter. Hinweis für iOS: Der Hardware-
  Stummschalter dämpft WebAudio-Töne, nicht aber Sprachansagen
- Zustand (Ausschlüsse, Verlauf, Statistik) lokal im Browser (localStorage)
