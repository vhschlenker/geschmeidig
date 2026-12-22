import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parse } from 'yaml';

const yamlUrl = new URL('../data/wissensbasis.yaml', import.meta.url);
const jsonUrl = new URL('../src/data/wissensbasis.json', import.meta.url);

const data = parse(await readFile(yamlUrl, 'utf8'));
const errors = [];

const quellenKeys = new Set(Object.keys(data.quellen));
const uebungIds = new Set();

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

if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exit(1);
}

await mkdir(new URL('../src/data/', import.meta.url), { recursive: true });
await writeFile(jsonUrl, JSON.stringify(data, null, 2) + '\n');
console.log(`${data.übungen.length} Übungen und ${quellenKeys.size} Quellen validiert.`);
