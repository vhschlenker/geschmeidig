// Persistenz des Nutzer-Zustands im localStorage des Browsers.

const SCHLUESSEL = 'geschmeidig.v1';

const LEERER_ZUSTAND = {
  ausgeschlossen: [],
  hatBand: false,
  verlauf: {},
  gezeigt: {},
};

export function ladeZustand() {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    if (!roh) return { ...LEERER_ZUSTAND };
    return { ...LEERER_ZUSTAND, ...JSON.parse(roh) };
  } catch {
    return { ...LEERER_ZUSTAND };
  }
}

export function speichereZustand(zustand) {
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand));
  } catch {
    // Privater Modus o. ä.: Die App funktioniert weiter, nur ohne Gedächtnis.
  }
}
