// Zentrale Definition der Tages-Slots: App-Schlüssel, Anzeigenamen und
// Abbildung auf die Routinen-Schlüssel in der Wissensbasis (data/wissensbasis.yaml).

export const SLOTS = [
  { key: 'morgens', label: 'Morgens', titel: 'Morgens', yamlKey: 'morgens' },
  { key: 'bett', label: 'Im Bett', titel: 'Bett', yamlKey: 'morgens' },
  { key: 'tagsueber', label: 'Tagsüber', titel: 'Tagsüber', yamlKey: 'tagsüber' },
  { key: 'abends', label: 'Abends', titel: 'Abends', yamlKey: 'abends' },
];

export function slotDefinition(key) {
  return SLOTS.find((slot) => slot.key === key) ?? SLOTS[0];
}

export function yamlSlotKey(key) {
  return slotDefinition(key).yamlKey;
}
