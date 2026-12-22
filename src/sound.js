// Akustische Rückmeldung für den Player: Signaltöne über WebAudio und
// optionale Sprachansagen über SpeechSynthesis. Beides lässt sich
// zur Laufzeit ein- und ausschalten.

export function erstelleSignalgeber() {
  let audioKontext = null;
  let tonAktiv = true;
  let spracheAktiv = false;

  function kontext() {
    const AudioContextKlasse = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContextKlasse) return null;
    if (!audioKontext) audioKontext = new AudioContextKlasse();
    if (audioKontext.state === 'suspended') audioKontext.resume();
    return audioKontext;
  }

  function ton(frequenz, dauerSekunden, verzoegerung = 0, lautstaerke = 0.18) {
    if (!tonAktiv) return;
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
    setTon(aktiv) {
      tonAktiv = aktiv;
    },
    setSprache(aktiv) {
      spracheAktiv = aktiv;
      if (!aktiv) this.stopp();
    },
    signal(art) {
      signalToene[art]?.();
    },
    ansage(text) {
      spreche(text);
    },
    stopp() {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    },
  };
}
