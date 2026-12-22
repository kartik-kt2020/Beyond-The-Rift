import type { SoulStats } from '../data/souls';
import type { ItemBonuses } from '../data/items';

export type AttributeKey = keyof SoulStats;

export const MAX_LEVEL = 10;
export const ATTR_POINTS_PER_LEVEL = 3;
export const THIRD_ECHO_UNLOCK_LEVEL = 5;

export interface DerivedCombatStats {
  totalStats: SoulStats;
  weaponAtk: number;
  spellPower: number;
  maxHp: number;
  maxMp: number;
  physicalDamage: number;
  magicalDamage: number;
  damageMitigationPct: number;
  speedBonusPct: number;
  critChancePct: number;
}

export interface LevelUpResult {
  leveledUp: boolean;
  levelsGained: number;
  newLevel: number;
  unlockedThirdEcho: boolean;
}

export class ProgressionSystem {
  public level = 1;
  public xp = 0;
  public unspentPoints = 0;
  public allocated: SoulStats = {
    str: 0,
    agi: 0,
    int: 0,
    luck: 0,
    def: 0,
  };

  public getXpToNext(): number {
    if (this.level >= MAX_LEVEL) return this.level * 100;
    return this.level * 100;
  }

  public addXp(amount: number): LevelUpResult {
    if (this.level >= MAX_LEVEL) {
      return {
        leveledUp: false,
        levelsGained: 0,
        newLevel: this.level,
        unlockedThirdEcho: false,
      };
    }

    this.xp += amount;
    let levelsGained = 0;
    let unlockedThirdEcho = false;

    while (this.level < MAX_LEVEL && this.xp >= this.getXpToNext()) {
      this.xp -= this.getXpToNext();
      this.level += 1;
      this.unspentPoints += ATTR_POINTS_PER_LEVEL;
      levelsGained += 1;
      if (this.level === THIRD_ECHO_UNLOCK_LEVEL) {
        unlockedThirdEcho = true;
      }
    }

    if (this.level >= MAX_LEVEL) {
      this.xp = 0;
    }

    return {
      leveledUp: levelsGained > 0,
      levelsGained,
      newLevel: this.level,
      unlockedThirdEcho,
    };
  }

  public spendPoint(attr: AttributeKey): boolean {
    if (this.unspentPoints <= 0) return false;
    this.unspentPoints -= 1;
    this.allocated[attr] += 1;
    return true;
  }

  public isThirdEchoUnlocked(): boolean {
    return this.level >= THIRD_ECHO_UNLOCK_LEVEL;
  }

  public computeDerived(
    baseSoulStats: SoulStats,
    equipBonuses: ItemBonuses,
  ): DerivedCombatStats {
    const totalStats: SoulStats = {
      str: baseSoulStats.str + this.allocated.str + (equipBonuses.str ?? 0),
      agi: baseSoulStats.agi + this.allocated.agi + (equipBonuses.agi ?? 0),
      int: baseSoulStats.int + this.allocated.int + (equipBonuses.int ?? 0),
      def: baseSoulStats.def + this.allocated.def + (equipBonuses.def ?? 0),
      luck: baseSoulStats.luck + this.allocated.luck + (equipBonuses.luck ?? 0),
    };

    const weaponAtk = equipBonuses.atk ?? 0;
    const spellPower = equipBonuses.spellPower ?? 0;
    const bonusHp = equipBonuses.hp ?? 0;
    const bonusMp = equipBonuses.mp ?? 0;

    // Exact Milestone 4 progression formulas
    const maxHp = Math.round(100 + (this.level - 1) * 18 + totalStats.def * 6 + bonusHp);
    const maxMp = Math.round(50 + (this.level - 1) * 10 + totalStats.int * 5 + bonusMp);
    const physicalDamage = Number((weaponAtk + totalStats.str * 2.2).toFixed(1));
    const magicalDamage = Number((spellPower + totalStats.int * 2.5).toFixed(1));
    const incomingFactor = 100 / (100 + totalStats.def * 3.5);
    const damageMitigationPct = Number(((1 - incomingFactor) * 100).toFixed(1));
    const speedBonusPct = Number(Math.min(35, totalStats.agi * 1.2).toFixed(1));
    const critChancePct = Number(Math.min(95, 5 + totalStats.luck * 1.5).toFixed(1));

    return {
      totalStats,
      weaponAtk,
      spellPower,
      maxHp,
      maxMp,
      physicalDamage,
      magicalDamage,
      damageMitigationPct,
      speedBonusPct,
      critChancePct,
    };
  }
}
