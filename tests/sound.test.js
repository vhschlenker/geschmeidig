import assert from 'node:assert/strict';
import test from 'node:test';
import { erstelleSignalgeber } from '../src/sound.js';

function fakeUmgebung() {
  const oszillatoren = [];
  const ansagen = [];
  let abbrueche = 0;
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = {};
    }
    createOscillator() {
      const oszillator = {
        frequency: { value: 0 },
        type: '',
        connect: () => {},
        start: () => oszillatoren.push(oszillator),
        stop: () => {},
      };
      return oszillator;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
      };
    }
    resume() {}
  }
  globalThis.window = {
    AudioContext: FakeAudioContext,
    speechSynthesis: {
      cancel: () => {
        abbrueche += 1;
      },
      speak: (ansage) => ansagen.push(ansage),
    },
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  return { oszillatoren, ansagen, abbrueche: () => abbrueche };
}

test('Signaltöne lassen sich pro Art ausschalten', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ toene: { start: false } });
  geber.signal('start');
  assert.equal(umgebung.oszillatoren.length, 0);
  geber.signal('ende');
  assert.equal(umgebung.oszillatoren.length, 2);
});

test('Stumm unterdrückt Töne und Ansagen', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ stumm: true, sprache: true });
  geber.signal('fertig');
  geber.ansage('Hallo');
  assert.equal(umgebung.oszillatoren.length, 0);
  assert.equal(umgebung.ansagen.length, 0);
});

test('Sprachansagen nur bei aktivierter Sprachausgabe', () => {
  const umgebung = fakeUmgebung();
  const stummGeber = erstelleSignalgeber({ sprache: false });
  stummGeber.ansage('Hallo');
  assert.equal(umgebung.ansagen.length, 0);

  const geber = erstelleSignalgeber({ sprache: true });
  geber.ansage('Übung eins');
  assert.equal(umgebung.ansagen.length, 1);
  assert.equal(umgebung.ansagen[0].text, 'Übung eins');
  assert.equal(umgebung.ansagen[0].lang, 'de-DE');
});

test('setStumm bricht laufende Ansagen ab', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ sprache: true });
  geber.setStumm(true);
  assert.equal(umgebung.abbrueche(), 1);
});

test('Pause-Freigabe gilt für Pause und Fortsetzen gemeinsam', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ toene: { pause: false } });
  geber.signal('pause');
  geber.signal('fortsetzen');
  assert.equal(umgebung.oszillatoren.length, 0);
  geber.signal('start');
  assert.equal(umgebung.oszillatoren.length, 1);
});
