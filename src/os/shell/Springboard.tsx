import { DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragMoveEvent, type DragStartEvent } from '@dnd-kit/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addWidget, compactPages, isWidget, moveToDock, normalize, pageCount, placeAt, removeWidget, type Grid, type Layout } from '../layout/model';
import { useLayout } from '../layout/store';
import { apps, getApp } from '../registry';
import { useSystem } from '../store/system';
import { topWindow, useWindows } from '../store/windows';
import { gridMetrics, useViewport } from '../useViewport';
import { AppIcon } from './AppIcon';
import { Dock } from './home/Dock';
import { dropTarget, sameTarget, type Target } from './home/dropTarget';
import { Page } from './home/Page';
import { realId } from './home/shared';
import { useLongPress } from './home/useLongPress';
import { WidgetGallery } from './home/WidgetGallery';
import { renderWidget } from './widgets';

const visibleIds = () => apps.filter((a) => !a.hidden).map((a) => a.id);
/** Hold a dragged item this close to a side of the screen to flip pages. */
const EDGE_PX = 44;

/**
 * The home screen: pages of icons and widgets on a grid, the dock, and jiggle mode. Items move only in jiggle
 * mode (a long-press on an app or widget starts it); outside it, a click opens the app and a swipe turns pages.
 */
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
  const commit = useCallback((l: Layout) => put(vp.ff, l), [put, vp.ff]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [target, setTargetState] = useState<Target | null>(null);
  const targetRef = useRef<Target | null>(null);
  const setTarget = (t: Target | null) => {
    if (sameTarget(t, targetRef.current)) return;
    targetRef.current = t;
    setTargetState(t);
  };
  const pagerRef = useRef<HTMLDivElement>(null);
  const gridRefs = useRef<(HTMLDivElement | null)[]>([]);
  const dockRef = useRef<HTMLElement | null>(null);
  const [page, setPage] = useState(0);
  const [edge, setEdge] = useState<'left' | 'right' | null>(null);
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPress = useLongPress();

  const stopEditing = useCallback(() => {
    if (useSystem.getState().editing) useSystem.getState().set({ editing: false });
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

  // Every draggable is disabled outside jiggle mode, so these only act while editing.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 90, tolerance: 6 } }),
  );

  const currentPage = () => {
    const el = pagerRef.current;
    return el ? Math.round(el.scrollLeft / Math.max(1, el.clientWidth)) : page;
  };
  const goToPage = (i: number) => pagerRef.current?.scrollTo({ left: i * pagerRef.current.clientWidth, behavior: reduce ? 'auto' : 'smooth' });

  const pointerOf = (e: DragMoveEvent) => {
    const ev = e.activatorEvent as MouseEvent & TouchEvent;
    const t = 'touches' in ev && ev.touches?.length ? ev.touches[0] : ev;
    return { x: t.clientX + e.delta.x, y: t.clientY + e.delta.y };
  };

  // Holding a dragged item at a side of the screen flips pages, repeatedly while it stays there.
  const watchEdge = (x: number) => {
    const side = x < EDGE_PX ? 'left' : x > window.innerWidth - EDGE_PX ? 'right' : null;
    if (side === edge) return;
    setEdge(side);
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
    edgeTimer.current = null;
    if (!side) return;
    const flip = () => {
      const next = currentPage() + (side === 'left' ? -1 : 1);
      if (next >= 0 && next < pages) goToPage(next);
      edgeTimer.current = setTimeout(flip, 900);
    };
    edgeTimer.current = setTimeout(flip, 600);
  };

  const onDragStart = (e: DragStartEvent) => {
    longPress.cancel();
    setActiveId(realId(e.active.id));
  };

  const onDragMove = (e: DragMoveEvent) => {
    const pointer = pointerOf(e);
    watchEdge(pointer.x);
    const pg = currentPage();
    setTarget(
      dropTarget({ id: realId(e.active.id), pointer, rect: e.active.rect.current.translated, dock: dockRef.current, grid: gridRefs.current[pg], page: pg, m }),
    );
  };

  const endDrag = () => {
    setActiveId(null);
    setEdge(null);
    setTarget(null);
    if (edgeTimer.current) clearTimeout(edgeTimer.current);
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
    if (longPress.suppressClick.current || useSystem.getState().editing || isWidget(id)) return;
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
  const byPage = Array.from({ length: pages }, (_, i) => Object.entries(layout.items).filter(([, c]) => c.page === i));

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragMove={onDragMove} onDragEnd={onDragEnd} onDragCancel={endDrag} autoScroll={false}>
      <div className={`home${editing ? ' editing' : ''}${reduce ? ' reduce' : ''}`} aria-hidden={appOpenOnPhone || undefined} {...longPress.handlers}>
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
        pressHandlers={longPress.handlers}
        dockRef={(el) => (dockRef.current = el)}
        items={layout.dock}
        recents={recents}
        size={phone ? 58 : 62}
        editing={editing}
        // Maximized windows stop above the dock, so it only hides behind a phone's full-screen app.
        hidden={appOpenOnPhone}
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
