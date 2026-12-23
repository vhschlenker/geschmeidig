import assert from 'node:assert/strict';
import test from 'node:test';
import { erstelleWakeLockSteuerung } from '../src/wake-lock.ts';

class FakeSentinel extends EventTarget {
  released = false;
  freigaben = 0;

  async release(): Promise<void> {
    this.freigaben += 1;
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

class FakeDokument extends EventTarget {
  visibilityState = 'visible';
}

function flushen(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

function navigation(request?: (typ: 'screen') => Promise<FakeSentinel>): Navigator {
  return {
    wakeLock: request ? { request } : undefined,
  } as unknown as Navigator;
}

function dokument(): Document {
  return new FakeDokument() as unknown as Document;
}

test('Ohne Wake-Lock-Unterstützung bleibt die Steuerung ein No-op', async () => {
  const steuerung = erstelleWakeLockSteuerung(navigation(), dokument());
  steuerung.start();
  await flushen();
  steuerung.stop();
  await flushen();
});

test('Start fordert den Screen Wake Lock an, Stop gibt ihn frei', async () => {
  const sentinel = new FakeSentinel();
  let anfragen = 0;
  const nav = navigation(async (typ) => {
    assert.equal(typ, 'screen');
    anfragen += 1;
    return sentinel;
  });
  const steuerung = erstelleWakeLockSteuerung(nav, dokument());
  steuerung.start();
  steuerung.start();
  await flushen();
  assert.equal(anfragen, 1);
  steuerung.stop();
  steuerung.stop();
  await flushen();
  assert.equal(sentinel.freigaben, 1);
  assert.equal(sentinel.released, true);
});

test('Nach einem Tab-Wechsel wird ein freigegebener Wake Lock erneut angefordert', async () => {
  const sensoren = [new FakeSentinel(), new FakeSentinel()];
  let anfragen = 0;
  const nav = navigation(async () => sensoren[anfragen++]!);
  const dok = new FakeDokument();
  const steuerung = erstelleWakeLockSteuerung(nav, dok as unknown as Document);
  steuerung.start();
  await flushen();
  assert.equal(anfragen, 1);

  sensoren[0].released = true;
  sensoren[0].dispatchEvent(new Event('release'));
  dok.visibilityState = 'hidden';
  dok.dispatchEvent(new Event('visibilitychange'));
  await flushen();
  assert.equal(anfragen, 1);

  dok.visibilityState = 'visible';
  dok.dispatchEvent(new Event('visibilitychange'));
  await flushen();
  assert.equal(anfragen, 2);
  steuerung.stop();
  await flushen();
  assert.equal(sensoren[1].freigaben, 1);
});

test('Eine abgelehnte Anforderung wird ohne Fehler ignoriert', async () => {
  let anfragen = 0;
  const nav = navigation(async () => {
    anfragen += 1;
    throw new Error('Verweigert');
  });
  const steuerung = erstelleWakeLockSteuerung(nav, dokument());
  steuerung.start();
  await flushen();
  assert.equal(anfragen, 1);
  steuerung.stop();
  await flushen();
});

test('Eine nach dem Stop eintreffende Anforderung wird sofort freigegeben', async () => {
  const sentinel = new FakeSentinel();
  let aufloesen: (wert: FakeSentinel) => void = () => {};
  const ausstehend = new Promise<FakeSentinel>((resolve) => {
    aufloesen = resolve;
  });
  const nav = navigation(() => ausstehend);
  const steuerung = erstelleWakeLockSteuerung(nav, dokument());
  steuerung.start();
  steuerung.stop();
  aufloesen(sentinel);
  await flushen();
  assert.equal(sentinel.freigaben, 1);
  assert.equal(sentinel.released, true);
});
