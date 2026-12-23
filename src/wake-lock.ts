interface WakeLockSentinelLike extends EventTarget {
  readonly released: boolean;
  release: () => Promise<void>;
}

interface WakeLockLike {
  request: (typ: 'screen') => Promise<WakeLockSentinelLike>;
}

type NavigatorMitWakeLock = Navigator & { wakeLock?: WakeLockLike };

export interface WakeLockSteuerung {
  start: () => void;
  stop: () => void;
}

export function erstelleWakeLockSteuerung(
  navigatorObjekt: Navigator,
  dokument: Document,
): WakeLockSteuerung {
  const navigatorMitWakeLock = navigatorObjekt as NavigatorMitWakeLock;
  let aktiv = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let generation = 0;

  async function freigeben(): Promise<void> {
    const aktuell = sentinel;
    sentinel = null;
    if (!aktuell || aktuell.released) return;
    try {
      await aktuell.release();
    } catch {}
  }

  async function anfordern(): Promise<void> {
    const eigeneGeneration = ++generation;
    if (!navigatorMitWakeLock.wakeLock) return;
    try {
      const neu = await navigatorMitWakeLock.wakeLock.request('screen');
      if (!aktiv || eigeneGeneration !== generation) {
        try {
          await neu.release();
        } catch {}
        return;
      }
      sentinel = neu;
      neu.addEventListener('release', () => {
        if (sentinel === neu) sentinel = null;
      });
    } catch {}
  }

  function sichtbarkeitGewechselt(): void {
    if (!aktiv || dokument.visibilityState !== 'visible') return;
    if (!sentinel || sentinel.released) void anfordern();
  }

  function start(): void {
    if (aktiv) return;
    aktiv = true;
    dokument.addEventListener('visibilitychange', sichtbarkeitGewechselt);
    void anfordern();
  }

  function stop(): void {
    aktiv = false;
    generation += 1;
    dokument.removeEventListener('visibilitychange', sichtbarkeitGewechselt);
    void freigeben();
  }

  return { start, stop };
}
