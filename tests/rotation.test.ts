import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';
import {
  abspielRegistrieren,
  dauerInSekunden,
  istFuerBueroGeeignet,
  routineRegistrieren,
  vortagISO,
  waehleRoutine,
} from '../src/rotation.ts';
import type { NutzerZustand, RoutineRegistry, Uebung, Wissensbasis } from '../src/types.ts';

const wissensbasis = parse(
  readFileSync(new URL('../data/wissensbasis.yaml', import.meta.url), 'utf8'),
) as Wissensbasis;

type TestZustand = Pick<
  NutzerZustand,
  'ausgeschlossen' | 'hatBand' | 'verlauf' | 'gezeigt'
>;

const leererZustand: TestZustand = { ausgeschlossen: [], hatBand: false, verlauf: {}, gezeigt: {} };

test('dauerInSekunden schätzt Freitext-Dauern', () => {
  assert.equal(dauerInSekunden('60s, 8-10 langsame Wdh.'), 60);
  assert.equal(dauerInSekunden('je Seite 20-30s'), 50);
  assert.equal(dauerInSekunden('45s je Seite'), 90);
  assert.equal(dauerInSekunden('10 Wdh.'), 40);
  assert.equal(dauerInSekunden('ca. 1-3 Min., mehrmals täglich'), 120);
  assert.equal(dauerInSekunden('30-60s'), 45);
});

test('vortagISO zieht einen Kalendertag ab', () => {
  assert.equal(vortagISO('2026-03-01'), '2026-02-28');
  assert.equal(vortagISO('2026-01-01'), '2025-12-31');
});

test('Morgen-Routine enthält die Basis und genau eine Rotation', () => {
  const routine = waehleRoutine(wissensbasis, 'morgens', '2026-03-02', leererZustand);
  assert.deepEqual(routine.basis.map((u) => u.id), ['MOR-01', 'MOR-03', 'MOR-06']);
  assert.equal(routine.rotation.length, 1);
  assert.ok(routine.gesamtSekunden <= 300);
});

test('Auswahl ist bei gleichem Zustand deterministisch', () => {
  const a = waehleRoutine(wissensbasis, 'tagsueber', '2026-03-02', leererZustand);
  const b = waehleRoutine(wissensbasis, 'tagsueber', '2026-03-02', leererZustand);
  assert.deepEqual(a.rotation.map((u) => u.id), b.rotation.map((u) => u.id));
});

test('Folgetag wiederholt keine Rotationsübung des Vortags', () => {
  const heute = waehleRoutine(wissensbasis, 'morgens', '2026-03-02', leererZustand);
  const zustand = routineRegistrieren(leererZustand, heute);
  const morgen = waehleRoutine(wissensbasis, 'morgens', '2026-03-03', zustand);
  const heuteIds = new Set([...heute.basis, ...heute.rotation].map((u) => u.id));
  for (const uebung of morgen.rotation) {
    assert.ok(!heuteIds.has(uebung.id), `${uebung.id} war schon am Vortag dabei`);
  }
});

test('Ausgeschlossene Übungen erscheinen nirgends mehr', () => {
  const pool = wissensbasis.routinen.morgens.rotations_pool!;
  const zustand = { ...leererZustand, ausgeschlossen: pool.filter((id) => id !== 'MOR-02') };
  const routine = waehleRoutine(wissensbasis, 'morgens', '2026-03-02', zustand);
  assert.deepEqual(routine.rotation.map((u) => u.id), ['MOR-02']);
});

test('TAG-39 nur mit Theraband', () => {
  const ohneBand = waehleRoutine(wissensbasis, 'tagsueber', '2026-03-02', leererZustand);
  assert.ok(!ohneBand.rotation.some((u) => u.id === 'TAG-39'));

  const nurBandPool = {
    ...wissensbasis,
    routinen: {
      ...wissensbasis.routinen,
      tagsüber: {
        ...wissensbasis.routinen.tagsüber,
        basis: [],
        rotations_pool: ['TAG-39'],
        rotations_anzahl: 1,
      },
    },
  };
  const ohne = waehleRoutine(nurBandPool, 'tagsueber', '2026-03-02', leererZustand);
  assert.equal(ohne.rotation.length, 0);
  const mit = waehleRoutine(nurBandPool, 'tagsueber', '2026-03-02', { ...leererZustand, hatBand: true });
  assert.deepEqual(mit.rotation.map((u) => u.id), ['TAG-39']);
});

test('Tagsüber-Routine nur mit Übungen für den Arbeitsplatz', () => {
  const routine = waehleRoutine(wissensbasis, 'tagsueber', '2026-03-02', leererZustand);
  for (const uebung of [...routine.basis, ...routine.rotation]) {
    assert.ok(istFuerBueroGeeignet(uebung), `${uebung.id} ist nicht für das Büro geeignet`);
  }
  assert.ok(routine.rotation.length >= 2 && routine.rotation.length <= 3);
  assert.ok(routine.gesamtSekunden <= 300);
});

test('Bett-Routine nutzt ausschließlich den Bett-Pool und bleibt im Budget', () => {
  const routine = waehleRoutine(wissensbasis, 'bett', '2026-03-02', leererZustand);
  const poolIds = new Set(wissensbasis.routinen.morgens.modus_bett!.pool);
  assert.ok(routine.basis.length === 0);
  assert.ok(routine.rotation.length >= 1);
  for (const uebung of routine.rotation) {
    assert.ok(poolIds.has(uebung.id), `${uebung.id} gehört nicht zum Bett-Pool`);
  }
  assert.ok(routine.gesamtSekunden <= 300);
});

test('Registrieren erhöht Zähler und hält den Vortag vor', () => {
  const routine = waehleRoutine(wissensbasis, 'abends', '2026-03-02', leererZustand);
  const zustand = routineRegistrieren(leererZustand, routine);
  assert.deepEqual(zustand.verlauf.abends['2026-03-02'], [...routine.basis, ...routine.rotation].map((u) => u.id));
  const ersteRotation = routine.rotation[0];
  assert.equal(zustand.gezeigt[ersteRotation.id].anzahl, 1);
  assert.equal(zustand.gezeigt[ersteRotation.id].zuletzt, '2026-03-02');
});

test('Zusatz-Impulse erscheinen nie zusätzlich in der Rotation', () => {
  let zustand = { ...leererZustand };
  const start = new Date('2026-03-01T12:00:00Z');
  for (let tag = 0; tag < 60; tag++) {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + tag);
    const datum = d.toISOString().slice(0, 10);
    const routine = waehleRoutine(wissensbasis, 'tagsueber', datum, zustand);
    const ids = new Set([...routine.basis, ...routine.rotation].map((u) => u.id));
    for (const extra of routine.extras) {
      assert.ok(!ids.has(extra.id), `${extra.id} am ${datum} doppelt angezeigt`);
    }
    zustand = routineRegistrieren(zustand, routine);
  }
});

test('Erneutes Registrieren ersetzt den Tag ohne Doppelzählung', () => {
  const u = (id: string): Uebung => {
    const uebung = wissensbasis.übungen.find((e) => e.id === id);
    if (!uebung) throw new Error(`Unbekannte Test-Übung: ${id}`);
    return uebung;
  };
  const routine = (ids: string[]): RoutineRegistry => ({
    slotKey: 'morgens',
    datum: '2026-03-02',
    basis: ids.map(u),
    rotation: [],
  });
  let zustand = routineRegistrieren(leererZustand, routine(['MOR-01', 'MOR-02']));
  zustand = routineRegistrieren(zustand, routine(['MOR-01', 'MOR-03']));
  assert.deepEqual(zustand.verlauf.morgens['2026-03-02'], ['MOR-01', 'MOR-03']);
  assert.equal(zustand.gezeigt['MOR-01'].anzahl, 1);
  assert.equal(zustand.gezeigt['MOR-02'], undefined);
  assert.equal(zustand.gezeigt['MOR-03'].anzahl, 1);
});

test('Abspiel registriert nur die tatsächlich gespielten Übungen', () => {
  const routine = waehleRoutine(wissensbasis, 'morgens', '2026-03-02', leererZustand);
  const alle = [...routine.basis, ...routine.rotation];
  const abIndex1 = alle.slice(1).map((u) => u.id);
  const zustand = abspielRegistrieren(leererZustand, wissensbasis, routine, abIndex1);
  assert.deepEqual(zustand.verlauf.morgens['2026-03-02'], abIndex1);
  assert.equal(zustand.gezeigt[alle[0].id], undefined);
  assert.equal(zustand.gezeigt[alle[1].id].anzahl, 1);
});

test('Teil-Abspiel verwirft keine bereits erfassten Übungen des Tages', () => {
  const routine = waehleRoutine(wissensbasis, 'morgens', '2026-03-02', leererZustand);
  const ids = [...routine.basis, ...routine.rotation].map((u) => u.id);
  let zustand = abspielRegistrieren(leererZustand, wissensbasis, routine, ids);
  zustand = abspielRegistrieren(zustand, wissensbasis, routine, ids.slice(2));
  assert.deepEqual(zustand.verlauf.morgens['2026-03-02'], ids);
  for (const id of ids) {
    assert.equal(zustand.gezeigt[id].anzahl, 1, `${id} wurde doppelt gezählt`);
  }
});

test('Abspiel am Folgetag erhöht die Zähler erneut', () => {
  const routine = waehleRoutine(wissensbasis, 'morgens', '2026-03-02', leererZustand);
  const ids = [...routine.basis, ...routine.rotation].map((u) => u.id);
  let zustand = abspielRegistrieren(leererZustand, wissensbasis, routine, ids);
  const folgeRoutine = { ...routine, datum: '2026-03-03' };
  zustand = abspielRegistrieren(zustand, wissensbasis, folgeRoutine, ids);
  assert.equal(zustand.gezeigt[ids[0]].anzahl, 2);
  assert.equal(zustand.gezeigt[ids[0]].zuletzt, '2026-03-03');
});
