# AGENTS.md

Anweisungen für Coding-Agents, die an diesem Repository arbeiten.

## Projekt

- **Geschmeidig**: statische Web-App (Vite, TypeScript) für kurze
  Mobilitätsroutinen im Büroalltag – Morgens, im Bett, tagsüber, abends,
  je Slot maximal etwa 5 Minuten.
- Deployment über GitHub Pages: `.github/workflows/deploy.yml` baut und
  deployed bei jedem Push auf `main`.
- Das Repository verwendet das SHA-256-Objektformat. GitHub Actions müssen
  daher aktuell gehalten werden (mind. `actions/checkout@v7`).

## Befehle

Voraussetzung ist Node 26 LTS; die Tests und Skripte nutzen die native
TypeScript-Unterstützung von Node.

```bash
npm install        # Abhängigkeiten installieren
npx playwright install --with-deps chromium # einmalig für Browser-Tests
npm run dev        # Daten konvertieren + Dev-Server
npm test           # Unit-Tests (node:test, native TypeScript-Ausführung)
npm run typecheck  # App, Tests, Skripte und Vite-Konfigurationen prüfen
npm run test:e2e   # Browser-Abläufe mit Playwright auf 127.0.0.1
npm run build      # Daten konvertieren + Produktions-Build nach dist/
npm run build:data # nur YAML validieren und nach JSON konvertieren
```

## Datenpflege (besonders wichtig)

- `data/wissensbasis.yaml` ist die einzige inhaltliche Quelle (72 Übungen,
  22 Quellen, Routinen, Sicherheitshinweise, Kernbotschaften).
- **Lizenz**: Niemals Texte aus externen Quellen wörtlich oder nahe an das
  Original übernehmen. Anleitungen, Hinweise und Botschaften immer eigenständig
  formulieren; die Quellen dienen nur als Nachweis. Eigene Grafiken verwenden.
- Nach jeder YAML-Änderung: `npm run build:data` und `npm test` ausführen.
  Der Build schlägt bei ungültigen Referenzen fehl – das ist beabsichtigt.
- `platzbedarf` nutzt ausschließlich die Werte aus `meta.platzbedarf_werte`.
  Übungen, die nur `boden`/`bett` brauchen, gehören nie in den Tagsüber-Slot.
- Übungs-IDs (MOR-, TAG-, ABE-, HIN-) sind stabil und werden nicht umbenannt.

## Code-Konventionen

- Sprache: Deutsch für UI-Texte, Commit-Messages und Dokumentation; in der
  App durchgehend Du-Form.
- Reine Logik ohne DOMzugriff in `src/rotation.ts` und `src/player.ts`,
  damit sie in Node testbar bleibt; Unit-Tests liegen in `tests/`, Browser-Tests
  in `e2e/`. Der Player (`src/player.ts`, `src/player-ui.ts`,
  `src/sound.ts`) spielt Übungen mit Countdown ab; die Dauern schätzt er
  aus dem Freitext-Feld `dauer` – Änderungen an der Schätzung gehören in
  `dauerInSekunden` plus Test.
- Zustand des Nutzers (Ausschlüsse, Verlauf, Statistik) nur im
  `localStorage`, kein Backend. Aktuelles Schema ist Version 2 unter
  `geschmeidig.v2`; `v1` wird in `src/storage.ts` migriert. Der Verlauf ist
  auf 90 Tage begrenzt. Schema-Änderungen nur mit Migration und Tests.
- Wake Lock wird in `src/wake-lock.ts` gekapselt und nur während des
  geöffneten Players angefordert. Nicht unterstützte oder abgelehnte
  Anforderungen dürfen die Wiedergabe nicht beeinträchtigen.
- Keine neuen Abhängigkeiten ohne Rücksprache.
- Kleine Commits mit einzeiliger deutscher Message. Der Repo-Eigentümer
  wünscht direkte Commits und Pushes auf `main`; Pull Requests sind nicht
  nötig.

## Deployment

- Voraussetzung: Im Repository unter **Settings → Pages → Source** muss
  **GitHub Actions** aktiviert sein.
- Der Base-Pfad `/geschmeidig/` steht in `vite.config.ts` und muss zum
  Repository-Namen passen.
- Nach dem Deployment liegt die App unter
  `https://<owner>.github.io/geschmeidig/`.
