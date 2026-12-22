import {
  ECHOES,
  ECHO_ORDER,
  type EchoId,
  type EchoSlotKey,
} from '../data/echoes';

export interface EchoSlotHudState {
  slot: EchoSlotKey;
  echoId: EchoId | null;
  lockedByLevel: boolean;
  name: string;
  skillName: string;
  mpCost: number;
  cooldownRemaining: number;
  cooldownTotal: number;
  syncPercent: number;
  evolved: boolean;
  color: string;
  accent: string;
  shortDesc: string;
}

export interface EchoSummaryHudState {
  id: EchoId;
  shortName: string;
  unlocked: boolean;
  syncPercent: number;
  evolved: boolean;
  equippedSlot: EchoSlotKey | null;
  color: string;
  accent: string;
}

export interface UnlockResult {
  newlyUnlocked: boolean;
  equippedSlot: EchoSlotKey | null;
}

export interface SyncResult {
  newPercent: number;
  justEvolved: boolean;
}

export class EchoSystem {
  private unlocked: Record<EchoId, boolean> = {
    flame_wolf: true,
    shadow_stalker: false,
    ancient_guardian: false,
  };

  private syncPercent: Record<EchoId, number> = {
    flame_wolf: 0,
    shadow_stalker: 0,
    ancient_guardian: 0,
  };

  private evolved: Record<EchoId, boolean> = {
    flame_wolf: false,
    shadow_stalker: false,
    ancient_guardian: false,
  };

  private cooldownMs: Record<EchoId, number> = {
    flame_wolf: 0,
    shadow_stalker: 0,
    ancient_guardian: 0,
  };

  private slots: Record<EchoSlotKey, EchoId | null> = {
    Q: 'flame_wolf',
    E: null,
    X: null,
  };

  public thirdSlotUnlocked = false;

  public unlockThirdSlot(): boolean {
    if (this.thirdSlotUnlocked) return false;
    this.thirdSlotUnlocked = true;
    // Auto-equip any unlocked unequipped echo into slot [X]
    const spare = ECHO_ORDER.find(
      (id) => this.unlocked[id] && this.getEquippedSlot(id) === null,
    );
    if (spare) {
      this.slots.X = spare;
    }
    return true;
  }

  public isUnlocked(id: EchoId): boolean {
    return this.unlocked[id];
  }

  public isEvolved(id: EchoId): boolean {
    return this.evolved[id];
  }

  public getSyncPercent(id: EchoId): number {
    return this.syncPercent[id];
  }

  public getSlotEcho(slot: EchoSlotKey): EchoId | null {
    if (slot === 'X' && !this.thirdSlotUnlocked) return null;
    return this.slots[slot];
  }

  public getEquippedSlot(id: EchoId): EchoSlotKey | null {
    if (this.slots.Q === id) return 'Q';
    if (this.slots.E === id) return 'E';
    if (this.thirdSlotUnlocked && this.slots.X === id) return 'X';
    return null;
  }

  public getCooldownMs(id: EchoId): number {
    return this.cooldownMs[id];
  }

  public triggerCooldown(id: EchoId): void {
    const skill = this.getActiveSkillSpec(id);
    this.cooldownMs[id] = skill.cooldownSec * 1000;
  }

  public tickCooldowns(dtMs: number): void {
    for (const id of ECHO_ORDER) {
      if (this.cooldownMs[id] > 0) {
        this.cooldownMs[id] = Math.max(0, this.cooldownMs[id] - dtMs);
      }
    }
  }

  public unlockEcho(id: EchoId): UnlockResult {
    if (this.unlocked[id]) {
      return { newlyUnlocked: false, equippedSlot: this.getEquippedSlot(id) };
    }

    this.unlocked[id] = true;
    let equippedSlot: EchoSlotKey | null = null;
    if (this.slots.Q === null) {
      this.slots.Q = id;
      equippedSlot = 'Q';
    } else if (this.slots.E === null) {
      this.slots.E = id;
      equippedSlot = 'E';
    } else if (this.thirdSlotUnlocked && this.slots.X === null) {
      this.slots.X = id;
      equippedSlot = 'X';
    }

    return { newlyUnlocked: true, equippedSlot };
  }

  public equipEcho(slot: EchoSlotKey, id: EchoId): void {
    if (!this.unlocked[id]) return;
    if (slot === 'X' && !this.thirdSlotUnlocked) return;

    const currentSlot = this.getEquippedSlot(id);
    if (currentSlot && currentSlot !== slot) {
      this.slots[currentSlot] = this.slots[slot];
    }
    this.slots[slot] = id;
  }

  public addSync(id: EchoId, amount: number): SyncResult {
    if (!this.unlocked[id]) {
      return { newPercent: this.syncPercent[id], justEvolved: false };
    }

    const prev = this.syncPercent[id];
    const next = Math.min(100, Math.round(prev + amount));
    this.syncPercent[id] = next;

    let justEvolved = false;
    if (!this.evolved[id] && next >= 100) {
      this.evolved[id] = true;
      justEvolved = true;
    }
    return { newPercent: next, justEvolved };
  }

  public getActiveSkillSpec(id: EchoId) {
    const def = ECHOES[id];
    return this.evolved[id] ? def.evolvedSkill : def.baseSkill;
  }

  public getSlotHudState(slot: EchoSlotKey): EchoSlotHudState {
    if (slot === 'X' && !this.thirdSlotUnlocked) {
      return {
        slot,
        echoId: null,
        lockedByLevel: true,
        name: 'Locked Slot',
        skillName: 'Lv. 5 Echo Slot',
        mpCost: 0,
        cooldownRemaining: 0,
        cooldownTotal: 1,
        syncPercent: 0,
        evolved: false,
        color: '#64748b',
        accent: '#cbd5e1',
        shortDesc: 'Reach Level 5 to unlock the 3rd Echo slot [X].',
      };
    }

    const echoId = this.slots[slot];
    if (!echoId) {
      return {
        slot,
        echoId: null,
        lockedByLevel: false,
        name: 'Empty Slot',
        skillName: 'Locked Echo',
        mpCost: 0,
        cooldownRemaining: 0,
        cooldownTotal: 1,
        syncPercent: 0,
        evolved: false,
        color: '#64748b',
        accent: '#cbd5e1',
        shortDesc: 'Discover a Resonant Shrine in Whispering Forest.',
      };
    }

    const def = ECHOES[echoId];
    const skill = this.getActiveSkillSpec(echoId);
    return {
      slot,
      echoId,
      lockedByLevel: false,
      name: def.shortName,
      skillName: skill.name,
      mpCost: skill.mpCost,
      cooldownRemaining: Math.ceil(this.cooldownMs[echoId]) / 1000,
      cooldownTotal: skill.cooldownSec,
      syncPercent: this.syncPercent[echoId],
      evolved: this.evolved[echoId],
      color: def.colorHex,
      accent: def.accentHex,
      shortDesc: skill.shortDesc,
    };
  }

  public getAllSummaries(): EchoSummaryHudState[] {
    return ECHO_ORDER.map((id) => {
      const def = ECHOES[id];
      return {
        id,
        shortName: def.shortName,
        unlocked: this.unlocked[id],
        syncPercent: this.syncPercent[id],
        evolved: this.evolved[id],
        equippedSlot: this.getEquippedSlot(id),
        color: def.colorHex,
        accent: def.accentHex,
      };
    });
  }

  public getUnlockedCount(): number {
    return ECHO_ORDER.filter((id) => this.unlocked[id]).length;
  }
}
