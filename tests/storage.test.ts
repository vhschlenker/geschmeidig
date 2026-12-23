import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDARD_TOENE } from '../src/sound.ts';
import { ladeZustand, speichereZustand, SCHEMA_VERSION } from '../src/storage.ts';
import type { NutzerZustand } from '../src/types.ts';

const SCHLUESSEL = 'geschmeidig.v2';
const LEGACY_SCHLUESSEL = 'geschmeidig.v1';
const HEUTE = '2026-06-15';

function localStorageMock(): Storage {
  const speicher = new Map<string, string>();
  return {
    get length() {
      return speicher.size;
    },
    clear: () => {
      speicher.clear();
    },
    getItem: (k: string) => (speicher.has(k) ? speicher.get(k)! : null),
    key: (index: number) => [...speicher.keys()][index] ?? null,
    removeItem: (k: string) => {
      speicher.delete(k);
    },
    setItem: (k: string, v: string) => {
      speicher.set(k, String(v));
    },
  };
}

function speichern(wert: unknown, schluessel = SCHLUESSEL): void {
  localStorage.setItem(schluessel, JSON.stringify(wert));
}

function gelesenerRoh(): string {
  const roh = localStorage.getItem(SCHLUESSEL);
  if (roh === null) throw new Error('Kein gespeicherter Zustand vorhanden');
  return roh;
}

function gespeicherterZustand(): NutzerZustand {
  return JSON.parse(gelesenerRoh()) as NutzerZustand;
}

test('ladeZustand liefert Standardwerte ohne gespeicherte Daten', () => {
  globalThis.localStorage = localStorageMock();
  const zustand = ladeZustand(null, HEUTE);
  assert.equal(zustand.version, SCHEMA_VERSION);
  assert.deepEqual(zustand.ausgeschlossen, []);
  assert.equal(zustand.hatBand, false);
  assert.deepEqual(zustand.toene, STANDARD_TOENE);
  assert.equal(zustand.sprache, false);
  assert.equal(zustand.stumm, false);
});

test('Gespeicherte Teilwerte werden mit Standardwerten zusammengeführt', () => {
  globalThis.localStorage = localStorageMock();
  speichern({ toene: { start: false }, hatBand: true, ausgeschlossen: ['MOR-01'] });
  const zustand = ladeZustand(null, HEUTE);
  assert.equal(zustand.toene.start, false);
  assert.equal(zustand.toene.ende, true);
  assert.equal(zustand.hatBand, true);
  assert.deepEqual(zustand.ausgeschlossen, ['MOR-01']);
});

test('Ungültiges JSON führt zu Standardwerten', () => {
  globalThis.localStorage = localStorageMock();
  localStorage.setItem(SCHLUESSEL, '{kaputt');
  const zustand = ladeZustand(null, HEUTE);
  assert.equal(zustand.hatBand, false);
  assert.deepEqual(zustand.toene, STANDARD_TOENE);
});

test('speichereZustand schreibt einen lesbaren Stand mit Schemaversion', () => {
  globalThis.localStorage = localStorageMock();
  const zustand = ladeZustand(null, HEUTE);
  zustand.sprache = true;
  speichereZustand(zustand, HEUTE);
  const gespeichert = gespeicherterZustand();
  assert.equal(gespeichert.sprache, true);
  assert.equal(gespeichert.version, SCHEMA_VERSION);
});

test('Unbekannte Übungs-IDs werden überall beim Laden verworfen', () => {
  globalThis.localStorage = localStorageMock();
  speichern({
    ausgeschlossen: ['MOR-01', 'ALT-99'],
    verlauf: { morgens: { [HEUTE]: ['MOR-01', 'ALT-99'] } },
    gezeigt: {
      'MOR-01': { anzahl: 1, zuletzt: HEUTE },
      'ALT-99': { anzahl: 4, zuletzt: HEUTE },
    },
  });
  const zustand = ladeZustand(new Set(['MOR-01', 'MOR-02']), HEUTE);
  assert.deepEqual(zustand.ausgeschlossen, ['MOR-01']);
  assert.deepEqual(zustand.verlauf, { morgens: { [HEUTE]: ['MOR-01'] } });
  assert.deepEqual(zustand.gezeigt, { 'MOR-01': { anzahl: 1, zuletzt: HEUTE } });
});

test('Falsche Feldtypen führen zu Standardwerten statt zu Abstürzen', () => {
  globalThis.localStorage = localStorageMock();
  speichern({
    ausgeschlossen: 'MOR-01',
    hatBand: 'ja',
    sprache: 1,
    stumm: null,
    toene: { start: 'nein', ende: false },
    verlauf: { morgens: { '2026-03-02': 'kaputt', '2026-03-03': ['MOR-01'] } },
    gezeigt: { 'MOR-01': { anzahl: 'viele' }, 'MOR-02': { anzahl: 2, zuletzt: 42 } },
  });
  const zustand = ladeZustand(null, '2026-03-03');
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
  speichern(['MOR-01']);
  const zustand = ladeZustand(null, HEUTE);
  assert.deepEqual(zustand.ausgeschlossen, []);
  assert.equal(zustand.hatBand, false);
});

test('Frischer Zustand teilt keine Referenzen zwischen Aufrufen', () => {
  globalThis.localStorage = localStorageMock();
  const a = ladeZustand(null, HEUTE);
  const b = ladeZustand(null, HEUTE);
  a.verlauf.morgens = { [HEUTE]: ['MOR-01'] };
  a.ausgeschlossen.push('MOR-01');
  assert.deepEqual(b.verlauf, {});
  assert.deepEqual(b.ausgeschlossen, []);
});

test('Legacy-Zustand wird migriert und unter dem neuen Schlüssel gespeichert', () => {
  globalThis.localStorage = localStorageMock();
  speichern(
    {
      hatBand: true,
      ausgeschlossen: ['MOR-01'],
      verlauf: { morgens: { [HEUTE]: ['MOR-01'] } },
    },
    LEGACY_SCHLUESSEL,
  );
  const zustand = ladeZustand(null, HEUTE);
  assert.equal(zustand.version, SCHEMA_VERSION);
  assert.equal(zustand.hatBand, true);
  assert.deepEqual(zustand.ausgeschlossen, ['MOR-01']);
  assert.equal(localStorage.getItem(LEGACY_SCHLUESSEL), null);
  const gespeichert = gespeicherterZustand();
  assert.equal(gespeichert.version, SCHEMA_VERSION);
  assert.equal(gespeichert.hatBand, true);
});

test('Verlauf behält genau die letzten 90 Kalendertage einschließlich heute', () => {
  globalThis.localStorage = localStorageMock();
  speichern({
    verlauf: {
      morgens: {
        '2026-03-17': ['MOR-01'],
        '2026-03-18': ['MOR-01'],
        [HEUTE]: ['MOR-02'],
        '2026-06-16': ['MOR-03'],
        kaputt: ['MOR-01'],
      },
    },
  });
  const zustand = ladeZustand(null, HEUTE);
  assert.deepEqual(zustand.verlauf, {
    morgens: {
      '2026-03-18': ['MOR-01'],
      [HEUTE]: ['MOR-02'],
    },
  });
});

test('Auch das Speichern entfernt abgelaufene Verlaufseinträge', () => {
  globalThis.localStorage = localStorageMock();
  const zustand = ladeZustand(null, HEUTE);
  zustand.verlauf = {
    morgens: {
      '2020-01-01': ['MOR-01'],
      [HEUTE]: ['MOR-02'],
    },
  };
  speichereZustand(zustand, HEUTE);
  const gespeichert = gespeicherterZustand();
  assert.deepEqual(gespeichert.verlauf, { morgens: { [HEUTE]: ['MOR-02'] } });
});

test('Kumulierte Statistik bleibt trotz altem Zuletzt-Datum erhalten', () => {
  globalThis.localStorage = localStorageMock();
  speichern({
    gezeigt: { 'MOR-01': { anzahl: 5, zuletzt: '2020-01-01' } },
  });
  const zustand = ladeZustand(null, HEUTE);
  assert.deepEqual(zustand.gezeigt, { 'MOR-01': { anzahl: 5, zuletzt: '2020-01-01' } });
});

test('Eine zukünftige Schemaversion wird weder gelesen noch überschrieben', () => {
  globalThis.localStorage = localStorageMock();
  speichern({ version: SCHEMA_VERSION + 1, hatBand: true });
  const roh = gelesenerRoh();
  const zustand = ladeZustand(null, HEUTE);
  assert.equal(zustand.version, SCHEMA_VERSION + 1);
  assert.equal(zustand.hatBand, false);
  speichereZustand(zustand, HEUTE);
  assert.equal(localStorage.getItem(SCHLUESSEL), roh);
});
