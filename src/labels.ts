import type { Position, UebungsTyp } from './types.ts';

export const POSITION_LABEL: Partial<Record<Position, string>> = {
  sitzen: 'Sitzen',
  stehen: 'Stehen',
  liegen: 'Liegen',
  vierfüssler: 'Vierfüßlerstand',
  sitzen_oder_stehen: 'Sitzen oder Stehen',
  boden: 'Am Boden',
};

export const TYP_LABEL: Partial<Record<UebungsTyp, string>> = {
  mobilisation: 'Mobilisation',
  dehnung_statisch: 'Statische Dehnung',
  dehnung_dynamisch: 'Dynamische Dehnung',
  kraeftigung: 'Kräftigung',
  entspannung: 'Entspannung',
  augen: 'Augenentspannung',
  atem_entspannung: 'Atem und Entspannung',
  haltungskorrektur: 'Haltungskorrektur',
};

export function humanisieren(wert: string): string {
  const text = String(wert).replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatUhrzeit(sekunden: number): string {
  const min = Math.floor(sekunden / 60);
  const rest = sekunden % 60;
  return `${String(min).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

// Erkennt iOS-Geräte anhand der Browser-Kennung (inkl. iPadOS als "Mac").
// Der Hardware-Stummschalter selbst ist für Web-Apps nicht abfragbar;
// deshalb zeigen wir auf iOS einen Hinweis zur Ton-Wiedergabe an.
export function istIOS(userAgent = '', platform = '', maxTouchPoints = 0): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
}
