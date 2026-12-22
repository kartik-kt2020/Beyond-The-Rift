import type { EchoId, EchoSlotKey } from '../data/echoes';
import type { ItemDefinition } from '../data/items';
import type { SoulId, SoulStats } from '../data/souls';
import type { BossHudState } from '../entities/BossGuardian';
import type { EchoSlotHudState, EchoSummaryHudState } from '../systems/EchoSystem';
import type { InventoryHudState } from '../systems/InventorySystem';
import type { AttributeKey, DerivedCombatStats } from '../systems/ProgressionSystem';

export type ZoneId = 'eldoria_village' | 'whispering_forest';

export interface SoulPassiveHudState {
  name: string;
  label: string;
  valueText: string;
  progress: number;
  active: boolean;
  accent: string;
  stacks?: number;
  maxStacks?: number;
}

export interface PlayerHudState {
  zoneId: ZoneId;
  zoneName: string;
  soulId: SoulId;
  soulName: string;
  soulTitle: string;
  soulColor: string;
  soulAccent: string;
  basicName: string;
  level: number;
  hp: number;
  maxHp: number;
  shield: number;
  mp: number;
  maxMp: number;
  xp: number;
  xpToNext: number;
  gold: number;
  unspentPoints: number;
  allocated: SoulStats;
  stats: SoulStats;
  derived: DerivedCombatStats;
  dashCooldownRemaining: number;
  dashCooldownTotal: number;
  isDashing: boolean;
  isStealthed: boolean;
  inAetherZone: boolean;
  rSkillName: string;
  rSkillMpCost: number;
  rSkillCooldownRemaining: number;
  rSkillCooldownTotal: number;
  passive: SoulPassiveHudState;
  echoSlots: Record<EchoSlotKey, EchoSlotHudState>;
  echoes: EchoSummaryHudState[];
  thirdEchoUnlocked: boolean;
  inventory: InventoryHudState;
  boss: BossHudState | null;
}

export interface QuestState {
  id: string;
  title: string;
  description: string;
  objectiveLabel: string;
  progress: number;
  target: number;
  completed: boolean;
}

export interface DialoguePayload {
  id: string;
  speaker: string;
  role: string;
  text: string;
  color: string;
  accent: string;
  soulLabel?: string;
  actionNote?: string;
  shopItems?: ItemDefinition[];
}

export interface ZoneBannerPayload {
  zoneId: ZoneId;
  title: string;
  subtitle: string;
  accent: string;
}

export interface NotificationPayload {
  id: number;
  kicker: string;
  title: string;
  body: string;
  accent: string;
}

export interface GameEventMap {
  'soul:select': { soulId: SoulId };
  'player:state': PlayerHudState;
  'quest:update': QuestState;
  'slimes:respawn': undefined;
  'hud:request-sync': undefined;
  'scene:ready': { sceneKey: string };
  'zone:enter': ZoneBannerPayload;
  'dialogue:open': DialoguePayload;
  'dialogue:close': undefined;
  'notification:push': NotificationPayload;
  'echo:equip': { slot: EchoSlotKey; echoId: EchoId };
  'attr:spend': { attr: AttributeKey };
  'item:equip': { itemId: string };
  'item:use': { itemId: string };
  'item:buy': { itemId: string };
}

type EventHandler<T> = (payload: T) => void;

class TypedEventBus {
  private listeners = new Map<keyof GameEventMap, Set<EventHandler<unknown>>>();

  public on<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>,
  ): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(handler as EventHandler<unknown>);

    return () => {
      this.off(event, handler);
    };
  }

  public once<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>,
  ): () => void {
    const wrapped: EventHandler<GameEventMap[K]> = (payload) => {
      this.off(event, wrapped);
      handler(payload);
    };
    return this.on(event, wrapped);
  }

  public off<K extends keyof GameEventMap>(
    event: K,
    handler: EventHandler<GameEventMap[K]>,
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.delete(handler as EventHandler<unknown>);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends keyof GameEventMap>(
    event: K,
    ...args: GameEventMap[K] extends undefined ? [] : [GameEventMap[K]]
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    const payload = args[0];
    for (const handler of [...bucket]) {
      handler(payload);
    }
  }

  public removeAllListeners(): void {
    this.listeners.clear();
  }
}

export const EventBus = new TypedEventBus();
