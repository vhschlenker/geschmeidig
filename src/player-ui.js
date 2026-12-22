// Vollbild-Ansicht des Übungs-Players: große Anzeige der aktuellen Übung
// mit Countdown, Fortschrittsbalken und Steuerung (Pause, Stop, Zurück,
// Weiter) sowie Schaltern für Signaltöne und Sprachansagen.

import { el } from './dom.js';
import { POSITION_LABEL, formatUhrzeit, humanisieren } from './labels.js';
import { Player } from './player.js';
import { erstelleSignalgeber } from './sound.js';

export function oeffnePlayer({ uebungen, startIndex = 0, onClose = () => {} }) {
  const signalgeber = erstelleSignalgeber();
  let letzterAnsageSchluessel = '';

  const overlay = el('div', 'player-overlay');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Übungs-Player');

  const kopf = el('div', 'player-kopf');
  const zaehler = el('span', 'player-zaehler');
  const optionen = el('div', 'player-optionen');

  const tonLabel = el('label', 'player-option');
  const tonCheckbox = el('input');
  tonCheckbox.type = 'checkbox';
  tonCheckbox.checked = true;
  tonCheckbox.addEventListener('change', () => signalgeber.setTon(tonCheckbox.checked));
  tonLabel.append(tonCheckbox, el('span', undefined, 'Ton'));

  const spracheLabel = el('label', 'player-option');
  const spracheCheckbox = el('input');
  spracheCheckbox.type = 'checkbox';
  spracheCheckbox.addEventListener('change', () => signalgeber.setSprache(spracheCheckbox.checked));
  spracheLabel.append(spracheCheckbox, el('span', undefined, 'Ansagen'));

  const stopKnopf = el('button', 'player-stop', '■ Stop');
  stopKnopf.type = 'button';
  optionen.append(tonLabel, spracheLabel, stopKnopf);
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
  const zurueckKnopf = el('button', 'player-knopf', '↺ Zurück');
  const pauseKnopf = el('button', 'player-knopf player-pause', '⏸ Pause');
  const weiterKnopf = el('button', 'player-knopf', 'Weiter ⏭');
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
    onClose();
  }

  function aktualisiere(s) {
    if (s.status === 'beendet') {
      schliessen();
      return;
    }
    const inUebergang = s.phase === 'uebergang';
    const angezeigt = inUebergang ? s.naechsteUebung : s.uebung;

    zaehler.textContent = inUebergang
      ? `Gleich Übung ${s.index + 2} von ${s.anzahl}`
      : `Übung ${s.index + 1} von ${s.anzahl}`;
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
    pauseKnopf.textContent = s.status === 'pausiert' ? '▶ Fortsetzen' : '⏸ Pause';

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
    } else if (ereignis.key === ' ' && ereignis.target === document.body) {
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

  return { schliessen };
}
