import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDARD_TOENE } from '../src/sound.ts';
import { ladeZustand, speichereZustand } from '../src/storage.ts';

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

test('Unbekannte Übungs-IDs werden beim Laden verworfen', () => {
  globalThis.localStorage = localStorageMock();
  localStorage.setItem(
    'geschmeidig.v1',
    JSON.stringify({ ausgeschlossen: ['MOR-01', 'ALT-99'] }),
  );
  const zustand = ladeZustand(new Set(['MOR-01', 'MOR-02']));
  assert.deepEqual(zustand.ausgeschlossen, ['MOR-01']);
});

test('Falsche Feldtypen führen zu Standardwerten statt zu Abstürzen', () => {
  globalThis.localStorage = localStorageMock();
  localStorage.setItem(
    'geschmeidig.v1',
    JSON.stringify({
      ausgeschlossen: 'MOR-01',
      hatBand: 'ja',
      sprache: 1,
      stumm: null,
      toene: { start: 'nein', ende: false },
      verlauf: { morgens: { '2026-03-02': 'kaputt', '2026-03-03': ['MOR-01'] } },
      gezeigt: { 'MOR-01': { anzahl: 'viele' }, 'MOR-02': { anzahl: 2, zuletzt: 42 } },
    }),
  );
  const zustand = ladeZustand();
  assert.deepEqual(zustand.ausgeschlossen, []);
  assert.equal(zustand.hatBand, false);
  assert.equal(zustand.sprache, false);
  assert.equal(zustand.stumm, false);
  assert.equal(zustand.toene.start, true);
  assert.equal(zustand.toene.ende, false);
  assert.deepEqual(zustand.verlauf, { morgens: { '2026-03-03': ['MOR-01'] } });
  assert.deepEqual(zustand.gezeigt, { 'MOR-02': { anzahl: 2, zuletzt: '' } });
});

test('Kein Objekt im Speicher führt zu Standardwerten', () => {
  globalThis.localStorage = localStorageMock();
  localStorage.setItem('geschmeidig.v1', JSON.stringify(['MOR-01']));
  const zustand = ladeZustand();
  assert.deepEqual(zustand.ausgeschlossen, []);
  assert.equal(zustand.hatBand, false);
});

test('Frischer Zustand teilt keine Referenzen zwischen Aufrufen', () => {
  globalThis.localStorage = localStorageMock();
  const a = ladeZustand();
  const b = ladeZustand();
  a.verlauf.morgens = { '2026-03-02': ['MOR-01'] };
  a.ausgeschlossen.push('MOR-01');
  assert.deepEqual(b.verlauf, {});
  assert.deepEqual(b.ausgeschlossen, []);
});
