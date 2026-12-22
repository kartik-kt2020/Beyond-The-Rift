import {
  ITEMS,
  type EquipmentSlot,
  type ItemBonuses,
  type ItemDefinition,
} from '../data/items';

export interface InventoryItemEntry {
  itemId: string;
  count: number;
}

export interface EquippedItemsHudState {
  weapon: ItemDefinition | null;
  armor: ItemDefinition | null;
  accessory: ItemDefinition | null;
}

export interface InventoryHudState {
  equipped: EquippedItemsHudState;
  bag: Array<{
    item: ItemDefinition;
    count: number;
  }>;
  healingDraughtCount: number;
  manaVialCount: number;
}

export class InventorySystem {
  private equipped: Record<EquipmentSlot, string | null> = {
    weapon: 'rusted_iron_blade',
    armor: 'travelers_tunic',
    accessory: null,
  };

  private bag: InventoryItemEntry[] = [
    { itemId: 'healing_draught', count: 2 },
    { itemId: 'mana_vial', count: 2 },
  ];

  public addItem(itemId: string, count = 1): boolean {
    const def = ITEMS[itemId];
    if (!def || count <= 0) return false;

    const existing = this.bag.find((e) => e.itemId === itemId);
    if (existing) {
      existing.count += count;
    } else {
      this.bag.push({ itemId, count });
    }
    return true;
  }

  public equipItem(itemId: string): boolean {
    const def = ITEMS[itemId];
    if (!def || def.category === 'consumable') return false;

    const idx = this.bag.findIndex((e) => e.itemId === itemId);
    if (idx === -1) return false;

    const slot: EquipmentSlot = def.category;
    const previousId = this.equipped[slot];

    // Remove 1 copy of the new item from backpack
    if (this.bag[idx].count <= 1) {
      this.bag.splice(idx, 1);
    } else {
      this.bag[idx].count -= 1;
    }

    // Place previously equipped item back into backpack
    if (previousId) {
      this.addItem(previousId, 1);
    }

    this.equipped[slot] = itemId;
    return true;
  }

  public consumeItem(itemId: string): ItemDefinition | null {
    const def = ITEMS[itemId];
    if (!def || def.category !== 'consumable') return null;

    const idx = this.bag.findIndex((e) => e.itemId === itemId);
    if (idx === -1) return null;

    if (this.bag[idx].count <= 1) {
      this.bag.splice(idx, 1);
    } else {
      this.bag[idx].count -= 1;
    }
    return def;
  }

  public getItemCount(itemId: string): number {
    return this.bag.find((e) => e.itemId === itemId)?.count ?? 0;
  }

  public getEquipmentBonuses(): ItemBonuses {
    const total: ItemBonuses = {
      atk: 0,
      spellPower: 0,
      str: 0,
      agi: 0,
      int: 0,
      def: 0,
      luck: 0,
      hp: 0,
      mp: 0,
    };

    for (const slot of ['weapon', 'armor', 'accessory'] as const) {
      const id = this.equipped[slot];
      if (!id) continue;
      const b = ITEMS[id]?.bonuses;
      if (!b) continue;
      total.atk = (total.atk ?? 0) + (b.atk ?? 0);
      total.spellPower = (total.spellPower ?? 0) + (b.spellPower ?? 0);
      total.str = (total.str ?? 0) + (b.str ?? 0);
      total.agi = (total.agi ?? 0) + (b.agi ?? 0);
      total.int = (total.int ?? 0) + (b.int ?? 0);
      total.def = (total.def ?? 0) + (b.def ?? 0);
      total.luck = (total.luck ?? 0) + (b.luck ?? 0);
      total.hp = (total.hp ?? 0) + (b.hp ?? 0);
      total.mp = (total.mp ?? 0) + (b.mp ?? 0);
    }

    return total;
  }

  public getHudState(): InventoryHudState {
    return {
      equipped: {
        weapon: this.equipped.weapon ? ITEMS[this.equipped.weapon] ?? null : null,
        armor: this.equipped.armor ? ITEMS[this.equipped.armor] ?? null : null,
        accessory: this.equipped.accessory ? ITEMS[this.equipped.accessory] ?? null : null,
      },
      bag: this.bag
        .map((e) => ({ item: ITEMS[e.itemId], count: e.count }))
        .filter((e): e is { item: ItemDefinition; count: number } => Boolean(e.item)),
      healingDraughtCount: this.getItemCount('healing_draught'),
      manaVialCount: this.getItemCount('mana_vial'),
    };
  }
}
