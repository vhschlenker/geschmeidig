import assert from 'node:assert/strict';
import test from 'node:test';
import { ansageTextFuer, erstelleSignalgeber } from '../src/sound.ts';

interface FakeOscillator {
  frequency: { value: number };
  type: string;
  connect: () => void;
  start: () => void;
  stop: () => void;
}

class FakeAnsage {
  text: string;
  lang = '';
  rate = 1;

  constructor(text: string) {
    this.text = text;
  }
}

function fakeUmgebung() {
  const oszillatoren: FakeOscillator[] = [];
  const ansagen: FakeAnsage[] = [];
  let abbrueche = 0;
  let schliessungen = 0;
  class FakeAudioContext {
    currentTime = 0;
    state = 'running';
    destination = {};

    createOscillator(): FakeOscillator {
      const oszillator: FakeOscillator = {
        frequency: { value: 0 },
        type: '',
        connect: () => {},
        start: () => {
          oszillatoren.push(oszillator);
        },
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

    close(): Promise<void> {
      this.state = 'closed';
      schliessungen += 1;
      return Promise.resolve();
    }
  }
  globalThis.window = {
    AudioContext: FakeAudioContext,
    speechSynthesis: {
      cancel: () => {
        abbrueche += 1;
      },
      speak: (ansage: FakeAnsage) => {
        ansagen.push(ansage);
      },
    },
  } as unknown as Window & typeof globalThis;
  globalThis.SpeechSynthesisUtterance = FakeAnsage as unknown as typeof SpeechSynthesisUtterance;
  return { oszillatoren, ansagen, abbrueche: () => abbrueche, schliessungen: () => schliessungen };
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

test('setStumm funktioniert auch destrukturiert ohne this-Bindung', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ sprache: true });
  const { setStumm } = geber;
  setStumm(true);
  assert.equal(umgebung.abbrueche(), 1);
  geber.ansage('Hallo');
  assert.equal(umgebung.ansagen.length, 0);
});

test('dispose schließt den AudioContext und bricht Ansagen ab', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ sprache: true });
  geber.signal('start');
  geber.ansage('Hallo');
  const abbruecheVorDispose = umgebung.abbrueche();
  geber.dispose();
  assert.equal(umgebung.schliessungen(), 1);
  assert.equal(umgebung.abbrueche(), abbruecheVorDispose + 1);
  geber.dispose();
  assert.equal(umgebung.schliessungen(), 1);
  assert.equal(umgebung.abbrueche(), abbruecheVorDispose + 1);
});

test('Stummschalten schließt den AudioContext nicht', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber();
  geber.signal('start');
  geber.setStumm(true);
  assert.equal(umgebung.schliessungen(), 0);
  geber.dispose();
  assert.equal(umgebung.schliessungen(), 1);
});

test('Pause-Freigabe gilt für Pause und Fortsetzen gemeinsam', () => {
  const umgebung = fakeUmgebung();
  const geber = erstelleSignalgeber({ toene: { pause: false } });
  geber.signal('pause');
  geber.signal('fortsetzen');
  assert.equal(umgebung.oszillatoren.length, 0);
  geber.signal('start');
  assert.equal(umgebung.oszillatoren.length, 2);
});

test('ansageTextFuer enthält Name, Dauer und kurze Anleitungen vollständig', () => {
  const text = ansageTextFuer({ name: 'Katze-Kuh', dauer: '60s', anleitung: 'Geh in den Vierfüßlerstand. Atme ruhig.' });
  assert.ok(text.includes('Katze-Kuh'));
  assert.ok(text.includes('60s'));
  assert.ok(text.includes('Geh in den Vierfüßlerstand.'));
  assert.ok(text.includes('Atme ruhig.'));
});

test('ansageTextFuer kürzt lange Anleitungen an Satzgrenzen', () => {
  const uebung = {
    name: 'Lange Übung',
    dauer: '30s',
    anleitung: 'Erster Satz. Zweiter Satz. Das ist ein sehr langer dritter Satz, der das Limit deutlich überschreiten würde und daher nicht mehr mit gesprochen werden soll.',
  };
  const text = ansageTextFuer(uebung, 60);
  assert.ok(text.includes('Erster Satz.'));
  assert.ok(!text.includes('dritter Satz'));
  assert.ok(text.endsWith('.'));
});

test('ansageTextFuer nimmt Atem-Cues nur bei genug Platz auf', () => {
  const mitAtem = ansageTextFuer({
    name: 'Kurz',
    dauer: '30s',
    anleitung: 'Ein Satz.',
    atemrhythmus: { einatmen: 'ein', ausatmen: 'aus' },
  });
  assert.ok(mitAtem.includes('Beim Einatmen: ein.'));

  const ohnePlatz = ansageTextFuer(
    {
      name: 'Lang',
      dauer: '30s',
      anleitung: 'Ein Satz.',
      atemrhythmus: { einatmen: 'x'.repeat(200), ausatmen: 'y'.repeat(200) },
    },
    60,
  );
  assert.ok(!ohnePlatz.includes('Beim Einatmen'));
});
