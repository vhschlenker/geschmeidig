// Persistenz des Nutzer-Zustands im localStorage des Browsers.

import { STANDARD_TOENE } from './sound.js';

const SCHLUESSEL = 'geschmeidig.v1';

function frischerZustand() {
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

function istObjekt(wert) {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

function istStringArray(wert) {
  return Array.isArray(wert) && wert.every((eintrag) => typeof eintrag === 'string');
}

function validiereVerlauf(wert) {
  if (!istObjekt(wert)) return {};
  const verlauf = {};
  for (const [slot, tage] of Object.entries(wert)) {
    if (!istObjekt(tage)) continue;
    const gueltigeTage = {};
    for (const [datum, ids] of Object.entries(tage)) {
      if (istStringArray(ids)) gueltigeTage[datum] = ids;
    }
    verlauf[slot] = gueltigeTage;
  }
  return verlauf;
}

function validiereGezeigt(wert) {
  if (!istObjekt(wert)) return {};
  const gezeigt = {};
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
export function ladeZustand(gueltigeUebungsIds = null) {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return frischerZustand();
    const geladen = JSON.parse(roh);
    if (!istObjekt(geladen)) return frischerZustand();
    const ausgeschlossen = istStringArray(geladen.ausgeschlossen)
      ? geladen.ausgeschlossen.filter((id) => gueltigeUebungsIds === null || gueltigeUebungsIds.has(id))
      : [];
    const toene = { ...STANDARD_TOENE };
    if (istObjekt(geladen.toene)) {
      for (const key of Object.keys(STANDARD_TOENE)) {
        if (typeof geladen.toene[key] === 'boolean') toene[key] = geladen.toene[key];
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

export function speichereZustand(zustand) {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
  } catch {
    // Privater Modus o. ä.: Die App funktioniert weiter, nur ohne Gedächtnis.
  }
}
