import type { CSSProperties } from 'react';
import type { DialoguePayload } from '../../game/core/EventBus';

interface DialogueBoxProps {
  dialogue: DialoguePayload;
  playerGold: number;
  onBuyItem: (itemId: string) => void;
  onClose: () => void;
}

export function DialogueBox({
  dialogue,
  playerGold,
  onBuyItem,
  onClose,
}: DialogueBoxProps) {
  const styleVars = {
    '--dlg-color': dialogue.color,
    '--dlg-accent': dialogue.accent,
  } as CSSProperties;

  return (
    <section
      className="hud-panel dialogue-box"
      style={styleVars}
      role="dialog"
      aria-label={`${dialogue.speaker} dialogue`}
    >
      <div className="dialogue-portrait" aria-hidden="true">
        <div className="dialogue-portrait-core" />
      </div>

      <div className="dialogue-content">
        <div className="dialogue-header">
          <div className="dialogue-speaker-group">
            <span className="dialogue-speaker">{dialogue.speaker}</span>
            <span className="dialogue-role">{dialogue.role}</span>
            {dialogue.soulLabel && (
              <span className="dialogue-soul-tag">{dialogue.soulLabel}</span>
            )}
          </div>
          <button
            type="button"
            className="dialogue-close-btn"
            onClick={onClose}
          >
            Close [F / Esc]
          </button>
        </div>

        <p className="dialogue-text">{dialogue.text}</p>

        {dialogue.actionNote && (
          <div className="dialogue-action-note">{dialogue.actionNote}</div>
        )}

        {dialogue.shopItems && dialogue.shopItems.length > 0 && (
          <div className="shop-strip">
            {dialogue.shopItems.map((item) => {
              const canAfford = playerGold >= item.price;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`shop-item-btn ${canAfford ? '' : 'disabled'}`}
                  style={{ '--item-color': item.colorHex } as CSSProperties}
                  onClick={() => onBuyItem(item.id)}
                  title={item.description}
                >
                  <span className="shop-item-name">{item.name}</span>
                  <span className="shop-item-price">{item.price}g</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
