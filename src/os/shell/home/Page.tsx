import { useDraggable } from '@dnd-kit/core';
import type { CSSProperties } from 'react';
import { Icon } from '../../icons';
import { isWidget, type Cell } from '../../layout/model';
import { getApp } from '../../registry';
import type { GridMetrics } from '../../useViewport';
import { AppIcon } from '../AppIcon';
import { renderWidget } from '../widgets';
import { gridArea, jiggleVars } from './shared';

interface PageProps {
  index: number;
  items: [string, Cell][];
  m: GridMetrics;
  phone: boolean;
  editing: boolean;
  gridRef: (el: HTMLDivElement | null) => void;
  /** Where the dragged item would land on this page, if anywhere. */
  slot: { id: string; cell: Cell } | null;
  activeId: string | null;
  runningIds: Set<string>;
  topAppId?: string;
  onEmptyClick: () => void;
  onLaunch: (id: string) => void;
  onRemove: (id: string) => void;
}

/** One home screen page: a grid that fills the screen, with icons and widgets on their cells. */
export function Page({ index, items, m, phone, editing, gridRef, slot, activeId, runningIds, topAppId, onEmptyClick, onLaunch, onRemove }: PageProps) {
  return (
    <section
      className="page"
      aria-label={`Home page ${index + 1}`}
      onClick={(e) => {
        if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('grid')) onEmptyClick();
      }}
    >
      <div
        className="grid"
        ref={gridRef}
        style={{
          top: phone ? 58 : 64,
          left: m.pad,
          right: m.pad,
          gridTemplateColumns: `repeat(${m.cols}, 1fr)`,
          gridTemplateRows: `repeat(${m.rows}, ${m.rowH}px)`,
        }}
      >
        {slot && (
          <div
            className={`drop-slot${isWidget(slot.id) ? ' wide' : ''}`}
            style={{ ...gridArea(slot.id, slot.cell), ['--tile' as string]: `${m.tile}px` }}
            aria-hidden="true"
          />
        )}
        {items.map(([id, cell]) => (
          <Tile
            key={id}
            id={id}
            cell={cell}
            tile={m.tile}
            phone={phone}
            editing={editing}
            hidden={activeId === id}
            running={runningIds.has(id)}
            focused={topAppId === id}
            onLaunch={onLaunch}
            onRemove={onRemove}
          />
        ))}
        {!items.length && editing && <div className="page-empty-hint">Drop an icon here to make a new page</div>}
      </div>
    </section>
  );
}

interface TileProps {
  id: string;
  cell: Cell;
  tile: number;
  phone: boolean;
  editing: boolean;
  hidden: boolean;
  running: boolean;
  focused: boolean;
  onLaunch: (id: string) => void;
  onRemove: (id: string) => void;
}

/** An app icon or a widget on the grid. Draggable only in jiggle mode; widgets get a remove badge there. */
function Tile({ id, cell, tile, phone, editing, hidden, running, focused, onLaunch, onRemove }: TileProps) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id, disabled: !editing });
  const widget = isWidget(id);
  const app = getApp(id);
  const style: CSSProperties = { ...gridArea(id, cell), padding: widget ? '0 8px 16px' : undefined, opacity: hidden ? 0.25 : 1 };
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      role={widget ? 'group' : 'button'}
      aria-label={widget ? undefined : `Open ${app?.name}`}
      tabIndex={widget ? -1 : 0}
      onClick={() => onLaunch(id)}
      onKeyDown={(e) => {
        if (!widget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onLaunch(id);
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      data-item={id}
    >
      <div className="jiggle tile-wrap" style={{ ...jiggleVars(id), height: '100%' }}>
        {widget ? (
          renderWidget(id, phone)
        ) : (
          <>
            <AppIcon appId={id} size={tile} running={running} focused={focused} />
            <span className="tile-label">{app?.name}</span>
          </>
        )}
        {widget && editing && (
          <button
            className="widget-remove"
            aria-label="Remove widget"
            onMouseDown={stop}
            onTouchStart={stop}
            onPointerDown={stop}
            onClick={(e) => {
              e.stopPropagation();
              onRemove(id);
            }}
          >
            <Icon name="minus" size={14} weight={2.6} />
          </button>
        )}
      </div>
    </div>
  );
}
