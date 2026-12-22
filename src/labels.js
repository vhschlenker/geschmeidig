export const POSITION_LABEL = {
  sitzen: 'Sitzen',
  stehen: 'Stehen',
  liegen: 'Liegen',
  vierfüssler: 'Vierfüßlerstand',
  sitzen_oder_stehen: 'Sitzen oder Stehen',
  boden: 'Am Boden',
};

export const TYP_LABEL = {
  mobilisation: 'Mobilisation',
  dehnung_statisch: 'Statische Dehnung',
  dehnung_dynamisch: 'Dynamische Dehnung',
  kraeftigung: 'Kräftigung',
  entspannung: 'Entspannung',
  augen: 'Augenentspannung',
  atem_entspannung: 'Atem und Entspannung',
  haltungskorrektur: 'Haltungskorrektur',
};

export function humanisieren(wert) {
  const text = String(wert).replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatUhrzeit(sekunden) {
  const min = Math.floor(sekunden / 60);
  const rest = sekunden % 60;
  return `${String(min).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
