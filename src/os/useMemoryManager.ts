import { useEffect } from 'react';
import { toEvict, visibleIds } from './memory';
import { getApp } from './registry';
import { useUi } from './store/ui';
import { useWindows } from './store/windows';

const memOf = (appId: string) => getApp(appId)?.memory;

/** Keeps modeled memory at or under the limit by closing background apps, least recently used first. */
export function useMemoryManager(phone: boolean) {
  const windows = useWindows((s) => s.windows);
  useEffect(() => {
    const evict = toEvict(windows, visibleIds(windows, phone), memOf);
    if (!evict.length) return;
    const { close } = useWindows.getState();
    for (const w of evict) close(w.id);
    const names = [...new Set(evict.map((w) => getApp(w.appId)?.name ?? w.appId))];
    useUi.getState().notify(`Closed ${names.join(' and ')} to free memory`);
  }, [windows, phone]);
}
