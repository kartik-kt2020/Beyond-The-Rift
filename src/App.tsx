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
  level: 1,
  hp: initialDerived.maxHp,
  maxHp: initialDerived.maxHp,
  mp: initialDerived.maxMp,
  maxMp: initialDerived.maxMp,
  xp: 0,
  xpToNext: 100,
  gold: 0,
  stats: { ...initialSoul.stats },
  dashCooldownRemaining: 0,
  dashCooldownTotal: 1.2,
  isDashing: false,
};

const INITIAL_QUEST_STATE: QuestState = {
  id: 'first-steps-eldoria',
  title: 'First Steps in Eldoria',
  description: 'Test your Soul resonance against the courtyard slimes.',
  objectiveLabel: 'Defeat Forest Slime dummies',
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
  const mpPct = player.maxMp > 0 ? Math.min(100, (player.mp / player.maxMp) * 100) : 0;
  const xpPct =
    player.xpToNext > 0 ? Math.min(100, (player.xp / player.xpToNext) * 100) : 0;

  const statusVars = {
    '--soul-color': player.soulColor,
    '--soul-accent': player.soulAccent,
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
                  <span>HP</span>
                  <span>
                    {player.hp} / {player.maxHp}
                  </span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill hp" style={{ width: `${hpPct}%` }} />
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
              <span
                className={`dash-pill ${player.dashCooldownRemaining <= 0 ? 'ready' : ''}`}
              >
                {player.dashCooldownRemaining <= 0
                  ? 'Dash Ready'
                  : `Dash ${player.dashCooldownRemaining.toFixed(1)}s`}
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
            {quest.completed && (
              <button
                type="button"
                className="quest-respawn-btn"
                onClick={handleRespawnSlimes}
              >
                Respawn Slimes (R)
              </button>
            )}
          </aside>
        </div>

        {/* Bottom Soul Switcher Bar */}
        <div className="hud-bottom">
          <div className="controls-hint" aria-hidden="true">
            <span>
              <span className="kbd">WASD</span>Move
            </span>
            <span>
              <span className="kbd">SPACE</span>Dash
            </span>
            <span>
              <span className="kbd">LMB</span>Slash
            </span>
            <span>
              <span className="kbd">R</span>Reset Slimes
            </span>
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
