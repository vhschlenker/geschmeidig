// Vollbild-Ansicht des Übungs-Players: große Anzeige der aktuellen Übung
// mit Countdown, Fortschrittsbalken und Steuerung (Pause, Stop, Zurück,
// Weiter) sowie Schaltern für Signaltöne und Sprachansagen.

import { el } from './dom.js';
import { POSITION_LABEL, formatUhrzeit, humanisieren } from './labels.js';
import { Player } from './player.js';
import { erstelleSignalgeber } from './sound.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function icon(pfade) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'player-icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of pfade) {
    const pfad = document.createElementNS(SVG_NS, 'path');
    pfad.setAttribute('d', d);
    svg.append(pfad);
  }
  return svg;
}

const ICON_VORHERIGER = ['M5 5h2v14H5z', 'M15 5v14L7 12z', 'M20 5v14l-8-7z'];
const ICON_NAECHSTER = ['M4 5v14l8-7z', 'M9 5v14l8-7z', 'M17 5h2v14h-2z'];
const ICON_PAUSE = ['M7 5h4v14H7z', 'M13 5h4v14h-4z'];
const ICON_PLAY = ['M8 5v14l11-7z'];
const ICON_STOP = ['M6 6h12v12H6z'];

export function oeffnePlayer({
  uebungen,
  startIndex = 0,
  toene = {},
  sprache = false,
  stumm = false,
  onStummChange = () => {},
  onClose = () => {},
}) {
  const signalgeber = erstelleSignalgeber({ toene, sprache, stumm });
  const zuvorFokussiert = document.activeElement;
  let stummAktiv = stumm;
  let letzterAnsageSchluessel = '';

  const overlay = el('div', 'player-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Übungs-Player');

  const kopf = el('div', 'player-kopf');
  const zaehler = el('span', 'player-zaehler');
  const optionen = el('div', 'player-optionen');

  const stummKnopf = el('button', 'player-stumm', stummAktiv ? '🔇 Stumm' : '🔊 Ton an');
  stummKnopf.type = 'button';
  stummKnopf.setAttribute('aria-pressed', String(stummAktiv));
  stummKnopf.addEventListener('click', () => {
    stummAktiv = !stummAktiv;
    signalgeber.setStumm(stummAktiv);
    onStummChange(stummAktiv);
    stummKnopf.textContent = stummAktiv ? '🔇 Stumm' : '🔊 Ton an';
    stummKnopf.setAttribute('aria-pressed', String(stummAktiv));
  });

  const stopKnopf = el('button', 'player-stop');
  stopKnopf.append(icon(ICON_STOP), el('span', undefined, 'Stop'));
  stopKnopf.type = 'button';
  optionen.append(stummKnopf, stopKnopf);
  kopf.append(zaehler, optionen);

  const haupt = el('div', 'player-haupt');
  const phaseText = el('p', 'player-phase');
  const nameText = el('h2', 'player-name');
  const timerText = el('div', 'player-timer');
  timerText.setAttribute('aria-live', 'off');
  const balkenAussen = el('div', 'player-balken');
  const balkenInnen = el('div', 'player-balken-innen');
  balkenAussen.append(balkenInnen);
  const dauerText = el('p', 'player-dauer');
  const anleitungText = el('p', 'player-anleitung');
  const atemText = el('p', 'player-atem');
  const hinweisText = el('p', 'player-hinweis');
  haupt.append(phaseText, nameText, timerText, balkenAussen, dauerText, hinweisText, anleitungText, atemText);

  const steuerung = el('div', 'player-steuerung');
  const zurueckKnopf = el('button', 'player-knopf player-knopf-seitlich');
  zurueckKnopf.append(icon(ICON_VORHERIGER), el('span', 'player-knopf-text', 'Zurück'));
  zurueckKnopf.setAttribute('aria-label', 'Vorherige Übung');
  const pauseKnopf = el('button', 'player-knopf player-pause');
  const pauseIcon = el('span', 'player-pause-icon');
  const pauseText = el('span', 'player-knopf-text');
  pauseKnopf.append(pauseIcon, pauseText);
  const weiterKnopf = el('button', 'player-knopf player-knopf-seitlich');
  weiterKnopf.append(el('span', 'player-knopf-text', 'Weiter'), icon(ICON_NAECHSTER));
  weiterKnopf.setAttribute('aria-label', 'Nächste Übung');
  for (const knopf of [zurueckKnopf, pauseKnopf, weiterKnopf]) knopf.type = 'button';
  steuerung.append(zurueckKnopf, pauseKnopf, weiterKnopf);

  overlay.append(kopf, haupt, steuerung);
  document.body.append(overlay);
  document.body.style.overflow = 'hidden';

  const player = new Player({
    uebungen,
    onSignal: (art) => signalgeber.signal(art),
    onUpdate: (s) => aktualisiere(s),
  });

  function schliessen() {
    clearInterval(intervall);
    signalgeber.stopp();
    document.removeEventListener('keydown', tastatur);
    overlay.remove();
    document.body.style.overflow = '';
    if (zuvorFokussiert && typeof zuvorFokussiert.focus === 'function') {
      zuvorFokussiert.focus();
    }
    onClose();
  }

  function aktualisiere(s) {
    if (s.status === 'beendet') {
      schliessen();
      return;
    }
    const inUebergang = s.phase === 'uebergang';
    const angezeigt = inUebergang ? s.naechsteUebung : s.uebung;

    const positionsNummer = inUebergang ? s.index + 2 : s.index + 1;
    zaehler.textContent = `Übung ${positionsNummer} / ${s.anzahl}`;
    phaseText.textContent =
      s.status === 'pausiert' ? 'Pausiert' : inUebergang ? 'Kurz durchatmen …' : '';
    nameText.textContent = inUebergang ? `Gleich: ${angezeigt.name}` : angezeigt.name;
    timerText.textContent = formatUhrzeit(s.verbleibendSekunden);
    const fortschritt = s.dauerSekunden > 0 ? 1 - s.verbleibendSekunden / s.dauerSekunden : 0;
    balkenInnen.style.width = `${Math.round(fortschritt * 100)}%`;
    dauerText.textContent = `${angezeigt.dauer} · ${POSITION_LABEL[angezeigt.position] ?? humanisieren(angezeigt.position)}`;
    hinweisText.textContent = angezeigt.hinweis_vorher ?? '';
    hinweisText.style.display = angezeigt.hinweis_vorher ? '' : 'none';
    anleitungText.textContent = angezeigt.anleitung;
    atemText.textContent = angezeigt.atemrhythmus
      ? `Beim Einatmen: ${angezeigt.atemrhythmus.einatmen}. Beim Ausatmen: ${angezeigt.atemrhythmus.ausatmen}.`
      : '';
    atemText.style.display = angezeigt.atemrhythmus ? '' : 'none';
    const pausiert = s.status === 'pausiert';
    pauseText.textContent = pausiert ? 'Fortsetzen' : 'Pause';
    pauseIcon.replaceChildren(icon(pausiert ? ICON_PLAY : ICON_PAUSE));

    const schluessel = `${s.index}:${s.phase}:${s.status}`;
    if (schluessel !== letzterAnsageSchluessel) {
      letzterAnsageSchluessel = schluessel;
      if (s.status === 'pausiert') {
        signalgeber.ansage('Pausiert.');
      } else if (inUebergang) {
        signalgeber.ansage(`Gleich: ${s.naechsteUebung.name}`);
      } else {
        let text = `${angezeigt.name}. ${angezeigt.dauer}. ${angezeigt.anleitung}`;
        if (angezeigt.atemrhythmus) {
          text += ` Beim Einatmen: ${angezeigt.atemrhythmus.einatmen}. Beim Ausatmen: ${angezeigt.atemrhythmus.ausatmen}.`;
        }
        signalgeber.ansage(text);
      }
    }
  }

  function tastatur(ereignis) {
    if (ereignis.key === 'Escape') {
      player.stop();
      return;
    }
    if (ereignis.key === 'Tab') {
      const fokusierbar = [...overlay.querySelectorAll('button, input')].filter((k) => !k.disabled);
      if (fokusierbar.length === 0) return;
      const erstes = fokusierbar[0];
      const letztes = fokusierbar[fokusierbar.length - 1];
      if (ereignis.shiftKey && document.activeElement === erstes) {
        ereignis.preventDefault();
        letztes.focus();
      } else if (!ereignis.shiftKey && document.activeElement === letztes) {
        ereignis.preventDefault();
        erstes.focus();
      }
      return;
    }
    if (ereignis.key === ' ' && !['INPUT', 'TEXTAREA'].includes(ereignis.target.tagName)) {
      ereignis.preventDefault();
      player.togglePause();
    }
  }

  pauseKnopf.addEventListener('click', () => player.togglePause());
  stopKnopf.addEventListener('click', () => player.stop());
  weiterKnopf.addEventListener('click', () => player.weiter());
  zurueckKnopf.addEventListener('click', () => player.zurueck());
  document.addEventListener('keydown', tastatur);

  const intervall = setInterval(() => player.tick(), 200);
  player.start(startIndex);
  pauseKnopf.focus();

  return { schliessen };
}
