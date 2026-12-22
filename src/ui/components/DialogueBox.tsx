import type { CSSProperties } from 'react';
import type { DialoguePayload } from '../../game/core/EventBus';

interface DialogueBoxProps {
  dialogue: DialoguePayload;
  onClose: () => void;
}

export function DialogueBox({ dialogue, onClose }: DialogueBoxProps) {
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
      </div>
    </section>
  );
}
