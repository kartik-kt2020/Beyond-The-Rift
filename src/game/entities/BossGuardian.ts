import Phaser from 'phaser';
import { TEXTURES } from '../scenes/BootScene';
import { spawnDamageNumber, triggerMicroShake } from '../systems/CombatSystem';

export type BossPhase = 1 | 2;
export type BossAttackState =
  | 'idle'
  | 'chase'
  | 'slam_telegraph'
  | 'laser_telegraph'
  | 'laser_sweep'
  | 'ring_expand'
  | 'recover';

export interface BossHudState {
  active: boolean;
  alive: boolean;
  name: string;
  phase: BossPhase;
  phaseLabel: string;
  hp: number;
  maxHp: number;
  barrierActive: boolean;
  barrierRemainingSec: number;
}

export interface BossCallbacks {
  getPlayerPos: () => { x: number; y: number };
  damagePlayer: (rawDamage: number) => void;
  summonSlimes: (cx: number, cy: number) => void;
  onDefeated: (x: number, y: number) => void;
}

const BOSS_MAX_HP = 650;
const ARENA_ENGAGE_RADIUS = 300;
const SLAM_RADIUS = 110;
const SLAM_TELEGRAPH_MS = 1100;
const LASER_LENGTH = 290;
const LASER_HALF_WIDTH = 17;
const LASER_TELEGRAPH_MS = 1000;
const LASER_SWEEP_MS = 1150;
const LASER_SWEEP_ARC = Phaser.Math.DegToRad(75);
const SHOCKWAVE_MAX_RADIUS = 235;
const SHOCKWAVE_BAND_HALF = 24;
const BARRIER_DURATION_MS = 5000;
const BARRIER_COOLDOWN_MS = 11000;

export class BossGuardian {
  private scene: Phaser.Scene;
  private cb: BossCallbacks;

  public readonly arenaCenterX: number;
  public readonly arenaCenterY: number;

  public container: Phaser.GameObjects.Container;
  public sprite: Phaser.GameObjects.Image;
  private flash: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  private barrierRing: Phaser.GameObjects.Arc;
  private phaseAura: Phaser.GameObjects.Arc;
  private gfx: Phaser.GameObjects.Graphics;
  private primeMark: Phaser.GameObjects.Image;

  public hp = BOSS_MAX_HP;
  public readonly maxHp = BOSS_MAX_HP;
  public alive = true;
  public engaged = false;
  public phase: BossPhase = 1;
  public barrierActive = false;
  public primedMs = 0;

  private aiState: BossAttackState = 'idle';
  private stateTimerMs = 0;
  private attackCounter = 0;
  private summonedSlimes = false;
  private transitionedPhase2 = false;
  private phaseFlashTimerMs = 0;

  // Telegraph & attack tracking
  private slamX = 0;
  private slamY = 0;
  private laserStartAngle = 0;
  private laserCurrentAngle = 0;
  private laserSweepDir = 1;
  private laserHitCooldownMs = 0;
  private ringRadius = 0;
  private ringHitPlayer = false;
  private barrierTimerMs = 0;
  private barrierCooldownMs = 3500;
  private hitTween?: Phaser.Tweens.Tween;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    callbacks: BossCallbacks,
  ) {
    this.scene = scene;
    this.cb = callbacks;
    this.arenaCenterX = x;
    this.arenaCenterY = y;

    this.gfx = scene.add.graphics().setDepth(3);
    this.shadow = scene.add.image(0, 38, TEXTURES.SHADOW).setScale(2.1, 1.8);
    this.phaseAura = scene.add
      .circle(0, 26, 48, 0xf59e0b, 0.16)
      .setStrokeStyle(3, 0xf59e0b, 0.6);
    this.sprite = scene.add.image(0, -10, TEXTURES.BOSS_GUARDIAN);
    this.flash = scene.add.image(0, -10, TEXTURES.BOSS_GUARDIAN_FLASH).setAlpha(0);
    this.primeMark = scene.add
      .image(0, -26, TEXTURES.PRIME_MARK)
      .setScale(1.15)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.barrierRing = scene.add
      .circle(0, 0, 58, 0xa855f7, 0.16)
      .setStrokeStyle(4, 0xe879f9, 0.95)
      .setVisible(false);

    this.container = scene.add
      .container(x, y, [
        this.shadow,
        this.phaseAura,
        this.sprite,
        this.flash,
        this.primeMark,
        this.barrierRing,
      ])
      .setDepth(y);
  }

  public get x(): number {
    return this.container.x;
  }

  public get y(): number {
    return this.container.y;
  }

  public destroy(): void {
    this.hitTween?.stop();
    this.gfx.destroy();
    this.container.destroy();
  }

  public getHudState(): BossHudState {
    return {
      active: this.alive && this.engaged,
      alive: this.alive,
      name: 'Ancient Guardian',
      phase: this.phase,
      phaseLabel:
        this.phase === 1
          ? 'Phase I: Sentinel Protocol'
          : 'Phase II: Rift Overdrive',
      hp: Math.max(0, this.hp),
      maxHp: this.maxHp,
      barrierActive: this.barrierActive,
      barrierRemainingSec: Math.ceil(this.barrierTimerMs) / 1000,
    };
  }

  public takeDamage(
    rawDamage: number,
    isCrit: boolean,
    isSkillOrEcho: boolean,
  ): void {
    if (!this.alive) return;
    this.engaged = true;

    // During Phase 2 Rift Barrier, Q/E/X Echo & R Signature skills deal 3x damage!
    let finalDamage = rawDamage;
    if (this.barrierActive) {
      if (isSkillOrEcho) {
        finalDamage = Math.round(rawDamage * 3);
        spawnDamageNumber(
          this.scene,
          this.x,
          this.y - 68,
          'BARRIER SHATTER x3!',
          { style: 'status', color: '#f0abfc', fontSize: 12 },
        );
      } else {
        finalDamage = Math.max(1, Math.round(rawDamage * 0.45));
      }
    }

    this.hp = Math.max(0, this.hp - finalDamage);

    spawnDamageNumber(
      this.scene,
      this.x,
      this.y - 46,
      isCrit ? `${finalDamage}!` : `${finalDamage}`,
      {
        style: isCrit ? 'crit' : isSkillOrEcho && this.barrierActive ? 'crit' : 'normal',
        fontSize: isSkillOrEcho && this.barrierActive ? 24 : undefined,
      },
    );

    if (isCrit || (this.barrierActive && isSkillOrEcho)) {
      triggerMicroShake(this.scene, 0.007, 110);
    }

    this.flash.setAlpha(0.92);
    this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 120 });

    this.hitTween?.stop();
    this.sprite.setScale(1.08, 0.92);
    this.hitTween = this.scene.tweens.add({
      targets: this.sprite,
      scaleX: 1,
      scaleY: 1,
      duration: 140,
      ease: 'Back.Out',
    });

    // 70% HP summon trigger in Phase 1
    if (!this.summonedSlimes && this.hp > 0 && this.hp <= this.maxHp * 0.7) {
      this.summonedSlimes = true;
      spawnDamageNumber(this.scene, this.x, this.y - 78, 'SENTINELS SUMMONED!', {
        style: 'status',
        color: '#86efac',
        fontSize: 13,
      });
      this.cb.summonSlimes(this.x, this.y);
    }

    // 50% HP Phase 2 transition: "Rift Overdrive"
    if (!this.transitionedPhase2 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.transitionedPhase2 = true;
      this.phase = 2;
      this.phaseFlashTimerMs = 1400;
      this.barrierActive = true;
      this.barrierTimerMs = BARRIER_DURATION_MS;
      this.barrierCooldownMs = BARRIER_COOLDOWN_MS;
      this.phaseAura.setFillStyle(0xa855f7, 0.24).setStrokeStyle(3, 0xfde047, 0.95);
      triggerMicroShake(this.scene, 0.011, 240);
      spawnDamageNumber(this.scene, this.x, this.y - 84, 'PHASE II: RIFT OVERDRIVE!', {
        style: 'status',
        color: '#fde047',
        fontSize: 15,
      });
    }

    if (this.hp <= 0) {
      this.die();
    }
  }

  private die(): void {
    this.alive = false;
    this.engaged = false;
    this.barrierActive = false;
    this.gfx.clear();
    this.barrierRing.setVisible(false);
    triggerMicroShake(this.scene, 0.014, 320);

    const ring = this.scene.add
      .circle(this.x, this.y, 26, 0xfde047, 0.38)
      .setStrokeStyle(5, 0xc084fc, 1)
      .setDepth(this.y + 40);
    this.scene.tweens.add({
      targets: ring,
      radius: 190,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.Out',
      onComplete: () => ring.destroy(),
    });

    this.scene.tweens.add({
      targets: this.container,
      scaleX: 1.25,
      scaleY: 0.2,
      alpha: 0,
      duration: 420,
      ease: 'Quad.In',
      onComplete: () => {
        this.container.setVisible(false);
      },
    });

    this.cb.onDefeated(this.x, this.y);
  }

  public update(dt: number, time: number): void {
    if (!this.alive) return;

    this.gfx.clear();

    if (this.primedMs > 0) {
      this.primedMs = Math.max(0, this.primedMs - dt);
      this.primeMark.setAlpha(0.92).setRotation(time * 0.005);
    } else {
      this.primeMark.setAlpha(0);
    }

    const player = this.cb.getPlayerPos();
    const distToArena = Phaser.Math.Distance.Between(
      player.x,
      player.y,
      this.arenaCenterX,
      this.arenaCenterY,
    );

    if (!this.engaged) {
      if (distToArena <= ARENA_ENGAGE_RADIUS) {
        this.engaged = true;
        this.aiState = 'chase';
        this.stateTimerMs = 950;
        spawnDamageNumber(this.scene, this.x, this.y - 74, 'SENTINEL PROTOCOL', {
          style: 'status',
          color: '#fde68a',
          fontSize: 13,
        });
      } else {
        this.sprite.y = -10 + Math.sin(time * 0.003) * 3;
        return;
      }
    } else if (distToArena > ARENA_ENGAGE_RADIUS + 185) {
      // Player left arena — calmly pause & disengage bar
      this.engaged = false;
      this.aiState = 'idle';
      this.barrierRing.setVisible(false);
      return;
    }

    // Phase 2 visual flash purple/gold + periodic Rift Barrier
    if (this.phase === 2) {
      if (this.phaseFlashTimerMs > 0) {
        this.phaseFlashTimerMs -= dt;
        const toggle = Math.floor(time / 90) % 2 === 0;
        this.sprite.setTint(toggle ? 0xc084fc : 0xfde047);
      } else {
        this.sprite.setTint(0xd8b4fe);
      }

      if (this.barrierActive) {
        this.barrierTimerMs -= dt;
        this.barrierRing.setVisible(true);
        this.barrierRing.setScale(1 + Math.sin(time * 0.012) * 0.06);
        if (this.barrierTimerMs <= 0) {
          this.barrierActive = false;
          this.barrierRing.setVisible(false);
        }
      } else {
        this.barrierRing.setVisible(false);
        this.barrierCooldownMs -= dt;
        if (this.barrierCooldownMs <= 0) {
          this.barrierActive = true;
          this.barrierTimerMs = BARRIER_DURATION_MS;
          this.barrierCooldownMs = BARRIER_COOLDOWN_MS;
          spawnDamageNumber(this.scene, this.x, this.y - 72, 'RIFT BARRIER! (3× Skill DMG)', {
            style: 'status',
            color: '#e879f9',
            fontSize: 12,
          });
        }
      }
    } else {
      this.barrierRing.setVisible(false);
      this.sprite.clearTint();
    }

    if (this.laserHitCooldownMs > 0) {
      this.laserHitCooldownMs = Math.max(0, this.laserHitCooldownMs - dt);
    }

    this.phaseAura.setScale(1 + Math.sin(time * 0.005) * 0.07);
    this.sprite.y = -10 + Math.sin(time * 0.004) * 3;

    const moveSpeed = this.phase === 2 ? 105 : 84; // +25% speed in Phase 2!

    if (this.aiState === 'chase') {
      this.stateTimerMs -= dt;
      const ang = Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y);
      const dist = Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y);
      if (dist > 78) {
        const nx = this.x + (Math.cos(ang) * moveSpeed * dt) / 1000;
        const ny = this.y + (Math.sin(ang) * moveSpeed * dt) / 1000;
        this.container.setPosition(
          Phaser.Math.Clamp(nx, this.arenaCenterX - 180, this.arenaCenterX + 180),
          Phaser.Math.Clamp(ny, this.arenaCenterY - 140, this.arenaCenterY + 140),
        );
      }

      if (this.stateTimerMs <= 0) {
        this.attackCounter += 1;
        if (this.attackCounter % 2 === 1) {
          this.aiState = 'slam_telegraph';
          this.stateTimerMs = SLAM_TELEGRAPH_MS;
          this.slamX = player.x;
          this.slamY = player.y;
        } else {
          this.aiState = 'laser_telegraph';
          this.stateTimerMs = LASER_TELEGRAPH_MS;
          this.laserSweepDir = this.attackCounter % 4 === 0 ? -1 : 1;
          this.laserStartAngle =
            Phaser.Math.Angle.Between(this.x, this.y, player.x, player.y) -
            (LASER_SWEEP_ARC / 2) * this.laserSweepDir;
          this.laserCurrentAngle = this.laserStartAngle;
        }
      }
    } else if (this.aiState === 'slam_telegraph') {
      this.stateTimerMs -= dt;
      const progress = 1 - Math.max(0, this.stateTimerMs / SLAM_TELEGRAPH_MS);
      this.gfx.fillStyle(0xef4444, 0.14 + progress * 0.24);
      this.gfx.fillCircle(this.slamX, this.slamY, SLAM_RADIUS);
      this.gfx.lineStyle(3, 0xf87171, 0.85);
      this.gfx.strokeCircle(this.slamX, this.slamY, SLAM_RADIUS);
      this.gfx.lineStyle(2, 0xfca5a5, 0.9);
      this.gfx.strokeCircle(this.slamX, this.slamY, SLAM_RADIUS * progress);

      if (this.stateTimerMs <= 0) {
        // Execute Ground Slam!
        const burst = this.scene.add
          .circle(this.slamX, this.slamY, 18, 0xef4444, 0.4)
          .setStrokeStyle(4, 0xfde047, 1)
          .setDepth(this.slamY + 25);
        this.scene.tweens.add({
          targets: burst,
          radius: SLAM_RADIUS,
          alpha: 0,
          duration: 280,
          onComplete: () => burst.destroy(),
        });
        triggerMicroShake(this.scene, 0.01, 180);

        if (Phaser.Math.Distance.Between(player.x, player.y, this.slamX, this.slamY) <= SLAM_RADIUS) {
          this.cb.damagePlayer(this.phase === 2 ? 36 : 30);
        }

        if (this.phase === 2) {
          // Chain directly into expanding hollow shockwave ring!
          this.aiState = 'ring_expand';
          this.ringRadius = 48;
          this.ringHitPlayer = false;
        } else {
          this.aiState = 'recover';
          this.stateTimerMs = 900;
        }
      }
    } else if (this.aiState === 'ring_expand') {
      this.ringRadius += (210 * dt) / 1000;
      const gfx = this.gfx;
      gfx.lineStyle(SHOCKWAVE_BAND_HALF * 1.4, 0xc084fc, 0.55);
      gfx.strokeCircle(this.x, this.y, this.ringRadius);
      gfx.lineStyle(3, 0xfde047, 0.95);
      gfx.strokeCircle(this.x, this.y, this.ringRadius);

      // Player must dodge INWARD toward boss to avoid the outer ring!
      if (!this.ringHitPlayer) {
        const dist = Phaser.Math.Distance.Between(player.x, player.y, this.x, this.y);
        if (Math.abs(dist - this.ringRadius) <= SHOCKWAVE_BAND_HALF) {
          this.ringHitPlayer = true;
          this.cb.damagePlayer(32);
        }
      }

      if (this.ringRadius >= SHOCKWAVE_MAX_RADIUS) {
        this.aiState = 'recover';
        this.stateTimerMs = 820;
      }
    } else if (this.aiState === 'laser_telegraph') {
      this.stateTimerMs -= dt;
      const progress = 1 - Math.max(0, this.stateTimerMs / LASER_TELEGRAPH_MS);
      const a = this.laserStartAngle;
      const ex = this.x + Math.cos(a) * LASER_LENGTH;
      const ey = this.y + Math.sin(a) * LASER_LENGTH;
      this.gfx.lineStyle(8 + progress * 10, 0xf43f5e, 0.25 + progress * 0.25);
      this.gfx.beginPath();
      this.gfx.moveTo(this.x, this.y);
      this.gfx.lineTo(ex, ey);
      this.gfx.strokePath();
      this.gfx.lineStyle(2, 0xfecdd3, 0.9);
      this.gfx.beginPath();
      this.gfx.moveTo(this.x, this.y);
      this.gfx.lineTo(ex, ey);
      this.gfx.strokePath();

      if (this.stateTimerMs <= 0) {
        this.aiState = 'laser_sweep';
        this.stateTimerMs = LASER_SWEEP_MS;
        this.laserHitCooldownMs = 0;
        triggerMicroShake(this.scene, 0.006, 120);
      }
    } else if (this.aiState === 'laser_sweep') {
      this.stateTimerMs -= dt;
      const t = 1 - Math.max(0, this.stateTimerMs / LASER_SWEEP_MS);
      this.laserCurrentAngle =
        this.laserStartAngle + LASER_SWEEP_ARC * t * this.laserSweepDir;
      const ex = this.x + Math.cos(this.laserCurrentAngle) * LASER_LENGTH;
      const ey = this.y + Math.sin(this.laserCurrentAngle) * LASER_LENGTH;

      this.gfx.lineStyle(26, 0xa855f7, 0.42);
      this.gfx.beginPath();
      this.gfx.moveTo(this.x, this.y);
      this.gfx.lineTo(ex, ey);
      this.gfx.strokePath();
      this.gfx.lineStyle(12, 0xf43f5e, 0.88);
      this.gfx.beginPath();
      this.gfx.moveTo(this.x, this.y);
      this.gfx.lineTo(ex, ey);
      this.gfx.strokePath();
      this.gfx.lineStyle(4, 0xffffff, 0.98);
      this.gfx.beginPath();
      this.gfx.moveTo(this.x, this.y);
      this.gfx.lineTo(ex, ey);
      this.gfx.strokePath();

      if (this.laserHitCooldownMs <= 0) {
        const dLine = this.pointToSegmentDistance(
          player.x,
          player.y,
          this.x,
          this.y,
          ex,
          ey,
        );
        if (dLine <= LASER_HALF_WIDTH + 10) {
          this.laserHitCooldownMs = 460;
          this.cb.damagePlayer(24);
        }
      }

      if (this.stateTimerMs <= 0) {
        this.aiState = 'recover';
        this.stateTimerMs = this.phase === 2 ? 780 : 1050;
      }
    } else if (this.aiState === 'recover') {
      this.stateTimerMs -= dt;
      if (this.stateTimerMs <= 0) {
        this.aiState = 'chase';
        this.stateTimerMs = this.phase === 2 ? 850 : 1150;
      }
    }

    this.container.setDepth(this.y);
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
}
