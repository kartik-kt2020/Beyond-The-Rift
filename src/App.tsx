import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createGame } from './game/createGame';
import {
  EventBus,
  type DialoguePayload,
  type NotificationPayload,
  type PlayerHudState,
  type QuestState,
  type ZoneBannerPayload,
} from './game/core/EventBus';
import { ECHOES, type EchoId, type EchoSlotKey } from './game/data/echoes';
import { ITEMS } from './game/data/items';
import {
  DEFAULT_SOUL_ID,
  SOULS,
  SOUL_ORDER,
  type SoulId,
} from './game/data/souls';
import { ProgressionSystem, type AttributeKey } from './game/systems/ProgressionSystem';
import { CharacterModal } from './ui/components/CharacterModal';
import { DialogueBox } from './ui/components/DialogueBox';

const initialSoul = SOULS[DEFAULT_SOUL_ID];
const initProg = new ProgressionSystem();
const initDerived = initProg.computeDerived(initialSoul.stats, { atk: 6, def: 2 });
const flameDef = ECHOES.flame_wolf;

const INITIAL_PLAYER_STATE: PlayerHudState = {
  zoneId: 'eldoria_village',
  zoneName: 'Eldoria Village',
  soulId: initialSoul.id,
  soulName: initialSoul.name,
  soulTitle: initialSoul.title,
  soulColor: initialSoul.colorHex,
  soulAccent: initialSoul.accentHex,
  basicName: initialSoul.basicName,
  level: 1,
  hp: initDerived.maxHp,
  maxHp: initDerived.maxHp,
  shield: 0,
  mp: initDerived.maxMp,
  maxMp: initDerived.maxMp,
  xp: 0,
  xpToNext: 100,
  gold: 60,
  unspentPoints: 0,
  allocated: { str: 0, agi: 0, int: 0, luck: 0, def: 0 },
  stats: { ...initDerived.totalStats },
  derived: initDerived,
  dashCooldownRemaining: 0,
  dashCooldownTotal: 1.2,
  isDashing: false,
  isStealthed: false,
  inAetherZone: false,
  rSkillName: initialSoul.rSkill.name,
  rSkillMpCost: initialSoul.rSkill.mpCost,
  rSkillCooldownRemaining: 0,
  rSkillCooldownTotal: initialSoul.rSkill.cooldownSec,
  passive: {
    name: initialSoul.passiveName,
    label: 'Resonance Stacks',
    valueText: '0 / 5',
    progress: 0,
    active: false,
    accent: initialSoul.accentHex,
    stacks: 0,
    maxStacks: 5,
  },
  echoSlots: {
    Q: {
      slot: 'Q',
      echoId: 'flame_wolf',
      lockedByLevel: false,
      name: flameDef.shortName,
      skillName: flameDef.baseSkill.name,
      mpCost: flameDef.baseSkill.mpCost,
      cooldownRemaining: 0,
      cooldownTotal: flameDef.baseSkill.cooldownSec,
      syncPercent: 0,
      evolved: false,
      color: flameDef.colorHex,
      accent: flameDef.accentHex,
      shortDesc: flameDef.baseSkill.shortDesc,
    },
    E: {
      slot: 'E',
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
    },
    X: {
      slot: 'X',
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
    },
  },
  echoes: [
    {
      id: 'flame_wolf',
      shortName: 'Flame Wolf',
      unlocked: true,
      syncPercent: 0,
      evolved: false,
      equippedSlot: 'Q',
      color: ECHOES.flame_wolf.colorHex,
      accent: ECHOES.flame_wolf.accentHex,
    },
    {
      id: 'shadow_stalker',
      shortName: 'Shadow Stalker',
      unlocked: false,
      syncPercent: 0,
      evolved: false,
      equippedSlot: null,
      color: ECHOES.shadow_stalker.colorHex,
      accent: ECHOES.shadow_stalker.accentHex,
    },
    {
      id: 'ancient_guardian',
      shortName: 'Ancient Guardian',
      unlocked: false,
      syncPercent: 0,
      evolved: false,
      equippedSlot: null,
      color: ECHOES.ancient_guardian.colorHex,
      accent: ECHOES.ancient_guardian.accentHex,
    },
  ],
  thirdEchoUnlocked: false,
  inventory: {
    equipped: {
      weapon: ITEMS.rusted_iron_blade,
      armor: ITEMS.travelers_tunic,
      accessory: null,
    },
    bag: [
      { item: ITEMS.healing_draught, count: 2 },
      { item: ITEMS.mana_vial, count: 2 },
    ],
    healingDraughtCount: 2,
    manaVialCount: 2,
  },
  boss: null,
};

const INITIAL_QUEST_STATE: QuestState = {
  id: 'slay-ancient-guardian',
  title: 'The Ancient Guardian',
  description: 'Cross the East Gate to Whispering Forest and clear the NE Rift Arena.',
  objectiveLabel: 'Boss Defeated',
  progress: 0,
  target: 1,
  completed: false,
};

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [player, setPlayer] = useState<PlayerHudState>(INITIAL_PLAYER_STATE);
  const [quest, setQuest] = useState<QuestState>(INITIAL_QUEST_STATE);
  const [dialogue, setDialogue] = useState<DialoguePayload | null>(null);
  const [charOpen, setCharOpen] = useState(false);
  const [zoneBanner, setZoneBanner] = useState<ZoneBannerPayload | null>(null);
  const [notification, setNotification] = useState<NotificationPayload | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const notifTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'c' || k === 'i') {
        setCharOpen((prev) => !prev);
      } else if (k === 'escape') {
        setCharOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const unsubPlayer = EventBus.on('player:state', (nextState) => setPlayer(nextState));
    const unsubQuest = EventBus.on('quest:update', (nextQuest) => setQuest(nextQuest));
    const unsubDialogueOpen = EventBus.on('dialogue:open', (payload) => setDialogue(payload));
    const unsubDialogueClose = EventBus.on('dialogue:close', () => setDialogue(null));
    const unsubZone = EventBus.on('zone:enter', (banner) => {
      setZoneBanner(banner);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = window.setTimeout(() => setZoneBanner(null), 2900);
    });
    const unsubNotif = EventBus.on('notification:push', (notif) => {
      setNotification(notif);
      if (notifTimerRef.current) window.clearTimeout(notifTimerRef.current);
      notifTimerRef.current = window.setTimeout(() => setNotification(null), 4400);
    });

    const container = hostRef.current;
    if (!container) {
      return () => {
        unsubPlayer();
        unsubQuest();
        unsubDialogueOpen();
        unsubDialogueClose();
        unsubZone();
        unsubNotif();
      };
    }

    const game = createGame(container);
    EventBus.emit('hud:request-sync');

    return () => {
      unsubPlayer();
      unsubQuest();
      unsubDialogueOpen();
      unsubDialogueClose();
      unsubZone();
      unsubNotif();
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (notifTimerRef.current) window.clearTimeout(notifTimerRef.current);
      game.destroy(true);
    };
  }, []);

  const handleSelectSoul = (soulId: SoulId) => EventBus.emit('soul:select', { soulId });
  const handleCloseDialogue = () => EventBus.emit('dialogue:close');
  const handleRespawn = () => EventBus.emit('slimes:respawn');
  const handleSpendPoint = (attr: AttributeKey) => EventBus.emit('attr:spend', { attr });
  const handleEquipItem = (itemId: string) => EventBus.emit('item:equip', { itemId });
  const handleUseItem = (itemId: string) => EventBus.emit('item:use', { itemId });
  const handleBuyItem = (itemId: string) => EventBus.emit('item:buy', { itemId });
  const handleEquipEcho = (slot: EchoSlotKey, echoId: EchoId) =>
    EventBus.emit('echo:equip', { slot, echoId });

  const hpPct = player.maxHp > 0 ? Math.min(100, (player.hp / player.maxHp) * 100) : 0;
  const shieldPct = player.maxHp > 0 ? Math.min(100, (player.shield / player.maxHp) * 100) : 0;
  const mpPct = player.maxMp > 0 ? Math.min(100, (player.mp / player.maxMp) * 100) : 0;
  const xpPct = player.xpToNext > 0 ? Math.min(100, (player.xp / player.xpToNext) * 100) : 0;

  const dashCdPct =
    player.dashCooldownTotal > 0
      ? Math.min(100, (player.dashCooldownRemaining / player.dashCooldownTotal) * 100)
      : 0;
  const rCdPct =
    player.rSkillCooldownTotal > 0
      ? Math.min(100, (player.rSkillCooldownRemaining / player.rSkillCooldownTotal) * 100)
      : 0;
  const rLowMp = player.mp < player.rSkillMpCost;
  const rReady = player.rSkillCooldownRemaining <= 0 && !rLowMp;

  const statusVars = {
    '--soul-color': player.soulColor,
    '--soul-accent': player.soulAccent,
  } as CSSProperties;

  const passiveVars = { '--passive-accent': player.passive.accent } as CSSProperties;
  const boss = player.boss?.active ? player.boss : null;
  const bossHpPct = boss ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;

  return (
    <div className="app-shell">
      <div ref={hostRef} className="game-canvas-host" aria-label="Beyond the Rift World" />

      <div className="hud-layer">
        <div className="hud-top-row">
          {/* Top-Left Soul Status Panel */}
          <section className="hud-panel status-panel" style={statusVars}>
            <div className="status-header">
              <div className="soul-identity">
                <div className="soul-crest" aria-hidden="true">
                  <div className="soul-crest-diamond" />
                </div>
                <div>
                  <div className="soul-name">{player.soulName}</div>
                  <div className="soul-title">{player.zoneName}</div>
                </div>
              </div>
              <div className="level-badge">LV. {player.level}</div>
            </div>

            <div className="meter-group">
              <div className="meter-row">
                <div className="meter-labels">
                  <span>
                    HP
                    {player.shield > 0 && <span className="shield-tag">+{player.shield} SHD</span>}
                  </span>
                  <span>
                    {player.hp} / {player.maxHp}
                  </span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill hp" style={{ width: `${hpPct}%` }} />
                  {player.shield > 0 && (
                    <div className="meter-fill shield" style={{ width: `${shieldPct}%` }} />
                  )}
                </div>
              </div>

              <div className="meter-row">
                <div className="meter-labels">
                  <span>MP</span>
                  <span>
                    {player.mp} / {player.maxMp}
                  </span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill mp" style={{ width: `${mpPct}%` }} />
                </div>
              </div>

              <div className="meter-row">
                <div className="meter-labels">
                  <span>XP</span>
                  <span>
                    {player.xp} / {player.xpToNext}
                  </span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill xp" style={{ width: `${xpPct}%` }} />
                </div>
              </div>
            </div>

            <div className="status-footer">
              <span className="resource-pill">
                <span className="gold-dot" aria-hidden="true" />
                <span className="gold-value">{player.gold} Gold</span>
              </span>
              <button
                type="button"
                className={`char-toggle-btn ${player.unspentPoints > 0 ? 'has-pts' : ''}`}
                onClick={() => setCharOpen((v) => !v)}
              >
                Gear [C/I]{player.unspentPoints > 0 ? ` +${player.unspentPoints}` : ''}
              </button>
            </div>
          </section>

          {/* Center Boss Bar / Zone Banner / Toast */}
          <div className="hud-center-banners">
            {boss && (
              <div className={`hud-panel boss-bar-panel phase-${boss.phase}`}>
                <div className="boss-bar-header">
                  <div>
                    <div className="boss-name">{boss.name}</div>
                    <div className="boss-phase-label">{boss.phaseLabel}</div>
                  </div>
                  <div className="boss-right-meta">
                    {boss.barrierActive && (
                      <span className="boss-barrier-tag">RIFT BARRIER • 3× SKILL DMG</span>
                    )}
                    <span className="boss-hp-text">
                      {boss.hp} / {boss.maxHp}
                    </span>
                  </div>
                </div>
                <div className="boss-hp-track">
                  <div className="boss-hp-fill" style={{ width: `${bossHpPct}%` }} />
                </div>
              </div>
            )}

            {zoneBanner && (
              <div
                key={zoneBanner.zoneId}
                className="zone-banner"
                style={{ '--banner-accent': zoneBanner.accent } as CSSProperties}
              >
                <div className="zone-banner-title">{zoneBanner.title}</div>
                <div className="zone-banner-subtitle">{zoneBanner.subtitle}</div>
              </div>
            )}

            {notification && (
              <div
                key={notification.id}
                className="hud-panel echo-toast"
                style={{ '--toast-accent': notification.accent } as CSSProperties}
              >
                <div className="echo-toast-kicker">{notification.kicker}</div>
                <div className="echo-toast-title">{notification.title}</div>
                <div className="echo-toast-body">{notification.body}</div>
              </div>
            )}
          </div>

          {/* Top-Right Quest Panel */}
          <aside className={`hud-panel quest-panel ${quest.completed ? 'completed' : ''}`}>
            <div className="quest-kicker">{quest.completed ? 'Victory' : 'Active Quest'}</div>
            <div className="quest-title">{quest.title}</div>
            <p className="quest-desc">{quest.description}</p>
            <div className="quest-objective">
              <span>{quest.objectiveLabel}</span>
              <span className="quest-count">
                {quest.progress}/{quest.target}
              </span>
            </div>
            <button type="button" className="quest-respawn-btn" onClick={handleRespawn}>
              {player.zoneId === 'whispering_forest' ? 'Reset Forest (T)' : 'Restore HP/MP (T)'}
            </button>
          </aside>
        </div>

        {/* Bottom HUD */}
        <div className="hud-bottom">
          {dialogue ? (
            <DialogueBox
              dialogue={dialogue}
              playerGold={player.gold}
              onBuyItem={handleBuyItem}
              onClose={handleCloseDialogue}
            />
          ) : (
            <>
              <div className="combat-cluster">
                {/* Passive Badge */}
                <div
                  className={`hud-panel passive-badge ${player.passive.active ? 'active' : ''}`}
                  style={passiveVars}
                >
                  <div className="passive-top">
                    <span className="passive-name">{player.passive.name}</span>
                    <span className="passive-value">{player.passive.valueText}</span>
                  </div>
                  <div className="passive-bottom">
                    <span className="passive-label">{player.passive.label}</span>
                    {player.passive.maxStacks ? (
                      <div className="stack-pips">
                        {Array.from({ length: player.passive.maxStacks }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`stack-pip ${
                              idx < (player.passive.stacks ?? 0) ? 'filled' : ''
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="passive-bar-track">
                        <div
                          className="passive-bar-fill"
                          style={{ width: `${Math.min(100, player.passive.progress * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Hotbar: LMB | SPACE | R | Q | E | X | [1] | [2] */}
                <div className="hud-panel ability-hotbar" style={statusVars}>
                  <div className="ability-slot basic">
                    <span className="slot-key">LMB</span>
                    <span className="slot-title">{player.basicName}</span>
                    <span className="slot-meta">
                      {player.inAetherZone ? '2× ASPD' : 'Basic'}
                    </span>
                  </div>

                  <div
                    className={`ability-slot dodge ${
                      player.dashCooldownRemaining > 0 ? 'on-cd' : 'ready'
                    }`}
                  >
                    <div className="slot-cd-overlay" style={{ height: `${dashCdPct}%` }} />
                    <span className="slot-key">SPACE</span>
                    <span className="slot-title">Dodge</span>
                    <span className="slot-meta">
                      {player.dashCooldownRemaining > 0
                        ? `${player.dashCooldownRemaining.toFixed(1)}s`
                        : 'Ready'}
                    </span>
                  </div>

                  <div
                    className={`ability-slot signature ${
                      player.rSkillCooldownRemaining > 0 ? 'on-cd' : rLowMp ? 'low-mp' : 'ready'
                    }`}
                  >
                    <div className="slot-cd-overlay" style={{ height: `${rCdPct}%` }} />
                    <div className="slot-top-line">
                      <span className="slot-key r-key">R</span>
                      <span className="slot-mp">{player.rSkillMpCost} MP</span>
                    </div>
                    <span className="slot-title">{player.rSkillName}</span>
                    <span className="slot-meta">
                      {player.rSkillCooldownRemaining > 0
                        ? `${player.rSkillCooldownRemaining.toFixed(1)}s`
                        : rReady
                          ? 'Ready'
                          : 'Low MP'}
                    </span>
                  </div>

                  {(['Q', 'E', 'X'] as const).map((slotKey) => {
                    const echo = player.echoSlots[slotKey];
                    const hasEcho = echo.echoId !== null;
                    const lowMp = hasEcho && player.mp < echo.mpCost;
                    const cdPct =
                      echo.cooldownTotal > 0
                        ? Math.min(100, (echo.cooldownRemaining / echo.cooldownTotal) * 100)
                        : 0;
                    return (
                      <div
                        key={slotKey}
                        className={`ability-slot echo-slot ${
                          echo.lockedByLevel || !hasEcho
                            ? 'locked'
                            : echo.cooldownRemaining > 0
                              ? 'on-cd'
                              : lowMp
                                ? 'low-mp'
                                : echo.evolved
                                  ? 'evolved ready'
                                  : 'ready'
                        }`}
                        style={{ '--echo-color': echo.color } as CSSProperties}
                        title={echo.shortDesc}
                      >
                        {hasEcho && (
                          <div className="slot-cd-overlay" style={{ height: `${cdPct}%` }} />
                        )}
                        <div className="slot-top-line">
                          <span className="slot-key echo-key">{slotKey}</span>
                          {hasEcho ? (
                            <span className="slot-mp">
                              {echo.evolved ? '★ ' : ''}
                              {echo.mpCost} MP
                            </span>
                          ) : (
                            <span className="slot-mp muted">
                              {echo.lockedByLevel ? 'Lv. 5' : 'Shrine'}
                            </span>
                          )}
                        </div>
                        <span className="slot-title">{echo.skillName}</span>
                        {hasEcho ? (
                          <>
                            <div className="sync-bar-track">
                              <div
                                className="sync-bar-fill"
                                style={{ width: `${echo.syncPercent}%` }}
                              />
                            </div>
                            <span className="slot-meta">
                              {echo.cooldownRemaining > 0
                                ? `${echo.cooldownRemaining.toFixed(1)}s`
                                : `${echo.syncPercent}% Sync`}
                            </span>
                          </>
                        ) : (
                          <span className="slot-meta">
                            {echo.lockedByLevel ? 'Locked' : 'Find Shrine'}
                          </span>
                        )}
                      </div>
                    );
                  })}

                  <div className="consumable-stack">
                    <button
                      type="button"
                      className="consumable-btn hp"
                      onClick={() => handleUseItem('healing_draught')}
                      disabled={player.inventory.healingDraughtCount <= 0}
                      title="Healing Draught (+60 HP)"
                    >
                      [1] HP ×{player.inventory.healingDraughtCount}
                    </button>
                    <button
                      type="button"
                      className="consumable-btn mp"
                      onClick={() => handleUseItem('mana_vial')}
                      disabled={player.inventory.manaVialCount <= 0}
                      title="Mana Vial (+40 MP)"
                    >
                      [2] MP ×{player.inventory.manaVialCount}
                    </button>
                  </div>
                </div>
              </div>

              <nav className="hud-panel soul-bar" aria-label="Soul Selection">
                {SOUL_ORDER.map((id) => {
                  const soul = SOULS[id];
                  const isActive = player.soulId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`soul-btn ${isActive ? 'active' : ''}`}
                      style={{ '--btn-color': soul.colorHex } as CSSProperties}
                      onClick={() => handleSelectSoul(id)}
                      aria-pressed={isActive}
                    >
                      <span className="soul-btn-gem" aria-hidden="true" />
                      <span className="soul-btn-text">
                        <span className="soul-btn-name">{soul.name}</span>
                        <span className="soul-btn-meta">{soul.specialty}</span>
                      </span>
                    </button>
                  );
                })}
              </nav>
            </>
          )}
        </div>
      </div>

      {charOpen && (
        <CharacterModal
          player={player}
          onSpendPoint={handleSpendPoint}
          onEquipItem={handleEquipItem}
          onUseItem={handleUseItem}
          onEquipEcho={handleEquipEcho}
          onClose={() => setCharOpen(false)}
        />
      )}
    </div>
  );
}

export default App;
