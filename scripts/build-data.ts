import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parse } from 'yaml';
import type { Platzbedarf, Wissensbasis } from '../src/types.ts';

const yamlUrl = new URL('../data/wissensbasis.yaml', import.meta.url);
const jsonUrl = new URL('../src/data/wissensbasis.json', import.meta.url);

const data = parse(await readFile(yamlUrl, 'utf8')) as Wissensbasis;
const errors: string[] = [];

const quellenKeys = new Set<string>(Object.keys(data.quellen));
const uebungIds = new Set<string>();
const platzbedarfWerte = new Set<Platzbedarf>(data.meta.platzbedarf_werte ?? []);
const ARBEITSPLATZ_WERTE: Platzbedarf[] = ['am_arbeitsplatz', 'vorplatz', 'raum'];

for (const uebung of data.übungen) {
  if (uebungIds.has(uebung.id)) {
    errors.push(`Doppelte Übungs-ID: ${uebung.id}`);
  }
  uebungIds.add(uebung.id);
  for (const quelle of uebung.quelle ?? []) {
    if (!quellenKeys.has(quelle)) {
      errors.push(`${uebung.id}: unbekannte Quelle "${quelle}"`);
    }
  }
  for (const wert of uebung.platzbedarf ?? []) {
    if (!platzbedarfWerte.has(wert)) {
      errors.push(`${uebung.id}: unbekannter platzbedarf-Wert "${wert}" (erlaubt: ${[...platzbedarfWerte].join(', ')})`);
    }
  }
}

for (const [slot, routine] of Object.entries(data.routinen)) {
  const ids = [
    ...(routine.basis ?? []),
    ...(routine.rotations_pool ?? []),
    ...(routine.zusatz_nicht_budgetpflichtig ?? []),
    ...(routine.modus_bett?.pool ?? []),
  ];
  for (const id of ids) {
    if (!uebungIds.has(id)) {
      errors.push(`routinen.${slot}: unbekannte Übung "${id}"`);
    }
  }
}

if (data.übungen.length !== data.meta.anzahl_uebungen) {
  errors.push(`meta.anzahl_uebungen (${data.meta.anzahl_uebungen}) passt nicht zur Anzahl der Übungen (${data.übungen.length})`);
}

// Invariante: Übungen, die nur "boden"/"bett" brauchen, gehören nie in den
// Tagsüber-Slot (spiegelt istFuerBueroGeeignet aus src/rotation.ts).
const tagsueber = data.routinen['tagsüber'];
if (tagsueber) {
  const ids = [
    ...(tagsueber.basis ?? []),
    ...(tagsueber.rotations_pool ?? []),
    ...(tagsueber.zusatz_nicht_budgetpflichtig ?? []),
  ];
  for (const id of ids) {
    const uebung = data.übungen.find((u) => u.id === id);
    if (!uebung) continue;
    if (!(uebung.platzbedarf ?? []).some((p) => ARBEITSPLATZ_WERTE.includes(p))) {
      errors.push(
        `routinen.tagsüber: ${id} ist nicht für den Arbeitsplatz geeignet (platzbedarf: ${(uebung.platzbedarf ?? []).join(', ') || 'keine'})`,
      );
    }
  }
}

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

await mkdir(new URL('../src/data/', import.meta.url), { recursive: true });
await writeFile(jsonUrl, JSON.stringify(data, null, 2) + '\n');
console.log(`${data.übungen.length} Übungen und ${quellenKeys.size} Quellen validiert.`);
