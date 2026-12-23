export type SlotKey = 'morgens' | 'bett' | 'tagsueber' | 'abends';
export type YamlSlotKey = 'morgens' | 'tagsüber' | 'abends';

export type Position =
  | 'sitzen'
  | 'stehen'
  | 'liegen'
  | 'vierfüssler'
  | 'sitzen_oder_stehen'
  | 'boden';

export type UebungsTyp =
  | 'mobilisation'
  | 'dehnung_statisch'
  | 'dehnung_dynamisch'
  | 'kraeftigung'
  | 'entspannung'
  | 'augen'
  | 'atem_entspannung'
  | 'haltungskorrektur';

export type Platzbedarf = 'am_arbeitsplatz' | 'vorplatz' | 'raum' | 'boden' | 'bett';

export type TonKey = 'start' | 'countdown' | 'ende' | 'uebergang' | 'fertig' | 'pause';
export type SignalArt = TonKey | 'fortsetzen';
export type TonFreigaben = Record<TonKey, boolean>;

export interface Atemrhythmus {
  einatmen: string;
  ausatmen: string;
}

export interface Uebung {
  id: string;
  name: string;
  slots?: string[];
  position: Position;
  typ: UebungsTyp;
  dauer: string;
  anleitung: string;
  atemrhythmus?: Atemrhythmus;
  koerperregion?: string[];
  beschwerde_filter?: string[];
  platzbedarf?: Platzbedarf[];
  equipment?: string;
  hinweis_vorher?: string;
  hinweis?: string;
  kontraindikation?: string;
  ziel?: string[];
  verifikationsgrad?: number;
  quelle?: string[];
}

export interface Quelle {
  name: string;
  url: string;
}

export interface BettModus {
  beschreibung: string;
  pool: string[];
}

export interface Routine {
  budget_min?: number;
  basis?: string[];
  rotations_pool?: string[];
  rotations_anzahl?: number | string;
  zusatz_nicht_budgetpflichtig?: string[];
  kontext: string;
  ausschluss?: string;
  modus_bett?: BettModus;
}

export interface Meta {
  version: string;
  slots: YamlSlotKey[];
  max_minuten_pro_slot: number;
  anzahl_uebungen: number;
  equipment: string;
  orte: string[];
  platzbedarf_werte: Platzbedarf[];
}

export interface Kernbotschaft {
  text: string;
  quelle: string[];
}

export interface Wissensbasis {
  meta: Meta;
  sicherheit: string[];
  quellen: Record<string, Quelle>;
  übungen: Uebung[];
  routinen: Record<YamlSlotKey, Routine>;
  rotations_algorithmus?: string;
  kernbotschaften_für_app: Kernbotschaft[];
}

export type Verlauf = Record<string, Record<string, string[]>>;

export interface GezeigtEintrag {
  anzahl: number;
  zuletzt: string;
}

export type Gezeigt = Record<string, GezeigtEintrag>;

export interface NutzerZustand {
  version: number;
  ausgeschlossen: string[];
  hatBand: boolean;
  verlauf: Verlauf;
  gezeigt: Gezeigt;
  toene: TonFreigaben;
  sprache: boolean;
  stumm: boolean;
}

export type RotationsZustand = Partial<
  Pick<NutzerZustand, 'ausgeschlossen' | 'hatBand' | 'verlauf' | 'gezeigt'>
>;

export interface RoutineRegistry {
  slotKey: SlotKey;
  datum: string;
  basis: Uebung[];
  rotation: Uebung[];
}

export interface RoutineSelection extends RoutineRegistry {
  extras: Uebung[];
  gesamtSekunden: number;
}
