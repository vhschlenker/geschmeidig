// Zentrale Definition der Tages-Slots: App-Schlüssel, Anzeigenamen und
// Abbildung auf die Routinen-Schlüssel in der Wissensbasis (data/wissensbasis.yaml).

import type { SlotKey, YamlSlotKey } from './types.ts';

export interface SlotDefinition {
  key: SlotKey;
  label: string;
  titel: string;
  yamlKey: YamlSlotKey;
}

export const SLOTS: SlotDefinition[] = [
  { key: 'morgens', label: 'Morgens', titel: 'Morgens', yamlKey: 'morgens' },
  { key: 'bett', label: 'Im Bett', titel: 'Bett', yamlKey: 'morgens' },
  { key: 'tagsueber', label: 'Tagsüber', titel: 'Tagsüber', yamlKey: 'tagsüber' },
  { key: 'abends', label: 'Abends', titel: 'Abends', yamlKey: 'abends' },
];

export function slotDefinition(key: string): SlotDefinition {
  return SLOTS.find((slot) => slot.key === key) ?? SLOTS[0];
}

export function yamlSlotKey(key: string): YamlSlotKey {
  return slotDefinition(key).yamlKey;
}
