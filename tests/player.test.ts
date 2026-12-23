import assert from 'node:assert/strict';
import test from 'node:test';
import { Player } from '../src/player.ts';
import type { PlayerOptionen, PlayerSnapshot } from '../src/player.ts';
import type { SignalArt, Uebung } from '../src/types.ts';

function testUebungen(): Uebung[] {
  return [
    { id: 'A', name: 'Erste', dauer: '30s', position: 'sitzen', typ: 'mobilisation', anleitung: 'Erste Anleitung' },
    { id: 'B', name: 'Zweite', dauer: '60s', position: 'stehen', typ: 'dehnung_dynamisch', anleitung: 'Zweite Anleitung' },
    { id: 'C', name: 'Dritte', dauer: '45s', position: 'liegen', typ: 'entspannung', anleitung: 'Dritte Anleitung' },
  ];
}

function testPlayer(optionen: Partial<PlayerOptionen> = {}) {
  let zeit = 1_000_000;
  const signale: SignalArt[] = [];
  const snapshots: PlayerSnapshot[] = [];
  const player = new Player({
    uebungen: testUebungen(),
    now: () => zeit,
    onSignal: (s) => signale.push(s),
    onUpdate: (s) => snapshots.push(s),
    uebergangSekunden: 5,
    ...optionen,
  });
  return {
    player,
    signale,
    snapshots,
    vorspulen: (ms: number) => {
      zeit += ms;
    },
  };
}

test('Start beginnt mit der ersten Übung und vollem Countdown', () => {
  const { player } = testPlayer();
  player.start();
  const s = player.snapshot();
  assert.equal(s.status, 'aktiv');
  assert.equal(s.phase, 'uebung');
  assert.equal(s.index, 0);
  assert.equal(s.verbleibendSekunden, 30);
  assert.equal(s.anzahl, 3);
});

test('Startindex wählt die Übung zum Einsteigen', () => {
  const { player } = testPlayer();
  player.start(1);
  assert.equal(player.snapshot().uebung.id, 'B');
  assert.equal(player.snapshot().verbleibendSekunden, 60);
});

test('Tick lässt den Countdown laufen', () => {
  const { player, vorspulen } = testPlayer();
  player.start();
  vorspulen(10_000);
  player.tick();
  assert.equal(player.snapshot().verbleibendSekunden, 20);
});

test('Pause friert die Restzeit ein, Fortsetzen läuft weiter', () => {
  const { player, vorspulen } = testPlayer();
  player.start();
  vorspulen(10_000);
  player.tick();
  player.togglePause();
  assert.equal(player.snapshot().status, 'pausiert');
  vorspulen(60_000);
  player.tick();
  assert.equal(player.snapshot().verbleibendSekunden, 20);
  player.togglePause();
  vorspulen(5_000);
  player.tick();
  assert.equal(player.snapshot().verbleibendSekunden, 15);
});

test('Nach der Übung folgt eine Übergangsphase, dann die nächste Übung', () => {
  const { player, vorspulen, signale } = testPlayer();
  player.start();
  vorspulen(30_000);
  player.tick();
  assert.equal(player.snapshot().phase, 'uebergang');
  assert.equal(player.snapshot().index, 0);
  assert.equal(player.snapshot().verbleibendSekunden, 5);
  vorspulen(5_000);
  player.tick();
  assert.equal(player.snapshot().phase, 'uebung');
  assert.equal(player.snapshot().index, 1);
  assert.ok(signale.includes('ende'));
  assert.ok(signale.includes('uebergang'));
  assert.ok(signale.includes('start'));
});

test('Nach der letzten Übung endet der Player mit Fertig-Signal', () => {
  const { player, vorspulen, signale } = testPlayer();
  player.start(2);
  vorspulen(45_000);
  player.tick();
  assert.equal(player.snapshot().status, 'beendet');
  assert.ok(signale.includes('fertig'));
});

test('Countdown-Signale ertönen in den letzten drei Sekunden', () => {
  const { player, vorspulen, signale } = testPlayer();
  player.start();
  vorspulen(27_000);
  player.tick();
  vorspulen(1_000);
  player.tick();
  vorspulen(1_000);
  player.tick();
  const countdowns = signale.filter((s) => s === 'countdown');
  assert.equal(countdowns.length, 3);
});

test('Weiter und Zurück navigieren zwischen den Übungen', () => {
  const { player } = testPlayer();
  player.start();
  player.weiter();
  assert.equal(player.snapshot().phase, 'uebergang');
  player.weiter();
  assert.equal(player.snapshot().index, 1);
  player.zurueck();
  assert.equal(player.snapshot().index, 0);
  assert.equal(player.snapshot().phase, 'uebung');
});

test('Stop beendet die Wiedergabe sofort', () => {
  const { player, vorspulen } = testPlayer();
  player.start();
  player.stop();
  assert.equal(player.snapshot().status, 'beendet');
  vorspulen(10_000);
  player.tick();
  assert.equal(player.snapshot().status, 'beendet');
});

test('Countdown meldet eine beendete Übung genau einmal', () => {
  const beendet: string[] = [];
  const { player, vorspulen } = testPlayer({
    onUebungBeendet: (uebung: Uebung) => beendet.push(uebung.id),
  });
  player.start();
  vorspulen(30_000);
  player.tick();
  assert.deepEqual(beendet, ['A']);
  vorspulen(5_000);
  player.tick();
  assert.deepEqual(beendet, ['A']);
});

test('Weiter meldet die Übung, der Übergangswechsel jedoch nicht erneut', () => {
  const beendet: string[] = [];
  const { player } = testPlayer({
    onUebungBeendet: (uebung: Uebung) => beendet.push(uebung.id),
  });
  player.start();
  player.weiter();
  assert.deepEqual(beendet, ['A']);
  player.weiter();
  assert.deepEqual(beendet, ['A']);
  assert.equal(player.snapshot().uebung.id, 'B');
});

test('Stop und Zurück melden keine beendete Übung', () => {
  const beendet: string[] = [];
  const { player } = testPlayer({
    onUebungBeendet: (uebung: Uebung) => beendet.push(uebung.id),
  });
  player.start();
  player.zurueck();
  player.stop();
  assert.deepEqual(beendet, []);
});

test('Ab hier abspielen meldet nur Übungen ab dem Startindex', () => {
  const beendet: string[] = [];
  const { player } = testPlayer({
    onUebungBeendet: (uebung: Uebung) => beendet.push(uebung.id),
  });
  player.start(1);
  player.weiter();
  assert.deepEqual(beendet, ['B']);
});

test('Auch die letzte Übung wird vor dem Fertig-Signal gemeldet', () => {
  const beendet: string[] = [];
  const { player } = testPlayer({
    onUebungBeendet: (uebung: Uebung) => beendet.push(uebung.id),
  });
  player.start(2);
  player.weiter();
  assert.deepEqual(beendet, ['C']);
  assert.equal(player.snapshot().status, 'beendet');
});

test('Player ohne Übungen wird abgelehnt', () => {
  assert.throws(() => new Player({ uebungen: [] }));
});
