import Phaser from 'phaser';
import { EventBus, type PlayerHudState, type QuestState } from '../core/EventBus';
import {
  DEFAULT_SOUL_ID,
  SOULS,
  getSoulDerivedStats,
  type SoulDefinition,
  type SoulId,
} from '../data/souls';
import { TEXTURES } from './BootScene';

const WORLD_WIDTH = 1280;
const WORLD_HEIGHT = 960;
const TILE_SIZE = 64;
const BORDER_THICKNESS = 64;
const CAMERA_ZOOM = 1.5;

const DASH_DURATION_MS = 180;
const DASH_INVULN_MS = 280;
const DASH_COOLDOWN_MS = 1200;
const SLASH_COOLDOWN_MS = 260;
const SLASH_REACH = 96;
const SLASH_HALF_ANGLE = Phaser.Math.DegToRad(68);

const SLIME_MAX_HP = 90;
const SLIME_XP_REWARD = 35;
const SLIME_GOLD_REWARD = 20;

interface SlimeDummy {
  id: number;
  homeX: number;
  homeY: number;
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Image;
  sprite: Phaser.GameObjects.Image;
  flash: Phaser.GameObjects.Image;
  hpBg: Phaser.GameObjects.Rectangle;
  hpFill: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  hp: number;
  maxHp: number;
  alive: boolean;
  hitTween?: Phaser.Tweens.Tween;
  breathPhase: number;
}

export class EldoriaTestScene extends Phaser.Scene {
  private playerBody!: Phaser.GameObjects.Image;
  private playerCore!: Phaser.GameObjects.Image;
  private playerBlade!: Phaser.GameObjects.Image;
  private playerShadow!: Phaser.GameObjects.Image;
  private playerAura!: Phaser.GameObjects.Arc;
  private invulnRing!: Phaser.GameObjects.Arc;
  private dashBarBg!: Phaser.GameObjects.Rectangle;
  private dashBarFill!: Phaser.GameObjects.Rectangle;
  private aimDot!: Phaser.GameObjects.Arc;
  private playerRoot!: Phaser.GameObjects.Container;
  private playerPhysicsBody!: Phaser.Physics.Arcade.Body;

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
  };

  private activeSoul: SoulDefinition = SOULS[DEFAULT_SOUL_ID];
  private level = 1;
  private hp = 0;
  private maxHp = 0;
  private mp = 0;
  private maxMp = 0;
  private xp = 0;
  private xpToNext = 100;
  private gold = 0;

  private slimes: SlimeDummy[] = [];
  private slimesDefeated = 0;
  private readonly questTarget = 3;
  private questCompleted = false;

  private aimAngle = 0;
  private lastMoveDir = new Phaser.Math.Vector2(1, 0);
  private dashDir = new Phaser.Math.Vector2(1, 0);
  private isDashing = false;
  private isInvulnerable = false;
  private dashTimerMs = 0;
  private invulnTimerMs = 0;
  private dashCooldownMs = 0;
  private dashGhostTimerMs = 0;
  private slashCooldownMs = 0;
  private slashSwingSide = 1;
  private walkAnimTime = 0;
  private hudEmitTimerMs = 0;
  private lastReportedDashRatio = -1;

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
    this.spawnSlimes();
    this.setupCamera();
    this.setupInput();
    this.bindEventBus();

    this.emitPlayerState();
    this.emitQuestState();
    EventBus.emit('scene:ready', { sceneKey: 'EldoriaTestScene' });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  public override update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50); // guard against tab-switch spikes

    this.updateAimAngle();
    this.updateTimers(dt);
    this.updateMovement(dt);
    this.updateVisuals(dt);
    this.updateSlimes(_time);

    // Push smooth dash cooldown updates to HUD only while cooling down
    if (this.dashCooldownMs > 0 || this.lastReportedDashRatio !== 0) {
      this.hudEmitTimerMs += dt;
      if (this.hudEmitTimerMs >= 50 || this.dashCooldownMs === 0) {
        this.hudEmitTimerMs = 0;
        this.lastReportedDashRatio = this.dashCooldownMs / DASH_COOLDOWN_MS;
        this.emitPlayerState();
      }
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

        // Central Eldoria stone plaza & cardinal walkways
        const onPlaza = dist <= 3.6;
        const onCrossPath =
          (Math.abs(dx) <= 1.1 && Math.abs(dy) <= 5.6) ||
          (Math.abs(dy) <= 1.1 && Math.abs(dx) <= 6.6);

        if (onPlaza || onCrossPath) {
          const stoneKey =
            (r + c) % 2 === 0 ? TEXTURES.STONE_0 : TEXTURES.STONE_1;
          this.add.image(x, y, stoneKey).setDepth(0);
        } else {
          // Deterministic pseudo-random grass mix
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

    // Crisp central geometric rift circle emblem on courtyard floor
    const centerX = WORLD_WIDTH / 2;
    const centerY = WORLD_HEIGHT / 2;
    const emblem = this.add.graphics().setDepth(1);
    emblem.lineStyle(2, 0x38bdf8, 0.25);
    emblem.strokeCircle(centerX, centerY, 118);
    emblem.lineStyle(1.5, 0x7dd3fc, 0.2);
    emblem.strokeCircle(centerX, centerY, 92);

    // Subtle 8-point compass rune ticks
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      emblem.beginPath();
      emblem.moveTo(
        centerX + Math.cos(a) * 92,
        centerY + Math.sin(a) * 92,
      );
      emblem.lineTo(
        centerX + Math.cos(a) * 118,
        centerY + Math.sin(a) * 118,
      );
      emblem.strokePath();
    }

    // Inner diamond star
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

    // Decorative ancient rune pillars framing the central sanctuary corners
    const pillarPositions = [
      [centerX - 240, centerY - 190],
      [centerX + 240, centerY - 190],
      [centerX - 240, centerY + 190],
      [centerX + 240, centerY + 190],
    ];
    for (const [px, py] of pillarPositions) {
      this.add.image(px, py, TEXTURES.RUNE_PILLAR).setDepth(py);
    }

    // Stylized geometric forest canopies along outer corners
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

    // Ground aura ring tinted by Soul
    this.playerAura = this.add
      .circle(0, 11, 20, this.activeSoul.colorNum, 0.16)
      .setStrokeStyle(2, this.activeSoul.colorNum, 0.55);

    // Invulnerability ring shown during dodge dash
    this.invulnRing = this.add
      .circle(0, 2, 26, 0xffffff, 0)
      .setStrokeStyle(2.5, 0xf8fafc, 0.95)
      .setVisible(false);

    this.playerShadow = this.add.image(0, 16, TEXTURES.SHADOW).setScale(0.9);
    this.playerBody = this.add
      .image(0, -4, TEXTURES.PLAYER_BODY)
      .setTint(this.activeSoul.colorNum);
    this.playerCore = this.add.image(0, -4, TEXTURES.PLAYER_CORE);
    this.playerBlade = this.add
      .image(20, 2, TEXTURES.PLAYER_BLADE)
      .setOrigin(0.15, 0.5)
      .setTint(this.activeSoul.accentNum);

    // Tiny subtle world-space dash cooldown bar below player feet
    this.dashBarBg = this.add
      .rectangle(0, 28, 34, 4, 0x0f172a, 0.85)
      .setVisible(false);
    this.dashBarFill = this.add
      .rectangle(-17, 28, 34, 4, this.activeSoul.colorNum, 1)
      .setOrigin(0, 0.5)
      .setVisible(false);

    // Faint directional aim pip orbiting hero
    this.aimDot = this.add
      .circle(32, 0, 3, this.activeSoul.accentNum, 0.85)
      .setStrokeStyle(1, 0x0f172a, 0.7);

    this.playerRoot = this.add.container(startX, startY, [
      this.playerShadow,
      this.playerAura,
      this.invulnRing,
      this.playerBody,
      this.playerCore,
      this.playerBlade,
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

  private spawnSlimes(): void {
    // Clean up any existing slimes before spawning
    for (const s of this.slimes) {
      s.hitTween?.stop();
      s.container.destroy();
    }
    this.slimes = [];

    const positions: Array<[number, number]> = [
      [WORLD_WIDTH / 2 - 125, WORLD_HEIGHT / 2 - 36],
      [WORLD_WIDTH / 2, WORLD_HEIGHT / 2 - 80],
      [WORLD_WIDTH / 2 + 125, WORLD_HEIGHT / 2 - 36],
    ];

    positions.forEach(([sx, sy], idx) => {
      const shadow = this.add.image(0, 18, TEXTURES.SHADOW).setScale(0.95);
      const sprite = this.add.image(0, 0, TEXTURES.SLIME_DUMMY);
      const flash = this.add
        .image(0, 0, TEXTURES.SLIME_FLASH)
        .setAlpha(0);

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
        hpBg,
        hpFill,
        label,
      ]);
      container.setDepth(sy);

      this.slimes.push({
        id: idx,
        homeX: sx,
        homeY: sy,
        container,
        shadow,
        sprite,
        flash,
        hpBg,
        hpFill,
        label,
        hp: SLIME_MAX_HP,
        maxHp: SLIME_MAX_HP,
        alive: true,
        breathPhase: idx * 1.4,
      });
    });

    this.slimesDefeated = 0;
    this.questCompleted = false;
    this.emitQuestState();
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
    };

    // Prevent browser scrolling when pressing Space or Arrows
    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
    ]);

    this.keys.SPACE.on('down', this.handleDashInput, this);
    this.keys.R.on('down', this.handleRespawnSlimes, this);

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
      this.keys.R.off('down', this.handleRespawnSlimes, this);
    }
    this.input.off('pointerdown', this.handlePointerDown, this);
  }

  private handleRespawnSlimes(): void {
    this.spawnSlimes();
    this.spawnFloatingText(
      WORLD_WIDTH / 2,
      WORLD_HEIGHT / 2 - 155,
      'Dummies Reset',
      '#a7f3d0',
      13,
    );
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) return;
    // Ignore clicks on React overlay buttons
    const target = pointer.event?.target;
    if (target && target !== this.game.canvas) return;

    this.updateAimAngle();
    this.performMeleeSlash();
  }

  private handleDashInput(): void {
    if (this.isDashing || this.dashCooldownMs > 0) return;

    const inputVec = this.getMoveInputVector();
    if (inputVec.lengthSq() > 0) {
      this.dashDir.copy(inputVec).normalize();
    } else {
      this.dashDir.set(Math.cos(this.aimAngle), Math.sin(this.aimAngle));
    }

    this.isDashing = true;
    this.isInvulnerable = true;
    this.dashTimerMs = DASH_DURATION_MS;
    this.invulnTimerMs = DASH_INVULN_MS;
    this.dashCooldownMs = DASH_COOLDOWN_MS;
    this.dashGhostTimerMs = 0;

    // Visual feedback for dodge dash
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

  private applySoul(soulId: SoulId): void {
    const nextSoul = SOULS[soulId];
    if (!nextSoul || nextSoul.id === this.activeSoul.id) return;

    this.activeSoul = nextSoul;
    this.initStats(false);

    // Live-swap hero tints and aura colors
    this.playerBody.setTint(nextSoul.colorNum);
    this.playerBlade.setTint(nextSoul.accentNum);
    this.playerAura.setFillStyle(nextSoul.colorNum, 0.18);
    this.playerAura.setStrokeStyle(2, nextSoul.colorNum, 0.65);
    this.aimDot.setFillStyle(nextSoul.accentNum, 0.9);
    this.dashBarFill.setFillStyle(nextSoul.colorNum, 1);

    // Crisp soul-swap expanding ring
    const ring = this.add
      .circle(
        this.playerRoot.x,
        this.playerRoot.y,
        14,
        nextSoul.colorNum,
        0.22,
      )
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

    this.spawnBurst(
      this.playerRoot.x,
      this.playerRoot.y,
      nextSoul.colorNum,
      12,
      115,
    );
    this.spawnFloatingText(
      this.playerRoot.x,
      this.playerRoot.y - 36,
      nextSoul.name.toUpperCase(),
      nextSoul.accentHex,
      13,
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
    if (this.slashCooldownMs > 0) {
      this.slashCooldownMs = Math.max(0, this.slashCooldownMs - dt);
    }

    if (this.dashCooldownMs > 0) {
      this.dashCooldownMs = Math.max(0, this.dashCooldownMs - dt);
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
    const moveSpeed = 148 + agi * 6.5;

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
      this.lastMoveDir.copy(input);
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

  private updateVisuals(_dt: number): void {
    const moving = this.playerPhysicsBody.velocity.lengthSq() > 25;

    // Grounded subtle anime walk bob & facing flip
    const bob = moving && !this.isDashing ? Math.abs(Math.sin(this.walkAnimTime)) * -4 : 0;
    this.playerBody.y = -4 + bob;
    this.playerCore.y = -4 + bob;

    const facingLeft = Math.cos(this.aimAngle) < 0;
    this.playerBody.setFlipX(facingLeft);
    this.playerCore.setFlipX(facingLeft);

    // Invulnerability translucent shimmer
    if (this.isInvulnerable) {
      const flicker = 0.45 + Math.abs(Math.sin(this.time.now * 0.04)) * 0.45;
      this.playerBody.setAlpha(flicker);
      this.playerCore.setAlpha(flicker + 0.1);
      this.playerBlade.setAlpha(0.75);
    } else {
      this.playerBody.setAlpha(1);
      this.playerCore.setAlpha(1);
      this.playerBlade.setAlpha(1);
    }

    // Orbit weapon & aim indicator toward mouse cursor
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

    // Pulse aura softly
    const auraPulse = 1 + Math.sin(this.time.now * 0.005) * 0.06;
    this.playerAura.setScale(auraPulse);

    // World-space dash cooldown bar under hero feet
    if (this.dashCooldownMs > 0) {
      const readyRatio = 1 - this.dashCooldownMs / DASH_COOLDOWN_MS;
      this.dashBarBg.setVisible(true);
      this.dashBarFill.setVisible(true);
      this.dashBarFill.scaleX = readyRatio;
    } else {
      this.dashBarBg.setVisible(false);
      this.dashBarFill.setVisible(false);
    }

    // Keep player depth sorted cleanly against pillars & slimes
    this.playerRoot.setDepth(this.playerRoot.y);
  }

  private performMeleeSlash(): void {
    if (this.slashCooldownMs > 0) return;

    this.slashCooldownMs = SLASH_COOLDOWN_MS;
    this.slashSwingSide *= -1;

    const px = this.playerRoot.x;
    const py = this.playerRoot.y;

    // Slight forward nudge for snappy impact
    if (!this.isDashing) {
      this.playerRoot.x += Math.cos(this.aimAngle) * 4;
      this.playerRoot.y += Math.sin(this.aimAngle) * 4;
    }

    // Crisp sweeping slash arc sprite tinted with Soul color
    const slash = this.add
      .image(px, py, TEXTURES.SLASH_ARC)
      .setOrigin(24 / 128, 0.5)
      .setRotation(this.aimAngle)
      .setScale(0.95, this.slashSwingSide * 0.95)
      .setTint(this.activeSoul.colorNum)
      .setDepth(py + 30);

    // Bright additive inner crescent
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

    // Subtle blade swing tween
    this.tweens.add({
      targets: this.playerBlade,
      scaleX: 1.25,
      scaleY: 1.25,
      duration: 80,
      yoyo: true,
      ease: 'Quad.Out',
    });

    // Hit detection against stationary Forest Slime dummies inside arc cone
    let hitAny = false;
    for (const slime of this.slimes) {
      if (!slime.alive) continue;

      const dist = Phaser.Math.Distance.Between(
        px,
        py,
        slime.container.x,
        slime.container.y,
      );
      if (dist > SLASH_REACH + 22) continue;

      const angleToSlime = Phaser.Math.Angle.Between(
        px,
        py,
        slime.container.x,
        slime.container.y,
      );
      const angleDiff = Math.abs(
        Phaser.Math.Angle.Wrap(angleToSlime - this.aimAngle),
      );
      if (angleDiff <= SLASH_HALF_ANGLE) {
        this.damageSlime(slime, angleToSlime);
        hitAny = true;
      }
    }

    if (hitAny) {
      this.cameras.main.shake(90, 0.004);
    }
  }

  private damageSlime(slime: SlimeDummy, hitAngle: number): void {
    const { str, int, luck } = this.activeSoul.stats;
    // Scale melee damage cleanly with STR (plus small INT resonance so Arcanist feels good too)
    const baseDamage = 14 + str * 1.65 + int * 0.4;
    const critChance = 0.06 + luck * 0.018;
    const isCrit = Math.random() < critChance;
    const variance = 0.92 + Math.random() * 0.16;
    const damage = Math.round(baseDamage * variance * (isCrit ? 1.55 : 1));

    slime.hp = Math.max(0, slime.hp - damage);
    const ratio = slime.hp / slime.maxHp;
    slime.hpFill.scaleX = ratio;
    slime.hpFill.setFillStyle(
      ratio > 0.5 ? 0x4ade80 : ratio > 0.25 ? 0xfacc15 : 0xef4444,
      1,
    );

    // Floating damage number
    this.spawnFloatingText(
      slime.container.x + Phaser.Math.Between(-10, 10),
      slime.container.y - 26,
      isCrit ? `${damage}!` : `${damage}`,
      isCrit ? '#fde047' : '#ffffff',
      isCrit ? 17 : 14,
    );

    // Sparks along hit direction
    this.spawnBurst(
      slime.container.x,
      slime.container.y - 2,
      isCrit ? 0xfde047 : this.activeSoul.accentNum,
      isCrit ? 10 : 6,
      110,
    );

    if (slime.hp <= 0) {
      this.defeatSlime(slime);
      return;
    }

    // Hit flash + squash & spring-back wobble (keeps dummy stationary at home)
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
    slime.container.setPosition(slime.homeX + kbX, slime.homeY + kbY);
    slime.sprite.setScale(1.22, 0.78);

    slime.hitTween = this.tweens.add({
      targets: slime.container,
      x: slime.homeX,
      y: slime.homeY,
      duration: 180,
      ease: 'Back.Out',
    });
    this.tweens.add({
      targets: slime.sprite,
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: 'Back.Out',
    });
  }

  private defeatSlime(slime: SlimeDummy): void {
    slime.alive = false;
    slime.hitTween?.stop();

    const sx = slime.container.x;
    const sy = slime.container.y;

    // Pop burst particles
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

    // Award XP & Gold
    this.xp += SLIME_XP_REWARD;
    this.gold += SLIME_GOLD_REWARD;
    this.slimesDefeated = Math.min(this.questTarget, this.slimesDefeated + 1);

    this.spawnFloatingText(sx - 12, sy - 20, `+${SLIME_XP_REWARD} XP`, '#7dd3fc', 12);
    this.spawnFloatingText(sx + 16, sy - 6, `+${SLIME_GOLD_REWARD}g`, '#fbbf24', 12);

    // Check level up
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
      this.spawnFloatingText(
        this.playerRoot.x,
        this.playerRoot.y - 52,
        'QUEST COMPLETE!',
        '#fde047',
        15,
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
    this.spawnFloatingText(
      this.playerRoot.x,
      this.playerRoot.y - 40,
      `LEVEL ${this.level}!`,
      '#fef08a',
      16,
    );
  }

  private updateSlimes(time: number): void {
    for (const slime of this.slimes) {
      if (!slime.alive) continue;
      if (slime.hitTween?.isPlaying()) continue;
      const breath = Math.sin(time * 0.004 + slime.breathPhase);
      slime.sprite.setScale(1 + breath * 0.04, 1 - breath * 0.05);
    }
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

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    fontSize: number,
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: `${fontSize}px`,
        fontStyle: '800',
        color,
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(2000);

    this.tweens.add({
      targets: label,
      y: y - 34,
      alpha: 0,
      scale: 1.08,
      duration: 680,
      ease: 'Cubic.Out',
      onComplete: () => label.destroy(),
    });
  }

  private emitPlayerState(): void {
    const state: PlayerHudState = {
      soulId: this.activeSoul.id,
      soulName: this.activeSoul.name,
      soulTitle: this.activeSoul.title,
      soulColor: this.activeSoul.colorHex,
      soulAccent: this.activeSoul.accentHex,
      level: this.level,
      hp: this.hp,
      maxHp: this.maxHp,
      mp: this.mp,
      maxMp: this.maxMp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      gold: this.gold,
      stats: { ...this.activeSoul.stats },
      dashCooldownRemaining: Math.ceil(this.dashCooldownMs) / 1000,
      dashCooldownTotal: DASH_COOLDOWN_MS / 1000,
      isDashing: this.isDashing,
    };
    EventBus.emit('player:state', state);
  }

  private emitQuestState(): void {
    const quest: QuestState = {
      id: 'first-steps-eldoria',
      title: 'First Steps in Eldoria',
      description: 'Test your Soul resonance against the courtyard slimes.',
      objectiveLabel: 'Defeat Forest Slime dummies',
      progress: this.slimesDefeated,
      target: this.questTarget,
      completed: this.questCompleted,
    };
    EventBus.emit('quest:update', quest);
  }
}
