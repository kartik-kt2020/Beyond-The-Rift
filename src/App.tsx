import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createGame } from './game/createGame';
import {
  EventBus,
  type PlayerHudState,
  type QuestState,
} from './game/core/EventBus';
import {
  DEFAULT_SOUL_ID,
  SOULS,
  SOUL_ORDER,
  getSoulDerivedStats,
  type SoulId,
} from './game/data/souls';

const initialSoul = SOULS[DEFAULT_SOUL_ID];
const initialDerived = getSoulDerivedStats(initialSoul);

const INITIAL_PLAYER_STATE: PlayerHudState = {
  soulId: initialSoul.id,
  soulName: initialSoul.name,
  soulTitle: initialSoul.title,
  soulColor: initialSoul.colorHex,
  soulAccent: initialSoul.accentHex,
  basicName: initialSoul.basicName,
  level: 1,
  hp: initialDerived.maxHp,
  maxHp: initialDerived.maxHp,
  shield: 0,
  mp: initialDerived.maxMp,
  maxMp: initialDerived.maxMp,
  xp: 0,
  xpToNext: 100,
  gold: 0,
  stats: { ...initialSoul.stats },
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
};

const INITIAL_QUEST_STATE: QuestState = {
  id: 'first-steps-eldoria',
  title: 'First Steps in Eldoria',
  description: 'Test your Soul skills against the lunging slimes.',
  objectiveLabel: 'Defeat Forest Slimes',
  progress: 0,
  target: 3,
  completed: false,
};

export function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [player, setPlayer] = useState<PlayerHudState>(INITIAL_PLAYER_STATE);
  const [quest, setQuest] = useState<QuestState>(INITIAL_QUEST_STATE);

  useEffect(() => {
    const unsubPlayer = EventBus.on('player:state', (nextState) => {
      setPlayer(nextState);
    });
    const unsubQuest = EventBus.on('quest:update', (nextQuest) => {
      setQuest(nextQuest);
    });

    const container = hostRef.current;
    if (!container) {
      return () => {
        unsubPlayer();
        unsubQuest();
      };
    }

    const game = createGame(container);
    EventBus.emit('hud:request-sync');

    return () => {
      unsubPlayer();
      unsubQuest();
      game.destroy(true);
    };
  }, []);

  const handleSelectSoul = (soulId: SoulId) => {
    EventBus.emit('soul:select', { soulId });
  };

  const handleRespawnSlimes = () => {
    EventBus.emit('slimes:respawn');
  };

  const hpPct = player.maxHp > 0 ? Math.min(100, (player.hp / player.maxHp) * 100) : 0;
  const shieldPct =
    player.maxHp > 0 ? Math.min(100, (player.shield / player.maxHp) * 100) : 0;
  const mpPct = player.maxMp > 0 ? Math.min(100, (player.mp / player.maxMp) * 100) : 0;
  const xpPct =
    player.xpToNext > 0 ? Math.min(100, (player.xp / player.xpToNext) * 100) : 0;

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

  const passiveVars = {
    '--passive-accent': player.passive.accent,
  } as CSSProperties;

  return (
    <div className="app-shell">
      <div ref={hostRef} className="game-canvas-host" aria-label="Beyond the Rift Arena" />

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
                  <div className="soul-title">{player.soulTitle}</div>
                </div>
              </div>
              <div className="level-badge">LV. {player.level}</div>
            </div>

            <div className="meter-group">
              <div className="meter-row">
                <div className="meter-labels">
                  <span>
                    HP
                    {player.shield > 0 && (
                      <span className="shield-tag">+{player.shield} SHD</span>
                    )}
                  </span>
                  <span>
                    {player.hp} / {player.maxHp}
                  </span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill hp" style={{ width: `${hpPct}%` }} />
                  {player.shield > 0 && (
                    <div
                      className="meter-fill shield"
                      style={{ width: `${shieldPct}%` }}
                    />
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
              <span className="stat-chip">
                DEF {player.stats.def} • LCK {player.stats.luck}
              </span>
            </div>
          </section>

          {/* Top-Right Quest Tracker */}
          <aside className={`hud-panel quest-panel ${quest.completed ? 'completed' : ''}`}>
            <div className="quest-kicker">
              {quest.completed ? 'Quest Completed' : 'Active Quest'}
            </div>
            <div className="quest-title">{quest.title}</div>
            <p className="quest-desc">{quest.description}</p>
            <div className="quest-objective">
              <span>{quest.objectiveLabel}</span>
              <span className="quest-count">
                {quest.progress}/{quest.target}
              </span>
            </div>
            <button
              type="button"
              className="quest-respawn-btn"
              onClick={handleRespawnSlimes}
            >
              Reset Slimes (T)
            </button>
          </aside>
        </div>

        {/* Bottom Combat Hotbar + Passive Badge + Soul Switcher */}
        <div className="hud-bottom">
          <div className="combat-cluster">
            {/* Soul Passive Status Badge */}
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
                  <div className="stack-pips" aria-label={player.passive.valueText}>
                    {Array.from({ length: player.passive.maxStacks }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`stack-pip ${idx < (player.passive.stacks ?? 0) ? 'filled' : ''
                          }`}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="passive-bar-track">
                    <div
                      className="passive-bar-fill"
                      style={{
                        width: `${Math.min(100, player.passive.progress * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Ability Hotbar */}
            <div className="hud-panel ability-hotbar" style={statusVars}>
              <div className="ability-slot basic">
                <span className="slot-key">LMB</span>
                <span className="slot-title">{player.basicName}</span>
                <span className="slot-meta">
                  {player.inAetherZone ? '2× ASPD' : 'Basic'}
                </span>
              </div>

              <div
                className={`ability-slot dodge ${player.dashCooldownRemaining > 0 ? 'on-cd' : 'ready'
                  }`}
              >
                <div
                  className="slot-cd-overlay"
                  style={{ height: `${dashCdPct}%` }}
                />
                <span className="slot-key">SPACE</span>
                <span className="slot-title">Dodge</span>
                <span className="slot-meta">
                  {player.dashCooldownRemaining > 0
                    ? `${player.dashCooldownRemaining.toFixed(1)}s`
                    : 'Ready'}
                </span>
              </div>

              <div
                className={`ability-slot signature ${player.rSkillCooldownRemaining > 0
                  ? 'on-cd'
                  : rLowMp
                    ? 'low-mp'
                    : 'ready'
                  }`}
              >
                <div
                  className="slot-cd-overlay"
                  style={{ height: `${rCdPct}%` }}
                />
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
        </div>
      </div>
    </div>
  );
}

export default App;
