// Reine Routinen-Logik ohne DOM-Zugriff, damit sie in Node testbar ist.

import { yamlSlotKey } from './slots.ts';
import type {
  Platzbedarf,
  RotationsZustand,
  RoutineRegistry,
  RoutineSelection,
  SlotKey,
  Uebung,
  Wissensbasis,
} from './types.ts';

export function hashString(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mittelwert(von: string | undefined, bis: string | undefined): number {
  return bis ? (Number(von) + Number(bis)) / 2 : Number(von);
}

// Grobe Schätzung der Übungsdauer in Sekunden aus dem Freitext-Feld "dauer".
// Es ist bewusst eine Näherung; die Anzeige labelt die Summe als "ca.".
export function dauerInSekunden(dauer: string | null | undefined): number {
  if (!dauer) return 30;
  const zeit = dauer.match(/(\d+)(?:\s*-\s*(\d+))?\s*(min|s)/i);
  let sekunden: number;
  if (zeit) {
    sekunden = mittelwert(zeit[1], zeit[2]);
    if (zeit[3].toLowerCase() === 'min') sekunden *= 60;
  } else {
    const wdh = dauer.match(/(\d+)(?:\s*-\s*(\d+))?\s*(Wdh|Wiederholungen|Schwünge|Züge|Rotationen|Kreise)/i);
    const anzahl = wdh ? mittelwert(wdh[1], wdh[2]) : 8;
    sekunden = anzahl * 4;
  }
  if (/je (Seite|Bein|Richtung)|Seitenwechsel|im Wechsel/i.test(dauer)) {
    sekunden *= 2;
  }
  return Math.min(Math.max(Math.round(sekunden), 10), 240);
}

const ARBEITSPLATZ_WERTE: Platzbedarf[] = ['am_arbeitsplatz', 'vorplatz', 'raum'];

export function istFuerBueroGeeignet(uebung: Uebung): boolean {
  return (uebung.platzbedarf ?? []).some((p) => ARBEITSPLATZ_WERTE.includes(p));
}

export function vortagISO(datumISO: string): string {
  const datum = new Date(`${datumISO}T12:00:00Z`);
  datum.setUTCDate(datum.getUTCDate() - 1);
  return datum.toISOString().slice(0, 10);
}

function rotationsAnzahl(wert: number | string | undefined, slotKey: SlotKey, datumISO: string): number {
  if (typeof wert === 'number') return wert;
  const text = String(wert ?? '1');
  const treffer = text.match(/(\d+)\s*-\s*(\d+)/);
  if (!treffer) return Number.parseInt(text, 10) || 1;
  const random = mulberry32(hashString(`${datumISO}:${slotKey}:anzahl`));
  const min = Number(treffer[1]);
  const max = Number(treffer[2]);
  return min + Math.floor(random() * (max - min + 1));
}

export interface RoutineOptionen {
  salz?: string;
}

// Wählt die Routine für einen Slot und ein Datum aus.
// zustand: { ausgeschlossen: [], hatBand: bool, verlauf: {}, gezeigt: {} }
// optionen.salz variiert den Seed (z. B. für "neu würfeln").
export function waehleRoutine(
  wissensbasis: Wissensbasis,
  slotKey: SlotKey,
  datumISO: string,
  zustand: RotationsZustand = {},
  optionen: RoutineOptionen = {},
): RoutineSelection {
  const ausgeschlossen = new Set(zustand.ausgeschlossen ?? []);
  const hatBand = zustand.hatBand ?? false;
  const verlauf = zustand.verlauf ?? {};
  const gezeigt = zustand.gezeigt ?? {};
  const salz = optionen.salz ?? '';
  const uebungen = new Map(wissensbasis.übungen.map((u) => [u.id, u]));
  const routine = wissensbasis.routinen[yamlSlotKey(slotKey)];
  const budget = (routine.budget_min ?? 5) * 60;

  let basisIds: string[];
  let poolIds: string[];
  let anzahl: number;
  let extraIds: string[] = [];
  if (slotKey === 'bett') {
    const modusBett = routine.modus_bett;
    if (!modusBett) throw new Error('Bett-Modus fehlt in der Morgen-Routine');
    basisIds = [];
    poolIds = modusBett.pool;
    anzahl = Number.POSITIVE_INFINITY;
  } else {
    basisIds = routine.basis ?? [];
    poolIds = routine.rotations_pool ?? [];
    anzahl = rotationsAnzahl(routine.rotations_anzahl, slotKey, datumISO);
    extraIds = (routine.zusatz_nicht_budgetpflichtig ?? []).filter((id) => !ausgeschlossen.has(id));
  }

  const basis = basisIds
    .filter((id) => !ausgeschlossen.has(id))
    .map((id) => uebungen.get(id))
    .filter((u): u is Uebung => u !== undefined);
  const vortagIds = new Set(verlauf[slotKey]?.[vortagISO(datumISO)] ?? []);
  const random = mulberry32(hashString(`${datumISO}:${slotKey}:${salz}`));

  const pool = poolIds
    .filter((id) => !ausgeschlossen.has(id) && !basisIds.includes(id))
    .filter((id) => !extraIds.includes(id))
    .map((id) => uebungen.get(id))
    .filter((u): u is Uebung => u !== undefined)
    .filter((u) => u.equipment !== 'theraband' || hatBand)
    .filter((u) => slotKey !== 'tagsueber' || istFuerBueroGeeignet(u))
    .map((u) => ({ u, zufall: random() }))
    .sort((a, b) => {
      const anzahlA = gezeigt[a.u.id]?.anzahl ?? 0;
      const anzahlB = gezeigt[b.u.id]?.anzahl ?? 0;
      if (anzahlA !== anzahlB) return anzahlA - anzahlB;
      const zuletztA = gezeigt[a.u.id]?.zuletzt ?? '';
      const zuletztB = gezeigt[b.u.id]?.zuletzt ?? '';
      if (zuletztA !== zuletztB) return zuletztA < zuletztB ? -1 : 1;
      return a.zufall - b.zufall;
    });

  // Regel: nichts vom Vortag, solange genug Alternativen vorhanden sind.
  const ohneVortag = pool.filter((e) => !vortagIds.has(e.u.id));
  const kandidaten = ohneVortag.length > 0 ? ohneVortag : pool;

  const rotation: Uebung[] = [];
  let sekunden = basis.reduce((summe, u) => summe + dauerInSekunden(u.dauer), 0);
  for (const eintrag of kandidaten) {
    if (rotation.length >= anzahl) break;
    const dauer = dauerInSekunden(eintrag.u.dauer);
    if (sekunden + dauer > budget) continue;
    rotation.push(eintrag.u);
    sekunden += dauer;
  }
  if (rotation.length === 0 && basis.length === 0 && kandidaten.length > 0) {
    rotation.push(kandidaten[0].u);
    sekunden += dauerInSekunden(kandidaten[0].u.dauer);
  }

  return {
    slotKey,
    datum: datumISO,
    basis,
    rotation,
    extras: extraIds.map((id) => uebungen.get(id)).filter((u): u is Uebung => u !== undefined),
    gesamtSekunden: sekunden,
  };
}

// Aktualisiert Verlauf und Statistik nach einer ausgegebenen Routine.
// Ein erneuter Aufruf für denselben Slot und Tag ersetzt den Eintrag,
// ohne die Zähler doppelt zu erhöhen.
export function routineRegistrieren<T extends RotationsZustand>(
  zustand: T,
  routine: RoutineRegistry,
): T {
  const neu = [...routine.basis, ...routine.rotation].map((u) => u.id);
  const vorher = zustand.verlauf?.[routine.slotKey]?.[routine.datum] ?? [];
  const gezeigt = { ...(zustand.gezeigt ?? {}) };
  for (const id of vorher) {
    if (neu.includes(id)) continue;
    const eintrag = gezeigt[id];
    if (!eintrag) continue;
    if (eintrag.anzahl <= 1) delete gezeigt[id];
    else gezeigt[id] = { ...eintrag, anzahl: eintrag.anzahl - 1 };
  }
  for (const id of neu) {
    const schonVorhanden = vorher.includes(id);
    gezeigt[id] = {
      anzahl: Math.max(1, (gezeigt[id]?.anzahl ?? 0) + (schonVorhanden ? 0 : 1)),
      zuletzt: routine.datum,
    };
  }
  const verlauf = {
    ...(zustand.verlauf ?? {}),
    [routine.slotKey]: {
      ...(zustand.verlauf?.[routine.slotKey] ?? {}),
      [routine.datum]: neu,
    },
  };
  return { ...zustand, verlauf, gezeigt };
}

// Registriert einen Abspiel-Vorgang: Erfasst werden nur die tatsächlich
// abgespielten Übungen (abgespieltIds), nicht bloß die angezeigte Routine.
// Bereits erfasste Übungen desselben Tages bleiben per Union erhalten, damit
// ein späteres Teil-Abspiel ("Ab hier abspielen") nichts verwirft; doppelte
// Zählung pro Tag verhindert routineRegistrieren.
export function abspielRegistrieren<T extends RotationsZustand>(
  zustand: T,
  wissensbasis: Wissensbasis,
  routine: RoutineRegistry,
  abgespieltIds: string[],
): T {
  const vorherIds = zustand.verlauf?.[routine.slotKey]?.[routine.datum] ?? [];
  const ids = [...new Set([...vorherIds, ...abgespieltIds])];
  const nachId = new Map(wissensbasis.übungen.map((u) => [u.id, u]));
  const liste = ids.map((id) => nachId.get(id)).filter((u): u is Uebung => u !== undefined);
  return routineRegistrieren(zustand, {
    slotKey: routine.slotKey,
    datum: routine.datum,
    basis: liste,
    rotation: [],
  });
}
