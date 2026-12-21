export type SoulId = 'blademaster' | 'arcanist' | 'phantom' | 'warden';

export interface SoulStats {
  str: number;
  int: number;
  agi: number;
  luck: number;
  def: number;
}

export interface SoulSkillMeta {
  name: string;
  mpCost: number;
  cooldownSec: number;
  shortDesc: string;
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
  specialty: string;
  basicName: string;
  passiveName: string;
  passiveShort: string;
  rSkill: SoulSkillMeta;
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
    basicName: 'Crimson Slash',
    passiveName: 'Sword Resonance',
    passiveShort: 'Hits build up to 5 stacks (+6% ASPD, +8% DMG each)',
    rSkill: {
      name: 'Severing Wave',
      mpCost: 20,
      cooldownSec: 5,
      shortDesc: 'Consume stacks to fire a scaling energy crescent',
    },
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
    basicName: 'Arcane Bolt',
    passiveName: 'Arcane Manipulation',
    passiveShort: 'Ranged bolts apply Arcane Primer marks',
    rSkill: {
      name: 'Aether Convergence',
      mpCost: 30,
      cooldownSec: 8,
      shortDesc: '4s zone: 2x ASPD & detonates primed foes (+15 MP)',
    },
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
    basicName: 'Shadow Cut',
    passiveName: 'Shadow Shift',
    passiveShort: 'Near-enemy dash spawns decoy + 100% crit next hit',
    rSkill: {
      name: 'Umbral Veil',
      mpCost: 25,
      cooldownSec: 7,
      shortDesc: 'Stealth rush dealing 3 rapid crit backstabs',
    },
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
    basicName: 'Bastion Strike',
    passiveName: 'Aegis Core',
    passiveShort: 'Damage taken builds Kinetic Charge (up to 50% Max HP)',
    rSkill: {
      name: 'Bastion Stance',
      mpCost: 20,
      cooldownSec: 6,
      shortDesc: 'Force AoE wave + white shield (30% charge)',
    },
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
