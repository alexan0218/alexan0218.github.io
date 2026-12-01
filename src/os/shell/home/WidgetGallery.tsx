import { Icon } from '../../icons';
import { WIDGET_KINDS } from '../../layout/model';
import { renderWidget } from '../widgets';

/** The "Add a widget" sheet shown from jiggle mode. */
export function WidgetGallery({ phone, onAdd, onClose }: { phone: boolean; onAdd: (kind: string) => void; onClose: () => void }) {
  return (
    <div className="widget-gallery-backdrop" onClick={onClose}>
      <div className="widget-gallery glass" role="dialog" aria-modal="true" aria-labelledby="wg-title" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2 id="wg-title">Add a widget</h2>
          <button className="wg-close" aria-label="Close" onClick={onClose}>
            <Icon name="close" size={16} weight={2.2} />
          </button>
        </header>
        <div className="wg-list">
          {WIDGET_KINDS.map((k) => (
            <div key={k.kind} className="wg-item">
              <div className="wg-preview" aria-hidden="true">
                {renderWidget(k.kind, phone)}
              </div>
              <div className="wg-text">
                <b>{k.name}</b>
                <small>{k.description}</small>
              </div>
              <button className="btn primary" onClick={() => onAdd(k.kind)}>
                <Icon name="plus" size={15} weight={2.4} /> Add
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
