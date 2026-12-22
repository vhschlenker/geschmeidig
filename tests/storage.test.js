import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDARD_TOENE } from '../src/sound.js';
import { ladeZustand, speichereZustand } from '../src/storage.js';

function localStorageMock() {
  const speicher = new Map();
  return {
    getItem: (k) => (speicher.has(k) ? speicher.get(k) : null),
    setItem: (k, v) => speicher.set(k, String(v)),
    removeItem: (k) => speicher.delete(k),
  };
}

test('ladeZustand liefert Standardwerte ohne gespeicherte Daten', () => {
  globalThis.localStorage = localStorageMock();
  const zustand = ladeZustand();
  assert.deepEqual(zustand.ausgeschlossen, []);
  assert.equal(zustand.hatBand, false);
  assert.deepEqual(zustand.toene, STANDARD_TOENE);
  assert.equal(zustand.sprache, false);
  assert.equal(zustand.stumm, false);
});

test('Gespeicherte Teilwerte werden mit Standardwerten zusammengeführt', () => {
  globalThis.localStorage = localStorageMock();
  localStorage.setItem(
    'geschmeidig.v1',
    JSON.stringify({ toene: { start: false }, hatBand: true, ausgeschlossen: ['MOR-01'] }),
  );
  const zustand = ladeZustand();
  assert.equal(zustand.toene.start, false);
  assert.equal(zustand.toene.ende, true);
  assert.equal(zustand.hatBand, true);
  assert.deepEqual(zustand.ausgeschlossen, ['MOR-01']);
});

test('Ungültiges JSON führt zu Standardwerten', () => {
  globalThis.localStorage = localStorageMock();
  localStorage.setItem('geschmeidig.v1', '{kaputt');
  const zustand = ladeZustand();
  assert.equal(zustand.hatBand, false);
  assert.deepEqual(zustand.toene, STANDARD_TOENE);
});

test('speichereZustand schreibt einen lesbaren Stand', () => {
  globalThis.localStorage = localStorageMock();
  const zustand = ladeZustand();
  zustand.sprache = true;
  speichereZustand(zustand);
  const gespeichert = JSON.parse(localStorage.getItem('geschmeidig.v1'));
  assert.equal(gespeichert.sprache, true);
});
