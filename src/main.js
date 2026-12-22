import './style.css';
import wissensbasis from './data/wissensbasis.json';
import { hashString, routineRegistrieren, waehleRoutine } from './rotation.js';
import { ladeZustand, speichereZustand } from './storage.js';

const SLOTS = [
  { key: 'morgens', label: 'Morgens' },
  { key: 'bett', label: 'Im Bett' },
  { key: 'tagsueber', label: 'Tagsüber' },
  { key: 'abends', label: 'Abends' },
];

const SLOT_TITEL = {
  morgens: 'Morgens',
  bett: 'Bett',
  tagsueber: 'Tagsüber',
  abends: 'Abends',
};

const POSITION_LABEL = {
  sitzen: 'Sitzen',
  stehen: 'Stehen',
  liegen: 'Liegen',
  vierfüssler: 'Vierfüßlerstand',
  sitzen_oder_stehen: 'Sitzen oder Stehen',
  boden: 'Am Boden',
};

const TYP_LABEL = {
  mobilisation: 'Mobilisation',
  dehnung_statisch: 'Statische Dehnung',
  dehnung_dynamisch: 'Dynamische Dehnung',
  kraeftigung: 'Kräftigung',
  entspannung: 'Entspannung',
  augen: 'Augenentspannung',
  atem_entspannung: 'Atem und Entspannung',
  haltungskorrektur: 'Haltungskorrektur',
};

let zustand = ladeZustand();
let aktiverSlot = 'morgens';
let salzZaehler = 0;
const routineCache = new Map();

function heuteISO() {
  const jetzt = new Date();
  const monat = String(jetzt.getMonth() + 1).padStart(2, '0');
  const tag = String(jetzt.getDate()).padStart(2, '0');
  return `${jetzt.getFullYear()}-${monat}-${tag}`;
}

function el(tag, klassen, text) {
  const knoten = document.createElement(tag);
  if (klassen) knoten.className = klassen;
  if (text !== undefined) knoten.textContent = text;
  return knoten;
}

function humanisieren(wert) {
  const text = String(wert).replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function minutenAnzeige(sekunden) {
  return Math.max(1, Math.round(sekunden / 60));
}

function routineFuerHeute() {
  const datum = heuteISO();
  const cacheKey = `${aktiverSlot}:${datum}:${salzZaehler}`;
  if (routineCache.has(cacheKey)) return routineCache.get(cacheKey);
  const routine = waehleRoutine(wissensbasis, aktiverSlot, datum, zustand, {
    salz: String(salzZaehler),
  });
  routineCache.set(cacheKey, routine);
  if (salzZaehler === 0 && !zustand.verlauf?.[aktiverSlot]?.[datum]) {
    zustand = routineRegistrieren(zustand, routine);
    speichereZustand(zustand);
  }
  return routine;
}

function quellenDetails(uebung) {
  const details = el('details', 'quellen');
  const anzahl = uebung.quelle?.length ?? 0;
  details.append(
    el('summary', undefined, `Quellen (${anzahl} ${anzahl === 1 ? 'Nachweis' : 'Nachweise'})`),
  );
  const liste = el('ul');
  for (const key of uebung.quelle ?? []) {
    const quelle = wissensbasis.quellen[key];
    if (!quelle) continue;
    const punkt = el('li');
    punkt.append(el('span', undefined, quelle.name + ' '));
    const link = el('a', undefined, 'Link');
    link.href = quelle.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    punkt.append(link);
    liste.append(punkt);
  }
  details.append(liste);
  return details;
}

function uebungsKarte(uebung) {
  const karte = el('article', 'karte');
  const kopf = el('div', 'karten-kopf');
  kopf.append(el('h3', undefined, uebung.name));
  kopf.append(el('span', 'dauer', uebung.dauer));
  karte.append(kopf);
  karte.append(
    el(
      'p',
      'meta',
      `${POSITION_LABEL[uebung.position] ?? humanisieren(uebung.position)} · ${
        TYP_LABEL[uebung.typ] ?? humanisieren(uebung.typ)
      }`,
    ),
  );
  karte.append(el('p', 'anleitung', uebung.anleitung));
  if (uebung.atemrhythmus) {
    karte.append(
      el(
        'p',
        'atem',
        `Beim Einatmen: ${uebung.atemrhythmus.einatmen}. Beim Ausatmen: ${uebung.atemrhythmus.ausatmen}.`,
      ),
    );
  }
  if (uebung.kontraindikation) {
    karte.append(el('p', 'warnung', `Wichtig: ${uebung.kontraindikation}`));
  }
  if (uebung.hinweis) {
    karte.append(el('p', 'hinweis', uebung.hinweis));
  }
  if (uebung.ziel?.length) {
    karte.append(el('p', 'ziel', `Wirkt auf: ${uebung.ziel.map(humanisieren).join(', ')}`));
  }
  karte.append(quellenDetails(uebung));
  const ausschlussKnopf = el('button', 'sekundaer', 'Übung ausschließen');
  ausschlussKnopf.type = 'button';
  ausschlussKnopf.addEventListener('click', () => uebungAusschliessen(uebung.id));
  karte.append(ausschlussKnopf);
  return karte;
}

function renderSlots() {
  const nav = document.querySelector('#slots');
  nav.replaceChildren();
  for (const slot of SLOTS) {
    const knopf = el('button', slot.key === aktiverSlot ? 'aktiv' : '', slot.label);
    knopf.type = 'button';
    knopf.addEventListener('click', () => {
      aktiverSlot = slot.key;
      salzZaehler = 0;
      renderAll();
    });
    nav.append(knopf);
  }
}

function renderEinstellungen() {
  const bereich = document.querySelector('#einstellungen');
  bereich.replaceChildren();
  const label = el('label', 'band-option');
  const checkbox = el('input');
  checkbox.type = 'checkbox';
  checkbox.checked = zustand.hatBand;
  checkbox.addEventListener('change', () => {
    zustand.hatBand = checkbox.checked;
    speichereZustand(zustand);
    routineCache.clear();
    renderRoutine();
  });
  label.append(checkbox, el('span', undefined, 'Ich habe ein Theraband (für TAG-39)'));
  bereich.append(label);
}

function renderRoutine() {
  const haupt = document.querySelector('#routine');
  haupt.replaceChildren();
  const routine = routineFuerHeute();
  const datum = heuteISO();
  const yamlSlot = aktiverSlot === 'bett' ? 'morgens' : aktiverSlot === 'tagsueber' ? 'tagsüber' : aktiverSlot;
  const kontext =
    aktiverSlot === 'bett'
      ? wissensbasis.routinen.morgens.modus_bett.beschreibung
      : wissensbasis.routinen[yamlSlot].kontext;

  haupt.append(
    el(
      'h2',
      undefined,
      `${SLOT_TITEL[aktiverSlot]}-Routine, ca. ${minutenAnzeige(routine.gesamtSekunden)} Minuten`,
    ),
  );
  haupt.append(el('p', 'kontext', kontext));

  const alle = [...routine.basis, ...routine.rotation];
  const hinweise = alle.filter((u) => u.hinweis_vorher);
  if (hinweise.length > 0) {
    const box = el('div', 'warnbox');
    box.append(el('h3', undefined, 'Vorab beachten'));
    const liste = el('ul');
    for (const uebung of hinweise) {
      liste.append(el('li', undefined, `${uebung.name}: ${uebung.hinweis_vorher}`));
    }
    box.append(liste);
    haupt.append(box);
  }

  const liste = el('div', 'karten-liste');
  for (const uebung of alle) {
    liste.append(uebungsKarte(uebung));
  }
  haupt.append(liste);

  if (routine.extras.length > 0) {
    haupt.append(el('h3', 'extras-titel', 'Mikropausen für zwischendurch'));
    haupt.append(el('p', 'kontext', 'Diese Impulse zählen nicht zum 5-Minuten-Budget.'));
    const extras = el('div', 'karten-liste');
    for (const uebung of routine.extras) {
      extras.append(uebungsKarte(uebung));
    }
    haupt.append(extras);
  }

  const sicherheit = wissensbasis.sicherheit[hashString(datum) % wissensbasis.sicherheit.length];
  haupt.append(el('p', 'sicherheit', `Zur Sicherheit: ${sicherheit}`));

  const neuWuerfeln = el('button', 'sekundaer', 'Andere Auswahl würfeln');
  neuWuerfeln.type = 'button';
  neuWuerfeln.addEventListener('click', () => {
    salzZaehler += 1;
    renderRoutine();
  });
  haupt.append(neuWuerfeln);
}

function renderAusgeschlossen() {
  const bereich = document.querySelector('#ausgeschlossen');
  bereich.replaceChildren();
  if (zustand.ausgeschlossen.length === 0) return;
  bereich.append(el('h2', undefined, 'Ausgeschlossene Übungen'));
  const liste = el('ul', 'ausschluss-liste');
  for (const id of zustand.ausgeschlossen) {
    const uebung = wissensbasis.übungen.find((u) => u.id === id);
    const punkt = el('li');
    punkt.append(el('span', undefined, uebung ? `${uebung.name} (${id})` : id));
    const knopf = el('button', 'sekundaer', 'wieder aufnehmen');
    knopf.type = 'button';
    knopf.addEventListener('click', () => uebungWiederAufnehmen(id));
    punkt.append(knopf);
    liste.append(punkt);
  }
  bereich.append(liste);
}

function renderFusszeile() {
  const fuss = document.querySelector('#fusszeile');
  fuss.replaceChildren();
  const datum = heuteISO();
  const botschaften = wissensbasis.kernbotschaften_für_app;
  const botschaft = botschaften[hashString(`${datum}:botschaft`) % botschaften.length];
  const box = el('div', 'botschaft');
  box.append(el('p', undefined, botschaft.text));
  const quellenNamen = botschaft.quelle
    .map((key) => wissensbasis.quellen[key]?.name)
    .filter(Boolean)
    .join('; ');
  if (quellenNamen) box.append(el('p', 'meta', `Quelle: ${quellenNamen}`));
  fuss.append(box);
  fuss.append(
    el(
      'p',
      'meta',
      'Alle Anleitungstexte sind eigenständige Formulierungen; die genannten Quellen dienen als Nachweis. Bei Schmerzen oder Warnsignalen bitte ärztlich abklären lassen.',
    ),
  );
}

function uebungAusschliessen(id) {
  if (!zustand.ausgeschlossen.includes(id)) {
    zustand.ausgeschlossen = [...zustand.ausgeschlossen, id];
  }
  speichereZustand(zustand);
  routineCache.clear();
  salzZaehler = 0;
  renderAll();
}

function uebungWiederAufnehmen(id) {
  zustand.ausgeschlossen = zustand.ausgeschlossen.filter((eintrag) => eintrag !== id);
  speichereZustand(zustand);
  routineCache.clear();
  salzZaehler = 0;
  renderAll();
}

function renderAll() {
  renderSlots();
  renderEinstellungen();
  renderRoutine();
  renderAusgeschlossen();
  renderFusszeile();
}

renderAll();
