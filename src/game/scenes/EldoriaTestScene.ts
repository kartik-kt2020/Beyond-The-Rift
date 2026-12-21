import Phaser from 'phaser';
import {
  EventBus,
  type PlayerHudState,
  type QuestState,
  type SoulPassiveHudState,
} from '../core/EventBus';
import {
  DEFAULT_SOUL_ID,
  SOULS,
  SOUL_ORDER,
  getSoulDerivedStats,
  type SoulDefinition,
  type SoulId,
} from '../data/souls';
import {
  getMaxKineticCharge,
  getResonanceAttackSpeedMultiplier,
  getResonanceDamageMultiplier,
  mitigateIncomingDamage,
  rollDamage,
  spawnDamageNumber,
  triggerMicroShake,
} from '../systems/CombatSystem';
import { TEXTURES } from './BootScene';

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 960;
const TILE_SIZE = 64;
const BORDER_THICKNESS = 64;
const CAMERA_ZOOM = 1.5;

const DASH_DURATION_MS = 180;
const DASH_INVULN_MS = 290;
const DASH_COOLDOWN_MS = 1200;
const BASE_ATTACK_COOLDOWN_MS = 290;
const SLASH_REACH = 98;
const SLASH_HALF_ANGLE = Phaser.Math.DegToRad(70);

const SLIME_MAX_HP = 110;
const SLIME_XP_REWARD = 35;
const SLIME_GOLD_REWARD = 20;
const SLIME_AGGRO_RANGE = 220;
const SLIME_TELEGRAPH_MS = 700;
const SLIME_LUNGE_MS = 230;
const SLIME_RECOVER_MS = 880;
const SLIME_CONTACT_DAMAGE = 22;
const SLIME_RESPAWN_DELAY_MS = 1400;
const PLAYER_HIT_IFRAME_MS = 520;

const RESONANCE_MAX_STACKS = 5;
const RESONANCE_DURATION_MS = 3500;
const AETHER_ZONE_DURATION_MS = 4000;
const AETHER_ZONE_RADIUS = 108;
const AETHER_DETONATE_MP_REFUND = 15;
const PRIMER_DURATION_MS = 6000;
const DECOY_DURATION_MS = 2500;
const SHADOW_CRIT_DURATION_MS = 2000;
const SHADOW_SHIFT_RANGE = 190;
const UMBRAL_STEALTH_DURATION_MS = 1500;
const SHIELD_DURATION_MS = 8000;
const MP_REGEN_PER_SEC = 4.5;

type SlimeAIState = 'idle' | 'telegraph' | 'lunge' | 'recover';

interface SlimeDummy {
  id: number;
  homeX: number;
  homeY: number;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Image;
  sprite: Phaser.GameObjects.Image;
  flash: Phaser.GameObjects.Image;
  primeMark: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  telegraphGfx: Phaser.GameObjects.Graphics;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitTween?: Phaser.Tweens.Tween;
  breathPhase: number;
  // AI fields
  aiState: SlimeAIState;
  stateTimerMs: number;
  lungeDirX: number;
  lungeDirY: number;
  lungeHasHitPlayer: boolean;
  // Arcanist primer status
  primedMs: number;
}

interface ActiveProjectile {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  lifeMs: number;
  radius: number;
  kind: 'arcaneBolt' | 'severingWave';
  damage: number;
  stacksUsed: number;
  hitSlimeIds: Set<number>;
}

interface AetherZone {
  x: number;
  y: number;
  radius: number;
  remainingMs: number;
  container: Phaser.GameObjects.Container;
  outerRing: Phaser.GameObjects.Arc;
  innerRune: Phaser.GameObjects.Graphics;
  detonateTickMs: number;
}

interface ShadowDecoy {
  x: number;
  y: number;
  remainingMs: number;
  container: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Arc;
}

export class EldoriaTestScene extends Phaser.Scene {
  private playerBody!: Phaser.GameObjects.Image;
  private playerCore!: Phaser.GameObjects.Image;
  private playerBlade!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerAura!: Phaser.GameObjects.Arc;
  private invulnRing!: Phaser.GameObjects.Arc;
  private shieldBubble!: Phaser.GameObjects.Arc;
  private dashBarBg!: Phaser.GameObjects.Rectangle;
  private dashBarFill!: Phaser.GameObjects.Rectangle;
  private aimDot!: Phaser.GameObjects.Arc;
  private playerRoot!: Phaser.GameObjects.Container;
  private playerPhysicsBody!: Phaser.Physics.Arcade.Body;
  private passiveOrbGfx!: Phaser.GameObjects.Graphics;

  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    UP: Phaser.Input.Keyboard.Key;
    DOWN: Phaser.Input.Keyboard.Key;
    LEFT: Phaser.Input.Keyboard.Key;
    RIGHT: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
    R: Phaser.Input.Keyboard.Key;
    T: Phaser.Input.Keyboard.Key;
  };

  private activeSoul: SoulDefinition = SOULS[DEFAULT_SOUL_ID];
  private level = 1;
  private hp = 0;
  private maxHp = 0;
  private shield = 0;
  private shieldTimerMs = 0;
  private mp = 0;
  private maxMp = 0;
  private mpRegenAccum = 0;
  private xp = 0;
  private xpToNext = 100;
  private gold = 0;

  private slimes: SlimeDummy[] = [];
  private nextSlimeId = 1;
  private respawnWaveTimerMs = 0;
  private slimesDefeated = 0;
  private readonly questTarget = 3;
  private questCompleted = false;

  private projectiles: ActiveProjectile[] = [];
  private aetherZones: AetherZone[] = [];
  private shadowDecoys: ShadowDecoy[] = [];

  private aimAngle = 0;
  private dashDir = new Phaser.Math.Vector2(1, 0);
  private isDashing = false;
  private isInvulnerable = false;
  private dashTimerMs = 0;
  private invulnTimerMs = 0;
  private hitIframeMs = 0;
  private dashCooldownMs = 0;
  private dashGhostTimerMs = 0;
  private attackCooldownMs = 0;
  private slashSwingSide = 1;
  private walkAnimTime = 0;

  // Per-soul R-skill cooldown tracker so swapping keeps cooldown integrity
  private rCooldownMs: Record<SoulId, number> = {
    blademaster: 0,
    arcanist: 0,
    phantom: 0,
    warden: 0,
  };

  // Soul Passive states
  private resonanceStacks = 0;
  private resonanceTimerMs = 0;
  private inAetherZone = false;
  private shadowCritTimerMs = 0;
  private umbralStealthMs = 0;
  private kineticCharge = 0;

  private hudEmitTimerMs = 0;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: 'EldoriaTestScene' });
  }

  public create(): void {
    this.physics.world.setBounds(
      BORDER_THICKNESS,
      BORDER_THICKNESS,
      WORLD_WIDTH - BORDER_THICKNESS * 2,
      WORLD_HEIGHT - BORDER_THICKNESS * 2,
    );

    this.buildArena();
    this.initStats(true);
    this.createPlayer();
    this.spawnInitialSlimes();
    this.setupCamera();
    this.setupInput();
    this.bindEventBus();

    this.emitPlayerState();
    this.emitQuestState();
    EventBus.emit('scene:ready', { sceneKey: 'EldoriaTestScene' });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  public override update(time: number, delta: number): void {
    const dt = Math.min(delta, 50);

    this.updateAimAngle();
    this.updateTimers(dt);
    this.updateMovement(dt);
    this.updateProjectiles(dt);
    this.updateAetherZones(dt, time);
    this.updateDecoys(dt, time);
    this.updateSlimes(dt, time);
    this.updateVisuals(time);

    // Periodic smooth HUD sync for live cooldowns, passive timers, MP regen
    this.hudEmitTimerMs += dt;
    if (this.hudEmitTimerMs >= 65) {
      this.hudEmitTimerMs = 0;
      this.emitPlayerState();
    }
  }

  private buildArena(): void {
    const cols = WORLD_WIDTH / TILE_SIZE;
    const rows = WORLD_HEIGHT / TILE_SIZE;
    const centerCol = cols / 2;
    const centerRow = rows / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * TILE_SIZE + TILE_SIZE / 2;
        const y = r * TILE_SIZE + TILE_SIZE / 2;

        const isBorder = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
        if (isBorder) {
          this.add.image(x, y, TEXTURES.BORDER).setDepth(0);
          continue;
        }

        const dx = c + 0.5 - centerCol;
        const dy = r + 0.5 - centerRow;
        const dist = Math.hypot(dx, dy);

        const onPlaza = dist <= 3.6;
        const onCrossPath =
          (Math.abs(dx) <= 1.1 && Math.abs(dy) <= 5.6) ||
          (Math.abs(dy) <= 1.1 && Math.abs(dx) <= 6.6);

        if (onPlaza || onCrossPath) {
          const stoneKey =
            (r + c) % 2 === 0 ? TEXTURES.STONE_0 : TEXTURES.STONE_1;
          this.add.image(x, y, stoneKey).setDepth(0);
        } else {
          const hash = (r * 31 + c * 17) % 7;
          const grassKey =
            hash === 0 || hash === 3
              ? TEXTURES.GRASS_1
              : hash === 5
                ? TEXTURES.GRASS_2
                : TEXTURES.GRASS_0;
          this.add.image(x, y, grassKey).setDepth(0);
        }
      }
    }

    const centerX = WORLD_WIDTH / 2;
    const centerY = WORLD_HEIGHT / 2;
    const emblem = this.add.graphics().setDepth(1);
    emblem.lineStyle(2, 0x38bdf8, 0.25);
    emblem.strokeCircle(centerX, centerY, 118);
    emblem.lineStyle(1.5, 0x7dd3fc, 0.2);
    emblem.strokeCircle(centerX, centerY, 92);

    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      emblem.beginPath();
      emblem.moveTo(centerX + Math.cos(a) * 92, centerY + Math.sin(a) * 92);
      emblem.lineTo(centerX + Math.cos(a) * 118, centerY + Math.sin(a) * 118);
      emblem.strokePath();
    }

    emblem.lineStyle(1.5, 0xbae6fd, 0.22);
    emblem.strokePoints(
      [
        { x: centerX, y: centerY - 56 },
        { x: centerX + 56, y: centerY },
        { x: centerX, y: centerY + 56 },
        { x: centerX - 56, y: centerY },
      ],
      true,
    );

    const pillarPositions = [
      [centerX - 240, centerY - 190],
      [centerX + 240, centerY - 190],
      [centerX - 240, centerY + 190],
      [centerX + 240, centerY + 190],
    ];
    for (const [px, py] of pillarPositions) {
      this.add.image(px, py, TEXTURES.RUNE_PILLAR).setDepth(py);
    }

    const treePositions = [
      [130, 130],
      [220, 118],
      [1150, 130],
      [1060, 118],
      [130, 830],
      [220, 845],
      [1150, 830],
      [1060, 845],
    ];
    for (const [tx, ty] of treePositions) {
      this.add
        .image(tx, ty, TEXTURES.TREE_CANOPY)
        .setScale(0.92 + ((tx + ty) % 3) * 0.08)
        .setDepth(ty + 10);
    }
  }

  private initStats(fullRestore: boolean): void {
    const derived = getSoulDerivedStats(this.activeSoul);
    const prevMaxHp = this.maxHp || derived.maxHp;
    const prevMaxMp = this.maxMp || derived.maxMp;

    this.maxHp = derived.maxHp;
    this.maxMp = derived.maxMp;

    if (fullRestore) {
      this.hp = this.maxHp;
      this.mp = this.maxMp;
    } else {
      const hpRatio = Phaser.Math.Clamp(this.hp / prevMaxHp, 0, 1);
      const mpRatio = Phaser.Math.Clamp(this.mp / prevMaxMp, 0, 1);
      this.hp = Math.max(1, Math.round(this.maxHp * hpRatio));
      this.mp = Math.round(this.maxMp * mpRatio);
    }
  }

  private createPlayer(): void {
    const startX = WORLD_WIDTH / 2;
    const startY = WORLD_HEIGHT / 2 + 78;

    this.playerAura = this.add
      .circle(0, 11, 20, this.activeSoul.colorNum, 0.16)
      .setStrokeStyle(2, this.activeSoul.colorNum, 0.55);

    this.invulnRing = this.add
      .circle(0, 2, 26, 0xffffff, 0)
      .setStrokeStyle(2.5, 0xf8fafc, 0.95)
      .setVisible(false);

    this.shieldBubble = this.add
      .circle(0, 0, 30, 0xf8fafc, 0.14)
      .setStrokeStyle(2.5, 0xffffff, 0.92)
      .setVisible(false);

    this.passiveOrbGfx = this.add.graphics();

    this.playerShadow = this.add.image(0, 16, TEXTURES.SHADOW).setScale(0.9);
    this.playerBody = this.add
      .image(0, -4, TEXTURES.PLAYER_BODY)
      .setTint(this.activeSoul.colorNum);
    this.playerCore = this.add.image(0, -4, TEXTURES.PLAYER_CORE);
    this.playerBlade = this.add
      .image(20, 2, TEXTURES.PLAYER_BLADE)
      .setOrigin(0.15, 0.5)
      .setTint(this.activeSoul.accentNum);

    this.dashBarBg = this.add
      .rectangle(0, 29, 34, 4, 0x0f172a, 0.85)
      .setVisible(false);
    this.dashBarFill = this.add
      .rectangle(-17, 29, 34, 4, this.activeSoul.colorNum, 1)
      .setOrigin(0, 0.5)
      .setVisible(false);

    this.aimDot = this.add
      .circle(32, 0, 3, this.activeSoul.accentNum, 0.85)
      .setStrokeStyle(1, 0x0f172a, 0.7);

    this.playerRoot = this.add.container(startX, startY, [
      this.playerShadow,
      this.playerAura,
      this.passiveOrbGfx,
      this.invulnRing,
      this.playerBody,
      this.playerCore,
      this.playerBlade,
      this.shieldBubble,
      this.aimDot,
      this.dashBarBg,
      this.dashBarFill,
    ]);

    this.physics.add.existing(this.playerRoot);
    this.playerPhysicsBody = this.playerRoot.body as Phaser.Physics.Arcade.Body;
    this.playerPhysicsBody.setSize(30, 26);
    this.playerPhysicsBody.setOffset(-15, -2);
    this.playerPhysicsBody.setCollideWorldBounds(true);

    this.playerRoot.setDepth(startY);
  }

  private clearAllSlimes(): void {
    for (const s of this.slimes) {
      s.hitTween?.stop();
      s.telegraphGfx.destroy();
      s.container.destroy();
    }
    this.slimes = [];
  }

  private spawnInitialSlimes(): void {
    this.clearAllSlimes();
    this.respawnWaveTimerMs = 0;

    const positions: Array<[number, number]> = [
      [WORLD_WIDTH / 2 - 125, WORLD_HEIGHT / 2 - 36],
      [WORLD_WIDTH / 2, WORLD_HEIGHT / 2 - 80],
      [WORLD_WIDTH / 2 + 125, WORLD_HEIGHT / 2 - 36],
    ];
    for (const [sx, sy] of positions) {
      this.createSlimeAt(sx, sy);
    }

    this.slimesDefeated = 0;
    this.questCompleted = false;
    this.emitQuestState();
  }

  private spawnRespawnWave(): void {
    // Spawn 2 fresh Forest Slimes in the courtyard so combat testing never runs dry
    const positions: Array<[number, number]> = [
      [WORLD_WIDTH / 2 - 115, WORLD_HEIGHT / 2 - 64],
      [WORLD_WIDTH / 2 + 115, WORLD_HEIGHT / 2 - 64],
    ];
    for (const [sx, sy] of positions) {
      const slime = this.createSlimeAt(sx, sy);
      slime.container.setScale(0.35).setAlpha(0);
      this.tweens.add({
        targets: slime.container,
        scale: 1,
        alpha: 1,
        duration: 280,
        ease: 'Back.Out',
      });
      this.spawnBurst(sx, sy, 0x4ade80, 10, 95);
    }
    spawnDamageNumber(
      this,
      WORLD_WIDTH / 2,
      WORLD_HEIGHT / 2 - 118,
      '2 Slimes Appeared!',
      { style: 'status', color: '#86efac', fontSize: 13 },
    );
  }

  private createSlimeAt(sx: number, sy: number): SlimeDummy {
    const telegraphGfx = this.add.graphics().setDepth(2);
    const shadow = this.add.image(0, 18, TEXTURES.SHADOW).setScale(0.95);
    const sprite = this.add.image(0, 0, TEXTURES.SLIME_DUMMY);
    const flash = this.add.image(0, 0, TEXTURES.SLIME_FLASH).setAlpha(0);
    const primeMark = this.add
      .image(0, -14, TEXTURES.PRIME_MARK)
      .setScale(0.85)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);

    const hpBg = this.add
      .rectangle(0, -34, 46, 6, 0x0f172a, 0.85)
      .setStrokeStyle(1, 0x334155, 0.9);
    const hpFill = this.add
      .rectangle(-22, -34, 44, 4, 0x4ade80, 1)
      .setOrigin(0, 0.5);

    const label = this.add
      .text(0, -45, 'Forest Slime', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '10px',
        fontStyle: '600',
        color: '#d1fae5',
        stroke: '#052e16',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const container = this.add.container(sx, sy, [
      shadow,
      sprite,
      flash,
      primeMark,
      hpBg,
      hpFill,
      label,
    ]);
    container.setDepth(sy);

    const slime: SlimeDummy = {
      id: this.nextSlimeId++,
      homeX: sx,
      homeY: sy,
      container,
      shadow,
      sprite,
      flash,
      primeMark,
      hpBg,
      hpFill,
      label,
      telegraphGfx,
      hp: SLIME_MAX_HP,
      maxHp: SLIME_MAX_HP,
      alive: true,
      breathPhase: Math.random() * Math.PI * 2,
      aiState: 'idle',
      stateTimerMs: 0,
      lungeDirX: 0,
      lungeDirY: 1,
      lungeHasHitPlayer: false,
      primedMs: 0,
    };

    this.slimes.push(slime);
    return slime;
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    cam.setZoom(CAMERA_ZOOM);
    cam.startFollow(this.playerRoot, true, 0.1, 0.1);
  }

  private setupInput(): void {
    if (!this.input.keyboard) {
      throw new Error('Keyboard input plugin unavailable in EldoriaTestScene');
    }

    this.keys = {
      W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      UP: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      DOWN: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      LEFT: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      RIGHT: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      SPACE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      R: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R),
      T: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T),
    };

    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    this.keys.SPACE.on('down', this.handleDashInput, this);
    this.keys.R.on('down', this.handleRSkillInput, this);
    this.keys.T.on('down', this.handleRespawnSlimes, this);

    this.input.on('pointerdown', this.handlePointerDown, this);
  }

  private bindEventBus(): void {
    this.unsubscribers.push(
      EventBus.on('soul:select', ({ soulId }) => {
        this.applySoul(soulId);
      }),
      EventBus.on('slimes:respawn', () => {
        this.handleRespawnSlimes();
      }),
      EventBus.on('hud:request-sync', () => {
        this.emitPlayerState();
        this.emitQuestState();
      }),
    );
  }

  private cleanup(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];

    if (this.keys) {
      this.keys.SPACE.off('down', this.handleDashInput, this);
      this.keys.R.off('down', this.handleRSkillInput, this);
      this.keys.T.off('down', this.handleRespawnSlimes, this);
    }
    this.input.off('pointerdown', this.handlePointerDown, this);
  }

  private handleRespawnSlimes(): void {
    this.spawnInitialSlimes();
    spawnDamageNumber(
      this,
      WORLD_WIDTH / 2,
      WORLD_HEIGHT / 2 - 135,
      'Dummies Reset',
      { style: 'status', color: '#a7f3d0', fontSize: 13 },
    );
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) return;
    const target = pointer.event?.target;
    if (target && target !== this.game.canvas) return;

    this.updateAimAngle();
    this.performBasicAttack();
  }

  private handleDashInput(): void {
    if (this.isDashing || this.dashCooldownMs > 0) return;

    const inputVec = this.getMoveInputVector();
    if (inputVec.lengthSq() > 0) {
      this.dashDir.copy(inputVec).normalize();
    } else {
      this.dashDir.set(Math.cos(this.aimAngle), Math.sin(this.aimAngle));
    }

    // Phantom Passive: dodging near an enemy leaves a Shadow Decoy & guarantees 100% Crit next basic!
    if (this.activeSoul.id === 'phantom') {
      const nearEnemy = this.slimes.some(
        (s) =>
          s.alive &&
          Phaser.Math.Distance.Between(
            this.playerRoot.x,
            this.playerRoot.y,
            s.container.x,
            s.container.y,
          ) <= SHADOW_SHIFT_RANGE,
      );
      if (nearEnemy) {
        this.spawnShadowDecoy(this.playerRoot.x, this.playerRoot.y);
        this.shadowCritTimerMs = SHADOW_CRIT_DURATION_MS;
        spawnDamageNumber(
          this,
          this.playerRoot.x,
          this.playerRoot.y - 34,
          'SHADOW SHIFT!',
          { style: 'status', color: '#e9d5ff', fontSize: 12 },
        );
      }
    }

    this.isDashing = true;
    this.isInvulnerable = true;
    this.dashTimerMs = DASH_DURATION_MS;
    this.invulnTimerMs = DASH_INVULN_MS;
    this.dashCooldownMs = DASH_COOLDOWN_MS;
    this.dashGhostTimerMs = 0;

    this.invulnRing.setVisible(true).setScale(0.75).setAlpha(1);
    this.tweens.add({
      targets: this.invulnRing,
      scale: 1.55,
      alpha: 0,
      duration: DASH_INVULN_MS,
      ease: 'Cubic.Out',
      onComplete: () => {
        this.invulnRing.setVisible(false);
      },
    });

    this.spawnBurst(
      this.playerRoot.x,
      this.playerRoot.y + 8,
      this.activeSoul.accentNum,
      8,
      70,
    );

    this.emitPlayerState();
  }

  private handleRSkillInput(): void {
    this.updateAimAngle();
    const soulId = this.activeSoul.id;
    const skill = this.activeSoul.rSkill;

    if (this.rCooldownMs[soulId] > 0) return;
    if (this.mp < skill.mpCost) {
      spawnDamageNumber(
        this,
        this.playerRoot.x,
        this.playerRoot.y - 36,
        'LOW MP',
        { style: 'mp', color: '#93c5fd', fontSize: 12 },
      );
      return;
    }

    this.mp -= skill.mpCost;
    this.rCooldownMs[soulId] = skill.cooldownSec * 1000;

    switch (soulId) {
      case 'blademaster':
        this.castSeveringWave();
        break;
      case 'arcanist':
        this.castAetherConvergence();
        break;
      case 'phantom':
        this.castUmbralVeil();
        break;
      case 'warden':
        this.castBastionStance();
        break;
    }

    this.emitPlayerState();
  }

  private castSeveringWave(): void {
    const stacks = this.resonanceStacks;
    this.resonanceStacks = 0;
    this.resonanceTimerMs = 0;

    const px = this.playerRoot.x;
    const py = this.playerRoot.y;
    const speed = 510;
    const widthScale = 0.92 + stacks * 0.22;
    const baseDamage = 36 + this.activeSoul.stats.str * 1.9 + stacks * 16;

    const sprite = this.add
      .image(px + Math.cos(this.aimAngle) * 24, py + Math.sin(this.aimAngle) * 24, TEXTURES.SEVERING_WAVE)
      .setOrigin(0.2, 0.5)
      .setRotation(this.aimAngle)
      .setScale(0.95 + stacks * 0.08, widthScale)
      .setTint(stacks >= 5 ? 0xfbbf24 : this.activeSoul.colorNum)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(py + 35);

    this.projectiles.push({
      sprite,
      vx: Math.cos(this.aimAngle) * speed,
      vy: Math.sin(this.aimAngle) * speed,
      lifeMs: 850,
      radius: 42 + stacks * 12,
      kind: 'severingWave',
      damage: baseDamage,
      stacksUsed: stacks,
      hitSlimeIds: new Set<number>(),
    });

    triggerMicroShake(this, 0.006 + stacks * 0.001, 130);
    spawnDamageNumber(
      this,
      px,
      py - 40,
      stacks > 0 ? `SEVERING WAVE x${stacks}!` : 'SEVERING WAVE!',
      { style: 'status', color: stacks >= 5 ? '#fde047' : '#fca5a5', fontSize: 13 },
    );
  }

  private castAetherConvergence(): void {
    const pointer = this.input.activePointer;
    const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const zx = Phaser.Math.Clamp(wp.x, BORDER_THICKNESS + 52, WORLD_WIDTH - BORDER_THICKNESS - 52);
    const zy = Phaser.Math.Clamp(wp.y, BORDER_THICKNESS + 52, WORLD_HEIGHT - BORDER_THICKNESS - 52);

    const outerRing = this.add
      .circle(0, 0, AETHER_ZONE_RADIUS, 0x38bdf8, 0.14)
      .setStrokeStyle(3, 0x7dd3fc, 0.9);

    const innerRune = this.add.graphics();
    innerRune.lineStyle(2, 0x38bdf8, 0.65);
    innerRune.strokeCircle(0, 0, AETHER_ZONE_RADIUS * 0.66);
    innerRune.strokePoints(
      [
        { x: 0, y: -AETHER_ZONE_RADIUS * 0.66 },
        { x: AETHER_ZONE_RADIUS * 0.66, y: 0 },
        { x: 0, y: AETHER_ZONE_RADIUS * 0.66 },
        { x: -AETHER_ZONE_RADIUS * 0.66, y: 0 },
      ],
      true,
    );

    const container = this.add.container(zx, zy, [outerRing, innerRune]).setDepth(3);
    container.setScale(0.35);
    this.tweens.add({
      targets: container,
      scale: 1,
      duration: 240,
      ease: 'Back.Out',
    });

    const zone: AetherZone = {
      x: zx,
      y: zy,
      radius: AETHER_ZONE_RADIUS,
      remainingMs: AETHER_ZONE_DURATION_MS,
      container,
      outerRing,
      innerRune,
      detonateTickMs: 0,
    };

    this.aetherZones.push(zone);
    this.detonatePrimedInZone(zone);
    triggerMicroShake(this, 0.0055, 120);
    spawnDamageNumber(this, zx, zy - 20, 'AETHER CONVERGENCE!', {
      style: 'status',
      color: '#bae6fd',
      fontSize: 13,
    });
  }

  private detonatePrimedInZone(zone: AetherZone): void {
    let detonatedAny = false;
    for (const slime of this.slimes) {
      if (!slime.alive || slime.primedMs <= 0) continue;
      const dist = Phaser.Math.Distance.Between(
        zone.x,
        zone.y,
        slime.container.x,
        slime.container.y,
      );
      if (dist > zone.radius + 22) continue;

      slime.primedMs = 0;
      detonatedAny = true;

      // AoE burst around primed target
      const bx = slime.container.x;
      const by = slime.container.y;
      const burstRing = this.add
        .circle(bx, by, 14, 0x38bdf8, 0.35)
        .setStrokeStyle(3, 0xe0f2fe, 1)
        .setDepth(by + 32);
      this.tweens.add({
        targets: burstRing,
        scale: 4.5,
        alpha: 0,
        duration: 320,
        ease: 'Cubic.Out',
        onComplete: () => burstRing.destroy(),
      });
      this.spawnBurst(bx, by, 0x38bdf8, 16, 130);

      for (const other of this.slimes) {
        if (!other.alive) continue;
        if (Phaser.Math.Distance.Between(bx, by, other.container.x, other.container.y) <= 84) {
          const base = 34 + this.activeSoul.stats.int * 2.1;
          const rolled = rollDamage({
            baseDamage: base,
            luck: this.activeSoul.stats.luck,
          });
          this.damageSlime(
            other,
            Phaser.Math.Angle.Between(bx, by, other.container.x, other.container.y),
            rolled.damage,
            rolled.isCrit,
          );
        }
      }
    }

    if (detonatedAny) {
      this.mp = Math.min(this.maxMp, this.mp + AETHER_DETONATE_MP_REFUND);
      spawnDamageNumber(
        this,
        this.playerRoot.x,
        this.playerRoot.y - 34,
        `+${AETHER_DETONATE_MP_REFUND} MP`,
        { style: 'mp', fontSize: 14 },
      );
      triggerMicroShake(this, 0.007, 150);
    }
  }

  private castUmbralVeil(): void {
    this.umbralStealthMs = UMBRAL_STEALTH_DURATION_MS;
    this.isInvulnerable = true;
    this.invulnTimerMs = Math.max(this.invulnTimerMs, 420);

    const startX = this.playerRoot.x;
    const startY = this.playerRoot.y;
    const dashDist = 170;
    const endX = Phaser.Math.Clamp(
      startX + Math.cos(this.aimAngle) * dashDist,
      BORDER_THICKNESS + 24,
      WORLD_WIDTH - BORDER_THICKNESS - 24,
    );
    const endY = Phaser.Math.Clamp(
      startY + Math.sin(this.aimAngle) * dashDist,
      BORDER_THICKNESS + 24,
      WORLD_HEIGHT - BORDER_THICKNESS - 24,
    );

    // Leave shadow trail ghosts along the rush
    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      const gx = Phaser.Math.Linear(startX, endX, t);
      const gy = Phaser.Math.Linear(startY, endY, t);
      const ghost = this.add
        .image(gx, gy - 4, TEXTURES.PLAYER_BODY)
        .setTint(0xa855f7)
        .setAlpha(0.65)
        .setDepth(gy - 1);
      this.tweens.add({
        targets: ghost,
        alpha: 0,
        scale: 0.78,
        duration: 380 + i * 40,
        onComplete: () => ghost.destroy(),
      });
    }

    this.playerRoot.setPosition(endX, endY);
    this.spawnBurst(startX, startY, 0xa855f7, 12, 100);
    this.spawnBurst(endX, endY, 0xe9d5ff, 12, 110);

    spawnDamageNumber(this, endX, endY - 38, 'UMBRAL VEIL!', {
      style: 'status',
      color: '#e9d5ff',
      fontSize: 13,
    });
    triggerMicroShake(this, 0.006, 130);

    // Pick enemies near the dash line or nearest living targets for 3 rapid critical backstabs
    const candidates = this.slimes.filter((s) => {
      if (!s.alive) return false;
      const distLine = this.pointToSegmentDistance(
        s.container.x,
        s.container.y,
        startX,
        startY,
        endX,
        endY,
      );
      const distEnd = Phaser.Math.Distance.Between(
        endX,
        endY,
        s.container.x,
        s.container.y,
      );
      return distLine <= 72 || distEnd <= 105;
    });

    const targets = candidates.length > 0 ? candidates : this.slimes.filter((s) => s.alive).slice(0, 1);

    for (let hitIdx = 0; hitIdx < 3; hitIdx++) {
      this.time.delayedCall(hitIdx * 95, () => {
        for (const slime of targets) {
          if (!slime.alive) continue;
          const sx = slime.container.x;
          const sy = slime.container.y;
          const slashAngle = Phaser.Math.Angle.Between(endX, endY, sx, sy) + (hitIdx - 1) * 0.6;
          const slash = this.add
            .image(sx, sy, TEXTURES.SLASH_ARC)
            .setOrigin(0.5, 0.5)
            .setRotation(slashAngle)
            .setScale(0.75)
            .setTint(0xc084fc)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(sy + 35);
          this.tweens.add({
            targets: slash,
            alpha: 0,
            scale: 1.05,
            duration: 160,
            onComplete: () => slash.destroy(),
          });

          const rolled = rollDamage({
            baseDamage: 16 + this.activeSoul.stats.str * 1.1 + this.activeSoul.stats.agi * 0.45,
            luck: this.activeSoul.stats.luck,
            forceCrit: true,
          });
          this.damageSlime(slime, slashAngle, rolled.damage, true);
        }
      });
    }
  }

  private castBastionStance(): void {
    const px = this.playerRoot.x;
    const py = this.playerRoot.y;
    const stored = this.kineticCharge;
    this.kineticCharge = 0;

    // Temporary white shield equal to 30% of stored Kinetic Charge
    const gainedShield = Math.round(stored * 0.3);
    if (gainedShield > 0) {
      this.shield = Math.max(this.shield, gainedShield);
      this.shieldTimerMs = SHIELD_DURATION_MS;
      spawnDamageNumber(this, px, py - 48, `+${gainedShield} SHIELD`, {
        style: 'shield',
        fontSize: 13,
      });
    }

    const shockwaveRadius = 150;
    const ring = this.add
      .circle(px, py, 20, 0xf59e0b, 0.25)
      .setStrokeStyle(4, 0xfde68a, 1)
      .setDepth(py + 30);

    this.tweens.add({
      targets: ring,
      radius: shockwaveRadius,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.Out',
      onComplete: () => ring.destroy(),
    });

    this.spawnBurst(px, py, 0xf59e0b, 18, 160);
    this.spawnBurst(px, py, 0xfef08a, 10, 120);
    triggerMicroShake(this, 0.0085, 180);

    spawnDamageNumber(this, px, py - 32, 'BASTION STANCE!', {
      style: 'status',
      color: '#fde68a',
      fontSize: 13,
    });

    const aoeBase = stored + this.activeSoul.stats.def * 1.45;
    for (const slime of this.slimes) {
      if (!slime.alive) continue;
      const dist = Phaser.Math.Distance.Between(px, py, slime.container.x, slime.container.y);
      if (dist <= shockwaveRadius + 18) {
        const angle = Phaser.Math.Angle.Between(px, py, slime.container.x, slime.container.y);
        const rolled = rollDamage({
          baseDamage: aoeBase,
          luck: this.activeSoul.stats.luck,
        });
        this.damageSlime(slime, angle, rolled.damage, rolled.isCrit);
      }
    }
  }

  private applySoul(soulId: SoulId): void {
    const nextSoul = SOULS[soulId];
    if (!nextSoul || nextSoul.id === this.activeSoul.id) return;

    this.activeSoul = nextSoul;
    this.initStats(false);

    // Clear transient soul-specific buffs cleanly
    this.resonanceStacks = 0;
    this.resonanceTimerMs = 0;
    this.shadowCritTimerMs = 0;
    this.umbralStealthMs = 0;
    this.kineticCharge = 0;
    this.shield = 0;
    this.shieldTimerMs = 0;

    this.playerBody.setTint(nextSoul.colorNum);
    this.playerBlade.setTint(nextSoul.accentNum);
    this.playerAura.setFillStyle(nextSoul.colorNum, 0.18);
    this.playerAura.setStrokeStyle(2, nextSoul.colorNum, 0.65);
    this.aimDot.setFillStyle(nextSoul.accentNum, 0.9);
    this.dashBarFill.setFillStyle(nextSoul.colorNum, 1);

    const ring = this.add
      .circle(this.playerRoot.x, this.playerRoot.y, 14, nextSoul.colorNum, 0.22)
      .setStrokeStyle(3, nextSoul.accentNum, 0.95)
      .setDepth(this.playerRoot.depth + 2);

    this.tweens.add({
      targets: ring,
      scale: 2.8,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.Out',
      onComplete: () => ring.destroy(),
    });

    this.spawnBurst(this.playerRoot.x, this.playerRoot.y, nextSoul.colorNum, 12, 115);
    spawnDamageNumber(
      this,
      this.playerRoot.x,
      this.playerRoot.y - 38,
      nextSoul.name.toUpperCase(),
      { style: 'status', color: nextSoul.accentHex, fontSize: 13 },
    );

    this.emitPlayerState();
  }

  private updateAimAngle(): void {
    const pointer = this.input.activePointer;
    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.aimAngle = Phaser.Math.Angle.Between(
      this.playerRoot.x,
      this.playerRoot.y,
      worldPoint.x,
      worldPoint.y,
    );
  }

  private updateTimers(dt: number): void {
    if (this.attackCooldownMs > 0) {
      this.attackCooldownMs = Math.max(0, this.attackCooldownMs - dt);
    }
    if (this.dashCooldownMs > 0) {
      this.dashCooldownMs = Math.max(0, this.dashCooldownMs - dt);
    }
    if (this.hitIframeMs > 0) {
      this.hitIframeMs = Math.max(0, this.hitIframeMs - dt);
    }

    for (const id of SOUL_ORDER) {
      if (this.rCooldownMs[id] > 0) {
        this.rCooldownMs[id] = Math.max(0, this.rCooldownMs[id] - dt);
      }
    }

    // Gentle MP regen so combat testing stays fluid
    if (this.mp < this.maxMp) {
      this.mpRegenAccum += (MP_REGEN_PER_SEC * dt) / 1000;
      if (this.mpRegenAccum >= 1) {
        const gain = Math.floor(this.mpRegenAccum);
        this.mpRegenAccum -= gain;
        this.mp = Math.min(this.maxMp, this.mp + gain);
      }
    } else {
      this.mpRegenAccum = 0;
    }

    if (this.resonanceStacks > 0) {
      this.resonanceTimerMs -= dt;
      if (this.resonanceTimerMs <= 0) {
        this.resonanceStacks = 0;
        this.resonanceTimerMs = 0;
      }
    }

    if (this.shadowCritTimerMs > 0) {
      this.shadowCritTimerMs = Math.max(0, this.shadowCritTimerMs - dt);
    }

    if (this.umbralStealthMs > 0) {
      this.umbralStealthMs = Math.max(0, this.umbralStealthMs - dt);
    }

    if (this.shield > 0) {
      this.shieldTimerMs -= dt;
      if (this.shieldTimerMs <= 0) {
        this.shield = 0;
        this.shieldTimerMs = 0;
      }
    }

    if (this.isDashing) {
      this.dashTimerMs -= dt;
      this.dashGhostTimerMs -= dt;
      if (this.dashGhostTimerMs <= 0) {
        this.dashGhostTimerMs = 34;
        this.spawnAfterimage();
      }
      if (this.dashTimerMs <= 0) {
        this.isDashing = false;
      }
    }

    if (this.isInvulnerable) {
      this.invulnTimerMs -= dt;
      if (this.invulnTimerMs <= 0) {
        this.isInvulnerable = false;
      }
    }

    // Respawn 2 slimes when all are defeated
    const aliveCount = this.slimes.filter((s) => s.alive).length;
    if (aliveCount === 0) {
      this.respawnWaveTimerMs += dt;
      if (this.respawnWaveTimerMs >= SLIME_RESPAWN_DELAY_MS) {
        this.respawnWaveTimerMs = 0;
        this.spawnRespawnWave();
      }
    } else {
      this.respawnWaveTimerMs = 0;
    }
  }

  private getMoveInputVector(): Phaser.Math.Vector2 {
    const x =
      (this.keys.D.isDown || this.keys.RIGHT.isDown ? 1 : 0) -
      (this.keys.A.isDown || this.keys.LEFT.isDown ? 1 : 0);
    const y =
      (this.keys.S.isDown || this.keys.DOWN.isDown ? 1 : 0) -
      (this.keys.W.isDown || this.keys.UP.isDown ? 1 : 0);
    return new Phaser.Math.Vector2(x, y);
  }

  private updateMovement(dt: number): void {
    const { agi } = this.activeSoul.stats;
    const stealthMult = this.umbralStealthMs > 0 ? 1.45 : 1;
    const moveSpeed = (148 + agi * 6.5) * stealthMult;

    if (this.isDashing) {
      const dashSpeed = 520 + agi * 8.5;
      this.playerPhysicsBody.setVelocity(
        this.dashDir.x * dashSpeed,
        this.dashDir.y * dashSpeed,
      );
      return;
    }

    const input = this.getMoveInputVector();
    if (input.lengthSq() > 0) {
      input.normalize();
      this.playerPhysicsBody.setVelocity(
        input.x * moveSpeed,
        input.y * moveSpeed,
      );
      this.walkAnimTime += dt * (0.011 + agi * 0.00022);
    } else {
      this.playerPhysicsBody.setVelocity(0, 0);
      this.walkAnimTime = 0;
    }
  }

  private performBasicAttack(): void {
    if (this.attackCooldownMs > 0) return;

    // Attack speed modifiers
    let aspdMult = 1;
    if (this.activeSoul.id === 'blademaster') {
      aspdMult *= getResonanceAttackSpeedMultiplier(this.resonanceStacks);
    }
    if (this.activeSoul.id === 'arcanist' && this.inAetherZone) {
      aspdMult *= 2;
    }

    this.attackCooldownMs = BASE_ATTACK_COOLDOWN_MS / aspdMult;

    if (this.activeSoul.id === 'arcanist') {
      this.fireArcaneBolt();
      return;
    }

    this.performMeleeSlash();
  }

  private fireArcaneBolt(): void {
    const px = this.playerRoot.x;
    const py = this.playerRoot.y;
    const speed = 560;
    const sprite = this.add
      .image(px + Math.cos(this.aimAngle) * 20, py + Math.sin(this.aimAngle) * 20, TEXTURES.ARCANE_BOLT)
      .setRotation(this.aimAngle)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(py + 25);

    this.projectiles.push({
      sprite,
      vx: Math.cos(this.aimAngle) * speed,
      vy: Math.sin(this.aimAngle) * speed,
      lifeMs: 780,
      radius: 18,
      kind: 'arcaneBolt',
      damage: 13 + this.activeSoul.stats.int * 1.45,
      stacksUsed: 0,
      hitSlimeIds: new Set<number>(),
    });

    this.tweens.add({
      targets: this.playerBlade,
      scaleX: 1.2,
      scaleY: 1.2,
      duration: 65,
      yoyo: true,
    });
  }

  private performMeleeSlash(): void {
    this.slashSwingSide *= -1;
    const px = this.playerRoot.x;
    const py = this.playerRoot.y;

    if (!this.isDashing) {
      this.playerRoot.x += Math.cos(this.aimAngle) * 4;
      this.playerRoot.y += Math.sin(this.aimAngle) * 4;
    }

    const guaranteedCrit =
      this.activeSoul.id === 'phantom' && this.shadowCritTimerMs > 0;

    const slash = this.add
      .image(px, py, TEXTURES.SLASH_ARC)
      .setOrigin(24 / 128, 0.5)
      .setRotation(this.aimAngle)
      .setScale(0.95, this.slashSwingSide * 0.95)
      .setTint(guaranteedCrit ? 0xfbbf24 : this.activeSoul.colorNum)
      .setDepth(py + 30);

    const slashCore = this.add
      .image(px, py, TEXTURES.SLASH_ARC)
      .setOrigin(24 / 128, 0.5)
      .setRotation(this.aimAngle)
      .setScale(0.84, this.slashSwingSide * 0.84)
      .setAlpha(0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(py + 31);

    this.tweens.add({
      targets: [slash, slashCore],
      alpha: 0,
      scaleX: 1.18,
      scaleY: this.slashSwingSide * 1.18,
      duration: 180,
      ease: 'Cubic.Out',
      onComplete: () => {
        slash.destroy();
        slashCore.destroy();
      },
    });

    this.tweens.add({
      targets: this.playerBlade,
      scaleX: 1.25,
      scaleY: 1.25,
      duration: 80,
      yoyo: true,
      ease: 'Quad.Out',
    });

    let hitAny = false;
    for (const slime of this.slimes) {
      if (!slime.alive) continue;

      const dist = Phaser.Math.Distance.Between(px, py, slime.container.x, slime.container.y);
      if (dist > SLASH_REACH + 22) continue;

      const angleToSlime = Phaser.Math.Angle.Between(px, py, slime.container.x, slime.container.y);
      const angleDiff = Math.abs(Phaser.Math.Angle.Wrap(angleToSlime - this.aimAngle));
      if (angleDiff <= SLASH_HALF_ANGLE) {
        const resMult =
          this.activeSoul.id === 'blademaster'
            ? getResonanceDamageMultiplier(this.resonanceStacks)
            : 1;
        const base = 14 + this.activeSoul.stats.str * 1.6 + this.activeSoul.stats.int * 0.35;
        const rolled = rollDamage({
          baseDamage: base,
          luck: this.activeSoul.stats.luck,
          bonusMultiplier: resMult,
          forceCrit: guaranteedCrit,
        });
        this.damageSlime(slime, angleToSlime, rolled.damage, rolled.isCrit);
        hitAny = true;
      }
    }

    if (hitAny) {
      if (guaranteedCrit) {
        this.shadowCritTimerMs = 0;
      }
      if (this.activeSoul.id === 'blademaster') {
        this.resonanceStacks = Math.min(RESONANCE_MAX_STACKS, this.resonanceStacks + 1);
        this.resonanceTimerMs = RESONANCE_DURATION_MS;
      }
      this.emitPlayerState();
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.lifeMs -= dt;
      p.sprite.x += (p.vx * dt) / 1000;
      p.sprite.y += (p.vy * dt) / 1000;
      p.sprite.setDepth(p.sprite.y + 25);

      if (p.kind === 'severingWave') {
        p.sprite.setAlpha(Math.min(1, p.lifeMs / 240));
      }

      let remove =
        p.lifeMs <= 0 ||
        p.sprite.x < BORDER_THICKNESS ||
        p.sprite.x > WORLD_WIDTH - BORDER_THICKNESS ||
        p.sprite.y < BORDER_THICKNESS ||
        p.sprite.y > WORLD_HEIGHT - BORDER_THICKNESS;

      if (!remove) {
        for (const slime of this.slimes) {
          if (!slime.alive || p.hitSlimeIds.has(slime.id)) continue;
          const dist = Phaser.Math.Distance.Between(
            p.sprite.x,
            p.sprite.y,
            slime.container.x,
            slime.container.y,
          );
          if (dist <= p.radius + 20) {
            p.hitSlimeIds.add(slime.id);
            const hitAngle = Math.atan2(p.vy, p.vx);
            const rolled = rollDamage({
              baseDamage: p.damage,
              luck: this.activeSoul.stats.luck,
            });
            this.damageSlime(slime, hitAngle, rolled.damage, rolled.isCrit);

            if (p.kind === 'arcaneBolt') {
              slime.primedMs = PRIMER_DURATION_MS;
              this.spawnBurst(slime.container.x, slime.container.y, 0x38bdf8, 6, 80);
              remove = true;
              break;
            }
          }
        }
      }

      if (remove) {
        p.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateAetherZones(dt: number, time: number): void {
    let playerInside = false;
    for (let i = this.aetherZones.length - 1; i >= 0; i--) {
      const z = this.aetherZones[i];
      z.remainingMs -= dt;
      z.innerRune.rotation = time * 0.0014;
      const pulse = 1 + Math.sin(time * 0.008) * 0.04;
      z.outerRing.setScale(pulse);

      if (z.remainingMs < 600) {
        z.container.setAlpha(Math.max(0, z.remainingMs / 600));
      }

      const dPlayer = Phaser.Math.Distance.Between(
        z.x,
        z.y,
        this.playerRoot.x,
        this.playerRoot.y,
      );
      if (dPlayer <= z.radius) {
        playerInside = true;
      }

      z.detonateTickMs += dt;
      if (z.detonateTickMs >= 260) {
        z.detonateTickMs = 0;
        this.detonatePrimedInZone(z);
      }

      if (z.remainingMs <= 0) {
        z.container.destroy();
        this.aetherZones.splice(i, 1);
      }
    }
    this.inAetherZone = playerInside;
  }

  private spawnShadowDecoy(x: number, y: number): void {
    const ghost = this.add
      .image(0, -4, TEXTURES.PLAYER_BODY)
      .setTint(0xa855f7)
      .setAlpha(0.7);
    const core = this.add
      .image(0, -4, TEXTURES.PLAYER_CORE)
      .setAlpha(0.7);
    const ring = this.add
      .circle(0, 12, 22, 0xa855f7, 0.14)
      .setStrokeStyle(2, 0xe9d5ff, 0.8);

    const container = this.add.container(x, y, [ring, ghost, core]).setDepth(y - 2);
    this.shadowDecoys.push({
      x,
      y,
      remainingMs: DECOY_DURATION_MS,
      container,
      ring,
    });
  }

  private updateDecoys(dt: number, time: number): void {
    for (let i = this.shadowDecoys.length - 1; i >= 0; i--) {
      const d = this.shadowDecoys[i];
      d.remainingMs -= dt;
      d.ring.setScale(1 + Math.sin(time * 0.01) * 0.08);
      if (d.remainingMs < 500) {
        d.container.setAlpha(Math.max(0, d.remainingMs / 500));
      }
      if (d.remainingMs <= 0) {
        this.spawnBurst(d.x, d.y, 0xa855f7, 8, 70);
        d.container.destroy();
        this.shadowDecoys.splice(i, 1);
      }
    }
  }

  private damageSlime(
    slime: SlimeDummy,
    hitAngle: number,
    damage: number,
    isCrit: boolean,
  ): void {
    if (!slime.alive) return;

    slime.hp = Math.max(0, slime.hp - damage);
    const ratio = slime.hp / slime.maxHp;
    slime.hpFill.scaleX = ratio;
    slime.hpFill.setFillStyle(
      ratio > 0.5 ? 0x4ade80 : ratio > 0.25 ? 0xfacc15 : 0xef4444,
      1,
    );

    spawnDamageNumber(
      this,
      slime.container.x,
      slime.container.y - 28,
      isCrit ? `${damage}!` : `${damage}`,
      { style: isCrit ? 'crit' : 'normal' },
    );

    if (isCrit) {
      triggerMicroShake(this, 0.006, 95);
    }

    this.spawnBurst(
      slime.container.x,
      slime.container.y - 2,
      isCrit ? 0xfbbf24 : this.activeSoul.accentNum,
      isCrit ? 11 : 6,
      isCrit ? 128 : 95,
    );

    if (slime.hp <= 0) {
      this.defeatSlime(slime);
      return;
    }

    slime.flash.setAlpha(0.95);
    this.tweens.add({
      targets: slime.flash,
      alpha: 0,
      duration: 130,
      ease: 'Quad.Out',
    });

    slime.hitTween?.stop();
    const kbX = Math.cos(hitAngle) * 10;
    const kbY = Math.sin(hitAngle) * 8;
    slime.container.setPosition(
      Phaser.Math.Clamp(slime.container.x + kbX, BORDER_THICKNESS + 24, WORLD_WIDTH - BORDER_THICKNESS - 24),
      Phaser.Math.Clamp(slime.container.y + kbY, BORDER_THICKNESS + 24, WORLD_HEIGHT - BORDER_THICKNESS - 24),
    );
    slime.sprite.setScale(1.22, 0.78);

    slime.hitTween = this.tweens.add({
      targets: slime.sprite,
      scaleX: 1,
      scaleY: 1,
      duration: 160,
      ease: 'Back.Out',
    });
  }

  private damagePlayer(rawDamage: number): void {
    if (this.isInvulnerable || this.hitIframeMs > 0 || this.umbralStealthMs > 0) return;

    this.hitIframeMs = PLAYER_HIT_IFRAME_MS;
    const mitigated = mitigateIncomingDamage(rawDamage, this.activeSoul.stats.def);

    // Warden Passive: Taking damage builds Kinetic Charge (up to 50% of Max HP)
    if (this.activeSoul.id === 'warden') {
      const cap = getMaxKineticCharge(this.maxHp);
      this.kineticCharge = Math.min(cap, this.kineticCharge + Math.round(rawDamage));
    }

    let remaining = mitigated;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
      spawnDamageNumber(
        this,
        this.playerRoot.x,
        this.playerRoot.y - 34,
        `BLOCKED ${absorbed}`,
        { style: 'shield' },
      );
    }

    if (remaining > 0) {
      this.hp = Math.max(0, this.hp - remaining);
      spawnDamageNumber(
        this,
        this.playerRoot.x,
        this.playerRoot.y - 26,
        `-${remaining}`,
        { style: 'playerHit' },
      );
      triggerMicroShake(this, 0.007, 120);
      this.spawnBurst(this.playerRoot.x, this.playerRoot.y, 0xfb7185, 8, 95);
    }

    // Keep sandbox testing smooth: auto-revive on 0 HP
    if (this.hp <= 0) {
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      spawnDamageNumber(
        this,
        this.playerRoot.x,
        this.playerRoot.y - 46,
        'REVIVED!',
        { style: 'status', color: '#fde047', fontSize: 15 },
      );
    }

    this.emitPlayerState();
  }

  private defeatSlime(slime: SlimeDummy): void {
    slime.alive = false;
    slime.hitTween?.stop();
    slime.telegraphGfx.clear();

    const sx = slime.container.x;
    const sy = slime.container.y;

    this.spawnBurst(sx, sy, 0x4ade80, 16, 145);
    this.spawnBurst(sx, sy, 0xdcfce7, 8, 95);

    this.tweens.add({
      targets: slime.container,
      scaleX: 1.35,
      scaleY: 0.2,
      alpha: 0,
      duration: 180,
      ease: 'Quad.In',
      onComplete: () => {
        slime.container.setVisible(false);
      },
    });

    this.xp += SLIME_XP_REWARD;
    this.gold += SLIME_GOLD_REWARD;
    this.slimesDefeated = Math.min(this.questTarget, this.slimesDefeated + 1);

    spawnDamageNumber(this, sx - 12, sy - 20, `+${SLIME_XP_REWARD} XP`, { style: 'xp' });
    spawnDamageNumber(this, sx + 16, sy - 6, `+${SLIME_GOLD_REWARD}g`, { style: 'gold' });

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(this.xpToNext * 1.35);
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      this.playLevelUpFx();
    }

    if (this.slimesDefeated >= this.questTarget && !this.questCompleted) {
      this.questCompleted = true;
      spawnDamageNumber(
        this,
        this.playerRoot.x,
        this.playerRoot.y - 54,
        'QUEST COMPLETE!',
        { style: 'status', color: '#fde047', fontSize: 15 },
      );
    }

    this.emitPlayerState();
    this.emitQuestState();
  }

  private playLevelUpFx(): void {
    const ring = this.add
      .circle(this.playerRoot.x, this.playerRoot.y, 12, 0xfde047, 0.25)
      .setStrokeStyle(3, 0xfef08a, 1)
      .setDepth(this.playerRoot.depth + 5);

    this.tweens.add({
      targets: ring,
      scale: 4,
      alpha: 0,
      duration: 550,
      ease: 'Cubic.Out',
      onComplete: () => ring.destroy(),
    });

    this.spawnBurst(this.playerRoot.x, this.playerRoot.y, 0xfde047, 18, 160);
    spawnDamageNumber(
      this,
      this.playerRoot.x,
      this.playerRoot.y - 42,
      `LEVEL ${this.level}!`,
      { style: 'status', color: '#fef08a', fontSize: 16 },
    );
  }

  private getSlimeTarget(): { x: number; y: number } | null {
    // Prefer Phantom shadow decoy if one is active
    if (this.shadowDecoys.length > 0) {
      return { x: this.shadowDecoys[0].x, y: this.shadowDecoys[0].y };
    }
    if (this.umbralStealthMs > 0) return null;
    return { x: this.playerRoot.x, y: this.playerRoot.y };
  }

  private updateSlimes(dt: number, time: number): void {
    const target = this.getSlimeTarget();

    for (const slime of this.slimes) {
      if (!slime.alive) continue;

      // Update Arcane Primer visual mark
      if (slime.primedMs > 0) {
        slime.primedMs = Math.max(0, slime.primedMs - dt);
        slime.primeMark.setAlpha(0.92).setRotation(time * 0.005);
      } else {
        slime.primeMark.setAlpha(0);
      }

      const sx = slime.container.x;
      const sy = slime.container.y;
      slime.telegraphGfx.clear();

      if (slime.aiState === 'idle') {
        slime.sprite.clearTint();
        if (!slime.hitTween?.isPlaying()) {
          const breath = Math.sin(time * 0.004 + slime.breathPhase);
          slime.sprite.setScale(1 + breath * 0.04, 1 - breath * 0.05);
        }

        if (target) {
          const dist = Phaser.Math.Distance.Between(sx, sy, target.x, target.y);
          if (dist <= SLIME_AGGRO_RANGE) {
            slime.aiState = 'telegraph';
            slime.stateTimerMs = SLIME_TELEGRAPH_MS;
            const ang = Phaser.Math.Angle.Between(sx, sy, target.x, target.y);
            slime.lungeDirX = Math.cos(ang);
            slime.lungeDirY = Math.sin(ang);
            slime.lungeHasHitPlayer = false;
          }
        }
      } else if (slime.aiState === 'telegraph') {
        slime.stateTimerMs -= dt;
        const progress = 1 - Math.max(0, slime.stateTimerMs / SLIME_TELEGRAPH_MS);

        // Coiling squash animation + red warning tint
        slime.sprite.setTint(progress > 0.7 ? 0xfca5a5 : 0xef4444);
        slime.sprite.setScale(1 + progress * 0.24, 1 - progress * 0.26);

        // Crisp red ground telegraph indicator showing lunge path
        const lungeLength = 105;
        const angle = Math.atan2(slime.lungeDirY, slime.lungeDirX);
        const gfx = slime.telegraphGfx;
        gfx.fillStyle(0xef4444, 0.16 + progress * 0.22);
        gfx.fillCircle(sx, sy + 8, 28 + progress * 8);
        gfx.lineStyle(2, 0xf87171, 0.65 + progress * 0.3);
        gfx.strokeCircle(sx, sy + 8, 28 + progress * 8);

        const ex = sx + Math.cos(angle) * lungeLength;
        const ey = sy + 8 + Math.sin(angle) * lungeLength;
        const perpX = -Math.sin(angle) * 16;
        const perpY = Math.cos(angle) * 16;

        gfx.fillStyle(0xef4444, 0.22 + progress * 0.25);
        gfx.fillPoints(
          [
            { x: sx + perpX, y: sy + 8 + perpY },
            { x: ex + perpX * 0.65, y: ey + perpY * 0.65 },
            { x: ex + Math.cos(angle) * 16, y: ey + Math.sin(angle) * 16 },
            { x: ex - perpX * 0.65, y: ey - perpY * 0.65 },
            { x: sx - perpX, y: sy + 8 - perpY },
          ],
          true,
        );
        gfx.lineStyle(2, 0xfca5a5, 0.85);
        gfx.beginPath();
        gfx.moveTo(sx, sy + 8);
        gfx.lineTo(sx + Math.cos(angle) * lungeLength * progress, sy + 8 + Math.sin(angle) * lungeLength * progress);
        gfx.strokePath();

        if (slime.stateTimerMs <= 0) {
          slime.aiState = 'lunge';
          slime.stateTimerMs = SLIME_LUNGE_MS;
          slime.sprite.setScale(1.18, 0.84);
        }
      } else if (slime.aiState === 'lunge') {
        slime.stateTimerMs -= dt;
        const lungeSpeed = 430;
        slime.container.x = Phaser.Math.Clamp(
          slime.container.x + (slime.lungeDirX * lungeSpeed * dt) / 1000,
          BORDER_THICKNESS + 24,
          WORLD_WIDTH - BORDER_THICKNESS - 24,
        );
        slime.container.y = Phaser.Math.Clamp(
          slime.container.y + (slime.lungeDirY * lungeSpeed * dt) / 1000,
          BORDER_THICKNESS + 24,
          WORLD_HEIGHT - BORDER_THICKNESS - 24,
        );

        // Contact damage check against player
        if (!slime.lungeHasHitPlayer) {
          const distPlayer = Phaser.Math.Distance.Between(
            slime.container.x,
            slime.container.y,
            this.playerRoot.x,
            this.playerRoot.y,
          );
          if (distPlayer <= 38) {
            slime.lungeHasHitPlayer = true;
            this.damagePlayer(SLIME_CONTACT_DAMAGE);
          }
        }

        if (slime.stateTimerMs <= 0) {
          slime.aiState = 'recover';
          slime.stateTimerMs = SLIME_RECOVER_MS;
          slime.sprite.clearTint();
          slime.sprite.setScale(1, 1);
        }
      } else if (slime.aiState === 'recover') {
        slime.stateTimerMs -= dt;
        // Gently drift back toward home ring so arena stays well-spaced
        slime.container.x = Phaser.Math.Linear(slime.container.x, slime.homeX, 0.02);
        slime.container.y = Phaser.Math.Linear(slime.container.y, slime.homeY, 0.02);
        if (slime.stateTimerMs <= 0) {
          slime.aiState = 'idle';
        }
      }

      slime.container.setDepth(slime.container.y);
    }
  }

  private updateVisuals(time: number): void {
    const moving = this.playerPhysicsBody.velocity.lengthSq() > 25;
    const bob = moving && !this.isDashing ? Math.abs(Math.sin(this.walkAnimTime)) * -4 : 0;
    this.playerBody.y = -4 + bob;
    this.playerCore.y = -4 + bob;

    const facingLeft = Math.cos(this.aimAngle) < 0;
    this.playerBody.setFlipX(facingLeft);
    this.playerCore.setFlipX(facingLeft);

    if (this.umbralStealthMs > 0) {
      this.playerBody.setAlpha(0.38);
      this.playerCore.setAlpha(0.55);
      this.playerBlade.setAlpha(0.5);
    } else if (this.isInvulnerable) {
      const flicker = 0.45 + Math.abs(Math.sin(time * 0.04)) * 0.45;
      this.playerBody.setAlpha(flicker);
      this.playerCore.setAlpha(flicker + 0.1);
      this.playerBlade.setAlpha(0.75);
    } else {
      this.playerBody.setAlpha(1);
      this.playerCore.setAlpha(1);
      this.playerBlade.setAlpha(1);
    }

    // White shield bubble for Warden's Bastion Stance
    if (this.shield > 0) {
      this.shieldBubble.setVisible(true);
      this.shieldBubble.setScale(1 + Math.sin(time * 0.008) * 0.04);
    } else {
      this.shieldBubble.setVisible(false);
    }

    // Draw subtle soul passive indicators around hero
    this.passiveOrbGfx.clear();
    if (this.activeSoul.id === 'blademaster' && this.resonanceStacks > 0) {
      for (let i = 0; i < this.resonanceStacks; i++) {
        const a = time * 0.003 + (Math.PI * 2 * i) / this.resonanceStacks;
        const ox = Math.cos(a) * 28;
        const oy = Math.sin(a) * 16 + 10;
        this.passiveOrbGfx.fillStyle(this.resonanceStacks >= 5 ? 0xfde047 : 0xf87171, 0.95);
        this.passiveOrbGfx.fillCircle(ox, oy, 3.5);
      }
    } else if (this.activeSoul.id === 'phantom' && this.shadowCritTimerMs > 0) {
      this.passiveOrbGfx.lineStyle(2, 0xe9d5ff, 0.9);
      this.passiveOrbGfx.strokeCircle(0, 2, 26 + Math.sin(time * 0.015) * 3);
    } else if (this.activeSoul.id === 'warden' && this.kineticCharge > 0) {
      const pct = this.kineticCharge / getMaxKineticCharge(this.maxHp);
      this.passiveOrbGfx.lineStyle(3, 0xf59e0b, 0.85);
      this.passiveOrbGfx.beginPath();
      this.passiveOrbGfx.arc(0, 11, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      this.passiveOrbGfx.strokePath();
    } else if (this.activeSoul.id === 'arcanist' && this.inAetherZone) {
      this.passiveOrbGfx.lineStyle(2, 0x38bdf8, 0.95);
      this.passiveOrbGfx.strokeCircle(0, 11, 25 + Math.sin(time * 0.012) * 2);
    }

    const bladeOrbit = 19;
    this.playerBlade.setPosition(
      Math.cos(this.aimAngle) * bladeOrbit,
      Math.sin(this.aimAngle) * bladeOrbit + bob * 0.5,
    );
    this.playerBlade.setRotation(this.aimAngle + (this.slashSwingSide > 0 ? 0.35 : -0.35));

    const dotOrbit = 33;
    this.aimDot.setPosition(
      Math.cos(this.aimAngle) * dotOrbit,
      Math.sin(this.aimAngle) * dotOrbit,
    );

    const auraPulse = 1 + Math.sin(time * 0.005) * 0.06;
    this.playerAura.setScale(auraPulse);

    if (this.dashCooldownMs > 0) {
      const readyRatio = 1 - this.dashCooldownMs / DASH_COOLDOWN_MS;
      this.dashBarBg.setVisible(true);
      this.dashBarFill.setVisible(true);
      this.dashBarFill.scaleX = readyRatio;
    } else {
      this.dashBarBg.setVisible(false);
      this.dashBarFill.setVisible(false);
    }

    this.playerRoot.setDepth(this.playerRoot.y);
  }

  private spawnAfterimage(): void {
    const ghost = this.add
      .image(this.playerRoot.x, this.playerRoot.y - 4, TEXTURES.PLAYER_BODY)
      .setTint(this.activeSoul.colorNum)
      .setFlipX(this.playerBody.flipX)
      .setAlpha(0.55)
      .setDepth(this.playerRoot.depth - 1);

    this.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.85,
      duration: 210,
      ease: 'Quad.Out',
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    color: number,
    count: number,
    speed: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Phaser.Math.FloatBetween(-0.25, 0.25);
      const dist = Phaser.Math.FloatBetween(speed * 0.2, speed * 0.48);
      const spark = this.add
        .image(x, y, TEXTURES.SPARK)
        .setTint(color)
        .setScale(Phaser.Math.FloatBetween(0.55, 1.05))
        .setDepth(y + 40);

      this.tweens.add({
        targets: spark,
        x: x + Math.cos(a) * dist,
        y: y + Math.sin(a) * dist,
        alpha: 0,
        scale: 0.15,
        rotation: Phaser.Math.FloatBetween(-2, 2),
        duration: Phaser.Math.Between(220, 380),
        ease: 'Cubic.Out',
        onComplete: () => spark.destroy(),
      });
    }
  }

  private pointToSegmentDistance(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  private buildPassiveHudState(): SoulPassiveHudState {
    switch (this.activeSoul.id) {
      case 'blademaster':
        return {
          name: 'Sword Resonance',
          label: 'Resonance Stacks',
          valueText: `${this.resonanceStacks} / ${RESONANCE_MAX_STACKS}`,
          progress: this.resonanceStacks / RESONANCE_MAX_STACKS,
          active: this.resonanceStacks > 0,
          accent: this.resonanceStacks >= 5 ? '#fde047' : '#f87171',
          stacks: this.resonanceStacks,
          maxStacks: RESONANCE_MAX_STACKS,
        };
      case 'arcanist': {
        const primedCount = this.slimes.filter((s) => s.alive && s.primedMs > 0).length;
        return {
          name: 'Arcane Manipulation',
          label: this.inAetherZone ? '2× ASPD Zone Active' : 'Arcane Primer',
          valueText: primedCount > 0 ? `${primedCount} Primed` : 'No Primer',
          progress: this.inAetherZone ? 1 : Math.min(1, primedCount / 3),
          active: this.inAetherZone || primedCount > 0,
          accent: '#38bdf8',
        };
      }
      case 'phantom': {
        const ready = this.shadowCritTimerMs > 0;
        const stealthed = this.umbralStealthMs > 0;
        return {
          name: 'Shadow Shift',
          label: stealthed ? 'Umbral Veil' : 'Shadow Crit',
          valueText: stealthed
            ? `STEALTH ${(this.umbralStealthMs / 1000).toFixed(1)}s`
            : ready
              ? `CRIT READY ${(this.shadowCritTimerMs / 1000).toFixed(1)}s`
              : 'Dash near foe',
          progress: stealthed
            ? this.umbralStealthMs / UMBRAL_STEALTH_DURATION_MS
            : ready
              ? this.shadowCritTimerMs / SHADOW_CRIT_DURATION_MS
              : 0,
          active: ready || stealthed,
          accent: '#c084fc',
        };
      }
      case 'warden': {
        const maxCharge = getMaxKineticCharge(this.maxHp);
        return {
          name: 'Aegis Core',
          label: 'Kinetic Charge',
          valueText: `${this.kineticCharge} / ${maxCharge}`,
          progress: maxCharge > 0 ? this.kineticCharge / maxCharge : 0,
          active: this.kineticCharge > 0 || this.shield > 0,
          accent: '#fbbf24',
        };
      }
    }
  }

  private emitPlayerState(): void {
    const soulId = this.activeSoul.id;
    const state: PlayerHudState = {
      soulId,
      soulName: this.activeSoul.name,
      soulTitle: this.activeSoul.title,
      soulColor: this.activeSoul.colorHex,
      soulAccent: this.activeSoul.accentHex,
      basicName: this.activeSoul.basicName,
      level: this.level,
      hp: this.hp,
      maxHp: this.maxHp,
      shield: this.shield,
      mp: this.mp,
      maxMp: this.maxMp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      gold: this.gold,
      stats: { ...this.activeSoul.stats },
      dashCooldownRemaining: Math.ceil(this.dashCooldownMs) / 1000,
      dashCooldownTotal: DASH_COOLDOWN_MS / 1000,
      isDashing: this.isDashing,
      isStealthed: this.umbralStealthMs > 0,
      inAetherZone: this.inAetherZone,
      rSkillName: this.activeSoul.rSkill.name,
      rSkillMpCost: this.activeSoul.rSkill.mpCost,
      rSkillCooldownRemaining: Math.ceil(this.rCooldownMs[soulId]) / 1000,
      rSkillCooldownTotal: this.activeSoul.rSkill.cooldownSec,
      passive: this.buildPassiveHudState(),
    };
    EventBus.emit('player:state', state);
  }

  private emitQuestState(): void {
    const quest: QuestState = {
      id: 'first-steps-eldoria',
      title: 'First Steps in Eldoria',
      description: 'Test your Soul skills against the lunging slimes.',
      objectiveLabel: 'Defeat Forest Slimes',
      progress: this.slimesDefeated,
      target: this.questTarget,
      completed: this.questCompleted,
    };
    EventBus.emit('quest:update', quest);
  }
}
