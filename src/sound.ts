// Akustische Rückmeldung für den Player: Signaltöne über WebAudio und
// optionale Sprachansagen über SpeechSynthesis. Jede Signalart lässt sich
// vor dem Start in den Einstellungen einzeln ein- und ausschalten; im
// Player gibt es zusätzlich einen schnellen Stumm-Schalter.

import type { SignalArt, TonFreigaben, TonKey, Uebung } from './types.ts';

interface TonOption {
  key: TonKey;
  label: string;
}

export const TON_OPTIONEN: readonly TonOption[] = [
  { key: 'start', label: 'Startton je Übung' },
  { key: 'countdown', label: 'Piepser in den letzten 3 Sekunden' },
  { key: 'ende', label: 'Endsignal je Übung' },
  { key: 'uebergang', label: 'Ton beim Übungswechsel' },
  { key: 'fertig', label: 'Melodie am Routine-Ende' },
  { key: 'pause', label: 'Ton bei Pause und Fortsetzen' },
];

export const STANDARD_TOENE = Object.fromEntries(
  TON_OPTIONEN.map((o) => [o.key, true]),
) as TonFreigaben;

export interface SignalgeberOptionen {
  toene?: Partial<TonFreigaben>;
  sprache?: boolean;
  stumm?: boolean;
}

export interface Signalgeber {
  entsperren: () => void;
  setStumm: (aktiv: boolean) => void;
  signal: (art: SignalArt) => void;
  ansage: (text: string) => void;
  stopp: () => void;
  dispose: () => void;
}

export function erstelleSignalgeber({
  toene = {},
  sprache = false,
  stumm = false,
}: SignalgeberOptionen = {}): Signalgeber {
  let audioKontext: AudioContext | null = null;
  let disposed = false;
  const tonFreigaben: TonFreigaben = { ...STANDARD_TOENE, ...toene };
  const spracheAktiv = sprache;
  let stummAktiv = stumm;

  function kontext(): AudioContext | null {
    if (disposed) return null;
    const audioWindow = window as typeof window & { webkitAudioContext?: typeof AudioContext };
    const AudioContextKlasse = window.AudioContext ?? audioWindow.webkitAudioContext;
    if (!AudioContextKlasse) return null;
    if (!audioKontext) audioKontext = new AudioContextKlasse();
    if (audioKontext.state === 'suspended') audioKontext.resume();
    return audioKontext;
  }

  function ton(frequenz: number, dauerSekunden: number, verzoegerung = 0, lautstaerke = 0.18): void {
    const ctx = kontext();
    if (!ctx) return;
    const oszillator = ctx.createOscillator();
    const verstaerker = ctx.createGain();
    oszillator.type = 'sine';
    oszillator.frequency.value = frequenz;
    const start = ctx.currentTime + verzoegerung;
    verstaerker.gain.setValueAtTime(0.0001, start);
    verstaerker.gain.linearRampToValueAtTime(lautstaerke, start + 0.02);
    verstaerker.gain.exponentialRampToValueAtTime(0.0001, start + dauerSekunden);
    oszillator.connect(verstaerker);
    verstaerker.connect(ctx.destination);
    oszillator.start(start);
    oszillator.stop(start + dauerSekunden + 0.05);
  }

  function spreche(text: string): void {
    if (disposed || !spracheAktiv || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const ansage = new SpeechSynthesisUtterance(text);
    ansage.lang = 'de-DE';
    ansage.rate = 0.95;
    window.speechSynthesis.speak(ansage);
  }

  const signalToene: Record<SignalArt, () => void> = {
    start: () => {
      ton(880, 0.18, 0, 0.25);
      ton(1318, 0.25, 0.14, 0.22);
    },
    countdown: () => ton(660, 0.12, 0, 0.2),
    ende: () => {
      ton(523, 0.18, 0, 0.25);
      ton(784, 0.35, 0.16, 0.25);
    },
    uebergang: () => ton(440, 0.18, 0, 0.22),
    fertig: () => {
      ton(523, 0.18, 0, 0.25);
      ton(659, 0.18, 0.18, 0.25);
      ton(784, 0.4, 0.36, 0.25);
    },
    pause: () => ton(392, 0.16, 0, 0.22),
    fortsetzen: () => ton(587, 0.16, 0, 0.22),
  };

  function stopp(): void {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stopp();
    const ctx = audioKontext;
    audioKontext = null;
    if (ctx && ctx.state !== 'closed') {
      try {
        void ctx.close().catch(() => {});
      } catch {}
    }
  }

  return {
    entsperren() {
      // Schaltet den Audio-Kontext innerhalb einer Nutzer-Geste frei und
      // spielt einen unhörbaren Puffer (übliches Vorgehen bei iOS).
      const ctx = kontext();
      if (!ctx || typeof ctx.createBuffer !== 'function') return;
      const puffer = ctx.createBuffer(1, 1, 22050);
      const quelle = ctx.createBufferSource();
      quelle.buffer = puffer;
      quelle.connect(ctx.destination);
      quelle.start(0);
    },
    setStumm(aktiv) {
      stummAktiv = aktiv;
      if (aktiv) stopp();
    },
    signal(art) {
      const schluessel: TonKey = art === 'fortsetzen' ? 'pause' : art;
      if (stummAktiv || !tonFreigaben[schluessel]) return;
      signalToene[art]?.();
    },
    ansage(text) {
      if (stummAktiv) return;
      spreche(text);
    },
    stopp,
    dispose,
  };
}

// Baut einen kurzen Ansagetext für die Sprachausgabe: Name und Dauer immer,
// dazu die Anleitung nur bis zu einer Satzgrenze innerhalb des Limits, damit
// die Ansage nicht länger dauert als die Übung. Atem-Cues kommen dazu, wenn
// noch genug Platz ist.
export function ansageTextFuer(
  uebung: Pick<Uebung, 'name' | 'dauer' | 'anleitung' | 'atemrhythmus'>,
  maxZeichen = 220,
): string {
  let text = `${uebung.name}. ${uebung.dauer}`;
  const saetze = String(uebung.anleitung ?? '').match(/[^.!?]+[.!?]?/g) ?? [];
  for (const satz of saetze) {
    const s = satz.trim();
    if (!s) continue;
    if (`${text} ${s}`.length > maxZeichen) break;
    text += ` ${s}`;
  }
  if (uebung.atemrhythmus) {
    const atem = `Beim Einatmen: ${uebung.atemrhythmus.einatmen}. Beim Ausatmen: ${uebung.atemrhythmus.ausatmen}.`;
    if (`${text} ${atem}`.length <= maxZeichen + 80) {
      text += ` ${atem}`;
    }
  }
  return text;
}
