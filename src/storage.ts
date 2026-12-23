// Persistenz des Nutzer-Zustands im localStorage des Browsers.

import { STANDARD_TOENE } from './sound.ts';
import type { Gezeigt, NutzerZustand, TonKey, Verlauf } from './types.ts';

const SCHLUESSEL = 'geschmeidig.v1';

function frischerZustand(): NutzerZustand {
  return {
    ausgeschlossen: [],
    hatBand: false,
    verlauf: {},
    gezeigt: {},
    toene: { ...STANDARD_TOENE },
    sprache: false,
    stumm: false,
  };
}

function istObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

function istStringArray(wert: unknown): wert is string[] {
  return Array.isArray(wert) && wert.every((eintrag) => typeof eintrag === 'string');
}

function validiereVerlauf(wert: unknown): Verlauf {
  if (!istObjekt(wert)) return {};
  const verlauf: Verlauf = {};
  for (const [slot, tage] of Object.entries(wert)) {
    if (!istObjekt(tage)) continue;
    const gueltigeTage: Record<string, string[]> = {};
    for (const [datum, ids] of Object.entries(tage)) {
      if (istStringArray(ids)) gueltigeTage[datum] = ids;
    }
    verlauf[slot] = gueltigeTage;
  }
  return verlauf;
}

function validiereGezeigt(wert: unknown): Gezeigt {
  if (!istObjekt(wert)) return {};
  const gezeigt: Gezeigt = {};
  for (const [id, eintrag] of Object.entries(wert)) {
    if (!istObjekt(eintrag)) continue;
    if (typeof eintrag.anzahl !== 'number' || eintrag.anzahl < 1) continue;
    gezeigt[id] = {
      anzahl: eintrag.anzahl,
      zuletzt: typeof eintrag.zuletzt === 'string' ? eintrag.zuletzt : '',
    };
  }
  return gezeigt;
}

// gueltigeUebungsIds: optionaler Set bekannter Übungs-IDs; unbekannte IDs in
// "ausgeschlossen" werden dann verworfen (z. B. nach Datenpflege umbenannt).
export function ladeZustand(gueltigeUebungsIds: ReadonlySet<string> | null = null): NutzerZustand {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return frischerZustand();
    const geladen: unknown = JSON.parse(roh);
    if (!istObjekt(geladen)) return frischerZustand();
    const gespeicherteAusschluesse = geladen.ausgeschlossen;
    const ausgeschlossen = istStringArray(gespeicherteAusschluesse)
      ? gespeicherteAusschluesse.filter(
          (id) => gueltigeUebungsIds === null || gueltigeUebungsIds.has(id),
        )
      : [];
    const toene = { ...STANDARD_TOENE };
    const geladeneToene = geladen.toene;
    if (istObjekt(geladeneToene)) {
      for (const key of Object.keys(STANDARD_TOENE) as TonKey[]) {
        const wert = geladeneToene[key];
        if (typeof wert === 'boolean') toene[key] = wert;
      }
    }
    return {
      ausgeschlossen,
      hatBand: typeof geladen.hatBand === 'boolean' ? geladen.hatBand : false,
      verlauf: validiereVerlauf(geladen.verlauf),
      gezeigt: validiereGezeigt(geladen.gezeigt),
      toene,
      sprache: typeof geladen.sprache === 'boolean' ? geladen.sprache : false,
      stumm: typeof geladen.stumm === 'boolean' ? geladen.stumm : false,
    };
  } catch {
    // Privater Modus o. ä.: Die App funktioniert weiter, nur ohne Gedächtnis.
    return frischerZustand();
  }
}

export function speichereZustand(zustand: NutzerZustand): void {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
  } catch {
    // Privater Modus o. ä.: Die App funktioniert weiter, nur ohne Gedächtnis.
  }
}
