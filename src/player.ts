// Zeitlogik des Übungs-Players: Countdown pro Übung, Übergangsphasen,
// Pause und Navigation. Bewusst ohne DOM, damit sie in Node testbar ist.

import { dauerInSekunden } from './rotation.ts';
import type { SignalArt, Uebung } from './types.ts';

export const UEBERGANG_SEKUNDEN = 5;

export type PlayerStatus = 'bereit' | 'aktiv' | 'pausiert' | 'beendet';
export type PlayerPhase = 'uebung' | 'uebergang';

export interface PlayerSnapshot {
  status: PlayerStatus;
  index: number;
  phase: PlayerPhase;
  uebung: Uebung;
  naechsteUebung: Uebung | undefined;
  verbleibendSekunden: number;
  dauerSekunden: number;
  anzahl: number;
}

export interface PlayerOptionen {
  uebungen: Uebung[];
  now?: () => number;
  onUpdate?: (snapshot: PlayerSnapshot) => void;
  onSignal?: (art: SignalArt) => void;
  onUebungBeendet?: (uebung: Uebung, index: number) => void;
  uebergangSekunden?: number;
}

export class Player {
  private readonly uebungen: Uebung[];
  private readonly now: () => number;
  private readonly onUpdate: (snapshot: PlayerSnapshot) => void;
  private readonly onSignal: (art: SignalArt) => void;
  private readonly onUebungBeendet: (uebung: Uebung, index: number) => void;
  private readonly uebergangSekunden: number;
  private status: PlayerStatus = 'bereit';
  private index = 0;
  private phase: PlayerPhase = 'uebung';
  private restMs = 0;
  private endAt = 0;
  private letzteCountdownSekunde: number | null = null;

  constructor({
    uebungen,
    now = () => Date.now(),
    onUpdate = () => {},
    onSignal = () => {},
    onUebungBeendet = () => {},
    uebergangSekunden = UEBERGANG_SEKUNDEN,
  }: PlayerOptionen) {
    if (!uebungen || uebungen.length === 0) {
      throw new Error('Player benötigt mindestens eine Übung');
    }
    this.uebungen = uebungen;
    this.now = now;
    this.onUpdate = onUpdate;
    this.onSignal = onSignal;
    this.onUebungBeendet = onUebungBeendet;
    this.uebergangSekunden = uebergangSekunden;
  }

  start(index = 0): void {
    this.index = Math.min(Math.max(index, 0), this.uebungen.length - 1);
    this.status = 'aktiv';
    this.#startePhase('uebung');
  }

  #dauerAktuellMs(): number {
    if (this.phase === 'uebung') {
      return dauerInSekunden(this.uebungen[this.index].dauer) * 1000;
    }
    return this.uebergangSekunden * 1000;
  }

  #startePhase(phase: PlayerPhase): void {
    this.phase = phase;
    this.restMs = this.#dauerAktuellMs();
    this.endAt = this.now() + this.restMs;
    this.letzteCountdownSekunde = null;
    this.onSignal(phase === 'uebung' ? 'start' : 'uebergang');
    this.#emit();
  }

  #emit(): void {
    this.onUpdate(this.snapshot());
  }

  #uebungBeenden(): void {
    this.onUebungBeendet(this.uebungen[this.index], this.index);
  }

  snapshot(): PlayerSnapshot {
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

  tick(): void {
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

  #phaseAbschliessen(): void {
    if (this.phase === 'uebung') {
      this.#uebungBeenden();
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

  togglePause(): void {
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

  weiter(): void {
    if (this.status !== 'aktiv' && this.status !== 'pausiert') return;
    if (this.phase === 'uebung') {
      this.#uebungBeenden();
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

  zurueck(): void {
    if (this.status !== 'aktiv' && this.status !== 'pausiert') return;
    if (this.phase === 'uebergang' || this.index === 0) {
      this.#startePhase('uebung');
      return;
    }
    this.index -= 1;
    this.#startePhase('uebung');
  }

  stop(): void {
    this.status = 'beendet';
    this.#emit();
  }
}
