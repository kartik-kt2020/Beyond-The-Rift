export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic';
export type ItemCategory = 'weapon' | 'armor' | 'accessory' | 'consumable';
export type EquipmentSlot = 'weapon' | 'armor' | 'accessory';

export interface ItemBonuses {
  atk?: number;
  spellPower?: number;
  str?: number;
  agi?: number;
  int?: number;
  def?: number;
  luck?: number;
  hp?: number;
  mp?: number;
}

export interface ItemDefinition {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  price: number;
  description: string;
  colorHex: string;
  bonuses?: ItemBonuses;
  healHp?: number;
  restoreMp?: number;
  hotkey?: '1' | '2';
  shopOwner?: 'doran' | 'mira';
}

export const RARITY_COLORS: Record<ItemRarity, string> = {
  common: '#cbd5e1',
  uncommon: '#4ade80',
  rare: '#38bdf8',
  epic: '#c084fc',
};

export const ITEMS: Record<string, ItemDefinition> = {
  rusted_iron_blade: {
    id: 'rusted_iron_blade',
    name: 'Rusted Iron Blade',
    category: 'weapon',
    rarity: 'common',
    price: 30,
    description: 'A worn starter sword that still holds a keen edge.',
    colorHex: RARITY_COLORS.common,
    bonuses: { atk: 6 },
  },
  resonance_saber: {
    id: 'resonance_saber',
    name: 'Resonance Saber',
    category: 'weapon',
    rarity: 'rare',
    price: 90,
    description: 'Tempered to hum with combat momentum and physical strikes.',
    colorHex: RARITY_COLORS.rare,
    bonuses: { atk: 14, str: 2 },
    shopOwner: 'doran',
  },
  leyline_staff: {
    id: 'leyline_staff',
    name: 'Leyline Staff',
    category: 'weapon',
    rarity: 'epic',
    price: 150,
    description: 'Channeled pre-Rift conduit radiating arcane power.',
    colorHex: RARITY_COLORS.epic,
    bonuses: { spellPower: 15, int: 3 },
  },
  shadowfang_dagger: {
    id: 'shadowfang_dagger',
    name: 'Shadowfang Dagger',
    category: 'weapon',
    rarity: 'rare',
    price: 105,
    description: 'Featherweight blade balanced for swift critical strikes.',
    colorHex: RARITY_COLORS.rare,
    bonuses: { atk: 12, agi: 3, luck: 2 },
    shopOwner: 'doran',
  },
  travelers_tunic: {
    id: 'travelers_tunic',
    name: "Traveler's Tunic",
    category: 'armor',
    rarity: 'common',
    price: 25,
    description: 'Sturdy cloth armor favored by Eldoria scouts.',
    colorHex: RARITY_COLORS.common,
    bonuses: { def: 2 },
  },
  rift_forged_mail: {
    id: 'rift_forged_mail',
    name: 'Rift-Forged Mail',
    category: 'armor',
    rarity: 'uncommon',
    price: 85,
    description: 'Layered steel plates reinforced with faint ward shards.',
    colorHex: RARITY_COLORS.uncommon,
    bonuses: { def: 6, hp: 25 },
    shopOwner: 'doran',
  },
  aether_charm: {
    id: 'aether_charm',
    name: 'Aether Charm',
    category: 'accessory',
    rarity: 'epic',
    price: 130,
    description: 'Ancient pendant glowing with bright blue-violet luck runes.',
    colorHex: RARITY_COLORS.epic,
    bonuses: { int: 2, luck: 2 },
    shopOwner: 'mira',
  },
  healing_draught: {
    id: 'healing_draught',
    name: 'Healing Draught',
    category: 'consumable',
    rarity: 'common',
    price: 20,
    description: 'Restores 60 HP immediately. Hotkey [1].',
    colorHex: '#f87171',
    healHp: 60,
    hotkey: '1',
    shopOwner: 'mira',
  },
  mana_vial: {
    id: 'mana_vial',
    name: 'Mana Vial',
    category: 'consumable',
    rarity: 'common',
    price: 18,
    description: 'Restores 40 MP immediately. Hotkey [2].',
    colorHex: '#38bdf8',
    restoreMp: 40,
    hotkey: '2',
    shopOwner: 'mira',
  },
};

export const DORAN_SHOP_IDS: readonly string[] = [
  'resonance_saber',
  'shadowfang_dagger',
  'rift_forged_mail',
];

export const MIRA_SHOP_IDS: readonly string[] = [
  'healing_draught',
  'mana_vial',
  'aether_charm',
];

export const BOSS_EPIC_DROP_IDS: readonly string[] = [
  'leyline_staff',
  'aether_charm',
];

export const ENEMY_LOOT_TABLE: readonly string[] = [
  'healing_draught',
  'mana_vial',
  'resonance_saber',
  'shadowfang_dagger',
  'rift_forged_mail',
  'aether_charm',
];
