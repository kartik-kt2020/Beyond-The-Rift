import type { SoulId } from './souls';

export type NpcId = 'arin' | 'elara' | 'doran' | 'mira';

export interface NpcDefinition {
  id: NpcId;
  name: string;
  role: string;
  colorHex: string;
  colorNum: number;
  accentHex: string;
  x: number;
  y: number;
  lines: Record<SoulId, string>;
  actionNote?: string;
}

export const ELDORIA_NPCS: readonly NpcDefinition[] = [
  {
    id: 'arin',
    name: 'Arin',
    role: 'Cheerful Adventurer',
    colorHex: '#38bdf8',
    colorNum: 0x38bdf8,
    accentHex: '#bae6fd',
    x: 915,
    y: 445,
    lines: {
      blademaster:
        'Hey! Nice sword stance! The East Gate leads to Whispering Forest—Flame Wolves have been dashing across the ruins and leaving burning trails. Show ’em what steel can do!',
      arcanist:
        'Whoa, I can practically feel the mana crackling! Whispering Forest is buzzing with Rift crystals right now. Mind checking out the old ruins past the East Gate?',
      phantom:
        'Didn’t even hear you walk up! Careful in Whispering Forest—purple Shadow Stalkers have started vanishing and blinking right behind scouts.',
      warden:
        'Glad you’re on the line! Those Flame Wolves hit fast out east, but with armor like yours you’ll hold the path easily. Watch for the glowing ruin shrines too!',
    },
  },
  {
    id: 'elara',
    name: 'Elara',
    role: 'Mysterious Mage',
    colorHex: '#a855f7',
    colorNum: 0xa855f7,
    accentHex: '#e9d5ff',
    x: 425,
    y: 350,
    lines: {
      blademaster:
        'The pre-Rift ruins remember every battle fought within them. Bind Echoes with [Q] and [E]—as you gather Echo Fragments, your synchronization reaches 100% and evolves the skill.',
      arcanist:
        'You already sense it, don’t you? Whispering Forest holds two Resonant Shrines—Shadow Stalker and Ancient Guardian. Attune them with [F] to weave Echoes into your spellcraft.',
      phantom:
        'Echoes are remnants of intent left behind when the Rift fractured. Defeat Flame Wolves and Shadow Stalkers to harvest their fragments—your swift soul will harmonize quickly.',
      warden:
        'Ancient Eldoria left a Sentinel Monolith deep in the forest. Should you wake its Echo, your Bastion will resonate with pre-Rift stone itself.',
    },
  },
  {
    id: 'doran',
    name: 'Doran',
    role: 'Serious Blacksmith',
    colorHex: '#f59e0b',
    colorNum: 0xf59e0b,
    accentHex: '#fde68a',
    x: 340,
    y: 650,
    lines: {
      blademaster:
        'Hmph. Good balance on that blade, sharp edge—but keep stacking your Resonance or even fine steel dulls against Rift-touched wolves. Keep it glowing red.',
      arcanist:
        'I forge steel, not staves, yet I know a conduit when I see one. Your focus is running hot—pair those ranged bolts with Echo dashes and nothing touches your robes.',
      phantom:
        'Light, curved, zero wasted weight. Assassin’s taste. Use the ruins to break line of sight and strike before the Stalkers finish blinking.',
      warden:
        'Now that’s proper iron! Every blow you absorb feeds your Core—don’t shy away from a wolf’s charge. Turn their momentum back in an amber shockwave.',
    },
  },
  {
    id: 'mira',
    name: 'Mira',
    role: 'Village Healer',
    colorHex: '#34d399',
    colorNum: 0x34d399,
    accentHex: '#a7f3d0',
    x: 840,
    y: 655,
    actionNote: 'HP & MP fully restored!',
    lines: {
      blademaster:
        'You’re pushing yourself hard out there. Stand still for a breath—let the Sanctuary light close those cuts and refill your spirit. The Rift Ward fountain will mend you anytime, too.',
      arcanist:
        'Your mana channels look frayed from channeling so much Aether. There—completely mended and topped up. Stay safe near those deep forest ruins!',
      phantom:
        'Even the fastest shadow takes a scrape eventually. All healed! If the forest gets overwhelming, sprint straight back through the West Gate.',
      warden:
        'A guardian carries everyone else’s burdens, so let me carry yours for a moment. Your vitality and spirit are fully restored—go steady out there.',
    },
  },
];
