import './style.css';
import wissensbasisJson from './data/wissensbasis.json';
import { el } from './dom.ts';
import { POSITION_LABEL, TYP_LABEL, humanisieren, istIOS } from './labels.ts';
import { oeffnePlayer } from './player-ui.ts';
import { hashString, abspielRegistrieren, waehleRoutine } from './rotation.ts';
import { SLOTS, slotDefinition, yamlSlotKey } from './slots.ts';
import { TON_OPTIONEN, erstelleSignalgeber } from './sound.ts';
import { ladeZustand, speichereZustand } from './storage.ts';
import type {
  RoutineSelection,
  SlotKey,
  TonFreigaben,
  TonKey,
  Uebung,
  Wissensbasis,
} from './types.ts';

const wissensbasis = wissensbasisJson as unknown as Wissensbasis;

let zustand = ladeZustand(new Set(wissensbasis.übungen.map((u) => u.id)));
let aktiverSlot: SlotKey = 'morgens';
let salzZaehler = 0;
const routineCache = new Map<string, RoutineSelection>();

function heuteISO(): string {
  const jetzt = new Date();
  const monat = String(jetzt.getMonth() + 1).padStart(2, '0');
  const tag = String(jetzt.getDate()).padStart(2, '0');
  return `${jetzt.getFullYear()}-${monat}-${tag}`;
}

function minutenAnzeige(sekunden: number): number {
  return Math.max(1, Math.round(sekunden / 60));
}

function routineFuerHeute(): RoutineSelection {
  const datum = heuteISO();
  const cacheKey = `${aktiverSlot}:${datum}:${salzZaehler}`;
  const cached = routineCache.get(cacheKey);
  if (cached !== undefined) return cached;
  const routine = waehleRoutine(wissensbasis, aktiverSlot, datum, zustand, {
    salz: String(salzZaehler),
  });
  routineCache.set(cacheKey, routine);
  return routine;
}

function playerStarten(playlist: Uebung[], index: number, routine: RoutineSelection | null = null): void {
  oeffnePlayer({
    uebungen: playlist,
    startIndex: index,
    toene: zustand.toene,
    sprache: zustand.sprache,
    stumm: zustand.stumm,
    onUebungBeendet: (uebung) => {
      if (!routine) return;
      zustand = abspielRegistrieren(zustand, wissensbasis, routine, [uebung.id]);
      speichereZustand(zustand);
    },
    onStummChange: (wert) => {
      zustand.stumm = wert;
      speichereZustand(zustand);
    },
  });
}

function quellenDetails(uebung: Uebung): HTMLDetailsElement {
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
    const link = el('a', undefined, quelle.name);
    link.href = quelle.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    punkt.append(link);
    liste.append(punkt);
  }
  details.append(liste);
  return details;
}

function uebungsKarte(
  uebung: Uebung,
  playlist: Uebung[],
  index: number,
  routine: RoutineSelection | null = null,
): HTMLElement {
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
  const aktionen = el('div', 'karten-aktionen');
  const abspielKnopf = el('button', 'sekundaer', '▶ Ab hier abspielen');
  abspielKnopf.type = 'button';
  abspielKnopf.addEventListener('click', () => playerStarten(playlist, index, routine));
  const ausschlussKnopf = el('button', 'sekundaer', 'Übung ausschließen');
  ausschlussKnopf.type = 'button';
  ausschlussKnopf.addEventListener('click', () => uebungAusschliessen(uebung.id));
  aktionen.append(abspielKnopf, ausschlussKnopf);
  karte.append(aktionen);
  return karte;
}

function renderSlots() {
  const nav = document.querySelector('#slots')!;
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
  const bereich = document.querySelector('#einstellungen')!;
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

  const tonFieldset = el('fieldset', 'ton-einstellungen');
  tonFieldset.append(el('legend', undefined, 'Töne & Ansagen (vor dem Start)'));

  const tonCheckboxen: { checkbox: HTMLInputElement; key: TonKey | 'sprache' }[] = [];
  const masterKnopf = el('button', 'sekundaer ton-master');
  masterKnopf.type = 'button';
  tonFieldset.append(masterKnopf);

  function alleTonAn() {
    return TON_OPTIONEN.every((o) => zustand.toene[o.key] !== false) && zustand.sprache;
  }

  function masterAktualisieren() {
    masterKnopf.textContent = alleTonAn() ? '🔕 Alle aus' : '🔔 Alle an';
  }

  function tonOptionHinzufuegen(key: TonKey | 'sprache', labelText: string): HTMLInputElement {
    const optionsLabel = el('label', 'ton-option');
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.addEventListener('change', () => {
      if (key === 'sprache') {
        zustand.sprache = checkbox.checked;
      } else {
        zustand.toene = { ...zustand.toene, [key]: checkbox.checked };
      }
      speichereZustand(zustand);
      masterAktualisieren();
    });
    optionsLabel.append(checkbox, el('span', undefined, labelText));
    tonFieldset.append(optionsLabel);
    return checkbox;
  }

  masterKnopf.addEventListener('click', () => {
    const zielWert = !alleTonAn();
    zustand.toene = Object.fromEntries(
      TON_OPTIONEN.map((o) => [o.key, zielWert]),
    ) as TonFreigaben;
    zustand.sprache = zielWert;
    for (const eintrag of tonCheckboxen) {
      eintrag.checkbox.checked = zielWert;
    }
    speichereZustand(zustand);
    masterAktualisieren();
  });

  for (const option of TON_OPTIONEN) {
    const checkbox = tonOptionHinzufuegen(option.key, option.label);
    checkbox.checked = zustand.toene[option.key] !== false;
    tonCheckboxen.push({ checkbox, key: option.key });
  }
  const spracheCheckbox = tonOptionHinzufuegen('sprache', 'Sprachansagen (Übungen vorlesen)');
  spracheCheckbox.checked = zustand.sprache;
  tonCheckboxen.push({ checkbox: spracheCheckbox, key: 'sprache' });

  masterAktualisieren();

  const testKnopf = el('button', 'sekundaer ton-test', '🔔 Testton abspielen');
  testKnopf.type = 'button';
  testKnopf.addEventListener('click', () => {
    // Bewusst unabhängig von den Einzel-Einstellungen, damit der Audio-Pfad
    // des Geräts geprüft werden kann.
    const geber = erstelleSignalgeber({ stumm: false });
    geber.entsperren();
    geber.signal('start');
    setTimeout(() => geber.signal('ende'), 600);
    setTimeout(() => geber.dispose(), 1400);
  });
  tonFieldset.append(testKnopf);

  if (istIOS(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)) {
    tonFieldset.append(
      el(
        'p',
        'meta ton-ios-hinweis',
        'iPhone/iPad: Bei aktiviertem Stummschalter an der Gehäuseseite bleiben die Signaltöne stumm – Sprachansagen funktionieren trotzdem. Prüfe das mit dem Testton.',
      ),
    );
  }

  bereich.append(tonFieldset);
}

function renderRoutine() {
  const haupt = document.querySelector('#routine')!;
  haupt.replaceChildren();
  const routine = routineFuerHeute();
  const datum = heuteISO();
  const yamlSlot = yamlSlotKey(aktiverSlot);
  const slotRoutine = wissensbasis.routinen[yamlSlot];
  const kontext =
    aktiverSlot === 'bett' ? slotRoutine.modus_bett!.beschreibung : slotRoutine.kontext;

  haupt.append(
    el(
      'h2',
      undefined,
      `${slotDefinition(aktiverSlot).titel}-Routine, ca. ${minutenAnzeige(routine.gesamtSekunden)} Minuten`,
    ),
  );
  haupt.append(el('p', 'kontext', kontext));

  const alle = [...routine.basis, ...routine.rotation];
  const routineAbspielen = el('button', 'primary', '▶ Routine abspielen');
  routineAbspielen.type = 'button';
  routineAbspielen.addEventListener('click', () => playerStarten(alle, 0, routine));
  haupt.append(routineAbspielen);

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
  alle.forEach((uebung, index) => {
    liste.append(uebungsKarte(uebung, alle, index, routine));
  });
  haupt.append(liste);

  if (routine.extras.length > 0) {
    haupt.append(el('h3', 'extras-titel', 'Mikropausen für zwischendurch'));
    haupt.append(el('p', 'kontext', 'Diese Impulse zählen nicht zum 5-Minuten-Budget.'));
    const extras = el('div', 'karten-liste');
    routine.extras.forEach((uebung, index) => {
      extras.append(uebungsKarte(uebung, routine.extras, index));
    });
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
  const bereich = document.querySelector('#ausgeschlossen')!;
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
  const fuss = document.querySelector('#fusszeile')!;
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

function uebungAusschliessen(id: string): void {
  if (!zustand.ausgeschlossen.includes(id)) {
    zustand.ausgeschlossen = [...zustand.ausgeschlossen, id];
  }
  speichereZustand(zustand);
  routineCache.clear();
  salzZaehler = 0;
  renderAll();
}

function uebungWiederAufnehmen(id: string): void {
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
