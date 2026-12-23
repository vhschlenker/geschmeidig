// Vollbild-Ansicht des Übungs-Players: große Anzeige der aktuellen Übung
// mit Countdown, Fortschrittsbalken und Steuerung (Pause, Stop, Zurück,
// Weiter) sowie Schaltern für Signaltöne und Sprachansagen.

import { el } from './dom.ts';
import { POSITION_LABEL, formatUhrzeit, humanisieren } from './labels.ts';
import { Player } from './player.ts';
import type { PlayerSnapshot } from './player.ts';
import { ansageTextFuer, erstelleSignalgeber } from './sound.ts';
import type { TonFreigaben, Uebung } from './types.ts';
import { erstelleWakeLockSteuerung } from './wake-lock.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Schreibzugriffe aufs DOM nur bei tatsächlicher Änderung (der Player tickt
// alle 200 ms, die meisten Felder bleiben dabei unverändert).
function setzeText(knoten: HTMLElement, text: string): void {
  if (knoten.textContent !== text) knoten.textContent = text;
}

function setzeStyle(knoten: HTMLElement, eigenschaft: 'display' | 'width', wert: string): void {
  if (knoten.style[eigenschaft] !== wert) knoten.style[eigenschaft] = wert;
}

function icon(pfade: string[]): SVGSVGElement {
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

interface PlayerUiOptionen {
  uebungen: Uebung[];
  startIndex?: number;
  toene?: Partial<TonFreigaben>;
  sprache?: boolean;
  stumm?: boolean;
  onStummChange?: (wert: boolean) => void;
  onUebungBeendet?: (uebung: Uebung, index: number) => void;
  onClose?: () => void;
}

export function oeffnePlayer({
  uebungen,
  startIndex = 0,
  toene = {},
  sprache = false,
  stumm = false,
  onStummChange = () => {},
  onUebungBeendet = () => {},
  onClose = () => {},
}: PlayerUiOptionen): { schliessen: () => void } {
  const signalgeber = erstelleSignalgeber({ toene, sprache, stumm });
  signalgeber.entsperren();
  let stummAktiv = stumm;
  let letzterAnsageSchluessel = '';
  let letzterPauseZustand: boolean | null = null;

  // Natives dialog mit showModal(): Fokus-Falle, Escape und Fokus-Rückgabe
  // übernimmt der Browser, statt sie hier nachzubauen.
  const overlay = el('dialog', 'player-overlay');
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
  overlay.showModal();
  document.body.style.overflow = 'hidden';
  const wakeLock = erstelleWakeLockSteuerung(navigator, document);
  wakeLock.start();

  const player = new Player({
    uebungen,
    onSignal: (art) => signalgeber.signal(art),
    onUpdate: (s) => aktualisiere(s),
    onUebungBeendet,
  });

  function schliessen(): void {
    clearInterval(intervall);
    wakeLock.stop();
    signalgeber.dispose();
    document.removeEventListener('keydown', tastatur);
    if (overlay.open) overlay.close();
    overlay.remove();
    document.body.style.overflow = '';
    onClose();
  }

  function aktualisiere(s: PlayerSnapshot): void {
    if (s.status === 'beendet') {
      schliessen();
      return;
    }
    const inUebergang = s.phase === 'uebergang';
    const angezeigt = inUebergang ? s.naechsteUebung : s.uebung;
    if (!angezeigt) return;

    const positionsNummer = inUebergang ? s.index + 2 : s.index + 1;
    setzeText(zaehler, `Übung ${positionsNummer} / ${s.anzahl}`);
    setzeText(
      phaseText,
      s.status === 'pausiert' ? 'Pausiert' : inUebergang ? 'Kurz durchatmen …' : '',
    );
    setzeText(nameText, inUebergang ? `Gleich: ${angezeigt.name}` : angezeigt.name);
    setzeText(timerText, formatUhrzeit(s.verbleibendSekunden));
    const fortschritt = s.dauerSekunden > 0 ? 1 - s.verbleibendSekunden / s.dauerSekunden : 0;
    setzeStyle(balkenInnen, 'width', `${Math.round(fortschritt * 100)}%`);
    setzeText(
      dauerText,
      `${angezeigt.dauer} · ${POSITION_LABEL[angezeigt.position] ?? humanisieren(angezeigt.position)}`,
    );
    setzeText(hinweisText, angezeigt.hinweis_vorher ?? '');
    setzeStyle(hinweisText, 'display', angezeigt.hinweis_vorher ? '' : 'none');
    setzeText(anleitungText, angezeigt.anleitung);
    setzeText(
      atemText,
      angezeigt.atemrhythmus
        ? `Beim Einatmen: ${angezeigt.atemrhythmus.einatmen}. Beim Ausatmen: ${angezeigt.atemrhythmus.ausatmen}.`
        : '',
    );
    setzeStyle(atemText, 'display', angezeigt.atemrhythmus ? '' : 'none');
    const pausiert = s.status === 'pausiert';
    setzeText(pauseText, pausiert ? 'Fortsetzen' : 'Pause');
    if (letzterPauseZustand !== pausiert) {
      letzterPauseZustand = pausiert;
      pauseIcon.replaceChildren(icon(pausiert ? ICON_PLAY : ICON_PAUSE));
    }

    const schluessel = `${s.index}:${s.phase}:${s.status}`;
    if (schluessel !== letzterAnsageSchluessel) {
      letzterAnsageSchluessel = schluessel;
      if (s.status === 'pausiert') {
        signalgeber.ansage('Pausiert.');
      } else if (inUebergang) {
        signalgeber.ansage(`Gleich: ${angezeigt.name}`);
      } else {
        signalgeber.ansage(ansageTextFuer(angezeigt));
      }
    }
  }

  function tastatur(ereignis: KeyboardEvent): void {
    const tagName = (ereignis.target as HTMLElement | null)?.tagName ?? '';
    if (ereignis.key === ' ' && !['INPUT', 'TEXTAREA'].includes(tagName)) {
      ereignis.preventDefault();
      player.togglePause();
    }
  }

  pauseKnopf.addEventListener('click', () => player.togglePause());
  stopKnopf.addEventListener('click', () => player.stop());
  weiterKnopf.addEventListener('click', () => player.weiter());
  zurueckKnopf.addEventListener('click', () => player.zurueck());
  document.addEventListener('keydown', tastatur);
  overlay.addEventListener('cancel', (ereignis) => {
    // Escape: statt des nativen Schließens kontrolliert über den Player beenden.
    ereignis.preventDefault();
    player.stop();
  });

  const intervall = setInterval(() => player.tick(), 200);
  player.start(startIndex);
  pauseKnopf.focus();

  return { schliessen };
}
