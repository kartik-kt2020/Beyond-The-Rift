import type { SoulId } from './souls';

export type EchoId = 'flame_wolf' | 'shadow_stalker' | 'ancient_guardian';
export type EchoSlotKey = 'Q' | 'E' | 'X';

export interface EchoSkillSpec {
  name: string;
  mpCost: number;
  cooldownSec: number;
  shortDesc: string;
}

export interface EchoDefinition {
  id: EchoId;
  name: string;
  shortName: string;
  colorHex: string;
  colorNum: number;
  accentHex: string;
  accentNum: number;
  fragmentGain: number;
  baseSkill: EchoSkillSpec;
  evolvedSkill: EchoSkillSpec;
  shrineTitle: string;
  shrineLines: Record<SoulId, string>;
}

export const ECHO_ORDER: readonly EchoId[] = [
  'flame_wolf',
  'shadow_stalker',
  'ancient_guardian',
];

export const ECHOES: Record<EchoId, EchoDefinition> = {
  flame_wolf: {
    id: 'flame_wolf',
    name: 'Flame Wolf Echo',
    shortName: 'Flame Wolf',
    colorHex: '#f97316',
    colorNum: 0xf97316,
    accentHex: '#fed7aa',
    accentNum: 0xfed7aa,
    fragmentGain: 25,
    baseSkill: {
      name: 'Flame Dash',
      mpCost: 15,
      cooldownSec: 4.5,
      shortDesc: 'Dash forward leaving a burning fire trail.',
    },
    evolvedSkill: {
      name: 'Inferno Pounce',
      mpCost: 18,
      cooldownSec: 4.5,
      shortDesc: 'Fire dash ending in an explosive AoE eruption.',
    },
    shrineTitle: 'Ember Fang Shrine',
    shrineLines: {
      blademaster:
        'A savage ember pulse answers your crimson blade. The Flame Wolf hungers to race alongside your strikes.',
      arcanist:
        'Raw thermal mana spirals into a neat glyph. This wolf’s fury can be shaped like a spell.',
      phantom:
        'Heat and speed forged into instinct. Even embers vanish quickly if you move faster than the smoke.',
      warden:
        'Ferocious, yet disciplined by pack survival. Its flame warms your armor instead of burning it.',
    },
  },
  shadow_stalker: {
    id: 'shadow_stalker',
    name: 'Shadow Stalker Echo',
    shortName: 'Shadow Stalker',
    colorHex: '#a855f7',
    colorNum: 0xa855f7,
    accentHex: '#e9d5ff',
    accentNum: 0xe9d5ff,
    fragmentGain: 25,
    baseSkill: {
      name: 'Shadow Step',
      mpCost: 18,
      cooldownSec: 5.5,
      shortDesc: 'Blink behind nearest enemy with a guaranteed crit.',
    },
    evolvedSkill: {
      name: 'Phantom Shift',
      mpCost: 20,
      cooldownSec: 5.5,
      shortDesc: 'Blink strike that leaves an explosive shadow decoy.',
    },
    shrineTitle: 'Whispering Veil Shrine',
    shrineLines: {
      blademaster:
        'The stone hums coldly. A warrior usually faces steel head-on—yet striking from a blind spot has its own grace.',
      arcanist:
        'A pre-Rift spatial fold trapped in crystal! You trace the blink equation instantly and bind its echo.',
      phantom:
        'Like gazing into a mirror between heartbeats. The Shadow Stalker welcomes a kindred blade into the dark.',
      warden:
        'Even shadows have weight when condensed. Stepping behind an ambush protects the front line just as well.',
    },
  },
  ancient_guardian: {
    id: 'ancient_guardian',
    name: 'Ancient Guardian Echo',
    shortName: 'Ancient Guardian',
    colorHex: '#facc15',
    colorNum: 0xfacc15,
    accentHex: '#fef08a',
    accentNum: 0xfef08a,
    fragmentGain: 34,
    baseSkill: {
      name: 'Stone Aegis',
      mpCost: 16,
      cooldownSec: 7.0,
      shortDesc: 'Raise a protective stone-rune shield barrier.',
    },
    evolvedSkill: {
      name: 'Aegis Bastion',
      mpCost: 18,
      cooldownSec: 7.0,
      shortDesc: 'Fortified shield that reflects hits in a 360° pulse.',
    },
    shrineTitle: 'Sentinel Monolith',
    shrineLines: {
      blademaster:
        'A heavy, steadfast oath awakens inside the ruins. With this barrier, you can press forward without hesitation.',
      arcanist:
        'Geometric ward matrices lock cleanly around your aura. Old Eldoria built barriers meant to outlast storms.',
      phantom:
        'Solid stone isn’t your usual style—but surviving a botched leap with a rune shield feels remarkably clever.',
      warden:
        'The monolith bows in silent recognition! Ancient sentinel resonance floods your Aegis Core with renewed strength.',
    },
  },
};
