import { useState } from 'react';
import { useLayout } from '@/os/layout/store';
import { ACCENTS, WALLPAPERS, useSystem } from '@/os/store/system';
import { resetFs } from '@/os/fs/vfs';
import './settings.css';

export default function Settings() {
  const s = useSystem();
  const resetLayout = useLayout((l) => l.reset);
  const [notice, setNotice] = useState<string | null>(null);

  const eraseFiles = async () => {
    await resetFs();
    setNotice('Your files in /home were reset.');
  };

  return (
    <div className="settings">
      <section aria-labelledby="s-wall">
        <h2 id="s-wall">Wallpaper</h2>
        <div className="wall-grid" role="radiogroup" aria-labelledby="s-wall">
          {WALLPAPERS.map((w) => (
            <button key={w.id} role="radio" aria-checked={s.wallpaper === w.id} className="wall" onClick={() => s.set({ wallpaper: w.id })}>
              <span style={{ backgroundImage: `url(/wallpapers/${w.id}-sm.webp)` }} />
              <b>{w.name}</b>
              <small>{w.place}</small>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="s-accent">
        <h2 id="s-accent">Accent color</h2>
        <div className="row" role="radiogroup" aria-labelledby="s-accent">
          {ACCENTS.map((a) => (
            <button key={a.id} role="radio" aria-checked={s.accent === a.id} className="swatch" style={{ background: a.hex }} title={a.name} aria-label={a.name} onClick={() => s.set({ accent: a.id })} />
          ))}
        </div>
      </section>

      <section aria-labelledby="s-glass">
        <h2 id="s-glass">Glass</h2>
        <label className="slider">
          <span>Clear</span>
          <input type="range" min={0} max={1} step={0.05} value={s.glass} onChange={(e) => s.set({ glass: Number(e.target.value) })} aria-labelledby="s-glass" />
          <span>Frosted</span>
        </label>
      </section>

      <section aria-labelledby="s-motion">
        <h2 id="s-motion">Motion</h2>
        <label className="toggle">
          <input type="checkbox" checked={s.reduceMotion} onChange={(e) => s.set({ reduceMotion: e.target.checked })} />
          <span>Reduce motion (no jiggle, no window animations)</span>
        </label>
      </section>

      <section aria-labelledby="s-reset">
        <h2 id="s-reset">Reset</h2>
        <div className="row">
          <button className="btn" onClick={() => { resetLayout(); setNotice('Home screen layout reset.'); }}>Reset home screen layout</button>
          <button className="btn" onClick={eraseFiles}>Reset my files</button>
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        <p className="fine">Settings, layout, files and focus jars are stored only in this browser.</p>
      </section>
    </div>
  );
}
