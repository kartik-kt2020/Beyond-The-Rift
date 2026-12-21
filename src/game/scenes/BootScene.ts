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

    this.scene.start('EldoriaTestScene');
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
}
