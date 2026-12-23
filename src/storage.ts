// Persistenz des Nutzer-Zustands im localStorage des Browsers.

import { STANDARD_TOENE } from './sound.ts';
import type { Gezeigt, NutzerZustand, TonKey, Verlauf } from './types.ts';

export const SCHEMA_VERSION = 2;
export const VERLAUF_RETENTION_TAGE = 90;

const SCHLUESSEL = 'geschmeidig.v2';
const LEGACY_SCHLUESSEL = 'geschmeidig.v1';

function heuteISO(): string {
  const jetzt = new Date();
  const monat = String(jetzt.getMonth() + 1).padStart(2, '0');
  const tag = String(jetzt.getDate()).padStart(2, '0');
  return `${jetzt.getFullYear()}-${monat}-${tag}`;
}

function istDatumISO(wert: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(wert)) return false;
  const datum = new Date(`${wert}T12:00:00Z`);
  return !Number.isNaN(datum.getTime()) && datum.toISOString().slice(0, 10) === wert;
}

function frischerZustand(): NutzerZustand {
  return {
    version: SCHEMA_VERSION,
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
      if (istDatumISO(datum) && istStringArray(ids)) gueltigeTage[datum] = ids;
    }
    if (Object.keys(gueltigeTage).length > 0) verlauf[slot] = gueltigeTage;
  }
  return verlauf;
}

function validiereGezeigt(wert: unknown): Gezeigt {
  if (!istObjekt(wert)) return {};
  const gezeigt: Gezeigt = {};
  for (const [id, eintrag] of Object.entries(wert)) {
    if (!istObjekt(eintrag)) continue;
    if (typeof eintrag.anzahl !== 'number' || eintrag.anzahl < 1) continue;
    const zuletzt = eintrag.zuletzt;
    gezeigt[id] = {
      anzahl: eintrag.anzahl,
      zuletzt: typeof zuletzt === 'string' && istDatumISO(zuletzt) ? zuletzt : '',
    };
  }
  return gezeigt;
}

function istBekannt(id: string, gueltigeUebungsIds: ReadonlySet<string> | null): boolean {
  return gueltigeUebungsIds === null || gueltigeUebungsIds.has(id);
}

function bereinigeVerlauf(
  verlauf: Verlauf,
  gueltigeUebungsIds: ReadonlySet<string> | null,
  datumHeute: string,
): Verlauf {
  const grenzDatum = new Date(`${datumHeute}T12:00:00Z`);
  grenzDatum.setUTCDate(grenzDatum.getUTCDate() - (VERLAUF_RETENTION_TAGE - 1));
  const grenzwert = grenzDatum.toISOString().slice(0, 10);
  const bereinigt: Verlauf = {};
  for (const [slot, tage] of Object.entries(verlauf)) {
    const gueltigeTage: Record<string, string[]> = {};
    for (const [datum, ids] of Object.entries(tage)) {
      if (datum < grenzwert || datum > datumHeute) continue;
      const bekannteIds = ids.filter((id) => istBekannt(id, gueltigeUebungsIds));
      if (bekannteIds.length > 0) gueltigeTage[datum] = bekannteIds;
    }
    if (Object.keys(gueltigeTage).length > 0) bereinigt[slot] = gueltigeTage;
  }
  return bereinigt;
}

function bereinigeZustand(
  zustand: NutzerZustand,
  gueltigeUebungsIds: ReadonlySet<string> | null,
  datumHeute: string,
): NutzerZustand {
  const gezeigt = Object.fromEntries(
    Object.entries(zustand.gezeigt).filter(([id]) => istBekannt(id, gueltigeUebungsIds)),
  );
  return {
    ...zustand,
    version: SCHEMA_VERSION,
    ausgeschlossen: zustand.ausgeschlossen.filter((id) => istBekannt(id, gueltigeUebungsIds)),
    verlauf: bereinigeVerlauf(zustand.verlauf, gueltigeUebungsIds, datumHeute),
    gezeigt,
  };
}

function normalisiereZustand(
  geladen: Record<string, unknown>,
  gueltigeUebungsIds: ReadonlySet<string> | null,
  datumHeute: string,
): NutzerZustand {
  const gespeicherteAusschluesse = geladen.ausgeschlossen;
  const toene = { ...STANDARD_TOENE };
  const geladeneToene = geladen.toene;
  if (istObjekt(geladeneToene)) {
    for (const key of Object.keys(STANDARD_TOENE) as TonKey[]) {
      const wert = geladeneToene[key];
      if (typeof wert === 'boolean') toene[key] = wert;
    }
  }
  return bereinigeZustand(
    {
      version: SCHEMA_VERSION,
      ausgeschlossen: istStringArray(gespeicherteAusschluesse) ? gespeicherteAusschluesse : [],
      hatBand: typeof geladen.hatBand === 'boolean' ? geladen.hatBand : false,
      verlauf: validiereVerlauf(geladen.verlauf),
      gezeigt: validiereGezeigt(geladen.gezeigt),
      toene,
      sprache: typeof geladen.sprache === 'boolean' ? geladen.sprache : false,
      stumm: typeof geladen.stumm === 'boolean' ? geladen.stumm : false,
    },
    gueltigeUebungsIds,
    datumHeute,
  );
}

export function ladeZustand(
  gueltigeUebungsIds: ReadonlySet<string> | null = null,
  datumHeute = heuteISO(),
): NutzerZustand {
  try {
    const aktuellerStand = localStorage.getItem(SCHLUESSEL);
    const istLegacy = aktuellerStand === null;
    const roh = aktuellerStand ?? localStorage.getItem(LEGACY_SCHLUESSEL);
    if (!roh) return frischerZustand();
    const geladen: unknown = JSON.parse(roh);
    if (!istObjekt(geladen)) return frischerZustand();
    if (typeof geladen.version === 'number' && geladen.version > SCHEMA_VERSION) {
      return { ...frischerZustand(), version: geladen.version };
    }
    const zustand = normalisiereZustand(geladen, gueltigeUebungsIds, datumHeute);
    if (istLegacy) {
      try {
        localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
        localStorage.removeItem(LEGACY_SCHLUESSEL);
      } catch {}
    }
    return zustand;
  } catch {
    return frischerZustand();
  }
}

export function speichereZustand(zustand: NutzerZustand, datumHeute = heuteISO()): void {
  if (zustand.version > SCHEMA_VERSION) return;
  try {
    const bereinigt = bereinigeZustand(zustand, null, datumHeute);
    localStorage.setItem(SCHLUESSEL, JSON.stringify(bereinigt));
    localStorage.removeItem(LEGACY_SCHLUESSEL);
  } catch {
    // Privater Modus o. ä.: Die App funktioniert weiter, nur ohne Gedächtnis.
  }
}
