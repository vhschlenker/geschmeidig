// Persistenz des Nutzer-Zustands im localStorage des Browsers.

import { STANDARD_TOENE } from './sound.js';

const SCHLUESSEL = 'geschmeidig.v1';

const LEERER_ZUSTAND = {
  ausgeschlossen: [],
  hatBand: false,
  verlauf: {},
  gezeigt: {},
  toene: { ...STANDARD_TOENE },
  sprache: false,
  stumm: false,
};

export function ladeZustand() {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return { ...LEERER_ZUSTAND, toene: { ...STANDARD_TOENE } };
    const geladen = JSON.parse(roh);
    return {
      ...LEERER_ZUSTAND,
      ...geladen,
      toene: { ...STANDARD_TOENE, ...(geladen.toene ?? {}) },
    };
  } catch {
    return { ...LEERER_ZUSTAND, toene: { ...STANDARD_TOENE } };
  }
}

export function speichereZustand(zustand) {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
  } catch {
    // Privater Modus o. ä.: Die App funktioniert weiter, nur ohne Gedächtnis.
  }
}
