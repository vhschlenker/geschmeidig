// Akustische Rückmeldung für den Player: Signaltöne über WebAudio und
// optionale Sprachansagen über SpeechSynthesis. Jede Signalart lässt sich
// vor dem Start in den Einstellungen einzeln ein- und ausschalten; im
// Player gibt es zusätzlich einen schnellen Stumm-Schalter.

export const TON_OPTIONEN = [
  { key: 'start', label: 'Startton je Übung' },
  { key: 'countdown', label: 'Piepser in den letzten 3 Sekunden' },
  { key: 'ende', label: 'Endsignal je Übung' },
  { key: 'uebergang', label: 'Ton beim Übungswechsel' },
  { key: 'fertig', label: 'Melodie am Routine-Ende' },
  { key: 'pause', label: 'Ton bei Pause und Fortsetzen' },
];

export const STANDARD_TOENE = Object.fromEntries(TON_OPTIONEN.map((o) => [o.key, true]));

export function erstelleSignalgeber({ toene = {}, sprache = false, stumm = false } = {}) {
  let audioKontext = null;
  const tonFreigaben = { ...STANDARD_TOENE, ...toene };
  let spracheAktiv = sprache;
  let stummAktiv = stumm;

  function kontext() {
    const AudioContextKlasse = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextKlasse) return null;
    if (!audioKontext) audioKontext = new AudioContextKlasse();
    if (audioKontext.state === 'suspended') audioKontext.resume();
    return audioKontext;
  }

  function ton(frequenz, dauerSekunden, verzoegerung = 0, lautstaerke = 0.18) {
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

  function spreche(text) {
    if (!spracheAktiv || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const ansage = new SpeechSynthesisUtterance(text);
    ansage.lang = 'de-DE';
    ansage.rate = 0.95;
    window.speechSynthesis.speak(ansage);
  }

  const signalToene = {
    start: () => ton(880, 0.12),
    countdown: () => ton(660, 0.07, 0, 0.12),
    ende: () => {
      ton(523, 0.12);
      ton(784, 0.18, 0.14);
    },
    uebergang: () => ton(440, 0.1),
    fertig: () => {
      ton(523, 0.12, 0);
      ton(659, 0.12, 0.15);
      ton(784, 0.25, 0.3);
    },
    pause: () => ton(392, 0.1),
    fortsetzen: () => ton(587, 0.1),
  };

  return {
    setTon(art, aktiv) {
      tonFreigaben[art] = aktiv;
    },
    setSprache(aktiv) {
      spracheAktiv = aktiv;
      if (!aktiv) this.stopp();
    },
    setStumm(aktiv) {
      stummAktiv = aktiv;
      if (aktiv) this.stopp();
    },
    signal(art) {
      const schluessel = art === 'fortsetzen' ? 'pause' : art;
      if (stummAktiv || !tonFreigaben[schluessel]) return;
      signalToene[art]?.();
    },
    ansage(text) {
      if (stummAktiv) return;
      spreche(text);
    },
    stopp() {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    },
  };
}
