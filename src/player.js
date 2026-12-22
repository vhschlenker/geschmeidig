// Zeitlogik des Übungs-Players: Countdown pro Übung, Übergangsphasen,
// Pause und Navigation. Bewusst ohne DOM, damit sie in Node testbar ist.

import { dauerInSekunden } from './rotation.js';

export const UEBERGANG_SEKUNDEN = 5;

export class Player {
  constructor({
    uebungen,
    now = () => Date.now(),
    onUpdate = () => {},
    onSignal = () => {},
    uebergangSekunden = UEBERGANG_SEKUNDEN,
  }) {
    if (!uebungen || uebungen.length === 0) {
      throw new Error('Player benötigt mindestens eine Übung');
    }
    this.uebungen = uebungen;
    this.now = now;
    this.onUpdate = onUpdate;
    this.onSignal = onSignal;
    this.uebergangSekunden = uebergangSekunden;
    this.status = 'bereit';
    this.index = 0;
    this.phase = 'uebung';
    this.restMs = 0;
    this.endAt = 0;
    this.letzteCountdownSekunde = null;
  }

  start(index = 0) {
    this.index = Math.min(Math.max(index, 0), this.uebungen.length - 1);
    this.status = 'aktiv';
    this.#startePhase('uebung');
  }

  #dauerAktuellMs() {
    if (this.phase === 'uebung') {
      return dauerInSekunden(this.uebungen[this.index].dauer) * 1000;
    }
    return this.uebergangSekunden * 1000;
  }

  #startePhase(phase) {
    this.phase = phase;
    this.restMs = this.#dauerAktuellMs();
    this.endAt = this.now() + this.restMs;
    this.letzteCountdownSekunde = null;
    this.onSignal(phase === 'uebung' ? 'start' : 'uebergang');
    this.#emit();
  }

  #emit() {
    this.onUpdate(this.snapshot());
  }

  snapshot() {
    return {
      status: this.status,
      index: this.index,
      phase: this.phase,
      uebung: this.uebungen[this.index],
      naechsteUebung: this.uebungen[this.index + 1],
      verbleibendSekunden: Math.max(0, Math.ceil(this.restMs / 1000)),
      dauerSekunden: Math.round(this.#dauerAktuellMs() / 1000),
      anzahl: this.uebungen.length,
    };
  }

  tick() {
    if (this.status !== 'aktiv') return;
    this.restMs = this.endAt - this.now();
    if (this.restMs <= 0) {
      this.#phaseAbschliessen();
      return;
    }
    const sekunden = Math.ceil(this.restMs / 1000);
    if (sekunden <= 3 && sekunden !== this.letzteCountdownSekunde) {
      this.letzteCountdownSekunde = sekunden;
      this.onSignal('countdown');
    }
    this.#emit();
  }

  #phaseAbschliessen() {
    if (this.phase === 'uebung') {
      this.onSignal('ende');
      if (this.index >= this.uebungen.length - 1) {
        this.onSignal('fertig');
        this.stop();
        return;
      }
      this.#startePhase('uebergang');
      return;
    }
    this.index += 1;
    this.#startePhase('uebung');
  }

  togglePause() {
    if (this.status === 'aktiv') {
      this.restMs = Math.max(0, this.endAt - this.now());
      this.status = 'pausiert';
      this.onSignal('pause');
    } else if (this.status === 'pausiert') {
      this.status = 'aktiv';
      this.endAt = this.now() + this.restMs;
      this.onSignal('fortsetzen');
    }
    this.#emit();
  }

  weiter() {
    if (this.status !== 'aktiv' && this.status !== 'pausiert') return;
    if (this.phase === 'uebung') {
      if (this.index >= this.uebungen.length - 1) {
        this.onSignal('fertig');
        this.stop();
        return;
      }
      this.#startePhase('uebergang');
      return;
    }
    this.index += 1;
    this.#startePhase('uebung');
  }

  zurueck() {
    if (this.status !== 'aktiv' && this.status !== 'pausiert') return;
    if (this.phase === 'uebergang' || this.index === 0) {
      this.#startePhase('uebung');
      return;
    }
    this.index -= 1;
    this.#startePhase('uebung');
  }

  stop() {
    this.status = 'beendet';
    this.#emit();
  }
}
