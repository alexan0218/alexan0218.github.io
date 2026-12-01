import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useSensor, useSensors, type DragEndEvent, type DragMoveEvent, type DragStartEvent } from '@dnd-kit/core';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type PointerEvent as ReactPointerEvent } from 'react';
import { Icon } from '../icons';
import { apps, getApp } from '../registry';
import {
  addWidget,
  compactPages,
  isWidget,
  moveToDock,
  normalize,
  pageCount,
  placeAt,
  removeWidget,
  spanOf,
  WIDGET_KINDS,
  type Cell,
  type Grid,
  type Layout,
} from '../layout/model';
import { useLayout } from '../layout/store';
import { useSystem } from '../store/system';
import { topWindow, useWindows } from '../store/windows';
import { gridMetrics, useViewport, type GridMetrics } from '../useViewport';
import { AppIcon } from './AppIcon';
import { renderWidget } from './widgets';

const visibleIds = () => apps.filter((a) => !a.hidden).map((a) => a.id);
/** Running apps shown at the end of the dock are dragged under this prefix; drops act on the app itself. */
const RECENT = 'recent:';
const realId = (id: string | number) => String(id).replace(RECENT, '');
const LONG_PRESS_MS = 550;

type Target = { kind: 'cell'; cell: Cell } | { kind: 'dock'; index: number };
const sameTarget = (a: Target | null, b: Target | null) => JSON.stringify(a) === JSON.stringify(b);

/** Stable pseudo-random jiggle timing per item so icons don't move in sync. */
function jiggleVars(id: string): CSSProperties {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { ['--jd' as string]: `${0.24 + (h % 9) / 100}s`, ['--jdl' as string]: `-${(h % 17) / 100}s` } as CSSProperties;
}

const gridArea = (id: string, c: Cell): CSSProperties => {
  const s = spanOf(id);
  return { gridColumn: `${c.col + 1} / span ${s.w}`, gridRow: `${c.row + 1} / span ${s.h}` };
};

export function Springboard({ gallery, onCloseGallery }: { gallery: boolean; onCloseGallery: () => void }) {
  const vp = useViewport();
  const m = gridMetrics(vp);
  const grid: Grid = useMemo(() => ({ cols: m.cols, rows: m.rows }), [m.cols, m.rows]);
  const phone = vp.ff === 'phone';
  const editing = useSystem((s) => s.editing);
  const reduce = useSystem((s) => s.reduceMotion);
  const stored = useLayout((s) => s.layouts[vp.ff]);
  const put = useLayout((s) => s.put);
  const windows = useWindows((s) => s.windows);
  const recent = useWindows((s) => s.recent);
  const open = useWindows((s) => s.open);
  const top = topWindow(windows);

  const layout = useMemo(() => normalize(stored, visibleIds(), grid), [stored, grid]);
  // While editing, an extra empty page at the end is a drop target for "new page".
  const pages = pageCount(layout) + (editing ? 1 : 0);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [target, setTargetState] = useState<Target | null>(null);
  const targetRef = useRef<Target | null>(null);
  const justDragged = useRef(false);
  const pagerRef = useRef<HTMLDivElement>(null);
  const gridRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dockRef = useRef<HTMLElement | null>(null);
  const [page, setPage] = useState(0);
  const [edge, setEdge] = useState<'left' | 'right' | null>(null);
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const press = useRef<{ x: number; y: number; t: ReturnType<typeof setTimeout> } | null>(null);

  const setTarget = (t: Target | null) => {
    if (sameTarget(t, targetRef.current)) return;
    targetRef.current = t;
    setTargetState(t);
  };

  const commit = useCallback((l: Layout) => put(vp.ff, l), [put, vp.ff]);

  const stopEditing = useCallback(() => {
    if (!useSystem.getState().editing) return;
    useSystem.getState().set({ editing: false });
  }, []);

  // Leaving edit mode (here or from the status bar "Done") drops empty pages in between.
  useEffect(() => {
    if (editing || !stored) return;
    const compact = compactPages(layout);
    if (compact !== layout) commit(compact);
  }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (gallery) onCloseGallery();
      else stopEditing();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gallery, onCloseGallery, stopEditing]);

  // Mouse: drag right away once the pointer moves; a click without movement still opens the app.
  // Touch: long-press first, because a plain swipe turns home screen pages.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: editing ? { delay: 90, tolerance: 6 } : { delay: 450, tolerance: 8 } }),
  );

  const currentPage = () => {
    const el = pagerRef.current;
    return el ? Math.round(el.scrollLeft / Math.max(1, el.clientWidth)) : page;
  };

  const goToPage = (i: number) => {
    const el = pagerRef.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };

  // Long-press on an app icon or widget (mouse or touch) enters jiggle mode, like iPadOS.
  // Empty space never does.
  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.t);
    press.current = null;
  };
  const onPointerDown = (e: ReactPointerEvent) => {
    if (useSystem.getState().editing || e.button !== 0) return;
    if (!(e.target as HTMLElement).closest('[data-item], [data-recent]')) return;
    cancelPress();
    press.current = {
      x: e.clientX,
      y: e.clientY,
      t: setTimeout(() => {
        press.current = null;
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 400);
        useSystem.getState().set({ editing: true });
        if ('vibrate' in navigator) navigator.vibrate?.(12);
      }, LONG_PRESS_MS),
    };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) cancelPress();
  };

  const onDragStart = (e: DragStartEvent) => {
    cancelPress();
    justDragged.current = true;
    setActiveId(realId(e.active.id));
    // A quick mouse drag just moves the icon; a touch long-press enters jiggle mode like iPadOS.
    const byMouse = typeof MouseEvent !== 'undefined' && e.activatorEvent instanceof MouseEvent;
    if (!byMouse && !useSystem.getState().editing) {
      useSystem.getState().set({ editing: true });
      if ('vibrate' in navigator) navigator.vibrate?.(12);
    }
  };

  const pointerOf = (e: DragMoveEvent) => {
    const ev = e.activatorEvent as MouseEvent & TouchEvent;
    const t = 'touches' in ev && ev.touches?.length ? ev.touches[0] : ev;
    return { x: t.clientX + e.delta.x, y: t.clientY + e.delta.y };
  };

  /** Where the dragged item would land: a dock slot, or a grid cell on the page in view. */
  const targetFor = (e: DragMoveEvent, id: string): Target | null => {
    const p = pointerOf(e);
    const dock = dockRef.current;
    if (dock && !isWidget(id)) {
      const r = dock.getBoundingClientRect();
      if (p.x >= r.left - 8 && p.x <= r.right + 8 && p.y >= r.top - 8 && p.y <= r.bottom + 8) {
        const others = [...dock.querySelectorAll<HTMLElement>('[data-item]')].filter((el) => el.dataset.item !== id);
        const index = others.filter((el) => {
          const b = el.getBoundingClientRect();
          return b.left + b.width / 2 < p.x;
        }).length;
        return { kind: 'dock', index };
      }
    }
    const pg = currentPage();
    const el = gridRefs.current[pg];
    if (!el) return null;
    const g = el.getBoundingClientRect();
    const cellW = g.width / m.cols;
    const s = spanOf(id);
    let col: number;
    let row: number;
    const rect = e.active.rect.current.translated;
    if (s.w > 1 && rect) {
      // Widgets land where their top-left corner is, so they drop where they look.
      col = Math.round((rect.left - g.left) / cellW);
      row = Math.round((rect.top - g.top) / m.rowH);
    } else {
      // Icons land in the cell under the pointer.
      col = Math.floor((p.x - g.left) / cellW);
      row = Math.floor((p.y - g.top) / m.rowH);
    }
    if (p.y < g.top - m.rowH / 2 || p.y > g.top + m.rows * m.rowH + m.rowH / 2) return null;
    col = Math.max(0, Math.min(m.cols - s.w, col));
    row = Math.max(0, Math.min(m.rows - s.h, row));
    return { kind: 'cell', cell: { page: pg, col, row } };
  };

  const onDragMove = (e: DragMoveEvent) => {
    const x = pointerOf(e).x;
    const side = x < 44 ? 'left' : x > window.innerWidth - 44 ? 'right' : null;
    if (side !== edge) {
      setEdge(side);
      if (edgeTimer.current) clearTimeout(edgeTimer.current);
      edgeTimer.current = null;
      if (side) {
        const flip = () => {
          const cur = currentPage();
          const next = side === 'left' ? cur - 1 : cur + 1;
          if (next >= 0 && next < pages) goToPage(next);
          edgeTimer.current = setTimeout(flip, 900);
        };
        edgeTimer.current = setTimeout(flip, 600);
      }
    }
    setTarget(targetFor(e, realId(e.active.id)));
  };

  const endDrag = () => {
    setActiveId(null);
    setEdge(null);
    setTarget(null);
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    setTimeout(() => (justDragged.current = false), 60);
  };

  const onDragEnd = ({ active }: DragEndEvent) => {
    const id = realId(active.id);
    const t = targetRef.current;
    endDrag();
    if (!t) return;
    const next = t.kind === 'dock' ? moveToDock(layout, id, t.index) : placeAt(layout, id, t.cell, grid);
    if (next !== layout) commit(next);
  };

  const launch = (id: string) => {
    if (justDragged.current || useSystem.getState().editing || isWidget(id)) return;
    open(id);
  };

  const addFromGallery = (kind: string) => {
    const pg = currentPage();
    const { layout: next, id } = addWidget(layout, kind, grid, Math.min(pg, pageCount(layout) - 1));
    commit(next);
    onCloseGallery();
    const at = next.items[id].page;
    if (at !== pg) setTimeout(() => goToPage(at), 50);
  };

  const runningIds = new Set(windows.map((w) => w.appId));
  const appOpenOnPhone = phone && !!top;
  const recents = recent.filter((id) => !layout.dock.includes(id) && runningIds.has(id) && getApp(id)).slice(0, 3);
  const dockSize = phone ? 58 : 62;
  // Maximized windows stop above the dock, so it only hides behind a phone's full-screen app.
  const hideDock = appOpenOnPhone;
  const byPage = Array.from({ length: pages }, (_, i) => Object.entries(layout.items).filter(([, c]) => c.page === i));

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragMove={onDragMove} onDragEnd={onDragEnd} onDragCancel={endDrag} autoScroll={false}>
      <div
        className={`home${editing ? ' editing' : ''}${reduce ? ' reduce' : ''}`}
        aria-hidden={appOpenOnPhone || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onPointerLeave={cancelPress}
      >
        <div
          className="pager"
          ref={pagerRef}
          onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
          style={activeId ? { overflowX: 'hidden' } : undefined}
        >
          {byPage.map((items, i) => (
            <Page
              key={i}
              index={i}
              items={items}
              m={m}
              phone={phone}
              editing={editing}
              gridRef={(el) => (gridRefs.current[i] = el)}
              slot={activeId && target?.kind === 'cell' && target.cell.page === i ? { id: activeId, cell: target.cell } : null}
              onEmptyClick={stopEditing}
              activeId={activeId}
              runningIds={runningIds}
              topAppId={top?.appId}
              onLaunch={launch}
              onRemove={(id) => commit(removeWidget(layout, id))}
            />
          ))}
        </div>
        {pages > 1 && (
          <nav className="page-dots" style={{ bottom: phone ? 108 : 120 }} aria-label="Pages">
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} aria-current={i === page} aria-label={`Page ${i + 1}`} onClick={() => goToPage(i)} />
            ))}
          </nav>
        )}
      </div>

      {activeId && (
        <>
          <div className={`edge-zone left${edge === 'left' ? ' hot' : ''}`} />
          <div className={`edge-zone right${edge === 'right' ? ' hot' : ''}`} />
        </>
      )}

      <Dock
        pressHandlers={{ onPointerDown, onPointerMove, onPointerUp: cancelPress, onPointerCancel: cancelPress, onPointerLeave: cancelPress }}
        dockRef={(el) => (dockRef.current = el)}
        items={layout.dock}
        recents={recents}
        size={dockSize}
        hidden={hideDock}
        over={!!activeId && target?.kind === 'dock'}
        runningIds={runningIds}
        topAppId={top?.appId}
        onLaunch={launch}
        activeId={activeId}
      />

      <DragOverlay dropAnimation={reduce ? null : { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' }}>
        {activeId && (
          <div className="drag-overlay">
            {isWidget(activeId) ? (
              <div style={{ width: m.colW * 2 - 16, height: m.rowH * 2 - 16 }}>{renderWidget(activeId, phone)}</div>
            ) : (
              <AppIcon appId={activeId} size={m.tile} />
            )}
          </div>
        )}
      </DragOverlay>

      {gallery && editing && <WidgetGallery phone={phone} onAdd={addFromGallery} onClose={onCloseGallery} />}
    </DndContext>
  );
}

interface PageProps {
  index: number;
  items: [string, Cell][];
  m: GridMetrics;
  phone: boolean;
  editing: boolean;
  gridRef: (el: HTMLDivElement | null) => void;
  slot: { id: string; cell: Cell } | null;
  activeId: string | null;
  runningIds: Set<string>;
  topAppId?: string;
  onEmptyClick: () => void;
  onLaunch: (id: string) => void;
  onRemove: (id: string) => void;
}

function Page({ index, items, m, phone, editing, gridRef, slot, activeId, runningIds, topAppId, onEmptyClick, onLaunch, onRemove }: PageProps) {
  const pad = phone ? 20 : 56;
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
          left: pad,
          right: phone ? pad : undefined,
          gridTemplateColumns: phone ? `repeat(${m.cols}, 1fr)` : `repeat(${m.cols}, ${m.colW}px)`,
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
            m={m}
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
  m: GridMetrics;
  phone: boolean;
  editing: boolean;
  hidden: boolean;
  running: boolean;
  focused: boolean;
  onLaunch: (id: string) => void;
  onRemove: (id: string) => void;
}

function Tile({ id, cell, m, phone, editing, hidden, running, focused, onLaunch, onRemove }: TileProps) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id });
  const widget = isWidget(id);
  const app = getApp(id);
  const style: CSSProperties = {
    ...gridArea(id, cell),
    padding: widget ? '0 8px 16px' : undefined,
    opacity: hidden ? 0.25 : 1,
  };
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
        {widget ? renderWidget(id, phone) : (
          <>
            <AppIcon appId={id} size={m.tile} running={running} focused={focused} />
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

interface DockProps {
  pressHandlers: Pick<HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onPointerLeave'>;
  dockRef: (el: HTMLElement | null) => void;
  items: string[];
  recents: string[];
  size: number;
  hidden: boolean;
  over: boolean;
  runningIds: Set<string>;
  topAppId?: string;
  onLaunch: (id: string) => void;
  activeId: string | null;
}

function Dock({ pressHandlers, dockRef, items, recents, size, hidden, over, runningIds, topAppId, onLaunch, activeId }: DockProps) {
  return (
    <nav ref={dockRef} className={`dock glass${hidden ? ' autohide' : ''}${over ? ' over' : ''}`} aria-label="Dock" {...pressHandlers}>
      {items.map((id) => (
        <DockIcon key={id} dragId={id} id={id} size={size} hidden={activeId === id} running={runningIds.has(id)} focused={topAppId === id} onLaunch={onLaunch} />
      ))}
      {recents.length > 0 && items.length > 0 && <span className="sep" />}
      {recents.map((id) => (
        <DockIcon key={id} dragId={RECENT + id} id={id} size={size} hidden={activeId === id} running focused={topAppId === id} onLaunch={onLaunch} recent />
      ))}
    </nav>
  );
}

interface DockIconProps {
  dragId: string;
  id: string;
  size: number;
  hidden: boolean;
  running: boolean;
  focused: boolean;
  recent?: boolean;
  onLaunch: (id: string) => void;
}

/** A dock icon. Running apps that aren't kept in the dock ("recent") can be dragged into it or onto a page too. */
function DockIcon({ dragId, id, size, hidden, running, focused, recent, onLaunch }: DockIconProps) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: dragId });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      aria-label={`Open ${getApp(id)?.name}`}
      style={{ opacity: hidden ? 0.25 : 1 }}
      onClick={() => onLaunch(id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onLaunch(id))}
      onContextMenu={(e) => e.preventDefault()}
      {...(recent ? { 'data-recent': id } : { 'data-item': id })}
    >
      <div className="jiggle tile-wrap" style={jiggleVars(id)}>
        <AppIcon appId={id} size={size} running={running} focused={focused} />
      </div>
    </div>
  );
}

function WidgetGallery({ phone, onAdd, onClose }: { phone: boolean; onAdd: (kind: string) => void; onClose: () => void }) {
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
