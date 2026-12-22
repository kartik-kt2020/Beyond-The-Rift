import Phaser from 'phaser';
import {
  EventBus,
  type PlayerHudState,
  type QuestState,
  type SoulPassiveHudState,
  type ZoneId,
} from '../core/EventBus';
import { ECHOES, type EchoId, type EchoSlotKey } from '../data/echoes';
import { ELDORIA_NPCS, type NpcDefinition } from '../data/npcs';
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
import { EchoSystem } from '../systems/EchoSystem';
import { TEXTURES } from './BootScene';

const TILE_SIZE = 64;
const BORDER_THICKNESS = 64;
const CAMERA_ZOOM = 1.45;

const VILLAGE_WIDTH = 1280;
const VILLAGE_HEIGHT = 960;
const FOREST_WIDTH = 1600;
const FOREST_HEIGHT = 1200;

const DASH_DURATION_MS = 180;
const DASH_INVULN_MS = 290;
const DASH_COOLDOWN_MS = 1200;
const BASE_ATTACK_COOLDOWN_MS = 290;
const SLASH_REACH = 98;
const SLASH_HALF_ANGLE = Phaser.Math.DegToRad(70);

const NPC_INTERACT_RADIUS = 55;
const SHRINE_INTERACT_RADIUS = 64;
const FOUNTAIN_HEAL_RADIUS = 108;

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
const MP_REGEN_PER_SEC = 5.0;

type EnemyKind = 'slime' | 'flame_wolf' | 'shadow_stalker';
type EnemyAIState = 'idle' | 'telegraph' | 'lunge' | 'vanish' | 'recover';

interface EnemyEntity {
  id: number;
  kind: EnemyKind;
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
  aiState: EnemyAIState;
  stateTimerMs: number;
  lungeDirX: number;
  lungeDirY: number;
  lungeHasHitPlayer: boolean;
  emberTickMs: number;
  primedMs: number;
}

interface NpcEntity {
  def: NpcDefinition;
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  prompt: Phaser.GameObjects.Text;
}

interface ShrineEntity {
  echoId: EchoId;
  x: number;
  y: number;
  container: Phaser.GameObjects.Container;
  glowRing: Phaser.GameObjects.Arc;
  prompt: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
}

interface PortalEntity {
  x: number;
  y: number;
  targetZone: ZoneId;
  spawnX: number;
  spawnY: number;
  container: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Arc;
}

interface ActiveProjectile {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  lifeMs: number;
  radius: number;
  kind: 'arcaneBolt' | 'severingWave';
  damage: number;
  hitEnemyIds: Set<number>;
}

interface FireEmberPatch {
  x: number;
  y: number;
  owner: 'player' | 'enemy';
  remainingMs: number;
  tickMs: number;
  radius: number;
  sprite: Phaser.GameObjects.Image;
}

interface EchoFragmentPickup {
  echoId: EchoId;
  amount: number;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Arc;
  bobPhase: number;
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
  explosive: boolean;
  container: Phaser.GameObjects.Container;
  ring: Phaser.GameObjects.Arc;
}

export class WorldScene extends Phaser.Scene {
  private zoneId: ZoneId = 'eldoria_village';
  private worldWidth = VILLAGE_WIDTH;
  private worldHeight = VILLAGE_HEIGHT;
  private zoneContainer!: Phaser.GameObjects.Container;
  private obstacleGroup!: Phaser.Physics.Arcade.StaticGroup;
  private playerCollider?: Phaser.Physics.Arcade.Collider;
  private isTransitioning = false;
  private portalCooldownMs = 0;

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
  private passiveOrbGfx!: Phaser.GameObjects.Graphics;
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
    Q: Phaser.Input.Keyboard.Key;
    E: Phaser.Input.Keyboard.Key;
    F: Phaser.Input.Keyboard.Key;
    T: Phaser.Input.Keyboard.Key;
    ESC: Phaser.Input.Keyboard.Key;
  };

  private activeSoul: SoulDefinition = SOULS[DEFAULT_SOUL_ID];
  private echoSystem = new EchoSystem();

  private level = 1;
  private hp = 0;
  private maxHp = 0;
  private shield = 0;
  private shieldTimerMs = 0;
  private shieldReflects = false;
  private mp = 0;
  private maxMp = 0;
  private mpRegenAccum = 0;
  private xp = 0;
  private xpToNext = 100;
  private gold = 0;

  private npcs: NpcEntity[] = [];
  private shrines: ShrineEntity[] = [];
  private portals: PortalEntity[] = [];
  private fountainPos: { x: number; y: number } | null = null;
  private fountainHealTickMs = 0;

  private enemies: EnemyEntity[] = [];
  private nextEnemyId = 1;
  private enemyRespawnTimerMs = 0;
  private forestKills = 0;
  private notificationId = 1;

  private projectiles: ActiveProjectile[] = [];
  private fireEmbers: FireEmberPatch[] = [];
  private fragments: EchoFragmentPickup[] = [];
  private aetherZones: AetherZone[] = [];
  private shadowDecoys: ShadowDecoy[] = [];

  private dialogueOpen = false;
  private dialogueSourcePos: { x: number; y: number } | null = null;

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

  private rCooldownMs: Record<SoulId, number> = {
    blademaster: 0,
    arcanist: 0,
    phantom: 0,
    warden: 0,
  };

  private resonanceStacks = 0;
  private resonanceTimerMs = 0;
  private inAetherZone = false;
  private shadowCritTimerMs = 0;
  private umbralStealthMs = 0;
  private kineticCharge = 0;

  private hudEmitTimerMs = 0;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: 'WorldScene' });
  }

  public create(): void {
    this.initStats(true);
    this.zoneContainer = this.add.container(0, 0).setDepth(0);
    this.obstacleGroup = this.physics.add.staticGroup();
    this.createPlayer();
    this.setupCamera();
    this.setupInput();
    this.bindEventBus();

    this.loadZone('eldoria_village', 640, 625, true);

    EventBus.emit('scene:ready', { sceneKey: 'WorldScene' });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  public override update(time: number, delta: number): void {
    const dt = Math.min(delta, 50);

    this.updateAimAngle();
    this.updateTimers(dt);
    this.updateMovement(dt);
    this.updatePortals(time);
    this.updateFountain(dt);
    this.updateInteractPrompts(time);
    this.updateProjectiles(dt);
    this.updateFireEmbers(dt);
    this.updateFragments(dt, time);
    this.updateAetherZones(dt, time);
    this.updateDecoys(dt, time);
    this.updateEnemies(dt, time);
    this.updateVisuals(time);

    if (this.dialogueOpen && this.dialogueSourcePos) {
      const d = Phaser.Math.Distance.Between(
        this.playerRoot.x,
        this.playerRoot.y,
        this.dialogueSourcePos.x,
        this.dialogueSourcePos.y,
      );
      if (d > 120) {
        this.closeDialogue();
      }
    }

    this.hudEmitTimerMs += dt;
    if (this.hudEmitTimerMs >= 65) {
      this.hudEmitTimerMs = 0;
      this.emitPlayerState();
    }
  }

  private createPlayer(): void {
    this.playerAura = this.add
      .circle(0, 11, 20, this.activeSoul.colorNum, 0.16)
      .setStrokeStyle(2, this.activeSoul.colorNum, 0.55);
    this.invulnRing = this.add
      .circle(0, 2, 26, 0xffffff, 0)
      .setStrokeStyle(2.5, 0xf8fafc, 0.95)
      .setVisible(false);
    this.shieldBubble = this.add
      .circle(0, 0, 31, 0xf8fafc, 0.14)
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

    this.playerRoot = this.add.container(640, 625, [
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
    this.playerPhysicsBody.setSize(28, 24);
    this.playerPhysicsBody.setOffset(-14, 0);
    this.playerPhysicsBody.setCollideWorldBounds(true);

    this.playerCollider = this.physics.add.collider(this.playerRoot, this.obstacleGroup);
    this.playerRoot.setDepth(625);
  }

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setZoom(CAMERA_ZOOM);
    cam.startFollow(this.playerRoot, true, 0.12, 0.12);
  }

  private setupInput(): void {
    if (!this.input.keyboard) {
      throw new Error('Keyboard input plugin unavailable in WorldScene');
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
      Q: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      E: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      F: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F),
      T: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.T),
      ESC: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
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
    this.keys.Q.on('down', this.handleEchoQInput, this);
    this.keys.E.on('down', this.handleEchoEInput, this);
    this.keys.F.on('down', this.handleInteractInput, this);
    this.keys.T.on('down', this.handleResetInput, this);
    this.keys.ESC.on('down', this.closeDialogue, this);
    this.input.on('pointerdown', this.handlePointerDown, this);
  }

  private bindEventBus(): void {
    this.unsubscribers.push(
      EventBus.on('soul:select', ({ soulId }) => this.applySoul(soulId)),
      EventBus.on('slimes:respawn', () => this.handleResetInput()),
      EventBus.on('dialogue:close', () => this.closeDialogue()),
      EventBus.on('echo:equip', ({ slot, echoId }) => {
        this.echoSystem.equipEcho(slot, echoId);
        this.emitPlayerState();
      }),
      EventBus.on('hud:request-sync', () => {
        this.emitPlayerState();
        this.emitQuestState();
      }),
    );
  }

  private cleanup(): void {
    for (const unsub of this.unsubscribers) unsub();
    this.unsubscribers = [];
    this.playerCollider?.destroy();

    if (this.keys) {
      this.keys.SPACE.off('down', this.handleDashInput, this);
      this.keys.R.off('down', this.handleRSkillInput, this);
      this.keys.Q.off('down', this.handleEchoQInput, this);
      this.keys.E.off('down', this.handleEchoEInput, this);
      this.keys.F.off('down', this.handleInteractInput, this);
      this.keys.T.off('down', this.handleResetInput, this);
      this.keys.ESC.off('down', this.closeDialogue, this);
    }
    this.input.off('pointerdown', this.handlePointerDown, this);
  }

  private clearZoneEntities(): void {
    this.zoneContainer.removeAll(true);
    this.obstacleGroup.clear(true, true);

    for (const e of this.enemies) {
      e.hitTween?.stop();
      e.telegraphGfx.destroy();
      e.container.destroy();
    }
    this.enemies = [];

    for (const n of this.npcs) n.container.destroy();
    this.npcs = [];

    for (const s of this.shrines) s.container.destroy();
    this.shrines = [];

    for (const p of this.portals) p.container.destroy();
    this.portals = [];

    for (const pr of this.projectiles) pr.sprite.destroy();
    this.projectiles = [];

    for (const em of this.fireEmbers) em.sprite.destroy();
    this.fireEmbers = [];

    for (const fr of this.fragments) {
      fr.sprite.destroy();
      fr.ring.destroy();
    }
    this.fragments = [];

    for (const z of this.aetherZones) z.container.destroy();
    this.aetherZones = [];

    for (const d of this.shadowDecoys) d.container.destroy();
    this.shadowDecoys = [];

    this.fountainPos = null;
    this.enemyRespawnTimerMs = 0;
  }

  private loadZone(zoneId: ZoneId, spawnX: number, spawnY: number, initial = false): void {
    this.closeDialogue();
    this.clearZoneEntities();

    this.zoneId = zoneId;
    this.worldWidth = zoneId === 'eldoria_village' ? VILLAGE_WIDTH : FOREST_WIDTH;
    this.worldHeight = zoneId === 'eldoria_village' ? VILLAGE_HEIGHT : FOREST_HEIGHT;

    this.physics.world.setBounds(
      BORDER_THICKNESS,
      BORDER_THICKNESS,
      this.worldWidth - BORDER_THICKNESS * 2,
      this.worldHeight - BORDER_THICKNESS * 2,
    );
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);

    if (zoneId === 'eldoria_village') {
      this.buildEldoriaVillage();
    } else {
      this.buildWhisperingForest();
    }

    this.playerRoot.setPosition(spawnX, spawnY);
    this.playerRoot.setDepth(spawnY);
    this.playerPhysicsBody.setVelocity(0, 0);
    this.cameras.main.centerOn(spawnX, spawnY);
    this.portalCooldownMs = initial ? 400 : 900;

    EventBus.emit('zone:enter', {
      zoneId,
      title: zoneId === 'eldoria_village' ? 'Eldoria Village' : 'Whispering Forest',
      subtitle:
        zoneId === 'eldoria_village'
          ? 'Safe Haven • Rift Ward Sanctuary'
          : 'Danger Zone • Echo-Infused Ruins',
      accent: zoneId === 'eldoria_village' ? '#38bdf8' : '#a855f7',
    });

    this.emitPlayerState();
    this.emitQuestState();
  }

  private transitionToZone(zoneId: ZoneId, spawnX: number, spawnY: number): void {
    if (this.isTransitioning || this.portalCooldownMs > 0) return;
    this.isTransitioning = true;
    this.playerPhysicsBody.setVelocity(0, 0);

    this.cameras.main.fadeOut(220, 8, 12, 18);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.loadZone(zoneId, spawnX, spawnY);
      this.cameras.main.fadeIn(260, 8, 12, 18);
      this.isTransitioning = false;
    });
  }

  private addStaticCollider(x: number, y: number, w: number, h: number): void {
    const rect = this.add.rectangle(x, y, w, h, 0x000000, 0);
    this.physics.add.existing(rect, true);
    this.obstacleGroup.add(rect);
  }

  private buildEldoriaVillage(): void {
    const cols = VILLAGE_WIDTH / TILE_SIZE;
    const rows = VILLAGE_HEIGHT / TILE_SIZE;
    const cx = cols / 2;
    const cy = rows / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * TILE_SIZE + TILE_SIZE / 2;
        const y = r * TILE_SIZE + TILE_SIZE / 2;
        const isBorder = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
        if (isBorder) {
          this.zoneContainer.add(this.add.image(x, y, TEXTURES.BORDER));
          continue;
        }
        const dx = c + 0.5 - cx;
        const dy = r + 0.5 - cy;
        const onPlaza = Math.hypot(dx, dy) <= 4.3;
        const onRoad =
          (Math.abs(dy) <= 1.2 && dx >= -7.5 && dx <= 9.5) ||
          (Math.abs(dx) <= 1.1 && dy >= -4.8 && dy <= 5.8);

        if (onPlaza || onRoad) {
          const tex = (r + c) % 2 === 0 ? TEXTURES.COBBLE_0 : TEXTURES.COBBLE_1;
          this.zoneContainer.add(this.add.image(x, y, tex));
        } else {
          const h = (r * 23 + c * 13) % 7;
          const tex =
            h === 0 || h === 3 ? TEXTURES.GRASS_1 : h === 5 ? TEXTURES.GRASS_2 : TEXTURES.GRASS_0;
          this.zoneContainer.add(this.add.image(x, y, tex));
        }
      }
    }

    // Subtle town emblem beneath the Rift Ward fountain
    const plazaRing = this.add.graphics().setDepth(1);
    plazaRing.lineStyle(2, 0x38bdf8, 0.25);
    plazaRing.strokeCircle(640, 480, 128);
    plazaRing.lineStyle(1.5, 0xfde68a, 0.22);
    plazaRing.strokeCircle(640, 480, 108);
    this.zoneContainer.add(plazaRing);

    // Rift Ward Fountain at center (heals HP/MP when standing near)
    this.fountainPos = { x: 640, y: 480 };
    const fountain = this.add.image(640, 480, TEXTURES.FOUNTAIN_RIFT).setDepth(480);
    const fountainLabel = this.add
      .text(640, 412, 'Rift Ward Fountain', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10.5px',
        fontStyle: '700',
        color: '#bae6fd',
        stroke: '#082f49',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(540);
    this.zoneContainer.add([fountain, fountainLabel]);
    this.addStaticCollider(640, 484, 84, 68);

    // Buildings with static colliders + clear signs
    const guild = this.add.image(640, 215, TEXTURES.BUILDING_GUILD).setDepth(240);
    const guildSign = this.add
      .text(640, 130, 'Adventurer Guild', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: '800',
        color: '#fef08a',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(300);
    this.addStaticCollider(640, 224, 196, 114);

    const forge = this.add.image(250, 560, TEXTURES.BUILDING_FORGE).setDepth(585);
    const forgeSign = this.add
      .text(250, 486, "Doran's Forge", {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11.5px',
        fontStyle: '800',
        color: '#fed7aa',
        stroke: '#431407',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(640);
    this.addStaticCollider(250, 566, 152, 98);

    const sanc = this.add.image(965, 580, TEXTURES.BUILDING_SANCTUARY).setDepth(605);
    const sancSign = this.add
      .text(965, 506, "Mira's Sanctuary", {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11.5px',
        fontStyle: '800',
        color: '#a7f3d0',
        stroke: '#022c22',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(660);
    this.addStaticCollider(965, 586, 152, 98);

    this.zoneContainer.add([guild, guildSign, forge, forgeSign, sanc, sancSign]);

    // Decorative forest canopies along village outer corners
    const trees: Array<[number, number]> = [
      [150, 160],
      [255, 140],
      [1040, 155],
      [1135, 220],
      [140, 815],
      [250, 840],
      [1050, 825],
      [1140, 790],
    ];
    for (const [tx, ty] of trees) {
      const tree = this.add.image(tx, ty, TEXTURES.TREE_CANOPY).setDepth(ty + 15);
      this.zoneContainer.add(tree);
    }

    // Core NPCs
    for (const def of ELDORIA_NPCS) {
      this.spawnNpc(def);
    }

    // East Gate Portal -> Whispering Forest
    this.spawnPortal(1178, 480, 'whispering_forest', 175, 600, 'Whispering Forest →', 0xa855f7);
  }

  private buildWhisperingForest(): void {
    const cols = FOREST_WIDTH / TILE_SIZE;
    const rows = FOREST_HEIGHT / TILE_SIZE;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * TILE_SIZE + TILE_SIZE / 2;
        const y = r * TILE_SIZE + TILE_SIZE / 2;
        const isBorder = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
        if (isBorder) {
          this.zoneContainer.add(this.add.image(x, y, TEXTURES.BORDER));
          continue;
        }
        const onEntryPath = r >= 8 && r <= 10 && c <= 6;
        if (onEntryPath) {
          const tex = (r + c) % 2 === 0 ? TEXTURES.COBBLE_0 : TEXTURES.COBBLE_1;
          this.zoneContainer.add(this.add.image(x, y, tex));
        } else {
          const h = (r * 37 + c * 19) % 8;
          const tex =
            h === 0 || h === 4 ? TEXTURES.FOREST_1 : h === 6 ? TEXTURES.FOREST_2 : TEXTURES.FOREST_0;
          this.zoneContainer.add(this.add.image(x, y, tex));
        }
      }
    }

    // Ancient stone ruin walls with physics collision
    const wallBlocks: Array<[number, number]> = [
      // North sanctuary ruin framing
      [512, 224], [576, 224], [640, 224],
      [960, 224], [1024, 224],
      [640, 288], [640, 352],
      // Central broken pillar arc
      [576, 640], [640, 640],
      [896, 544], [896, 608], [896, 672],
      // Southern ruin alcove guarding Ancient Guardian Shrine
      [1152, 768], [1216, 768], [1280, 768],
      [1152, 832], [1152, 960],
      [448, 928], [512, 928], [576, 928],
    ];
    for (const [wx, wy] of wallBlocks) {
      const w = this.add.image(wx, wy, TEXTURES.RUIN_WALL).setDepth(wy);
      this.zoneContainer.add(w);
      this.addStaticCollider(wx, wy + 2, 58, 56);
    }

    // Glowing Rift Crystals scattered near ruins
    const crystals: Array<[number, number, number]> = [
      [350, 250, 0x38bdf8],
      [760, 210, 0xc084fc],
      [1220, 250, 0xf97316],
      [490, 815, 0x38bdf8],
      [1040, 885, 0xc084fc],
      [1420, 620, 0xf97316],
      [1420, 990, 0xfacc15],
    ];
    for (const [cx, cy, tint] of crystals) {
      const glow = this.add
        .circle(cx, cy + 6, 26, tint, 0.16)
        .setDepth(cy - 1);
      const crystal = this.add
        .image(cx, cy, TEXTURES.RIFT_CRYSTAL)
        .setTint(tint)
        .setDepth(cy);
      this.zoneContainer.add([glow, crystal]);
    }

    // Outer forest trees for rich silhouette
    const forestTrees: Array<[number, number]> = [
      [180, 175], [270, 160], [1420, 170], [1330, 155],
      [180, 1020], [280, 1050], [720, 1050], [840, 1030],
    ];
    for (const [tx, ty] of forestTrees) {
      this.zoneContainer.add(
        this.add.image(tx, ty, TEXTURES.TREE_CANOPY).setTint(0x99f6e4).setDepth(ty + 12),
      );
    }

    // West Gate Portal -> Eldoria Village
    this.spawnPortal(96, 600, 'eldoria_village', 1095, 480, '← Eldoria Village', 0x38bdf8);

    // Two Resonant Shrines unlocking Shadow Stalker Echo & Ancient Guardian Echo
    this.spawnShrine('shadow_stalker', 820, 315);
    this.spawnShrine('ancient_guardian', 1315, 895);

    // Populate with all 3 enemy types across clearings
    this.spawnForestEnemies();
  }

  private spawnForestEnemies(): void {
    for (const e of this.enemies) {
      e.hitTween?.stop();
      e.telegraphGfx.destroy();
      e.container.destroy();
    }
    this.enemies = [];

    // Forest Slimes
    this.createEnemy('slime', 390, 560);
    this.createEnemy('slime', 440, 690);
    this.createEnemy('slime', 745, 795);

    // Flame Wolves
    this.createEnemy('flame_wolf', 725, 495);
    this.createEnemy('flame_wolf', 1120, 415);
    this.createEnemy('flame_wolf', 1245, 595);

    // Shadow Stalkers
    this.createEnemy('shadow_stalker', 835, 225);
    this.createEnemy('shadow_stalker', 1085, 675);
    this.createEnemy('shadow_stalker', 1375, 800);
  }

  private spawnNpc(def: NpcDefinition): void {
    const shadow = this.add.image(0, 18, TEXTURES.SHADOW).setScale(0.85);
    const body = this.add.image(0, -4, TEXTURES.NPC_BODY).setTint(def.colorNum);
    const visor = this.add.rectangle(0, -10, 10, 3, 0xffffff, 0.95);
    const crest = this.add.circle(0, 11, 18, def.colorNum, 0.14).setStrokeStyle(1.5, def.colorNum, 0.48);

    const nameplate = this.add
      .text(0, -40, `${def.name}`, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '800',
        color: def.accentHex,
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(0, -56, 'Press [F] to Talk', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: '800',
        color: '#fef08a',
        stroke: '#0f172a',
        strokeThickness: 3,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    const container = this.add
      .container(def.x, def.y, [shadow, crest, body, visor, nameplate, prompt])
      .setDepth(def.y);

    this.npcs.push({ def, container, body, prompt });
  }

  private spawnShrine(echoId: EchoId, x: number, y: number): void {
    const def = ECHOES[echoId];
    const glowRing = this.add
      .circle(0, 12, 34, def.colorNum, 0.16)
      .setStrokeStyle(2, def.colorNum, 0.72);
    const pedestal = this.add.image(0, -6, TEXTURES.SHRINE_ECHO).setTint(def.colorNum);
    const unlocked = this.echoSystem.isUnlocked(echoId);

    const label = this.add
      .text(0, -56, unlocked ? `${def.shortName} Shrine ✓` : def.shrineTitle, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10.5px',
        fontStyle: '800',
        color: def.accentHex,
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const prompt = this.add
      .text(0, -73, unlocked ? 'Press [F] to View' : 'Press [F] to Attune Echo', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: '800',
        color: '#fef08a',
        stroke: '#0f172a',
        strokeThickness: 3,
        backgroundColor: 'rgba(15, 23, 42, 0.85)',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    const container = this.add
      .container(x, y, [glowRing, pedestal, label, prompt])
      .setDepth(y);

    this.shrines.push({ echoId, x, y, container, glowRing, prompt, label });
  }

  private spawnPortal(
    x: number,
    y: number,
    targetZone: ZoneId,
    spawnX: number,
    spawnY: number,
    text: string,
    colorNum: number,
  ): void {
    const ring = this.add
      .circle(0, 6, 42, colorNum, 0.16)
      .setStrokeStyle(2.5, colorNum, 0.75);
    const gate = this.add.image(0, -10, TEXTURES.PORTAL_GATE).setTint(colorNum);
    const label = this.add
      .text(0, -72, text, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '800',
        color: '#f8fafc',
        stroke: '#0f172a',
        strokeThickness: 4,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [ring, gate, label]).setDepth(y);
    this.portals.push({ x, y, targetZone, spawnX, spawnY, container, ring });
  }

  private createEnemy(kind: EnemyKind, sx: number, sy: number): EnemyEntity {
    const telegraphGfx = this.add.graphics().setDepth(2);
    const shadow = this.add.image(0, 18, TEXTURES.SHADOW).setScale(0.95);

    const tex =
      kind === 'slime' ? TEXTURES.SLIME_DUMMY : kind === 'flame_wolf' ? TEXTURES.WOLF : TEXTURES.STALKER;
    const flashTex =
      kind === 'slime' ? TEXTURES.SLIME_FLASH : kind === 'flame_wolf' ? TEXTURES.WOLF_FLASH : TEXTURES.STALKER_FLASH;
    const maxHp = kind === 'slime' ? 110 : kind === 'flame_wolf' ? 135 : 120;
    const labelText =
      kind === 'slime' ? 'Forest Slime' : kind === 'flame_wolf' ? 'Flame Wolf' : 'Shadow Stalker';
    const labelColor =
      kind === 'slime' ? '#d1fae5' : kind === 'flame_wolf' ? '#fed7aa' : '#e9d5ff';

    const sprite = this.add.image(0, 0, tex);
    const flash = this.add.image(0, 0, flashTex).setAlpha(0);
    const primeMark = this.add
      .image(0, -14, TEXTURES.PRIME_MARK)
      .setScale(0.85)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD);

    const hpBg = this.add
      .rectangle(0, -34, 48, 6, 0x0f172a, 0.85)
      .setStrokeStyle(1, 0x334155, 0.9);
    const hpFill = this.add
      .rectangle(-23, -34, 46, 4, kind === 'flame_wolf' ? 0xf97316 : kind === 'shadow_stalker' ? 0xc084fc : 0x4ade80, 1)
      .setOrigin(0, 0.5);

    const label = this.add
      .text(0, -45, labelText, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: '700',
        color: labelColor,
        stroke: '#0f172a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const container = this.add
      .container(sx, sy, [shadow, sprite, flash, primeMark, hpBg, hpFill, label])
      .setDepth(sy);

    const enemy: EnemyEntity = {
      id: this.nextEnemyId++,
      kind,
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
      hp: maxHp,
      maxHp,
      alive: true,
      breathPhase: Math.random() * Math.PI * 2,
      aiState: 'idle',
      stateTimerMs: 0,
      lungeDirX: 0,
      lungeDirY: 1,
      lungeHasHitPlayer: false,
      emberTickMs: 0,
      primedMs: 0,
    };

    this.enemies.push(enemy);
    return enemy;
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

  private handleResetInput(): void {
    if (this.zoneId === 'whispering_forest') {
      this.spawnForestEnemies();
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 42, 'Forest Reset', {
        style: 'status',
        color: '#a7f3d0',
        fontSize: 13,
      });
    } else {
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 42, 'Restored!', {
        style: 'status',
        color: '#a7f3d0',
        fontSize: 13,
      });
    }
  }

  private handleInteractInput(): void {
    if (this.dialogueOpen) {
      this.closeDialogue();
      return;
    }

    // Check nearest NPC (strict 55px radius)
    for (const npc of this.npcs) {
      const dist = Phaser.Math.Distance.Between(
        this.playerRoot.x,
        this.playerRoot.y,
        npc.def.x,
        npc.def.y,
      );
      if (dist <= NPC_INTERACT_RADIUS) {
        this.openNpcDialogue(npc.def);
        return;
      }
    }

    // Check nearest Resonant Shrine
    for (const shrine of this.shrines) {
      const dist = Phaser.Math.Distance.Between(
        this.playerRoot.x,
        this.playerRoot.y,
        shrine.x,
        shrine.y,
      );
      if (dist <= SHRINE_INTERACT_RADIUS) {
        this.interactWithShrine(shrine);
        return;
      }
    }
  }

  private openNpcDialogue(def: NpcDefinition): void {
    this.dialogueOpen = true;
    this.dialogueSourcePos = { x: def.x, y: def.y };
    this.playerPhysicsBody.setVelocity(0, 0);

    // Mira fully restores HP & MP on dialogue
    if (def.id === 'mira') {
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      this.spawnBurst(this.playerRoot.x, this.playerRoot.y, 0x34d399, 14, 115);
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 38, 'FULL RESTORE!', {
        style: 'status',
        color: '#a7f3d0',
        fontSize: 13,
      });
      this.emitPlayerState();
    }

    EventBus.emit('dialogue:open', {
      id: `npc-${def.id}`,
      speaker: def.name,
      role: def.role,
      text: def.lines[this.activeSoul.id],
      color: def.colorHex,
      accent: def.accentHex,
      soulLabel: `${this.activeSoul.name} Resonance`,
      actionNote: def.actionNote,
    });
  }

  private interactWithShrine(shrine: ShrineEntity): void {
    const def = ECHOES[shrine.echoId];
    const result = this.echoSystem.unlockEcho(shrine.echoId);

    this.dialogueOpen = true;
    this.dialogueSourcePos = { x: shrine.x, y: shrine.y };

    if (result.newlyUnlocked) {
      shrine.label.setText(`${def.shortName} Shrine ✓`);
      shrine.prompt.setText('Press [F] to View');
      this.spawnBurst(shrine.x, shrine.y - 12, def.colorNum, 22, 165);
      triggerMicroShake(this, 0.007, 170);

      EventBus.emit('notification:push', {
        id: this.notificationId++,
        kicker: 'ECHO DISCOVERED',
        title: def.name,
        body: result.equippedSlot
          ? `Equipped in Slot [${result.equippedSlot}] • ${def.baseSkill.name}`
          : `Unlocked! Assign to [Q] or [E] from the Echo tray.`,
        accent: def.colorHex,
      });
      this.emitQuestState();
    }

    EventBus.emit('dialogue:open', {
      id: `shrine-${shrine.echoId}`,
      speaker: def.shrineTitle,
      role: result.newlyUnlocked ? 'Echo Unlocked!' : 'Resonant Shrine',
      text: def.shrineLines[this.activeSoul.id],
      color: def.colorHex,
      accent: def.accentHex,
      soulLabel: `${this.activeSoul.name} Echo Link`,
      actionNote: result.newlyUnlocked
        ? `Unlocked ${def.name}${result.equippedSlot ? ` → Slot [${result.equippedSlot}]` : ''}`
        : `Sync: ${this.echoSystem.getSyncPercent(shrine.echoId)}%`,
    });

    this.emitPlayerState();
  }

  private closeDialogue(): void {
    if (!this.dialogueOpen) return;
    this.dialogueOpen = false;
    this.dialogueSourcePos = null;
    EventBus.emit('dialogue:close');
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown() || this.dialogueOpen) return;
    const target = pointer.event?.target;
    if (target && target !== this.game.canvas) return;

    this.updateAimAngle();
    this.performBasicAttack();
  }

  private handleDashInput(): void {
    if (this.dialogueOpen || this.isDashing || this.dashCooldownMs > 0) return;

    const inputVec = this.getMoveInputVector();
    if (inputVec.lengthSq() > 0) {
      this.dashDir.copy(inputVec).normalize();
    } else {
      this.dashDir.set(Math.cos(this.aimAngle), Math.sin(this.aimAngle));
    }

    if (this.activeSoul.id === 'phantom') {
      const nearEnemy = this.enemies.some(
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
        this.spawnShadowDecoy(this.playerRoot.x, this.playerRoot.y, false);
        this.shadowCritTimerMs = SHADOW_CRIT_DURATION_MS;
        spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 34, 'SHADOW SHIFT!', {
          style: 'status',
          color: '#e9d5ff',
          fontSize: 12,
        });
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
      onComplete: () => this.invulnRing.setVisible(false),
    });

    this.spawnBurst(this.playerRoot.x, this.playerRoot.y + 8, this.activeSoul.accentNum, 8, 70);
    this.emitPlayerState();
  }

  private handleEchoQInput(): void {
    this.castEchoSlot('Q');
  }

  private handleEchoEInput(): void {
    this.castEchoSlot('E');
  }

  private castEchoSlot(slot: EchoSlotKey): void {
    if (this.dialogueOpen) return;
    const echoId = this.echoSystem.getSlotEcho(slot);
    if (!echoId) return;

    if (this.echoSystem.getCooldownMs(echoId) > 0) return;
    const skill = this.echoSystem.getActiveSkillSpec(echoId);
    if (this.mp < skill.mpCost) {
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 36, 'LOW MP', {
        style: 'mp',
        color: '#93c5fd',
        fontSize: 12,
      });
      return;
    }

    this.mp -= skill.mpCost;
    this.echoSystem.triggerCooldown(echoId);
    const evolved = this.echoSystem.isEvolved(echoId);
    this.updateAimAngle();

    if (echoId === 'flame_wolf') {
      this.castFlameDash(evolved);
    } else if (echoId === 'shadow_stalker') {
      this.castShadowStep(evolved);
    } else if (echoId === 'ancient_guardian') {
      this.castStoneAegis(evolved);
    }

    this.emitPlayerState();
  }

  private castFlameDash(evolved: boolean): void {
    const startX = this.playerRoot.x;
    const startY = this.playerRoot.y;
    const dist = evolved ? 195 : 145;
    const endX = Phaser.Math.Clamp(
      startX + Math.cos(this.aimAngle) * dist,
      BORDER_THICKNESS + 24,
      this.worldWidth - BORDER_THICKNESS - 24,
    );
    const endY = Phaser.Math.Clamp(
      startY + Math.sin(this.aimAngle) * dist,
      BORDER_THICKNESS + 24,
      this.worldHeight - BORDER_THICKNESS - 24,
    );

    const steps = evolved ? 6 : 5;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ex = Phaser.Math.Linear(startX, endX, t);
      const ey = Phaser.Math.Linear(startY, endY, t);
      this.spawnFireEmber(ex, ey, 'player', evolved ? 3400 : 2800);
    }

    this.playerRoot.setPosition(endX, endY);
    this.isInvulnerable = true;
    this.invulnTimerMs = Math.max(this.invulnTimerMs, 260);
    triggerMicroShake(this, evolved ? 0.009 : 0.0055, evolved ? 160 : 100);

    spawnDamageNumber(this, endX, endY - 38, evolved ? 'INFERNO POUNCE!' : 'FLAME DASH!', {
      style: 'status',
      color: evolved ? '#fef08a' : '#fed7aa',
      fontSize: 13,
    });

    // Evolved Inferno Pounce: huge AoE eruption at landing!
    if (evolved) {
      const ring = this.add
        .circle(endX, endY, 18, 0xf97316, 0.42)
        .setStrokeStyle(4, 0xfef08a, 1)
        .setDepth(endY + 30);
      this.tweens.add({
        targets: ring,
        radius: 125,
        alpha: 0,
        duration: 340,
        ease: 'Cubic.Out',
        onComplete: () => ring.destroy(),
      });
      this.spawnBurst(endX, endY, 0xf97316, 20, 170);
      this.spawnBurst(endX, endY, 0xfef08a, 12, 120);

      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (Phaser.Math.Distance.Between(endX, endY, e.container.x, e.container.y) <= 130) {
          const rolled = rollDamage({
            baseDamage: 46 + this.activeSoul.stats.str * 1.4 + this.activeSoul.stats.int * 0.9,
            luck: this.activeSoul.stats.luck,
          });
          this.damageEnemy(
            e,
            Phaser.Math.Angle.Between(endX, endY, e.container.x, e.container.y),
            rolled.damage,
            rolled.isCrit,
          );
        }
      }
    }
  }

  private castShadowStep(evolved: boolean): void {
    const startX = this.playerRoot.x;
    const startY = this.playerRoot.y;

    // Pick nearest living enemy toward cursor within 360px
    let bestTarget: EnemyEntity | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const dist = Phaser.Math.Distance.Between(startX, startY, e.container.x, e.container.y);
      if (dist > 360) continue;
      const angle = Phaser.Math.Angle.Between(startX, startY, e.container.x, e.container.y);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(angle - this.aimAngle));
      const score = dist + diff * 140;
      if (score < bestScore) {
        bestScore = score;
        bestTarget = e;
      }
    }

    let destX: number;
    let destY: number;
    if (bestTarget) {
      const ang = Phaser.Math.Angle.Between(
        startX,
        startY,
        bestTarget.container.x,
        bestTarget.container.y,
      );
      destX = Phaser.Math.Clamp(
        bestTarget.container.x + Math.cos(ang) * 44,
        BORDER_THICKNESS + 24,
        this.worldWidth - BORDER_THICKNESS - 24,
      );
      destY = Phaser.Math.Clamp(
        bestTarget.container.y + Math.sin(ang) * 44,
        BORDER_THICKNESS + 24,
        this.worldHeight - BORDER_THICKNESS - 24,
      );
    } else {
      destX = Phaser.Math.Clamp(
        startX + Math.cos(this.aimAngle) * 165,
        BORDER_THICKNESS + 24,
        this.worldWidth - BORDER_THICKNESS - 24,
      );
      destY = Phaser.Math.Clamp(
        startY + Math.sin(this.aimAngle) * 165,
        BORDER_THICKNESS + 24,
        this.worldHeight - BORDER_THICKNESS - 24,
      );
    }

    this.spawnBurst(startX, startY, 0xa855f7, 14, 100);
    if (evolved) {
      this.spawnShadowDecoy(startX, startY, true);
    }

    this.playerRoot.setPosition(destX, destY);
    this.shadowCritTimerMs = SHADOW_CRIT_DURATION_MS;
    this.spawnBurst(destX, destY, 0xe9d5ff, 14, 120);
    triggerMicroShake(this, 0.006, 110);

    spawnDamageNumber(this, destX, destY - 38, evolved ? 'PHANTOM SHIFT!' : 'SHADOW STEP!', {
      style: 'status',
      color: '#e9d5ff',
      fontSize: 13,
    });

    if (bestTarget && bestTarget.alive) {
      const rolled = rollDamage({
        baseDamage: (evolved ? 38 : 28) + this.activeSoul.stats.str * 1.1 + this.activeSoul.stats.agi * 0.7,
        luck: this.activeSoul.stats.luck,
        forceCrit: true,
      });
      this.damageEnemy(
        bestTarget,
        Phaser.Math.Angle.Between(destX, destY, bestTarget.container.x, bestTarget.container.y),
        rolled.damage,
        true,
      );
    }
  }

  private castStoneAegis(evolved: boolean): void {
    const amount = Math.round(
      (evolved ? 70 : 45) + this.activeSoul.stats.def * (evolved ? 2.5 : 2),
    );
    this.shield = Math.max(this.shield, amount);
    this.shieldTimerMs = 7500;
    this.shieldReflects = evolved;

    const ring = this.add
      .circle(this.playerRoot.x, this.playerRoot.y, 18, 0xfacc15, 0.25)
      .setStrokeStyle(3, 0xfef08a, 1)
      .setDepth(this.playerRoot.depth + 5);
    this.tweens.add({
      targets: ring,
      radius: evolved ? 140 : 75,
      alpha: 0,
      duration: 340,
      onComplete: () => ring.destroy(),
    });

    spawnDamageNumber(
      this,
      this.playerRoot.x,
      this.playerRoot.y - 42,
      evolved ? `AEGIS BASTION +${amount}!` : `STONE AEGIS +${amount}`,
      { style: 'shield', fontSize: 13, color: '#fef08a' },
    );

    if (evolved) {
      this.emitAegisReflectPulse();
    }
  }

  private emitAegisReflectPulse(): void {
    const px = this.playerRoot.x;
    const py = this.playerRoot.y;
    const ring = this.add
      .circle(px, py, 20, 0xfacc15, 0.28)
      .setStrokeStyle(4, 0xffffff, 0.95)
      .setDepth(py + 28);
    this.tweens.add({
      targets: ring,
      radius: 140,
      alpha: 0,
      duration: 300,
      onComplete: () => ring.destroy(),
    });
    triggerMicroShake(this, 0.007, 130);

    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (Phaser.Math.Distance.Between(px, py, e.container.x, e.container.y) <= 145) {
        const rolled = rollDamage({
          baseDamage: 24 + this.activeSoul.stats.def * 1.4,
          luck: this.activeSoul.stats.luck,
        });
        this.damageEnemy(
          e,
          Phaser.Math.Angle.Between(px, py, e.container.x, e.container.y),
          rolled.damage,
          rolled.isCrit,
        );
      }
    }
  }

  private handleRSkillInput(): void {
    if (this.dialogueOpen) return;
    this.updateAimAngle();
    const soulId = this.activeSoul.id;
    const skill = this.activeSoul.rSkill;

    if (this.rCooldownMs[soulId] > 0) return;
    if (this.mp < skill.mpCost) {
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 36, 'LOW MP', {
        style: 'mp',
        color: '#93c5fd',
        fontSize: 12,
      });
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
      hitEnemyIds: new Set<number>(),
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
    const zx = Phaser.Math.Clamp(wp.x, BORDER_THICKNESS + 52, this.worldWidth - BORDER_THICKNESS - 52);
    const zy = Phaser.Math.Clamp(wp.y, BORDER_THICKNESS + 52, this.worldHeight - BORDER_THICKNESS - 52);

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
    this.tweens.add({ targets: container, scale: 1, duration: 240, ease: 'Back.Out' });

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
  }

  private detonatePrimedInZone(zone: AetherZone): void {
    let detonatedAny = false;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.primedMs <= 0) continue;
      if (Phaser.Math.Distance.Between(zone.x, zone.y, enemy.container.x, enemy.container.y) > zone.radius + 22) {
        continue;
      }
      enemy.primedMs = 0;
      detonatedAny = true;

      const bx = enemy.container.x;
      const by = enemy.container.y;
      const ring = this.add
        .circle(bx, by, 14, 0x38bdf8, 0.35)
        .setStrokeStyle(3, 0xe0f2fe, 1)
        .setDepth(by + 32);
      this.tweens.add({
        targets: ring,
        scale: 4.5,
        alpha: 0,
        duration: 320,
        onComplete: () => ring.destroy(),
      });
      this.spawnBurst(bx, by, 0x38bdf8, 16, 130);

      for (const other of this.enemies) {
        if (!other.alive) continue;
        if (Phaser.Math.Distance.Between(bx, by, other.container.x, other.container.y) <= 88) {
          const rolled = rollDamage({
            baseDamage: 34 + this.activeSoul.stats.int * 2.1,
            luck: this.activeSoul.stats.luck,
          });
          this.damageEnemy(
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
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 34, `+${AETHER_DETONATE_MP_REFUND} MP`, {
        style: 'mp',
        fontSize: 14,
      });
      triggerMicroShake(this, 0.007, 150);
    }
  }

  private castUmbralVeil(): void {
    this.umbralStealthMs = UMBRAL_STEALTH_DURATION_MS;
    this.isInvulnerable = true;
    this.invulnTimerMs = Math.max(this.invulnTimerMs, 420);

    const startX = this.playerRoot.x;
    const startY = this.playerRoot.y;
    const endX = Phaser.Math.Clamp(
      startX + Math.cos(this.aimAngle) * 170,
      BORDER_THICKNESS + 24,
      this.worldWidth - BORDER_THICKNESS - 24,
    );
    const endY = Phaser.Math.Clamp(
      startY + Math.sin(this.aimAngle) * 170,
      BORDER_THICKNESS + 24,
      this.worldHeight - BORDER_THICKNESS - 24,
    );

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
    this.spawnBurst(endX, endY, 0xe9d5ff, 12, 110);
    triggerMicroShake(this, 0.006, 130);

    const targets = this.enemies.filter((e) => {
      if (!e.alive) return false;
      const dLine = this.pointToSegmentDistance(e.container.x, e.container.y, startX, startY, endX, endY);
      const dEnd = Phaser.Math.Distance.Between(endX, endY, e.container.x, e.container.y);
      return dLine <= 72 || dEnd <= 105;
    });
    const list = targets.length > 0 ? targets : this.enemies.filter((e) => e.alive).slice(0, 1);

    for (let hitIdx = 0; hitIdx < 3; hitIdx++) {
      this.time.delayedCall(hitIdx * 95, () => {
        for (const enemy of list) {
          if (!enemy.alive) continue;
          const sx = enemy.container.x;
          const sy = enemy.container.y;
          const ang = Phaser.Math.Angle.Between(endX, endY, sx, sy) + (hitIdx - 1) * 0.6;
          const slash = this.add
            .image(sx, sy, TEXTURES.SLASH_ARC)
            .setOrigin(0.5, 0.5)
            .setRotation(ang)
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
          this.damageEnemy(enemy, ang, rolled.damage, true);
        }
      });
    }
  }

  private castBastionStance(): void {
    const px = this.playerRoot.x;
    const py = this.playerRoot.y;
    const stored = this.kineticCharge;
    this.kineticCharge = 0;

    const gainedShield = Math.round(stored * 0.3);
    if (gainedShield > 0) {
      this.shield = Math.max(this.shield, gainedShield);
      this.shieldTimerMs = SHIELD_DURATION_MS;
      spawnDamageNumber(this, px, py - 48, `+${gainedShield} SHIELD`, {
        style: 'shield',
        fontSize: 13,
      });
    }

    const radius = 150;
    const ring = this.add
      .circle(px, py, 20, 0xf59e0b, 0.25)
      .setStrokeStyle(4, 0xfde68a, 1)
      .setDepth(py + 30);
    this.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 360,
      onComplete: () => ring.destroy(),
    });
    this.spawnBurst(px, py, 0xf59e0b, 18, 160);
    triggerMicroShake(this, 0.0085, 180);

    const aoeBase = stored + this.activeSoul.stats.def * 1.45;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (Phaser.Math.Distance.Between(px, py, enemy.container.x, enemy.container.y) <= radius + 18) {
        const rolled = rollDamage({ baseDamage: aoeBase, luck: this.activeSoul.stats.luck });
        this.damageEnemy(
          enemy,
          Phaser.Math.Angle.Between(px, py, enemy.container.x, enemy.container.y),
          rolled.damage,
          rolled.isCrit,
        );
      }
    }
  }

  private applySoul(soulId: SoulId): void {
    const nextSoul = SOULS[soulId];
    if (!nextSoul || nextSoul.id === this.activeSoul.id) return;

    this.activeSoul = nextSoul;
    this.initStats(false);

    this.resonanceStacks = 0;
    this.resonanceTimerMs = 0;
    this.shadowCritTimerMs = 0;
    this.umbralStealthMs = 0;
    this.kineticCharge = 0;
    this.shield = 0;
    this.shieldTimerMs = 0;
    this.shieldReflects = false;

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
      onComplete: () => ring.destroy(),
    });
    this.spawnBurst(this.playerRoot.x, this.playerRoot.y, nextSoul.colorNum, 12, 115);
    spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 38, nextSoul.name.toUpperCase(), {
      style: 'status',
      color: nextSoul.accentHex,
      fontSize: 13,
    });
    this.emitPlayerState();
  }

  private updateAimAngle(): void {
    const pointer = this.input.activePointer;
    const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.aimAngle = Phaser.Math.Angle.Between(this.playerRoot.x, this.playerRoot.y, wp.x, wp.y);
  }

  private updateTimers(dt: number): void {
    this.echoSystem.tickCooldowns(dt);
    if (this.portalCooldownMs > 0) this.portalCooldownMs = Math.max(0, this.portalCooldownMs - dt);
    if (this.attackCooldownMs > 0) this.attackCooldownMs = Math.max(0, this.attackCooldownMs - dt);
    if (this.dashCooldownMs > 0) this.dashCooldownMs = Math.max(0, this.dashCooldownMs - dt);
    if (this.hitIframeMs > 0) this.hitIframeMs = Math.max(0, this.hitIframeMs - dt);

    for (const id of SOUL_ORDER) {
      if (this.rCooldownMs[id] > 0) this.rCooldownMs[id] = Math.max(0, this.rCooldownMs[id] - dt);
    }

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
    if (this.shadowCritTimerMs > 0) this.shadowCritTimerMs = Math.max(0, this.shadowCritTimerMs - dt);
    if (this.umbralStealthMs > 0) this.umbralStealthMs = Math.max(0, this.umbralStealthMs - dt);

    if (this.shield > 0) {
      this.shieldTimerMs -= dt;
      if (this.shieldTimerMs <= 0) {
        this.shield = 0;
        this.shieldTimerMs = 0;
        this.shieldReflects = false;
      }
    }

    if (this.isDashing) {
      this.dashTimerMs -= dt;
      this.dashGhostTimerMs -= dt;
      if (this.dashGhostTimerMs <= 0) {
        this.dashGhostTimerMs = 34;
        this.spawnAfterimage();
      }
      if (this.dashTimerMs <= 0) this.isDashing = false;
    }

    if (this.isInvulnerable) {
      this.invulnTimerMs -= dt;
      if (this.invulnTimerMs <= 0) this.isInvulnerable = false;
    }

    // Gentle respawn in Whispering Forest if player clears the entire zone
    if (this.zoneId === 'whispering_forest') {
      const aliveCount = this.enemies.filter((e) => e.alive).length;
      if (aliveCount === 0) {
        this.enemyRespawnTimerMs += dt;
        if (this.enemyRespawnTimerMs >= 2600) {
          this.enemyRespawnTimerMs = 0;
          this.spawnForestEnemies();
          spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 44, 'Forest Stirring...', {
            style: 'status',
            color: '#c084fc',
            fontSize: 13,
          });
        }
      }
    }
  }

  private updatePortals(time: number): void {
    for (const p of this.portals) {
      p.ring.setScale(1 + Math.sin(time * 0.005) * 0.08);
      if (this.isTransitioning || this.portalCooldownMs > 0) continue;
      const dist = Phaser.Math.Distance.Between(this.playerRoot.x, this.playerRoot.y, p.x, p.y);
      if (dist <= 44) {
        this.transitionToZone(p.targetZone, p.spawnX, p.spawnY);
      }
    }
  }

  private updateFountain(dt: number): void {
    if (!this.fountainPos) return;
    const dist = Phaser.Math.Distance.Between(
      this.playerRoot.x,
      this.playerRoot.y,
      this.fountainPos.x,
      this.fountainPos.y,
    );
    if (dist <= FOUNTAIN_HEAL_RADIUS && (this.hp < this.maxHp || this.mp < this.maxMp)) {
      this.fountainHealTickMs += dt;
      if (this.fountainHealTickMs >= 450) {
        this.fountainHealTickMs = 0;
        const hpHeal = Math.min(this.maxHp - this.hp, Math.ceil(this.maxHp * 0.14));
        const mpHeal = Math.min(this.maxMp - this.mp, Math.ceil(this.maxMp * 0.18));
        this.hp += hpHeal;
        this.mp += mpHeal;
        if (hpHeal > 0) {
          spawnDamageNumber(this, this.playerRoot.x - 10, this.playerRoot.y - 26, `+${hpHeal} HP`, {
            style: 'status',
            color: '#6ee7b7',
            fontSize: 11,
          });
        }
        if (mpHeal > 0) {
          spawnDamageNumber(this, this.playerRoot.x + 14, this.playerRoot.y - 14, `+${mpHeal} MP`, {
            style: 'mp',
            fontSize: 11,
          });
        }
      }
    } else {
      this.fountainHealTickMs = 0;
    }
  }

  private updateInteractPrompts(time: number): void {
    for (const npc of this.npcs) {
      npc.body.y = -4 + Math.sin(time * 0.003 + npc.def.x * 0.01) * 1.6;
      const dist = Phaser.Math.Distance.Between(
        this.playerRoot.x,
        this.playerRoot.y,
        npc.def.x,
        npc.def.y,
      );
      npc.prompt.setVisible(!this.dialogueOpen && dist <= NPC_INTERACT_RADIUS);
    }

    for (const sh of this.shrines) {
      sh.glowRing.setScale(1 + Math.sin(time * 0.005) * 0.07);
      const dist = Phaser.Math.Distance.Between(this.playerRoot.x, this.playerRoot.y, sh.x, sh.y);
      sh.prompt.setVisible(!this.dialogueOpen && dist <= SHRINE_INTERACT_RADIUS);
    }
  }

  private getMoveInputVector(): Phaser.Math.Vector2 {
    if (this.dialogueOpen || this.isTransitioning) return new Phaser.Math.Vector2(0, 0);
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
    const moveSpeed = (154 + agi * 6.5) * stealthMult;

    if (this.isDashing) {
      const dashSpeed = 520 + agi * 8.5;
      this.playerPhysicsBody.setVelocity(this.dashDir.x * dashSpeed, this.dashDir.y * dashSpeed);
      return;
    }

    const input = this.getMoveInputVector();
    if (input.lengthSq() > 0) {
      input.normalize();
      this.playerPhysicsBody.setVelocity(input.x * moveSpeed, input.y * moveSpeed);
      this.walkAnimTime += dt * (0.011 + agi * 0.00022);
    } else {
      this.playerPhysicsBody.setVelocity(0, 0);
      this.walkAnimTime = 0;
    }
  }

  private performBasicAttack(): void {
    if (this.attackCooldownMs > 0) return;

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
      hitEnemyIds: new Set<number>(),
    });

    this.tweens.add({ targets: this.playerBlade, scaleX: 1.2, scaleY: 1.2, duration: 65, yoyo: true });
  }

  private performMeleeSlash(): void {
    this.slashSwingSide *= -1;
    const px = this.playerRoot.x;
    const py = this.playerRoot.y;
    const guaranteedCrit = this.shadowCritTimerMs > 0;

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
      onComplete: () => {
        slash.destroy();
        slashCore.destroy();
      },
    });

    let hitAny = false;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dist = Phaser.Math.Distance.Between(px, py, enemy.container.x, enemy.container.y);
      if (dist > SLASH_REACH + 22) continue;

      const ang = Phaser.Math.Angle.Between(px, py, enemy.container.x, enemy.container.y);
      if (Math.abs(Phaser.Math.Angle.Wrap(ang - this.aimAngle)) <= SLASH_HALF_ANGLE) {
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
        this.damageEnemy(enemy, ang, rolled.damage, rolled.isCrit);
        hitAny = true;
      }
    }

    if (hitAny) {
      if (guaranteedCrit) this.shadowCritTimerMs = 0;
      if (this.activeSoul.id === 'blademaster') {
        this.resonanceStacks = Math.min(RESONANCE_MAX_STACKS, this.resonanceStacks + 1);
        this.resonanceTimerMs = RESONANCE_DURATION_MS;
      }
      this.emitPlayerState();
    }
  }

  private spawnFireEmber(x: number, y: number, owner: 'player' | 'enemy', durationMs: number): void {
    const sprite = this.add
      .image(x, y, TEXTURES.FIRE_EMBER)
      .setScale(owner === 'player' ? 1.05 : 0.78)
      .setAlpha(0.85)
      .setDepth(2);
    this.fireEmbers.push({
      x,
      y,
      owner,
      remainingMs: durationMs,
      tickMs: 0,
      radius: owner === 'player' ? 30 : 22,
      sprite,
    });
  }

  private updateFireEmbers(dt: number): void {
    for (let i = this.fireEmbers.length - 1; i >= 0; i--) {
      const em = this.fireEmbers[i];
      em.remainingMs -= dt;
      em.tickMs -= dt;
      em.sprite.setAlpha(Math.min(0.85, (em.remainingMs / 700) * 0.85));

      if (em.tickMs <= 0) {
        if (em.owner === 'player') {
          let hit = false;
          for (const e of this.enemies) {
            if (!e.alive) continue;
            if (Phaser.Math.Distance.Between(em.x, em.y, e.container.x, e.container.y) <= em.radius + 16) {
              const rolled = rollDamage({
                baseDamage: 9 + this.activeSoul.stats.int * 0.45 + this.activeSoul.stats.str * 0.35,
                luck: this.activeSoul.stats.luck,
              });
              this.damageEnemy(e, 0, rolled.damage, rolled.isCrit);
              hit = true;
            }
          }
          em.tickMs = hit ? 380 : 120;
        } else {
          if (Phaser.Math.Distance.Between(em.x, em.y, this.playerRoot.x, this.playerRoot.y) <= em.radius + 10) {
            this.damagePlayer(10);
            em.tickMs = 600;
          } else {
            em.tickMs = 150;
          }
        }
      }

      if (em.remainingMs <= 0) {
        em.sprite.destroy();
        this.fireEmbers.splice(i, 1);
      }
    }
  }

  private spawnEchoFragment(echoId: EchoId, x: number, y: number, amount: number): void {
    const def = ECHOES[echoId];
    const ring = this.add
      .circle(x, y, 16, def.colorNum, 0.2)
      .setStrokeStyle(1.5, def.accentNum, 0.85)
      .setDepth(y - 1);
    const sprite = this.add
      .image(x, y, TEXTURES.ECHO_FRAGMENT)
      .setTint(def.colorNum)
      .setDepth(y + 10);

    this.fragments.push({
      echoId,
      amount,
      x,
      y,
      sprite,
      ring,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  private updateFragments(dt: number, time: number): void {
    for (let i = this.fragments.length - 1; i >= 0; i--) {
      const f = this.fragments[i];
      const dist = Phaser.Math.Distance.Between(f.x, f.y, this.playerRoot.x, this.playerRoot.y);
      if (dist <= 110) {
        const pull = (260 * dt) / 1000;
        const ang = Phaser.Math.Angle.Between(f.x, f.y, this.playerRoot.x, this.playerRoot.y);
        f.x += Math.cos(ang) * pull;
        f.y += Math.sin(ang) * pull;
      }
      f.sprite.setPosition(f.x, f.y + Math.sin(time * 0.006 + f.bobPhase) * 4);
      f.ring.setPosition(f.x, f.y).setScale(1 + Math.sin(time * 0.005 + f.bobPhase) * 0.1);

      if (dist <= 28) {
        this.collectEchoFragment(f.echoId, f.amount);
        f.sprite.destroy();
        f.ring.destroy();
        this.fragments.splice(i, 1);
      }
    }
  }

  private collectEchoFragment(echoId: EchoId, amount: number): void {
    const def = ECHOES[echoId];
    if (!this.echoSystem.isUnlocked(echoId)) {
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 34, `${def.shortName} Shard (Locked)`, {
        style: 'status',
        color: def.accentHex,
        fontSize: 11,
      });
      // Still grant a small resonance boost to equipped Q echo so kills always reward progress
      const qEcho = this.echoSystem.getSlotEcho('Q');
      if (qEcho) {
        const res = this.echoSystem.addSync(qEcho, 10);
        if (res.justEvolved) this.onEchoEvolved(qEcho);
      }
      this.emitPlayerState();
      return;
    }

    const res = this.echoSystem.addSync(echoId, amount);
    spawnDamageNumber(
      this,
      this.playerRoot.x,
      this.playerRoot.y - 34,
      `+${amount}% ${def.shortName} Sync`,
      { style: 'status', color: def.accentHex, fontSize: 12 },
    );

    if (res.justEvolved) {
      this.onEchoEvolved(echoId);
    }
    this.emitPlayerState();
  }

  private onEchoEvolved(echoId: EchoId): void {
    const def = ECHOES[echoId];
    triggerMicroShake(this, 0.009, 200);
    const ring = this.add
      .circle(this.playerRoot.x, this.playerRoot.y, 16, def.colorNum, 0.28)
      .setStrokeStyle(4, 0xfef08a, 1)
      .setDepth(this.playerRoot.depth + 8);
    this.tweens.add({
      targets: ring,
      radius: 135,
      alpha: 0,
      duration: 500,
      onComplete: () => ring.destroy(),
    });
    this.spawnBurst(this.playerRoot.x, this.playerRoot.y, def.colorNum, 22, 165);

    EventBus.emit('notification:push', {
      id: this.notificationId++,
      kicker: 'ECHO EVOLVED — 100% SYNC',
      title: `${def.evolvedSkill.name}!`,
      body: `${def.name} evolved: ${def.evolvedSkill.shortDesc}`,
      accent: '#fde047',
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.lifeMs -= dt;
      p.sprite.x += (p.vx * dt) / 1000;
      p.sprite.y += (p.vy * dt) / 1000;
      p.sprite.setDepth(p.sprite.y + 25);

      if (p.kind === 'severingWave') p.sprite.setAlpha(Math.min(1, p.lifeMs / 240));

      let remove =
        p.lifeMs <= 0 ||
        p.sprite.x < BORDER_THICKNESS ||
        p.sprite.x > this.worldWidth - BORDER_THICKNESS ||
        p.sprite.y < BORDER_THICKNESS ||
        p.sprite.y > this.worldHeight - BORDER_THICKNESS;

      if (!remove) {
        for (const e of this.enemies) {
          if (!e.alive || p.hitEnemyIds.has(e.id)) continue;
          if (Phaser.Math.Distance.Between(p.sprite.x, p.sprite.y, e.container.x, e.container.y) <= p.radius + 20) {
            p.hitEnemyIds.add(e.id);
            const rolled = rollDamage({ baseDamage: p.damage, luck: this.activeSoul.stats.luck });
            this.damageEnemy(e, Math.atan2(p.vy, p.vx), rolled.damage, rolled.isCrit);
            if (p.kind === 'arcaneBolt') {
              e.primedMs = PRIMER_DURATION_MS;
              this.spawnBurst(e.container.x, e.container.y, 0x38bdf8, 6, 80);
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
      z.outerRing.setScale(1 + Math.sin(time * 0.008) * 0.04);
      if (z.remainingMs < 600) z.container.setAlpha(Math.max(0, z.remainingMs / 600));
      if (Phaser.Math.Distance.Between(z.x, z.y, this.playerRoot.x, this.playerRoot.y) <= z.radius) {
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

  private spawnShadowDecoy(x: number, y: number, explosive: boolean): void {
    const ghost = this.add.image(0, -4, TEXTURES.PLAYER_BODY).setTint(0xa855f7).setAlpha(0.7);
    const core = this.add.image(0, -4, TEXTURES.PLAYER_CORE).setAlpha(0.7);
    const ring = this.add
      .circle(0, 12, 22, explosive ? 0xc084fc : 0xa855f7, 0.16)
      .setStrokeStyle(2, explosive ? 0xfef08a : 0xe9d5ff, 0.85);
    const container = this.add.container(x, y, [ring, ghost, core]).setDepth(y - 2);
    this.shadowDecoys.push({
      x,
      y,
      remainingMs: explosive ? 950 : DECOY_DURATION_MS,
      explosive,
      container,
      ring,
    });
  }

  private updateDecoys(dt: number, time: number): void {
    for (let i = this.shadowDecoys.length - 1; i >= 0; i--) {
      const d = this.shadowDecoys[i];
      d.remainingMs -= dt;
      d.ring.setScale(1 + Math.sin(time * 0.012) * 0.1);
      if (d.remainingMs < 400) d.container.setAlpha(Math.max(0, d.remainingMs / 400));

      if (d.remainingMs <= 0) {
        if (d.explosive) {
          const ring = this.add
            .circle(d.x, d.y, 18, 0xa855f7, 0.4)
            .setStrokeStyle(4, 0xfef08a, 1)
            .setDepth(d.y + 30);
          this.tweens.add({
            targets: ring,
            radius: 118,
            alpha: 0,
            duration: 280,
            onComplete: () => ring.destroy(),
          });
          this.spawnBurst(d.x, d.y, 0xc084fc, 18, 150);
          triggerMicroShake(this, 0.007, 130);
          for (const e of this.enemies) {
            if (!e.alive) continue;
            if (Phaser.Math.Distance.Between(d.x, d.y, e.container.x, e.container.y) <= 122) {
              const rolled = rollDamage({
                baseDamage: 42 + this.activeSoul.stats.agi * 1.1,
                luck: this.activeSoul.stats.luck,
                forceCrit: true,
              });
              this.damageEnemy(
                e,
                Phaser.Math.Angle.Between(d.x, d.y, e.container.x, e.container.y),
                rolled.damage,
                true,
              );
            }
          }
        } else {
          this.spawnBurst(d.x, d.y, 0xa855f7, 8, 70);
        }
        d.container.destroy();
        this.shadowDecoys.splice(i, 1);
      }
    }
  }

  private damageEnemy(enemy: EnemyEntity, hitAngle: number, damage: number, isCrit: boolean): void {
    if (!enemy.alive) return;
    enemy.hp = Math.max(0, enemy.hp - damage);
    const ratio = enemy.hp / enemy.maxHp;
    enemy.hpFill.scaleX = ratio;

    spawnDamageNumber(
      this,
      enemy.container.x,
      enemy.container.y - 28,
      isCrit ? `${damage}!` : `${damage}`,
      { style: isCrit ? 'crit' : 'normal' },
    );

    if (isCrit) triggerMicroShake(this, 0.006, 95);
    this.spawnBurst(
      enemy.container.x,
      enemy.container.y - 2,
      isCrit ? 0xfbbf24 : this.activeSoul.accentNum,
      isCrit ? 11 : 6,
      isCrit ? 128 : 95,
    );

    if (enemy.hp <= 0) {
      this.defeatEnemy(enemy);
      return;
    }

    enemy.flash.setAlpha(0.95);
    this.tweens.add({ targets: enemy.flash, alpha: 0, duration: 130 });
    enemy.hitTween?.stop();
    enemy.container.setPosition(
      Phaser.Math.Clamp(enemy.container.x + Math.cos(hitAngle) * 10, BORDER_THICKNESS + 24, this.worldWidth - BORDER_THICKNESS - 24),
      Phaser.Math.Clamp(enemy.container.y + Math.sin(hitAngle) * 8, BORDER_THICKNESS + 24, this.worldHeight - BORDER_THICKNESS - 24),
    );
    enemy.sprite.setScale(1.22, 0.78);
    enemy.hitTween = this.tweens.add({
      targets: enemy.sprite,
      scaleX: 1,
      scaleY: 1,
      duration: 160,
      ease: 'Back.Out',
    });
  }

  private defeatEnemy(enemy: EnemyEntity): void {
    enemy.alive = false;
    enemy.hitTween?.stop();
    enemy.telegraphGfx.clear();

    const sx = enemy.container.x;
    const sy = enemy.container.y;
    const burstColor =
      enemy.kind === 'flame_wolf' ? 0xf97316 : enemy.kind === 'shadow_stalker' ? 0xa855f7 : 0x4ade80;
    this.spawnBurst(sx, sy, burstColor, 16, 145);

    this.tweens.add({
      targets: enemy.container,
      scaleX: 1.35,
      scaleY: 0.2,
      alpha: 0,
      duration: 180,
      onComplete: () => enemy.container.setVisible(false),
    });

    const xpGain = enemy.kind === 'slime' ? 35 : 48;
    const goldGain = enemy.kind === 'slime' ? 20 : 32;
    this.xp += xpGain;
    this.gold += goldGain;
    this.forestKills += 1;

    spawnDamageNumber(this, sx - 12, sy - 20, `+${xpGain} XP`, { style: 'xp' });
    spawnDamageNumber(this, sx + 16, sy - 6, `+${goldGain}g`, { style: 'gold' });

    // Echo Fragment drops!
    if (enemy.kind === 'flame_wolf') {
      this.spawnEchoFragment('flame_wolf', sx, sy, ECHOES.flame_wolf.fragmentGain);
    } else if (enemy.kind === 'shadow_stalker') {
      this.spawnEchoFragment('shadow_stalker', sx, sy, ECHOES.shadow_stalker.fragmentGain);
    } else if (this.echoSystem.isUnlocked('ancient_guardian')) {
      this.spawnEchoFragment('ancient_guardian', sx, sy, ECHOES.ancient_guardian.fragmentGain);
    }

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(this.xpToNext * 1.35);
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      this.playLevelUpFx();
    }

    this.emitPlayerState();
    this.emitQuestState();
  }

  private damagePlayer(rawDamage: number): void {
    if (this.isInvulnerable || this.hitIframeMs > 0 || this.umbralStealthMs > 0) return;
    this.hitIframeMs = 520;
    const mitigated = mitigateIncomingDamage(rawDamage, this.activeSoul.stats.def);

    if (this.activeSoul.id === 'warden') {
      const cap = getMaxKineticCharge(this.maxHp);
      this.kineticCharge = Math.min(cap, this.kineticCharge + Math.round(rawDamage));
    }

    let remaining = mitigated;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 34, `BLOCKED ${absorbed}`, {
        style: 'shield',
      });
      if (this.shieldReflects) {
        this.emitAegisReflectPulse();
      }
      if (this.shield <= 0) this.shieldReflects = false;
    }

    if (remaining > 0) {
      this.hp = Math.max(0, this.hp - remaining);
      spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 26, `-${remaining}`, {
        style: 'playerHit',
      });
      triggerMicroShake(this, 0.007, 120);
      this.spawnBurst(this.playerRoot.x, this.playerRoot.y, 0xfb7185, 8, 95);
    }

    if (this.hp <= 0) {
      this.hp = this.maxHp;
      this.mp = this.maxMp;
      this.loadZone('eldoria_village', 640, 625);
      EventBus.emit('notification:push', {
        id: this.notificationId++,
        kicker: 'RIFT WARD RESCUE',
        title: 'Returned to Eldoria',
        body: 'Mira restored your vitality beside the Rift Ward fountain.',
        accent: '#34d399',
      });
    }
    this.emitPlayerState();
  }

  private playLevelUpFx(): void {
    const ring = this.add
      .circle(this.playerRoot.x, this.playerRoot.y, 12, 0xfde047, 0.25)
      .setStrokeStyle(3, 0xfef08a, 1)
      .setDepth(this.playerRoot.depth + 5);
    this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 550, onComplete: () => ring.destroy() });
    this.spawnBurst(this.playerRoot.x, this.playerRoot.y, 0xfde047, 18, 160);
    spawnDamageNumber(this, this.playerRoot.x, this.playerRoot.y - 42, `LEVEL ${this.level}!`, {
      style: 'status',
      color: '#fef08a',
      fontSize: 16,
    });
  }

  private getEnemyTarget(): { x: number; y: number } | null {
    if (this.shadowDecoys.length > 0) {
      return { x: this.shadowDecoys[0].x, y: this.shadowDecoys[0].y };
    }
    if (this.umbralStealthMs > 0) return null;
    return { x: this.playerRoot.x, y: this.playerRoot.y };
  }

  private updateEnemies(dt: number, time: number): void {
    const target = this.getEnemyTarget();

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      if (enemy.primedMs > 0) {
        enemy.primedMs = Math.max(0, enemy.primedMs - dt);
        enemy.primeMark.setAlpha(0.92).setRotation(time * 0.005);
      } else {
        enemy.primeMark.setAlpha(0);
      }

      const sx = enemy.container.x;
      const sy = enemy.container.y;
      enemy.telegraphGfx.clear();

      if (enemy.aiState === 'idle') {
        enemy.sprite.clearTint().setAlpha(1);
        if (!enemy.hitTween?.isPlaying()) {
          const b = Math.sin(time * 0.004 + enemy.breathPhase);
          enemy.sprite.setScale(1 + b * 0.04, 1 - b * 0.05);
        }

        if (target) {
          const dist = Phaser.Math.Distance.Between(sx, sy, target.x, target.y);
          const aggroRange =
            enemy.kind === 'flame_wolf' ? 280 : enemy.kind === 'shadow_stalker' ? 265 : 220;

          if (dist <= aggroRange) {
            if (enemy.kind === 'shadow_stalker') {
              // Shadow Stalker vanishes for 1.2s and blinks behind the player!
              enemy.aiState = 'vanish';
              enemy.stateTimerMs = 1200;
              enemy.container.setAlpha(0.2);
              this.spawnBurst(sx, sy, 0xa855f7, 10, 85);
            } else {
              enemy.aiState = 'telegraph';
              enemy.stateTimerMs = enemy.kind === 'flame_wolf' ? 620 : 700;
              const ang = Phaser.Math.Angle.Between(sx, sy, target.x, target.y);
              enemy.lungeDirX = Math.cos(ang);
              enemy.lungeDirY = Math.sin(ang);
              enemy.lungeHasHitPlayer = false;
              enemy.emberTickMs = 0;
            }
          }
        }
      } else if (enemy.aiState === 'vanish') {
        enemy.stateTimerMs -= dt;
        if (enemy.stateTimerMs <= 0) {
          // Blink behind player!
          const tx = target ? target.x : this.playerRoot.x;
          const ty = target ? target.y : this.playerRoot.y;
          const behindAng = this.aimAngle + Math.PI;
          const bx = Phaser.Math.Clamp(tx + Math.cos(behindAng) * 48, BORDER_THICKNESS + 24, this.worldWidth - BORDER_THICKNESS - 24);
          const by = Phaser.Math.Clamp(ty + Math.sin(behindAng) * 48, BORDER_THICKNESS + 24, this.worldHeight - BORDER_THICKNESS - 24);
          enemy.container.setPosition(bx, by).setAlpha(1);
          this.spawnBurst(bx, by, 0xc084fc, 12, 95);
          enemy.aiState = 'telegraph';
          enemy.stateTimerMs = 460;
          const ang = Phaser.Math.Angle.Between(bx, by, tx, ty);
          enemy.lungeDirX = Math.cos(ang);
          enemy.lungeDirY = Math.sin(ang);
          enemy.lungeHasHitPlayer = false;
        }
      } else if (enemy.aiState === 'telegraph') {
        enemy.stateTimerMs -= dt;
        const maxT =
          enemy.kind === 'flame_wolf' ? 620 : enemy.kind === 'shadow_stalker' ? 460 : 700;
        const progress = 1 - Math.max(0, enemy.stateTimerMs / maxT);

        const warnColor =
          enemy.kind === 'flame_wolf' ? 0xf97316 : enemy.kind === 'shadow_stalker' ? 0xc084fc : 0xef4444;
        enemy.sprite.setTint(warnColor);
        enemy.sprite.setScale(1 + progress * 0.2, 1 - progress * 0.22);

        const lungeLen = enemy.kind === 'flame_wolf' ? 165 : enemy.kind === 'shadow_stalker' ? 88 : 108;
        const angle = Math.atan2(enemy.lungeDirY, enemy.lungeDirX);
        const gfx = enemy.telegraphGfx;
        gfx.fillStyle(warnColor, 0.16 + progress * 0.22);
        gfx.fillCircle(sx, sy + 8, 28 + progress * 8);
        gfx.lineStyle(2, warnColor, 0.8);
        gfx.strokeCircle(sx, sy + 8, 28 + progress * 8);

        const ex = sx + Math.cos(angle) * lungeLen;
        const ey = sy + 8 + Math.sin(angle) * lungeLen;
        const px = -Math.sin(angle) * (enemy.kind === 'flame_wolf' ? 12 : 16);
        const py = Math.cos(angle) * (enemy.kind === 'flame_wolf' ? 12 : 16);
        gfx.fillStyle(warnColor, 0.22 + progress * 0.26);
        gfx.fillPoints(
          [
            { x: sx + px, y: sy + 8 + py },
            { x: ex + px * 0.65, y: ey + py * 0.65 },
            { x: ex + Math.cos(angle) * 16, y: ey + Math.sin(angle) * 16 },
            { x: ex - px * 0.65, y: ey - py * 0.65 },
            { x: sx - px, y: sy + 8 - py },
          ],
          true,
        );

        if (enemy.stateTimerMs <= 0) {
          enemy.aiState = 'lunge';
          enemy.stateTimerMs = enemy.kind === 'flame_wolf' ? 300 : 220;
          enemy.sprite.setScale(1.18, 0.84);
        }
      } else if (enemy.aiState === 'lunge') {
        enemy.stateTimerMs -= dt;
        const speed = enemy.kind === 'flame_wolf' ? 540 : enemy.kind === 'shadow_stalker' ? 430 : 420;
        enemy.container.x = Phaser.Math.Clamp(
          enemy.container.x + (enemy.lungeDirX * speed * dt) / 1000,
          BORDER_THICKNESS + 24,
          this.worldWidth - BORDER_THICKNESS - 24,
        );
        enemy.container.y = Phaser.Math.Clamp(
          enemy.container.y + (enemy.lungeDirY * speed * dt) / 1000,
          BORDER_THICKNESS + 24,
          this.worldHeight - BORDER_THICKNESS - 24,
        );
        enemy.sprite.setFlipX(enemy.lungeDirX < 0);

        if (enemy.kind === 'flame_wolf') {
          enemy.emberTickMs -= dt;
          if (enemy.emberTickMs <= 0) {
            enemy.emberTickMs = 85;
            this.spawnFireEmber(enemy.container.x, enemy.container.y + 8, 'enemy', 1800);
          }
        }

        if (!enemy.lungeHasHitPlayer) {
          const d = Phaser.Math.Distance.Between(
            enemy.container.x,
            enemy.container.y,
            this.playerRoot.x,
            this.playerRoot.y,
          );
          if (d <= 38) {
            enemy.lungeHasHitPlayer = true;
            const rawDmg = enemy.kind === 'flame_wolf' ? 26 : enemy.kind === 'shadow_stalker' ? 28 : 22;
            this.damagePlayer(rawDmg);
          }
        }

        if (enemy.stateTimerMs <= 0) {
          enemy.aiState = 'recover';
          enemy.stateTimerMs = enemy.kind === 'flame_wolf' ? 850 : 950;
          enemy.sprite.clearTint().setScale(1, 1);
        }
      } else if (enemy.aiState === 'recover') {
        enemy.stateTimerMs -= dt;
        enemy.container.x = Phaser.Math.Linear(enemy.container.x, enemy.homeX, 0.015);
        enemy.container.y = Phaser.Math.Linear(enemy.container.y, enemy.homeY, 0.015);
        if (enemy.stateTimerMs <= 0) enemy.aiState = 'idle';
      }

      enemy.container.setDepth(enemy.container.y);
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

    if (this.shield > 0) {
      this.shieldBubble.setVisible(true);
      this.shieldBubble.setStrokeStyle(2.5, this.shieldReflects ? 0xfef08a : 0xffffff, 0.95);
      this.shieldBubble.setScale(1 + Math.sin(time * 0.008) * 0.04);
    } else {
      this.shieldBubble.setVisible(false);
    }

    this.passiveOrbGfx.clear();
    if (this.activeSoul.id === 'blademaster' && this.resonanceStacks > 0) {
      for (let i = 0; i < this.resonanceStacks; i++) {
        const a = time * 0.003 + (Math.PI * 2 * i) / this.resonanceStacks;
        this.passiveOrbGfx.fillStyle(this.resonanceStacks >= 5 ? 0xfde047 : 0xf87171, 0.95);
        this.passiveOrbGfx.fillCircle(Math.cos(a) * 28, Math.sin(a) * 16 + 10, 3.5);
      }
    } else if (this.shadowCritTimerMs > 0) {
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
    this.aimDot.setPosition(Math.cos(this.aimAngle) * 33, Math.sin(this.aimAngle) * 33);
    this.playerAura.setScale(1 + Math.sin(time * 0.005) * 0.06);

    if (this.dashCooldownMs > 0) {
      this.dashBarBg.setVisible(true);
      this.dashBarFill.setVisible(true);
      this.dashBarFill.scaleX = 1 - this.dashCooldownMs / DASH_COOLDOWN_MS;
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
    this.tweens.add({ targets: ghost, alpha: 0, scale: 0.85, duration: 210, onComplete: () => ghost.destroy() });
  }

  private spawnBurst(x: number, y: number, color: number, count: number, speed: number): void {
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
        const primedCount = this.enemies.filter((s) => s.alive && s.primedMs > 0).length;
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
      zoneId: this.zoneId,
      zoneName: this.zoneId === 'eldoria_village' ? 'Eldoria Village' : 'Whispering Forest',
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
      echoSlots: {
        Q: this.echoSystem.getSlotHudState('Q'),
        E: this.echoSystem.getSlotHudState('E'),
      },
      echoes: this.echoSystem.getAllSummaries(),
    };
    EventBus.emit('player:state', state);
  }

  private emitQuestState(): void {
    const unlocked = this.echoSystem.getUnlockedCount();
    const quest: QuestState =
      unlocked < 3
        ? {
            id: 'echoes-of-forest',
            title: 'Echoes of the Forest',
            description: 'Enter the East Gate and attune both Resonant Shrines.',
            objectiveLabel: 'Echoes Discovered',
            progress: unlocked,
            target: 3,
            completed: false,
          }
        : {
            id: 'echoes-mastered',
            title: 'Echoes of the Forest',
            description: 'Gather Echo Fragments to evolve your Echoes at 100% Sync.',
            objectiveLabel: 'Forest Foes Defeated',
            progress: this.forestKills,
            target: Math.max(5, this.forestKills),
            completed: true,
          };
    EventBus.emit('quest:update', quest);
  }
}
