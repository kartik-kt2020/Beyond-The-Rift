import type { CSSProperties } from 'react';
import type { PlayerHudState } from '../../game/core/EventBus';
import type { EchoId, EchoSlotKey } from '../../game/data/echoes';
import type { ItemDefinition } from '../../game/data/items';
import type { AttributeKey } from '../../game/systems/ProgressionSystem';

interface CharacterModalProps {
  player: PlayerHudState;
  onSpendPoint: (attr: AttributeKey) => void;
  onEquipItem: (itemId: string) => void;
  onUseItem: (itemId: string) => void;
  onEquipEcho: (slot: EchoSlotKey, echoId: EchoId) => void;
  onClose: () => void;
}

const ATTR_ROWS: Array<{ key: AttributeKey; label: string; hint: string }> = [
  { key: 'str', label: 'STR', hint: '+2.2 Phys DMG' },
  { key: 'agi', label: 'AGI', hint: '+1.2% Speed (max 35%)' },
  { key: 'int', label: 'INT', hint: '+5 MP, +2.5 Mag DMG' },
  { key: 'def', label: 'DEF', hint: '+6 HP, Mitigation' },
  { key: 'luck', label: 'LUCK', hint: '+1.5% Crit Chance' },
];

function formatBonuses(item: ItemDefinition): string {
  const parts: string[] = [];
  if (item.bonuses?.atk) parts.push(`+${item.bonuses.atk} ATK`);
  if (item.bonuses?.spellPower) parts.push(`+${item.bonuses.spellPower} Spell`);
  if (item.bonuses?.str) parts.push(`+${item.bonuses.str} STR`);
  if (item.bonuses?.agi) parts.push(`+${item.bonuses.agi} AGI`);
  if (item.bonuses?.int) parts.push(`+${item.bonuses.int} INT`);
  if (item.bonuses?.def) parts.push(`+${item.bonuses.def} DEF`);
  if (item.bonuses?.luck) parts.push(`+${item.bonuses.luck} LUCK`);
  if (item.bonuses?.hp) parts.push(`+${item.bonuses.hp} HP`);
  if (item.healHp) parts.push(`+${item.healHp} HP`);
  if (item.restoreMp) parts.push(`+${item.restoreMp} MP`);
  return parts.join(' • ');
}

export function CharacterModal({
  player,
  onSpendPoint,
  onEquipItem,
  onUseItem,
  onEquipEcho,
  onClose,
}: CharacterModalProps) {
  const { derived, inventory } = player;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Character and Inventory">
      <div
        className="hud-panel char-modal"
        style={{ '--soul-color': player.soulColor } as CSSProperties}
      >
        <div className="char-modal-header">
          <div>
            <div className="char-modal-kicker">
              {player.soulName} • Level {player.level} / 10
            </div>
            <h2 className="char-modal-title">Character &amp; Inventory</h2>
          </div>
          <div className="char-header-right">
            <span className="points-pill">
              {player.unspentPoints} Attribute Pts
            </span>
            <span className="gold-pill">{player.gold} Gold</span>
            <button type="button" className="dialogue-close-btn" onClick={onClose}>
              Close [C / I]
            </button>
          </div>
        </div>

        <div className="char-grid">
          {/* Left Column: Attributes & Derived Stats */}
          <div className="char-col">
            <h3 className="char-section-title">Attributes</h3>
            <div className="attr-list">
              {ATTR_ROWS.map(({ key, label, hint }) => (
                <div key={key} className="attr-row">
                  <div className="attr-meta">
                    <span className="attr-name">{label}</span>
                    <span className="attr-hint">{hint}</span>
                  </div>
                  <div className="attr-right">
                    <span className="attr-value">{player.stats[key]}</span>
                    <button
                      type="button"
                      className="attr-plus-btn"
                      disabled={player.unspentPoints <= 0}
                      onClick={() => onSpendPoint(key)}
                      aria-label={`Increase ${label}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <h3 className="char-section-title mt">Combat Stats</h3>
            <div className="derived-grid">
              <div className="derived-cell"><span>Max HP</span><strong>{derived.maxHp}</strong></div>
              <div className="derived-cell"><span>Max MP</span><strong>{derived.maxMp}</strong></div>
              <div className="derived-cell"><span>Phys DMG</span><strong>{derived.physicalDamage}</strong></div>
              <div className="derived-cell"><span>Mag DMG</span><strong>{derived.magicalDamage}</strong></div>
              <div className="derived-cell"><span>Mitigation</span><strong>{derived.damageMitigationPct}%</strong></div>
              <div className="derived-cell"><span>Speed Bonus</span><strong>+{derived.speedBonusPct}%</strong></div>
              <div className="derived-cell"><span>Crit Chance</span><strong>{derived.critChancePct}%</strong></div>
              <div className="derived-cell">
                <span>Echo Slot [X]</span>
                <strong>{player.thirdEchoUnlocked ? 'Unlocked' : 'Lv. 5'}</strong>
              </div>
            </div>
          </div>

          {/* Right Column: Equipment, Backpack & Echo Sync */}
          <div className="char-col">
            <h3 className="char-section-title">Equipped Gear</h3>
            <div className="equip-grid">
              {(['weapon', 'armor', 'accessory'] as const).map((slot) => {
                const item = inventory.equipped[slot];
                return (
                  <div
                    key={slot}
                    className="equip-slot"
                    style={{ '--item-color': item?.colorHex ?? '#475569' } as CSSProperties}
                  >
                    <span className="equip-slot-label">{slot}</span>
                    <strong className="equip-slot-name">
                      {item ? item.name : 'Empty'}
                    </strong>
                    <span className="equip-slot-stats">
                      {item ? formatBonuses(item) : '—'}
                    </span>
                  </div>
                );
              })}
            </div>

            <h3 className="char-section-title mt">Backpack ({inventory.bag.length})</h3>
            <div className="bag-list">
              {inventory.bag.length === 0 ? (
                <div className="bag-empty">Your backpack is empty. Visit Doran or Mira in Eldoria!</div>
              ) : (
                inventory.bag.map(({ item, count }) => (
                  <button
                    key={item.id}
                    type="button"
                    className="bag-item"
                    style={{ '--item-color': item.colorHex } as CSSProperties}
                    onClick={() =>
                      item.category === 'consumable'
                        ? onUseItem(item.id)
                        : onEquipItem(item.id)
                    }
                    title={item.description}
                  >
                    <div className="bag-item-left">
                      <span className="bag-item-dot" />
                      <span className="bag-item-name">
                        {item.name}
                        {count > 1 && <span className="bag-count"> ×{count}</span>}
                      </span>
                    </div>
                    <span className="bag-item-action">
                      {formatBonuses(item)} •{' '}
                      <strong>{item.category === 'consumable' ? 'USE' : 'EQUIP'}</strong>
                    </span>
                  </button>
                ))
              )}
            </div>

            <h3 className="char-section-title mt">Echo Synchronization</h3>
            <div className="echo-modal-list">
              {player.echoes.map((echo) => (
                <div
                  key={echo.id}
                  className="echo-modal-row"
                  style={{ '--echo-color': echo.color } as CSSProperties}
                >
                  <div>
                    <strong className="echo-modal-name">
                      {echo.shortName} {echo.evolved ? '★' : ''}
                    </strong>
                    <span className="echo-modal-sync">
                      {echo.unlocked ? `${echo.syncPercent}% Sync` : 'Locked Shrine'}
                    </span>
                  </div>
                  {echo.unlocked && (
                    <div className="echo-assign-btns">
                      {(['Q', 'E', 'X'] as const).map((slot) => {
                        const locked = slot === 'X' && !player.thirdEchoUnlocked;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={locked}
                            className={`echo-assign-btn ${
                              echo.equippedSlot === slot ? 'active' : ''
                            }`}
                            onClick={() => onEquipEcho(slot, echo.id)}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
