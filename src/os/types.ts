import type { ComponentType, LazyExoticComponent } from 'react';
import type { IconName } from './icons';

export type AppArgs = Record<string, string>;

export interface AppProps {
  windowId: string;
  args: AppArgs;
}

export interface Size {
  w: number;
  h: number;
}

/** Everything the OS needs to know about an app. One per `src/apps/<id>/manifest.ts`. */
export interface AppManifest {
  id: string;
  name: string;
  icon: IconName;
  /** Draw the icon glyph in the accent color. */
  accentIcon?: boolean;
  description: string;
  component: LazyExoticComponent<ComponentType<AppProps>>;
  defaultSize: Size;
  minSize: Size;
  multiInstance?: boolean;
  /** Only the site owner (passkey) can use it. */
  requiresAdmin?: boolean;
  /** Not shown on the home screen (still openable via deep link). */
  hidden?: boolean;
  /** Dark, opaque-ish window body (e.g. 3D scenes) instead of glass. */
  solidBody?: boolean;
  /** Always-mounted, invisible component for work that continues while the app is closed. Keep it small. */
  service?: ComponentType;
  /** Modeled memory use in MB while open, for the memory manager and widget. Defaults to 60. */
  memory?: number;
  /** Hook returning 0..1 to draw a progress ring on the app icon, or null for none. */
  useProgress?: () => number | null;
}
