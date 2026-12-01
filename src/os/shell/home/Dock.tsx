import { useDraggable } from '@dnd-kit/core';
import type { HTMLAttributes } from 'react';
import { getApp } from '../../registry';
import { AppIcon } from '../AppIcon';
import { jiggleVars, RECENT } from './shared';

interface DockProps {
  pressHandlers: Pick<HTMLAttributes<HTMLElement>, 'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel' | 'onPointerLeave'>;
  dockRef: (el: HTMLElement | null) => void;
  items: string[];
  /** Running apps that aren't kept in the dock, shown after a separator. */
  recents: string[];
  size: number;
  editing: boolean;
  hidden: boolean;
  /** A dragged icon is over the dock. */
  over: boolean;
  runningIds: Set<string>;
  topAppId?: string;
  onLaunch: (id: string) => void;
  activeId: string | null;
}

export function Dock({ pressHandlers, dockRef, items, recents, size, editing, hidden, over, runningIds, topAppId, onLaunch, activeId }: DockProps) {
  const icon = (id: string, recent: boolean) => (
    <DockIcon
      key={id}
      id={id}
      recent={recent}
      size={size}
      editing={editing}
      hidden={activeId === id}
      running={recent || runningIds.has(id)}
      focused={topAppId === id}
      onLaunch={onLaunch}
    />
  );
  return (
    <nav ref={dockRef} className={`dock glass${hidden ? ' autohide' : ''}${over ? ' over' : ''}`} aria-label="Dock" {...pressHandlers}>
      {items.map((id) => icon(id, false))}
      {recents.length > 0 && items.length > 0 && <span className="sep" />}
      {recents.map((id) => icon(id, true))}
    </nav>
  );
}

interface DockIconProps {
  id: string;
  recent: boolean;
  size: number;
  editing: boolean;
  hidden: boolean;
  running: boolean;
  focused: boolean;
  onLaunch: (id: string) => void;
}

/** A dock icon. Running apps that aren't kept in the dock ("recent") can be dragged into it or onto a page too. */
function DockIcon({ id, recent, size, editing, hidden, running, focused, onLaunch }: DockIconProps) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: recent ? RECENT + id : id, disabled: !editing });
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
