import {
  closestCenter,
  DndContext,
  DragOverlay,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { horizontalListSortingStrategy, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { apps, getApp } from '../registry';
import { containerOf, defaultLayout, flow, getItems, isWidget, moveItem, pruneEmptyPages, reconcile, type Layout } from '../layout/model';
import { useLayout } from '../layout/store';
import { useSystem } from '../store/system';
import { topWindow, useWindows } from '../store/windows';
import { gridMetrics, useViewport, type GridMetrics } from '../useViewport';
import { AppIcon } from './AppIcon';
import { renderWidget } from './widgets';

const visibleIds = () => apps.filter((a) => !a.hidden).map((a) => a.id);
const isContainer = (id: string) => id === 'dock' || id.startsWith('page-');

/** Stable pseudo-random jiggle timing per item so icons don't move in sync. */
function jiggleVars(id: string): CSSProperties {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { ['--jd' as string]: `${0.24 + (h % 9) / 100}s`, ['--jdl' as string]: `-${(h % 17) / 100}s` } as CSSProperties;
}

export function Springboard() {
  const vp = useViewport();
  const m = gridMetrics(vp);
  const phone = vp.ff === 'phone';
  const editing = useSystem((s) => s.editing);
  const reduce = useSystem((s) => s.reduceMotion);
  const stored = useLayout((s) => s.layouts[vp.ff]);
  const put = useLayout((s) => s.put);
  const windows = useWindows((s) => s.windows);
  const recent = useWindows((s) => s.recent);
  const open = useWindows((s) => s.open);
  const top = topWindow(windows);

  const committed = useMemo<Layout>(() => {
    const l = reconcile(stored ?? defaultLayout(visibleIds()), visibleIds());
    return { ...l, pages: flow(l.pages, m.capacity) };
  }, [stored, m.capacity]);

  const [draft, setDraft] = useState<Layout | null>(null);
  const layout = draft ?? committed;
  // While editing, keep an empty page at the end as a drop target for "new page".
  const pages = editing && layout.pages[layout.pages.length - 1]?.length ? [...layout.pages, []] : layout.pages;

  const [activeId, setActiveId] = useState<string | null>(null);
  const justDragged = useRef(false);
  const pagerRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [edge, setEdge] = useState<'left' | 'right' | null>(null);
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback(
    (l: Layout, prune = false) => {
      const flowed = flow(l.pages, m.capacity);
      put(vp.ff, { dock: l.dock, pages: prune ? pruneEmptyPages(flowed) : flowed });
      setDraft(null);
    },
    [m.capacity, put, vp.ff],
  );

  const stopEditing = useCallback(() => {
    if (!useSystem.getState().editing) return;
    useSystem.getState().set({ editing: false });
    commit(layout, true);
  }, [commit, layout]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stopEditing();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stopEditing]);

  // Exiting edit mode from elsewhere (status bar "Done") prunes empty pages.
  useEffect(() => {
    if (!editing && stored && stored.pages.some((p) => !p.length) && stored.pages.length > 1) {
      put(vp.ff, { ...stored, pages: pruneEmptyPages(stored.pages) });
    }
  }, [editing, stored, put, vp.ff]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: editing ? { distance: 4 } : { delay: 450, tolerance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: editing ? { delay: 90, tolerance: 6 } : { delay: 450, tolerance: 8 } }),
  );

  const collision: CollisionDetection = (args) => {
    const hits = pointerWithin(args);
    const items = hits.filter((h) => !isContainer(String(h.id)));
    if (items.length) return items;
    if (hits.length) {
      const container = String(hits[0].id);
      // Inside a container but not on an item: snap to the nearest item of that container.
      const inside = args.droppableContainers.filter((c) => getItems(layout, container).includes(String(c.id)));
      const near = inside.length ? closestCenter({ ...args, droppableContainers: inside }) : [];
      return near.length ? near : hits;
    }
    return [];
  };

  const goToPage = (i: number) => {
    const el = pagerRef.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };

  const onDragStart = (e: DragStartEvent) => {
    justDragged.current = true;
    setActiveId(String(e.active.id));
    if (!useSystem.getState().editing) {
      useSystem.getState().set({ editing: true });
      if ('vibrate' in navigator) navigator.vibrate?.(12);
    }
    setDraft(committed);
  };

  const pointerX = (e: DragMoveEvent) => {
    const ev = e.activatorEvent as MouseEvent & TouchEvent;
    const x0 = 'touches' in ev && ev.touches?.length ? ev.touches[0].clientX : ev.clientX;
    return x0 + e.delta.x;
  };

  const onDragMove = (e: DragMoveEvent) => {
    const x = pointerX(e);
    const side = x < 44 ? 'left' : x > window.innerWidth - 44 ? 'right' : null;
    if (side !== edge) {
      setEdge(side);
      if (edgeTimer.current) clearTimeout(edgeTimer.current);
      edgeTimer.current = null;
      if (side) {
        const flip = () => {
          const el = pagerRef.current;
          const cur = el ? Math.round(el.scrollLeft / el.clientWidth) : page;
          const next = side === 'left' ? cur - 1 : cur + 1;
          if (next >= 0 && next < pages.length) goToPage(next);
          edgeTimer.current = setTimeout(flip, 900);
        };
        edgeTimer.current = setTimeout(flip, 600);
      }
    }
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || !draft) return;
    const id = String(active.id);
    const overId = String(over.id);
    const from = containerOf(draft, id);
    const to = isContainer(overId) ? overId : containerOf(draft, overId);
    if (!from || !to || from === to) return;
    const items = getItems(draft, to);
    const idx = isContainer(overId) ? items.length : items.indexOf(overId);
    const next = moveItem(draft, id, to, idx);
    if (next !== draft) setDraft(next);
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    setEdge(null);
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    setTimeout(() => (justDragged.current = false), 60);
    let next = draft ?? committed;
    if (over) {
      const id = String(active.id);
      const overId = String(over.id);
      const c = containerOf(next, id);
      if (c && !isContainer(overId) && containerOf(next, overId) === c && overId !== id) {
        next = moveItem(next, id, c, getItems(next, c).indexOf(overId));
      }
    }
    commit(next);
  };

  const onDragCancel = () => {
    setActiveId(null);
    setEdge(null);
    setDraft(null);
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    setTimeout(() => (justDragged.current = false), 60);
  };

  const launch = (id: string) => {
    if (justDragged.current || useSystem.getState().editing || isWidget(id)) return;
    open(id);
  };

  const runningIds = new Set(windows.map((w) => w.appId));
  const appOpenOnPhone = phone && !!top;
  const recents = recent.filter((id) => !layout.dock.includes(id) && runningIds.has(id) && getApp(id)).slice(0, 3);
  const dockSize = phone ? 58 : 62;
  const hideDock = appOpenOnPhone || (!phone && !!top?.fullscreen);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      autoScroll={false}
    >
      <div className={`home${editing ? ' editing' : ''}${reduce ? ' reduce' : ''}`} aria-hidden={appOpenOnPhone || undefined}>
        <div
          className="pager"
          ref={pagerRef}
          onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
          style={activeId ? { overflowX: 'hidden' } : undefined}
        >
          {pages.map((items, i) => (
            <Page key={i} index={i} items={items} m={m} phone={phone} onEmptyClick={stopEditing} activeId={activeId} runningIds={runningIds} topAppId={top?.appId} onLaunch={launch} />
          ))}
        </div>
        {pages.length > 1 && (
          <nav className="page-dots" style={{ bottom: phone ? 108 : 120 }} aria-label="Pages">
            {pages.map((_, i) => (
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

      {!phone && <div className="dock-reveal" />}
      <Dock
        items={layout.dock}
        recents={recents}
        size={dockSize}
        hidden={hideDock}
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
    </DndContext>
  );
}

interface PageProps {
  index: number;
  items: string[];
  m: GridMetrics;
  phone: boolean;
  activeId: string | null;
  runningIds: Set<string>;
  topAppId?: string;
  onEmptyClick: () => void;
  onLaunch: (id: string) => void;
}

function Page({ index, items, m, phone, activeId, runningIds, topAppId, onEmptyClick, onLaunch }: PageProps) {
  const id = `page-${index}`;
  const { setNodeRef } = useDroppable({ id });
  const pad = phone ? 20 : 56;
  return (
    <section
      className="page"
      ref={setNodeRef}
      aria-label={`Home page ${index + 1}`}
      onClick={(e) => {
        if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('grid')) onEmptyClick();
      }}
    >
      <SortableContext id={id} items={items} strategy={rectSortingStrategy}>
        <div
          className="grid"
          style={{
            top: phone ? 58 : 64,
            left: pad,
            right: phone ? pad : undefined,
            gridTemplateColumns: phone ? `repeat(${m.cols}, 1fr)` : `repeat(${m.cols}, ${m.colW}px)`,
            gridAutoRows: `${m.rowH}px`,
          }}
        >
          {items.map((it) => (
            <Tile key={it} id={it} m={m} phone={phone} hidden={activeId === it} running={runningIds.has(it)} focused={topAppId === it} onLaunch={onLaunch} />
          ))}
          {!items.length && <div className="page-empty-hint">Drop an icon here to make a new page</div>}
        </div>
      </SortableContext>
    </section>
  );
}

function Tile({ id, m, phone, hidden, running, focused, onLaunch }: { id: string; m: GridMetrics; phone: boolean; hidden: boolean; running: boolean; focused: boolean; onLaunch: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const widget = isWidget(id);
  const app = getApp(id);
  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    gridColumn: widget ? 'span 2' : undefined,
    gridRow: widget ? 'span 2' : undefined,
    padding: widget ? '0 8px 16px' : undefined,
    opacity: hidden ? 0.25 : 1,
  };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners} role="button" aria-label={widget ? undefined : `Open ${app?.name}`} tabIndex={widget ? -1 : 0}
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
      </div>
    </div>
  );
}

function Dock({ items, recents, size, hidden, runningIds, topAppId, onLaunch, activeId }: { items: string[]; recents: string[]; size: number; hidden: boolean; runningIds: Set<string>; topAppId?: string; onLaunch: (id: string) => void; activeId: string | null }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'dock' });
  return (
    <nav ref={setNodeRef} className={`dock glass${hidden ? ' autohide' : ''}${isOver && activeId ? ' over' : ''}`} aria-label="Dock">
      <SortableContext id="dock" items={items} strategy={horizontalListSortingStrategy}>
        {items.map((id) => (
          <DockItem key={id} id={id} size={size} hidden={activeId === id} running={runningIds.has(id)} focused={topAppId === id} onLaunch={onLaunch} />
        ))}
      </SortableContext>
      {recents.length > 0 && items.length > 0 && <span className="sep" />}
      {recents.map((id) => (
        <button key={id} className="tile-wrap" aria-label={`Open ${getApp(id)?.name}`} onClick={() => onLaunch(id)}>
          <AppIcon appId={id} size={size} running focused={topAppId === id} />
        </button>
      ))}
    </nav>
  );
}

function DockItem({ id, size, hidden, running, focused, onLaunch }: { id: string; size: number; hidden: boolean; running: boolean; focused: boolean; onLaunch: (id: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} role="button" tabIndex={0} aria-label={`Open ${getApp(id)?.name}`}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: hidden ? 0.25 : 1 }}
      onClick={() => onLaunch(id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onLaunch(id))}
      onContextMenu={(e) => e.preventDefault()}
      data-item={id}
    >
      <div className="jiggle tile-wrap" style={jiggleVars(id)}>
        <AppIcon appId={id} size={size} running={running} focused={focused} />
      </div>
    </div>
  );
}
