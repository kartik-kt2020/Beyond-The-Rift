import Phaser from 'phaser';

export const TEXTURES = {
  GRASS_0: 'tile-grass-0',
  GRASS_1: 'tile-grass-1',
  GRASS_2: 'tile-grass-2',
  STONE_0: 'tile-stone-0',
  STONE_1: 'tile-stone-1',
  BORDER: 'tile-border',
  PLAYER_BODY: 'player-body',
  PLAYER_CORE: 'player-core',
  PLAYER_BLADE: 'player-blade',
  SLIME_DUMMY: 'slime-dummy',
  SLIME_FLASH: 'slime-flash',
  SLASH_ARC: 'slash-arc',
  SHADOW: 'shadow-ellipse',
  SPARK: 'spark-diamond',
  TREE_CANOPY: 'tree-canopy',
  RUNE_PILLAR: 'rune-pillar',
  ARCANE_BOLT: 'arcane-bolt',
  SEVERING_WAVE: 'severing-wave',
  PRIME_MARK: 'prime-mark',
  // Milestone 3 world tiles & props
  COBBLE_0: 'tile-cobble-0',
  COBBLE_1: 'tile-cobble-1',
  FOREST_0: 'tile-forest-0',
  FOREST_1: 'tile-forest-1',
  FOREST_2: 'tile-forest-2',
  RUIN_WALL: 'tile-ruin-wall',
  BUILDING_GUILD: 'building-guild',
  BUILDING_FORGE: 'building-forge',
  BUILDING_SANCTUARY: 'building-sanctuary',
  FOUNTAIN_RIFT: 'fountain-rift',
  PORTAL_GATE: 'portal-gate',
  RIFT_CRYSTAL: 'rift-crystal',
  SHRINE_ECHO: 'shrine-echo',
  // Milestone 3 enemies & pickups
  WOLF: 'enemy-wolf',
  WOLF_FLASH: 'enemy-wolf-flash',
  STALKER: 'enemy-stalker',
  STALKER_FLASH: 'enemy-stalker-flash',
  ECHO_FRAGMENT: 'echo-fragment',
  FIRE_EMBER: 'fire-ember',
  // NPC silhouettes
  NPC_BODY: 'npc-body',
  // Milestone 4 boss & loot
  BOSS_GUARDIAN: 'boss-guardian',
  BOSS_GUARDIAN_FLASH: 'boss-guardian-flash',
  LOOT_ORB: 'loot-orb',
} as const;

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public create(): void {
    this.createGroundTiles();
    this.createBorderTile();
    this.createPlayerTextures();
    this.createSlimeTextures();
    this.createSlashArcTexture();
    this.createSkillTextures();
    this.createFxTextures();
    this.createPropTextures();
    this.createWorldTextures();
    this.createEnemyTextures();

    this.scene.start('WorldScene');
  }

  private createGroundTiles(): void {
    const size = 64;

    // Three subtle grass variations for a lush, sunlit Eldoria meadow
    const grassPalettes = [
      { base: 0x254f44, sub: 0x2c5c4f, blade: 0x3b7a68, accent: 0x6ee7b7 },
      { base: 0x234a40, sub: 0x29564a, blade: 0x377261, accent: 0x86efac },
      { base: 0x275448, sub: 0x2f6355, blade: 0x418370, accent: 0x7dd3fc },
    ];

    grassPalettes.forEach((pal, index) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(pal.base, 1);
      g.fillRect(0, 0, size, size);

      // Subtle checkerboard inset bevel
      g.fillStyle(pal.sub, 0.55);
      g.fillRect(2, 2, size - 4, size - 4);

      g.lineStyle(1, 0x162b26, 0.45);
      g.strokeRect(0.5, 0.5, size - 1, size - 1);

      // Crisp geometric grass tufts
      g.fillStyle(pal.blade, 0.9);
      const tufts =
        index === 0
          ? [
              [14, 18],
              [44, 46],
            ]
          : index === 1
            ? [
                [46, 16],
                [18, 48],
              ]
            : [
                [22, 22],
                [48, 38],
              ];

      for (const [tx, ty] of tufts) {
        g.fillTriangle(tx, ty - 7, tx - 3, ty, tx + 2, ty);
        g.fillTriangle(tx + 5, ty - 5, tx + 2, ty + 1, tx + 8, ty + 1);
      }

      // Tiny flower / rift-dew speck on variant 2
      if (index === 2) {
        g.fillStyle(pal.accent, 0.65);
        g.fillRect(14, 46, 3, 3);
        g.fillStyle(0xfef08a, 0.75);
        g.fillRect(15, 47, 1, 1);
      } else if (index === 1) {
        g.fillStyle(pal.accent, 0.45);
        g.fillRect(36, 30, 3, 3);
      }

      g.generateTexture(`tile-grass-${index}`, size, size);
      g.destroy();
    });

    // Two courtyard stone tile variants
    const stoneVariants = [
      { base: 0x475569, inner: 0x526278, edge: 0x293548, highlight: 0x64748b },
      { base: 0x414f63, inner: 0x4c5c73, edge: 0x293548, highlight: 0x6a7c94 },
    ];

    stoneVariants.forEach((pal, index) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(pal.edge, 1);
      g.fillRect(0, 0, size, size);

      g.fillStyle(pal.base, 1);
      g.fillRoundedRect(2, 2, size - 4, size - 4, 6);

      g.fillStyle(pal.inner, 1);
      g.fillRoundedRect(5, 5, size - 10, size - 10, 4);

      // Top-left geometric sheen
      g.lineStyle(1, pal.highlight, 0.6);
      g.beginPath();
      g.moveTo(8, size - 10);
      g.lineTo(8, 8);
      g.lineTo(size - 10, 8);
      g.strokePath();

      // Subtle hairline crack / chisel mark
      g.lineStyle(1, pal.edge, 0.45);
      if (index === 0) {
        g.beginPath();
        g.moveTo(40, 14);
        g.lineTo(44, 24);
        g.lineTo(50, 26);
        g.strokePath();
      } else {
        g.beginPath();
        g.moveTo(16, 42);
        g.lineTo(24, 46);
        g.strokePath();
      }

      g.generateTexture(`tile-stone-${index}`, size, size);
      g.destroy();
    });
  }

  private createBorderTile(): void {
    const size = 64;
    const g = this.make.graphics({ x: 0, y: 0 });

    g.fillStyle(0x111c1a, 1);
    g.fillRect(0, 0, size, size);

    // Outer stone block
    g.fillStyle(0x1e293b, 1);
    g.fillRoundedRect(3, 3, size - 6, size - 6, 8);

    // Raised bevel cap
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(6, 5, size - 12, size - 14, 6);

    // Subtle mossy rim & arcane notch
    g.fillStyle(0x2f5e52, 0.75);
    g.fillRoundedRect(8, size - 15, size - 16, 6, 3);

    g.lineStyle(2, 0x0f172a, 0.7);
    g.strokeRoundedRect(3, 3, size - 6, size - 6, 8);

    g.fillStyle(0x38bdf8, 0.35);
    g.fillRect(size / 2 - 4, size / 2 - 10, 8, 8);

    g.generateTexture(TEXTURES.BORDER, size, size);
    g.destroy();
  }

  private createPlayerTextures(): void {
    const size = 56;
    const cx = size / 2;
    const cy = size / 2;

    // Tintable base silhouette (pure white values so Phaser tinting stays vivid)
    const body = this.make.graphics({ x: 0, y: 0 });

    // Cloak / cape shoulders flare (back layer)
    body.fillStyle(0xd1d5db, 1);
    body.fillTriangle(cx, cy - 12, cx - 18, cy + 20, cx + 18, cy + 20);

    // Outer dark outline framing for anime readability
    body.lineStyle(3, 0x111827, 1);
    body.strokeTriangle(cx, cy - 12, cx - 18, cy + 20, cx + 18, cy + 20);

    // Armored torso / tunic
    body.fillStyle(0xf8fafc, 1);
    body.fillRoundedRect(cx - 11, cy - 2, 22, 18, 6);
    body.lineStyle(2, 0x111827, 1);
    body.strokeRoundedRect(cx - 11, cy - 2, 22, 18, 6);

    // Head / anime hair crest
    body.fillStyle(0xffffff, 1);
    body.fillCircle(cx, cy - 8, 12);
    body.lineStyle(2.5, 0x111827, 1);
    body.strokeCircle(cx, cy - 8, 12);

    // Stylized geometric hair spikes on crown
    body.fillStyle(0xf3f4f6, 1);
    body.fillTriangle(cx - 10, cy - 12, cx - 4, cy - 23, cx + 2, cy - 14);
    body.fillTriangle(cx - 2, cy - 14, cx + 5, cy - 24, cx + 10, cy - 11);
    body.lineStyle(2, 0x111827, 1);
    body.strokeTriangle(cx - 10, cy - 12, cx - 4, cy - 23, cx + 2, cy - 14);
    body.strokeTriangle(cx - 2, cy - 14, cx + 5, cy - 24, cx + 10, cy - 11);

    body.generateTexture(TEXTURES.PLAYER_BODY, size, size);
    body.destroy();

    // Non-tinted crisp face visor & soul core emblem overlay
    const core = this.make.graphics({ x: 0, y: 0 });
    core.fillStyle(0x0f172a, 1);
    core.fillRoundedRect(cx - 8, cy - 11, 16, 7, 3);

    // Expressive bright eyes
    core.fillStyle(0xffffff, 1);
    core.fillRect(cx - 6, cy - 9, 4, 3);
    core.fillRect(cx + 2, cy - 9, 4, 3);

    // Chest diamond core
    core.fillStyle(0xffffff, 0.95);
    core.fillPoints(
      [
        { x: cx, y: cy + 2 },
        { x: cx + 4, y: cy + 6 },
        { x: cx, y: cy + 10 },
        { x: cx - 4, y: cy + 6 },
      ],
      true,
    );
    core.lineStyle(1, 0x0f172a, 0.9);
    core.strokePoints(
      [
        { x: cx, y: cy + 2 },
        { x: cx + 4, y: cy + 6 },
        { x: cx, y: cy + 10 },
        { x: cx - 4, y: cy + 6 },
      ],
      true,
    );

    core.generateTexture(TEXTURES.PLAYER_CORE, size, size);
    core.destroy();

    // Clean angled blade/weapon icon carried next to hero (tintable tip)
    const blade = this.make.graphics({ x: 0, y: 0 });
    blade.fillStyle(0xf8fafc, 1);
    blade.fillPoints(
      [
        { x: 4, y: 12 },
        { x: 26, y: 10 },
        { x: 34, y: 12 },
        { x: 26, y: 14 },
        { x: 4, y: 12 },
      ],
      true,
    );
    blade.lineStyle(1.5, 0x0f172a, 1);
    blade.strokePoints(
      [
        { x: 4, y: 12 },
        { x: 26, y: 10 },
        { x: 34, y: 12 },
        { x: 26, y: 14 },
        { x: 4, y: 12 },
      ],
      true,
    );
    // Crossguard
    blade.fillStyle(0xe2e8f0, 1);
    blade.fillRect(6, 7, 3, 10);
    blade.lineStyle(1, 0x0f172a, 1);
    blade.strokeRect(6, 7, 3, 10);
    // Hilt
    blade.fillStyle(0x334155, 1);
    blade.fillRect(1, 10.5, 5, 3);

    blade.generateTexture(TEXTURES.PLAYER_BLADE, 38, 24);
    blade.destroy();
  }

  private createSlimeTextures(): void {
    const size = 56;
    const cx = size / 2;
    const cy = size / 2 + 4;

    const g = this.make.graphics({ x: 0, y: 0 });

    // Wooden training dummy ring underneath
    g.lineStyle(2, 0x78350f, 0.75);
    g.strokeEllipse(cx, cy + 12, 38, 14);
    g.lineStyle(1.5, 0xf59e0b, 0.45);
    g.strokeEllipse(cx, cy + 12, 28, 10);

    // Translucent slime base dome
    g.fillStyle(0x16a34a, 1);
    g.fillPoints(
      [
        { x: cx - 18, y: cy + 10 },
        { x: cx - 19, y: cy + 2 },
        { x: cx - 14, y: cy - 10 },
        { x: cx - 4, y: cy - 16 },
        { x: cx + 4, y: cy - 16 },
        { x: cx + 14, y: cy - 10 },
        { x: cx + 19, y: cy + 2 },
        { x: cx + 18, y: cy + 10 },
        { x: cx + 10, y: cy + 14 },
        { x: cx - 10, y: cy + 14 },
      ],
      true,
    );

    // Bright upper gel layer
    g.fillStyle(0x4ade80, 1);
    g.fillEllipse(cx, cy - 3, 30, 20);

    // Dark crisp outline
    g.lineStyle(2.5, 0x052e16, 1);
    g.strokePoints(
      [
        { x: cx - 18, y: cy + 10 },
        { x: cx - 19, y: cy + 2 },
        { x: cx - 14, y: cy - 10 },
        { x: cx - 4, y: cy - 16 },
        { x: cx + 4, y: cy - 16 },
        { x: cx + 14, y: cy - 10 },
        { x: cx + 19, y: cy + 2 },
        { x: cx + 18, y: cy + 10 },
        { x: cx + 10, y: cy + 14 },
        { x: cx - 10, y: cy + 14 },
      ],
      true,
    );

    // Little leaf sprout on top
    g.lineStyle(2, 0x14532d, 1);
    g.beginPath();
    g.moveTo(cx, cy - 15);
    g.lineTo(cx, cy - 22);
    g.strokePath();
    g.fillStyle(0x86efac, 1);
    g.fillEllipse(cx + 5, cy - 21, 9, 5);
    g.lineStyle(1, 0x14532d, 1);
    g.strokeEllipse(cx + 5, cy - 21, 9, 5);

    // Glossy specular highlight
    g.fillStyle(0xdcfce7, 0.9);
    g.fillEllipse(cx - 7, cy - 8, 8, 4);
    g.fillCircle(cx - 2, cy - 11, 2);

    // Cute anime eyes
    g.fillStyle(0x052e16, 1);
    g.fillEllipse(cx - 6, cy + 2, 5, 7);
    g.fillEllipse(cx + 6, cy + 2, 5, 7);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(cx - 7, cy, 1.5);
    g.fillCircle(cx + 5, cy, 1.5);

    // Little cheek blush
    g.fillStyle(0x15803d, 0.55);
    g.fillEllipse(cx - 11, cy + 6, 5, 2.5);
    g.fillEllipse(cx + 11, cy + 6, 5, 2.5);

    g.generateTexture(TEXTURES.SLIME_DUMMY, size, size);
    g.destroy();

    // Pure white flash silhouette for crisp hit feedback
    const flash = this.make.graphics({ x: 0, y: 0 });
    flash.fillStyle(0xffffff, 1);
    flash.fillPoints(
      [
        { x: cx - 18, y: cy + 10 },
        { x: cx - 19, y: cy + 2 },
        { x: cx - 14, y: cy - 10 },
        { x: cx - 4, y: cy - 16 },
        { x: cx + 4, y: cy - 16 },
        { x: cx + 14, y: cy - 10 },
        { x: cx + 19, y: cy + 2 },
        { x: cx + 18, y: cy + 10 },
        { x: cx + 10, y: cy + 14 },
        { x: cx - 10, y: cy + 14 },
      ],
      true,
    );
    flash.generateTexture(TEXTURES.SLIME_FLASH, size, size);
    flash.destroy();
  }

  private createSlashArcTexture(): void {
    const w = 128;
    const h = 148;
    const cx = 24;
    const cy = h / 2;
    const outerR = 76;
    const innerR = 46;
    const startAngle = -Math.PI * 0.42;
    const endAngle = Math.PI * 0.42;
    const steps = 28;

    const g = this.make.graphics({ x: 0, y: 0 });

    // Outer translucent sweep trail
    const buildCrescent = (oR: number, iR: number, spread: number) => {
      const pts: Phaser.Types.Math.Vector2Like[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = startAngle * spread + (endAngle - startAngle) * spread * t;
        pts.push({ x: cx + Math.cos(a) * oR, y: cy + Math.sin(a) * oR });
      }
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const a = startAngle * spread + (endAngle - startAngle) * spread * t;
        // Taper the blade thickness at both ends for a razor-sharp anime crescent
        const taper = Math.sin(t * Math.PI);
        const r = oR - (oR - iR) * taper;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      return pts;
    };

    g.fillStyle(0xffffff, 0.45);
    g.fillPoints(buildCrescent(outerR + 8, innerR - 8, 1.08), true);

    g.fillStyle(0xffffff, 0.92);
    g.fillPoints(buildCrescent(outerR, innerR, 1.0), true);

    // Hot white core edge
    g.fillStyle(0xffffff, 1);
    g.fillPoints(buildCrescent(outerR - 2, outerR - 11, 0.9), true);

    g.generateTexture(TEXTURES.SLASH_ARC, w, h);
    g.destroy();
  }

  private createSkillTextures(): void {
    // Sky-blue elemental bolt for Arcanist basic attack
    const bolt = this.make.graphics({ x: 0, y: 0 });
    bolt.fillStyle(0x0ea5e9, 0.42);
    bolt.fillEllipse(18, 12, 30, 18);
    bolt.fillStyle(0x38bdf8, 0.95);
    bolt.fillPoints(
      [
        { x: 34, y: 12 },
        { x: 18, y: 4 },
        { x: 4, y: 12 },
        { x: 18, y: 20 },
      ],
      true,
    );
    bolt.fillStyle(0xe0f2fe, 1);
    bolt.fillPoints(
      [
        { x: 30, y: 12 },
        { x: 19, y: 8 },
        { x: 12, y: 12 },
        { x: 19, y: 16 },
      ],
      true,
    );
    bolt.generateTexture(TEXTURES.ARCANE_BOLT, 38, 24);
    bolt.destroy();

    // Wide crescent energy projectile for Blademaster R ("Severing Wave")
    const waveW = 84;
    const waveH = 144;
    const cx = 12;
    const cy = waveH / 2;
    const steps = 28;
    const startA = -Math.PI * 0.46;
    const endA = Math.PI * 0.46;
    const buildWave = (oR: number, iR: number) => {
      const pts: Phaser.Types.Math.Vector2Like[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = startA + (endA - startA) * t;
        pts.push({ x: cx + Math.cos(a) * oR, y: cy + Math.sin(a) * oR });
      }
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const a = startA + (endA - startA) * t;
        const taper = Math.sin(t * Math.PI);
        const r = oR - (oR - iR) * taper;
        pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
      }
      return pts;
    };

    const wave = this.make.graphics({ x: 0, y: 0 });
    wave.fillStyle(0xffffff, 0.35);
    wave.fillPoints(buildWave(68, 26), true);
    wave.fillStyle(0xffffff, 0.92);
    wave.fillPoints(buildWave(60, 34), true);
    wave.fillStyle(0xffffff, 1);
    wave.fillPoints(buildWave(58, 46), true);
    wave.generateTexture(TEXTURES.SEVERING_WAVE, waveW, waveH);
    wave.destroy();

    // Spinning rune mark for Arcanist "Arcane Primer"
    const mark = this.make.graphics({ x: 0, y: 0 });
    mark.lineStyle(2, 0x38bdf8, 1);
    mark.strokeCircle(16, 16, 11);
    mark.fillStyle(0x7dd3fc, 0.85);
    mark.fillPoints(
      [
        { x: 16, y: 2 },
        { x: 21, y: 16 },
        { x: 16, y: 30 },
        { x: 11, y: 16 },
      ],
      true,
    );
    mark.fillStyle(0xe0f2fe, 1);
    mark.fillCircle(16, 16, 4);
    mark.generateTexture(TEXTURES.PRIME_MARK, 32, 32);
    mark.destroy();
  }

  private createFxTextures(): void {
    // Contact shadow ellipse
    const sh = this.make.graphics({ x: 0, y: 0 });
    sh.fillStyle(0x050a0e, 0.42);
    sh.fillEllipse(22, 11, 38, 16);
    sh.generateTexture(TEXTURES.SHADOW, 44, 22);
    sh.destroy();

    // Diamond spark particle
    const sp = this.make.graphics({ x: 0, y: 0 });
    sp.fillStyle(0xffffff, 1);
    sp.fillPoints(
      [
        { x: 6, y: 0 },
        { x: 12, y: 6 },
        { x: 6, y: 12 },
        { x: 0, y: 6 },
      ],
      true,
    );
    sp.generateTexture(TEXTURES.SPARK, 12, 12);
    sp.destroy();
  }

  private createPropTextures(): void {
    // Stylized geometric forest canopy
    const tree = this.make.graphics({ x: 0, y: 0 });
    tree.fillStyle(0x061311, 0.4);
    tree.fillCircle(48, 54, 34);
    tree.fillStyle(0x134e4a, 1);
    tree.fillCircle(48, 46, 33);
    tree.fillStyle(0x0f766e, 1);
    tree.fillCircle(44, 41, 25);
    tree.fillStyle(0x14b8a6, 0.65);
    tree.fillCircle(39, 34, 15);
    tree.lineStyle(2.5, 0x042f2e, 1);
    tree.strokeCircle(48, 46, 33);
    tree.generateTexture(TEXTURES.TREE_CANOPY, 96, 96);
    tree.destroy();

    // Ancient rune pillar
    const pillar = this.make.graphics({ x: 0, y: 0 });
    pillar.fillStyle(0x0f172a, 0.45);
    pillar.fillEllipse(24, 56, 36, 12);
    pillar.fillStyle(0x334155, 1);
    pillar.fillRoundedRect(10, 14, 28, 42, 4);
    pillar.fillStyle(0x475569, 1);
    pillar.fillRoundedRect(12, 10, 24, 14, 3);
    pillar.fillStyle(0x38bdf8, 0.9);
    pillar.fillRect(21, 24, 6, 20);
    pillar.fillStyle(0xe0f2fe, 0.9);
    pillar.fillRect(23, 27, 2, 14);
    pillar.lineStyle(2, 0x0f172a, 1);
    pillar.strokeRoundedRect(10, 14, 28, 42, 4);
    pillar.generateTexture(TEXTURES.RUNE_PILLAR, 48, 64);
    pillar.destroy();
  }

  private createWorldTextures(): void {
    const size = 64;

    // Warm Eldoria cobblestone tiles
    const cobbles = [
      { bg: 0x574c41, stone: 0x786858, hi: 0x9c8976, line: 0x3b332c },
      { bg: 0x50463d, stone: 0x6f6152, hi: 0x907e6c, line: 0x3b332c },
    ];
    cobbles.forEach((p, idx) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(p.bg, 1);
      g.fillRect(0, 0, size, size);
      const bricks =
        idx === 0
          ? [
              [2, 2, 28, 18],
              [34, 2, 28, 18],
              [2, 23, 18, 18],
              [23, 23, 22, 18],
              [48, 23, 14, 18],
              [2, 44, 30, 18],
              [35, 44, 27, 18],
            ]
          : [
              [2, 2, 20, 18],
              [25, 2, 37, 18],
              [2, 23, 30, 18],
              [35, 23, 27, 18],
              [2, 44, 18, 18],
              [23, 44, 24, 18],
              [50, 44, 12, 18],
            ];
      for (const [bx, by, bw, bh] of bricks) {
        g.fillStyle(p.stone, 1);
        g.fillRoundedRect(bx, by, bw, bh, 4);
        g.fillStyle(p.hi, 0.35);
        g.fillRect(bx + 3, by + 2, bw - 6, 3);
        g.lineStyle(1, p.line, 0.55);
        g.strokeRoundedRect(bx, by, bw, bh, 4);
      }
      g.generateTexture(`tile-cobble-${idx}`, size, size);
      g.destroy();
    });

    // Deep Whispering Forest ground tiles
    const forestPals = [
      { base: 0x132b29, sub: 0x173532, blade: 0x1f4b46, accent: 0x67e8f9 },
      { base: 0x112627, sub: 0x163132, blade: 0x204749, accent: 0xc084fc },
      { base: 0x162f2c, sub: 0x1b3a36, blade: 0x25534b, accent: 0x34d399 },
    ];
    forestPals.forEach((p, idx) => {
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(p.base, 1);
      g.fillRect(0, 0, size, size);
      g.fillStyle(p.sub, 0.6);
      g.fillRect(2, 2, size - 4, size - 4);
      g.lineStyle(1, 0x0a1a19, 0.5);
      g.strokeRect(0.5, 0.5, size - 1, size - 1);
      g.fillStyle(p.blade, 0.85);
      g.fillTriangle(16, 18, 12, 26, 20, 26);
      g.fillTriangle(46, 38, 42, 46, 50, 46);
      if (idx === 1) {
        g.fillStyle(p.accent, 0.55);
        g.fillCircle(28, 48, 2);
        g.fillCircle(31, 46, 1.5);
      } else if (idx === 2) {
        g.fillStyle(p.accent, 0.45);
        g.fillRect(42, 16, 3, 3);
      }
      g.generateTexture(`tile-forest-${idx}`, size, size);
      g.destroy();
    });

    // Ancient stone ruin wall (solid collision obstacle in Whispering Forest)
    const wall = this.make.graphics({ x: 0, y: 0 });
    wall.fillStyle(0x0b1218, 1);
    wall.fillRect(0, 0, size, size);
    wall.fillStyle(0x334155, 1);
    wall.fillRoundedRect(2, 2, size - 4, size - 4, 6);
    wall.fillStyle(0x475569, 1);
    wall.fillRoundedRect(5, 4, size - 10, size - 16, 5);
    // Cracks & moss
    wall.fillStyle(0x1f5c4e, 0.85);
    wall.fillRoundedRect(8, size - 16, 22, 8, 3);
    wall.fillRoundedRect(38, 6, 16, 6, 3);
    wall.lineStyle(2, 0x0f172a, 0.9);
    wall.strokeRoundedRect(2, 2, size - 4, size - 4, 6);
    // Subtle glowing ancient rune slit
    wall.fillStyle(0x38bdf8, 0.45);
    wall.fillRect(28, 18, 8, 20);
    wall.fillStyle(0xbae6fd, 0.7);
    wall.fillRect(31, 21, 2, 14);
    wall.generateTexture(TEXTURES.RUIN_WALL, size, size);
    wall.destroy();

    // Adventurer Guild Hall (220x150)
    const guild = this.make.graphics({ x: 0, y: 0 });
    guild.fillStyle(0x0a1017, 0.45);
    guild.fillRoundedRect(8, 16, 204, 130, 12);
    // Walls
    guild.fillStyle(0xe2e8f0, 1);
    guild.fillRoundedRect(16, 74, 188, 66, 6);
    guild.fillStyle(0x475569, 1);
    guild.fillRect(16, 122, 188, 18);
    // Wooden beams
    guild.fillStyle(0x451a03, 1);
    for (const bx of [16, 72, 144, 198]) {
      guild.fillRect(bx, 74, 6, 66);
    }
    // Warm arched entrance
    guild.fillStyle(0x78350f, 1);
    guild.fillRoundedRect(90, 96, 40, 44, { tl: 16, tr: 16, bl: 0, br: 0 });
    guild.fillStyle(0xfbbf24, 0.55);
    guild.fillCircle(102, 118, 3);
    // Glowing windows
    for (const wx of [34, 158]) {
      guild.fillStyle(0xfde68a, 0.9);
      guild.fillRoundedRect(wx, 92, 26, 20, 4);
      guild.lineStyle(2, 0x451a03, 1);
      guild.strokeRoundedRect(wx, 92, 26, 20, 4);
    }
    // Slate-blue sloped roof
    guild.fillStyle(0x1e3a8a, 1);
    guild.fillPoints(
      [
        { x: 4, y: 80 },
        { x: 26, y: 12 },
        { x: 194, y: 12 },
        { x: 216, y: 80 },
      ],
      true,
    );
    guild.fillStyle(0x2563eb, 0.85);
    guild.fillPoints(
      [
        { x: 14, y: 72 },
        { x: 32, y: 18 },
        { x: 188, y: 18 },
        { x: 206, y: 72 },
      ],
      true,
    );
    guild.lineStyle(3, 0x0f172a, 1);
    guild.strokePoints(
      [
        { x: 4, y: 80 },
        { x: 26, y: 12 },
        { x: 194, y: 12 },
        { x: 216, y: 80 },
      ],
      true,
    );
    // Gold guild crest emblem
    guild.fillStyle(0xfbbf24, 1);
    guild.fillPoints(
      [
        { x: 110, y: 26 },
        { x: 124, y: 46 },
        { x: 110, y: 66 },
        { x: 96, y: 46 },
      ],
      true,
    );
    guild.lineStyle(2, 0x0f172a, 1);
    guild.strokePoints(
      [
        { x: 110, y: 26 },
        { x: 124, y: 46 },
        { x: 110, y: 66 },
        { x: 96, y: 46 },
      ],
      true,
    );
    guild.generateTexture(TEXTURES.BUILDING_GUILD, 220, 150);
    guild.destroy();

    // Doran's Forge (176x134)
    const forge = this.make.graphics({ x: 0, y: 0 });
    forge.fillStyle(0x0a1017, 0.45);
    forge.fillRoundedRect(8, 16, 160, 114, 10);
    // Stone base walls
    forge.fillStyle(0x475569, 1);
    forge.fillRoundedRect(14, 62, 148, 62, 6);
    forge.fillStyle(0x1e293b, 1);
    forge.fillRoundedRect(28, 86, 48, 38, 6);
    // Molten forge glow inside open bay
    forge.fillStyle(0xf97316, 0.9);
    forge.fillEllipse(52, 108, 30, 16);
    forge.fillStyle(0xfef08a, 0.95);
    forge.fillEllipse(52, 108, 16, 8);
    // Wooden door
    forge.fillStyle(0x78350f, 1);
    forge.fillRoundedRect(102, 86, 32, 38, 4);
    // Dark forge roof
    forge.fillStyle(0x7c2d12, 1);
    forge.fillPoints(
      [
        { x: 6, y: 68 },
        { x: 24, y: 14 },
        { x: 152, y: 14 },
        { x: 170, y: 68 },
      ],
      true,
    );
    forge.fillStyle(0x9a3412, 0.9);
    forge.fillPoints(
      [
        { x: 14, y: 60 },
        { x: 30, y: 20 },
        { x: 146, y: 20 },
        { x: 162, y: 60 },
      ],
      true,
    );
    forge.lineStyle(3, 0x0f172a, 1);
    forge.strokePoints(
      [
        { x: 6, y: 68 },
        { x: 24, y: 14 },
        { x: 152, y: 14 },
        { x: 170, y: 68 },
      ],
      true,
    );
    // Chimney
    forge.fillStyle(0x334155, 1);
    forge.fillRect(118, 4, 24, 32);
    forge.lineStyle(2, 0x0f172a, 1);
    forge.strokeRect(118, 4, 24, 32);
    forge.fillStyle(0xf59e0b, 0.8);
    forge.fillRect(122, 6, 16, 6);
    forge.generateTexture(TEXTURES.BUILDING_FORGE, 176, 134);
    forge.destroy();

    // Mira's Sanctuary (176x134)
    const sanc = this.make.graphics({ x: 0, y: 0 });
    sanc.fillStyle(0x0a1017, 0.45);
    sanc.fillRoundedRect(8, 16, 160, 114, 10);
    sanc.fillStyle(0xf1f5f9, 1);
    sanc.fillRoundedRect(14, 62, 148, 62, 8);
    // Teal doorway
    sanc.fillStyle(0x065f46, 1);
    sanc.fillRoundedRect(70, 86, 36, 38, { tl: 14, tr: 14, bl: 0, br: 0 });
    for (const wx of [30, 122]) {
      sanc.fillStyle(0xa7f3d0, 0.95);
      sanc.fillRoundedRect(wx, 86, 24, 22, 6);
      sanc.lineStyle(2, 0x064e3b, 1);
      sanc.strokeRoundedRect(wx, 86, 24, 22, 6);
    }
    // Emerald sloped roof
    sanc.fillStyle(0x047857, 1);
    sanc.fillPoints(
      [
        { x: 6, y: 68 },
        { x: 24, y: 14 },
        { x: 152, y: 14 },
        { x: 170, y: 68 },
      ],
      true,
    );
    sanc.fillStyle(0x10b981, 0.82);
    sanc.fillPoints(
      [
        { x: 14, y: 60 },
        { x: 30, y: 20 },
        { x: 146, y: 20 },
        { x: 162, y: 60 },
      ],
      true,
    );
    sanc.lineStyle(3, 0x022c22, 1);
    sanc.strokePoints(
      [
        { x: 6, y: 68 },
        { x: 24, y: 14 },
        { x: 152, y: 14 },
        { x: 170, y: 68 },
      ],
      true,
    );
    // Healing emblem cross on roof
    sanc.fillStyle(0xecfdf5, 1);
    sanc.fillRect(82, 26, 12, 30);
    sanc.fillRect(73, 35, 30, 12);
    sanc.generateTexture(TEXTURES.BUILDING_SANCTUARY, 176, 134);
    sanc.destroy();

    // Rift Ward Fountain (116x116)
    const f = this.make.graphics({ x: 0, y: 0 });
    f.fillStyle(0x0a1017, 0.45);
    f.fillEllipse(58, 66, 108, 92);
    f.fillStyle(0x64748b, 1);
    f.fillCircle(58, 58, 48);
    f.lineStyle(3, 0x1e293b, 1);
    f.strokeCircle(58, 58, 48);
    f.fillStyle(0x0284c7, 0.92);
    f.fillCircle(58, 58, 39);
    f.fillStyle(0x38bdf8, 0.72);
    f.fillCircle(58, 58, 30);
    f.lineStyle(2, 0xbae6fd, 0.8);
    f.strokeCircle(58, 58, 22);
    // Central glowing crystal spire
    f.fillStyle(0xe0f2fe, 1);
    f.fillPoints(
      [
        { x: 58, y: 20 },
        { x: 70, y: 54 },
        { x: 58, y: 66 },
        { x: 46, y: 54 },
      ],
      true,
    );
    f.lineStyle(2, 0x0ea5e9, 1);
    f.strokePoints(
      [
        { x: 58, y: 20 },
        { x: 70, y: 54 },
        { x: 58, y: 66 },
        { x: 46, y: 54 },
      ],
      true,
    );
    f.generateTexture(TEXTURES.FOUNTAIN_RIFT, 116, 116);
    f.destroy();

    // Portal Gate (80x110)
    const portal = this.make.graphics({ x: 0, y: 0 });
    portal.fillStyle(0x0f172a, 0.55);
    portal.fillEllipse(40, 96, 68, 20);
    portal.fillStyle(0x334155, 1);
    portal.fillRoundedRect(8, 12, 64, 86, { tl: 32, tr: 32, bl: 4, br: 4 });
    portal.lineStyle(3, 0x0f172a, 1);
    portal.strokeRoundedRect(8, 12, 64, 86, { tl: 32, tr: 32, bl: 4, br: 4 });
    portal.fillStyle(0x0ea5e9, 0.8);
    portal.fillRoundedRect(18, 24, 44, 72, { tl: 22, tr: 22, bl: 2, br: 2 });
    portal.fillStyle(0xbae6fd, 0.88);
    portal.fillEllipse(40, 60, 26, 52);
    portal.generateTexture(TEXTURES.PORTAL_GATE, 80, 110);
    portal.destroy();

    // Glowing Rift Crystal (48x64)
    const crystal = this.make.graphics({ x: 0, y: 0 });
    crystal.fillStyle(0x090d16, 0.48);
    crystal.fillEllipse(24, 54, 34, 14);
    crystal.fillStyle(0x38bdf8, 0.35);
    crystal.fillCircle(24, 34, 20);
    crystal.fillStyle(0x0ea5e9, 1);
    crystal.fillPoints(
      [
        { x: 24, y: 6 },
        { x: 38, y: 34 },
        { x: 24, y: 54 },
        { x: 10, y: 34 },
      ],
      true,
    );
    crystal.fillStyle(0x7dd3fc, 1);
    crystal.fillPoints(
      [
        { x: 24, y: 6 },
        { x: 24, y: 54 },
        { x: 10, y: 34 },
      ],
      true,
    );
    crystal.lineStyle(2, 0xe0f2fe, 0.9);
    crystal.strokePoints(
      [
        { x: 24, y: 6 },
        { x: 38, y: 34 },
        { x: 24, y: 54 },
        { x: 10, y: 34 },
      ],
      true,
    );
    crystal.generateTexture(TEXTURES.RIFT_CRYSTAL, 48, 64);
    crystal.destroy();

    // Resonant Echo Shrine pedestal (64x80)
    const shrine = this.make.graphics({ x: 0, y: 0 });
    shrine.fillStyle(0x090d16, 0.5);
    shrine.fillEllipse(32, 68, 52, 18);
    shrine.fillStyle(0x334155, 1);
    shrine.fillRoundedRect(12, 46, 40, 22, 6);
    shrine.fillStyle(0x475569, 1);
    shrine.fillRoundedRect(18, 22, 28, 30, 5);
    shrine.lineStyle(2, 0x0f172a, 1);
    shrine.strokeRoundedRect(12, 46, 40, 22, 6);
    shrine.strokeRoundedRect(18, 22, 28, 30, 5);
    // Floating rune core (tinted per shrine echo!)
    shrine.fillStyle(0xffffff, 1);
    shrine.fillPoints(
      [
        { x: 32, y: 4 },
        { x: 44, y: 18 },
        { x: 32, y: 34 },
        { x: 20, y: 18 },
      ],
      true,
    );
    shrine.generateTexture(TEXTURES.SHRINE_ECHO, 64, 80);
    shrine.destroy();

    // Tintable NPC body silhouette (52x56)
    const npc = this.make.graphics({ x: 0, y: 0 });
    npc.fillStyle(0xd1d5db, 1);
    npc.fillRoundedRect(12, 26, 28, 22, 8);
    npc.lineStyle(2.5, 0x0f172a, 1);
    npc.strokeRoundedRect(12, 26, 28, 22, 8);
    npc.fillStyle(0xf8fafc, 1);
    npc.fillCircle(26, 17, 11);
    npc.lineStyle(2.5, 0x0f172a, 1);
    npc.strokeCircle(26, 17, 11);
    npc.generateTexture(TEXTURES.NPC_BODY, 52, 56);
    npc.destroy();
  }

  private createEnemyTextures(): void {
    // Flame Wolf (64x52) — sleek crimson wolf with fiery tail
    const wolf = this.make.graphics({ x: 0, y: 0 });
    // Fiery tail
    wolf.fillStyle(0xf97316, 1);
    wolf.fillPoints(
      [
        { x: 10, y: 26 },
        { x: 2, y: 14 },
        { x: 16, y: 18 },
      ],
      true,
    );
    wolf.fillStyle(0xfde047, 1);
    wolf.fillTriangle(6, 22, 5, 16, 11, 20);
    // Body
    wolf.fillStyle(0xb91c1c, 1);
    wolf.fillRoundedRect(12, 20, 32, 18, 9);
    wolf.lineStyle(2.5, 0x450a0a, 1);
    wolf.strokeRoundedRect(12, 20, 32, 18, 9);
    // Legs
    wolf.fillStyle(0x7f1d1d, 1);
    wolf.fillRect(16, 34, 6, 10);
    wolf.fillRect(34, 34, 6, 10);
    // Head + pointed ears
    wolf.fillStyle(0xef4444, 1);
    wolf.fillCircle(44, 22, 12);
    wolf.fillTriangle(36, 14, 39, 3, 45, 12);
    wolf.fillTriangle(44, 12, 51, 4, 53, 15);
    wolf.lineStyle(2, 0x450a0a, 1);
    wolf.strokeCircle(44, 22, 12);
    // Fierce glowing eyes
    wolf.fillStyle(0xfef08a, 1);
    wolf.fillRect(43, 18, 4, 3);
    wolf.fillRect(49, 18, 3, 3);
    wolf.generateTexture(TEXTURES.WOLF, 64, 52);
    wolf.destroy();

    const wolfFlash = this.make.graphics({ x: 0, y: 0 });
    wolfFlash.fillStyle(0xffffff, 1);
    wolfFlash.fillRoundedRect(12, 20, 32, 18, 9);
    wolfFlash.fillCircle(44, 22, 12);
    wolfFlash.generateTexture(TEXTURES.WOLF_FLASH, 64, 52);
    wolfFlash.destroy();

    // Shadow Stalker (56x60) — hooded purple shadow creature
    const stalker = this.make.graphics({ x: 0, y: 0 });
    stalker.fillStyle(0x581c87, 0.92);
    stalker.fillPoints(
      [
        { x: 28, y: 8 },
        { x: 46, y: 28 },
        { x: 42, y: 52 },
        { x: 28, y: 44 },
        { x: 14, y: 52 },
        { x: 10, y: 28 },
      ],
      true,
    );
    stalker.lineStyle(2.5, 0x2e1065, 1);
    stalker.strokePoints(
      [
        { x: 28, y: 8 },
        { x: 46, y: 28 },
        { x: 42, y: 52 },
        { x: 28, y: 44 },
        { x: 14, y: 52 },
        { x: 10, y: 28 },
      ],
      true,
    );
    // Twin horns
    stalker.fillStyle(0xc084fc, 1);
    stalker.fillTriangle(16, 18, 12, 4, 23, 14);
    stalker.fillTriangle(40, 18, 44, 4, 33, 14);
    // Void face & glowing violet eyes
    stalker.fillStyle(0x090418, 1);
    stalker.fillEllipse(28, 25, 18, 13);
    stalker.fillStyle(0xe879f9, 1);
    stalker.fillEllipse(23, 25, 5, 3);
    stalker.fillEllipse(33, 25, 5, 3);
    stalker.generateTexture(TEXTURES.STALKER, 56, 60);
    stalker.destroy();

    const stalkerFlash = this.make.graphics({ x: 0, y: 0 });
    stalkerFlash.fillStyle(0xffffff, 1);
    stalkerFlash.fillPoints(
      [
        { x: 28, y: 8 },
        { x: 46, y: 28 },
        { x: 42, y: 52 },
        { x: 28, y: 44 },
        { x: 14, y: 52 },
        { x: 10, y: 28 },
      ],
      true,
    );
    stalkerFlash.generateTexture(TEXTURES.STALKER_FLASH, 56, 60);
    stalkerFlash.destroy();

    // Echo Fragment pickup (24x24)
    const frag = this.make.graphics({ x: 0, y: 0 });
    frag.fillStyle(0xffffff, 0.35);
    frag.fillCircle(12, 12, 11);
    frag.fillStyle(0xffffff, 0.95);
    frag.fillPoints(
      [
        { x: 12, y: 2 },
        { x: 20, y: 12 },
        { x: 12, y: 22 },
        { x: 4, y: 12 },
      ],
      true,
    );
    frag.generateTexture(TEXTURES.ECHO_FRAGMENT, 24, 24);
    frag.destroy();

    // Fire Ember patch (36x36)
    const ember = this.make.graphics({ x: 0, y: 0 });
    ember.fillStyle(0xea580c, 0.45);
    ember.fillCircle(18, 18, 16);
    ember.fillStyle(0xf97316, 0.78);
    ember.fillCircle(18, 18, 11);
    ember.fillStyle(0xfde047, 0.9);
    ember.fillCircle(18, 18, 5);
    ember.generateTexture(TEXTURES.FIRE_EMBER, 36, 36);
    ember.destroy();

    // Ancient Guardian boss (112x120) — towering geometric sentinel golem
    const boss = this.make.graphics({ x: 0, y: 0 });
    // Floating shoulder monoliths
    boss.fillStyle(0x475569, 1);
    boss.fillRoundedRect(4, 24, 24, 48, 6);
    boss.fillRoundedRect(84, 24, 24, 48, 6);
    boss.lineStyle(2.5, 0x0f172a, 1);
    boss.strokeRoundedRect(4, 24, 24, 48, 6);
    boss.strokeRoundedRect(84, 24, 24, 48, 6);
    boss.fillStyle(0xf59e0b, 0.9);
    boss.fillRect(13, 36, 6, 22);
    boss.fillRect(93, 36, 6, 22);

    // Main stone torso
    boss.fillStyle(0x334155, 1);
    boss.fillPoints(
      [
        { x: 56, y: 18 },
        { x: 86, y: 38 },
        { x: 80, y: 94 },
        { x: 56, y: 108 },
        { x: 32, y: 94 },
        { x: 26, y: 38 },
      ],
      true,
    );
    boss.fillStyle(0x475569, 1);
    boss.fillPoints(
      [
        { x: 56, y: 24 },
        { x: 78, y: 40 },
        { x: 73, y: 84 },
        { x: 56, y: 94 },
        { x: 39, y: 84 },
        { x: 34, y: 40 },
      ],
      true,
    );
    boss.lineStyle(3, 0x0f172a, 1);
    boss.strokePoints(
      [
        { x: 56, y: 18 },
        { x: 86, y: 38 },
        { x: 80, y: 94 },
        { x: 56, y: 108 },
        { x: 32, y: 94 },
        { x: 26, y: 38 },
      ],
      true,
    );

    // Crowned sentinel head crest
    boss.fillStyle(0xf59e0b, 1);
    boss.fillTriangle(40, 28, 56, 4, 72, 28);
    boss.lineStyle(2.5, 0x0f172a, 1);
    boss.strokeTriangle(40, 28, 56, 4, 72, 28);

    // Glowing Rift Core in chest
    boss.fillStyle(0xfbbf24, 0.45);
    boss.fillCircle(56, 58, 22);
    boss.fillStyle(0xfde047, 1);
    boss.fillPoints(
      [
        { x: 56, y: 40 },
        { x: 70, y: 58 },
        { x: 56, y: 76 },
        { x: 42, y: 58 },
      ],
      true,
    );
    boss.fillStyle(0xffffff, 0.95);
    boss.fillCircle(56, 58, 6);

    // Glowing sentinel eye slit
    boss.fillStyle(0x0f172a, 1);
    boss.fillRoundedRect(38, 26, 36, 9, 4);
    boss.fillStyle(0xfde047, 1);
    boss.fillRect(43, 29, 9, 3);
    boss.fillRect(60, 29, 9, 3);

    boss.generateTexture(TEXTURES.BOSS_GUARDIAN, 112, 120);
    boss.destroy();

    const bossFlash = this.make.graphics({ x: 0, y: 0 });
    bossFlash.fillStyle(0xffffff, 1);
    bossFlash.fillPoints(
      [
        { x: 56, y: 18 },
        { x: 86, y: 38 },
        { x: 80, y: 94 },
        { x: 56, y: 108 },
        { x: 32, y: 94 },
        { x: 26, y: 38 },
      ],
      true,
    );
    bossFlash.generateTexture(TEXTURES.BOSS_GUARDIAN_FLASH, 112, 120);
    bossFlash.destroy();

    // Loot chest/orb pickup (28x28)
    const loot = this.make.graphics({ x: 0, y: 0 });
    loot.fillStyle(0xffffff, 0.25);
    loot.fillCircle(14, 14, 13);
    loot.fillStyle(0xffffff, 1);
    loot.fillRoundedRect(6, 7, 16, 14, 4);
    loot.lineStyle(2, 0x0f172a, 1);
    loot.strokeRoundedRect(6, 7, 16, 14, 4);
    loot.fillStyle(0xfef08a, 1);
    loot.fillRect(12, 11, 4, 6);
    loot.generateTexture(TEXTURES.LOOT_ORB, 28, 28);
    loot.destroy();
  }
}
