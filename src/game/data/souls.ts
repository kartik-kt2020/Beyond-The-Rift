export type SoulId = 'blademaster' | 'arcanist' | 'phantom' | 'warden';

export interface SoulStats {
  str: number;
  int: number;
  agi: number;
  luck: number;
  def: number;
}

export interface SoulDefinition {
  id: SoulId;
  name: string;
  title: string;
  colorHex: string;
  colorNum: number;
  accentHex: string;
  accentNum: number;
  stats: SoulStats;
  /** Short flavor line for UI tooltips/cards */
  specialty: string;
}

export function calculateMaxHp(def: number): number {
  return 100 + def * 6;
}

export function calculateMaxMp(int: number): number {
  return 50 + int * 5;
}

export const SOULS: Record<SoulId, SoulDefinition> = {
  blademaster: {
    id: 'blademaster',
    name: 'Blademaster',
    title: 'Crimson Vanguard',
    colorHex: '#ef4444',
    colorNum: 0xef4444,
    accentHex: '#fca5a5',
    accentNum: 0xfca5a5,
    stats: {
      str: 18,
      int: 8,
      agi: 12,
      luck: 9,
      def: 11,
    },
    specialty: 'High STR',
  },
  arcanist: {
    id: 'arcanist',
    name: 'Arcanist',
    title: 'Azure Weaver',
    colorHex: '#38bdf8',
    colorNum: 0x38bdf8,
    accentHex: '#bae6fd',
    accentNum: 0xbae6fd,
    stats: {
      str: 7,
      int: 20,
      agi: 11,
      luck: 10,
      def: 8,
    },
    specialty: 'High INT',
  },
  phantom: {
    id: 'phantom',
    name: 'Phantom',
    title: 'Violet Shade',
    colorHex: '#a855f7',
    colorNum: 0xa855f7,
    accentHex: '#e9d5ff',
    accentNum: 0xe9d5ff,
    stats: {
      str: 11,
      int: 9,
      agi: 20,
      luck: 18,
      def: 7,
    },
    specialty: 'High AGI / LUCK',
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    title: 'Amber Bastion',
    colorHex: '#f59e0b',
    colorNum: 0xf59e0b,
    accentHex: '#fde68a',
    accentNum: 0xfde68a,
    stats: {
      str: 12,
      int: 10,
      agi: 8,
      luck: 8,
      def: 22,
    },
    specialty: 'High DEF',
  },
};

export const SOUL_ORDER: readonly SoulId[] = [
  'blademaster',
  'arcanist',
  'phantom',
  'warden',
];

export const DEFAULT_SOUL_ID: SoulId = 'blademaster';

export function getSoulDerivedStats(soul: SoulDefinition): {
  maxHp: number;
  maxMp: number;
} {
  return {
    maxHp: calculateMaxHp(soul.stats.def),
    maxMp: calculateMaxMp(soul.stats.int),
  };
}
