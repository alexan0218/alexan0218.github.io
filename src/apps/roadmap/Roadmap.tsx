import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLiveAccountName } from '@/os/account/store';
import { useWindows } from '@/os/store/windows';
import type { AppProps } from '@/os/types';
import {
  BY_NUM, byDiffThenNumber, CATS, count, DIFF_NAME, DIFF_SHORT, DIFFS, exportCode, FIRST_CAT, GROUPS, LIST_FULL_NAME, LISTS, onLists,
  ORDER, parseImport, PROBLEMS, problemUrl, search, stepCat, type Count, type ListKey, type Problem,
} from './model';
import { useRoadmap } from './store';
import './roadmap.css';

const LIST_SIZE = Object.fromEntries(LISTS.map(([k]) => [k, PROBLEMS.filter((p) => p.l.includes(k)).length])) as Record<ListKey, number>;
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Bar({ c, big }: { c: Count; big?: boolean }) {
  const full = c.all > 0 && c.done === c.all;
  return (
    <div className={`rm-bar${big ? ' big' : ''}${full ? ' full' : ''}`} aria-hidden="true">
      <i style={{ width: `${c.all ? Math.round((c.done * 100) / c.all) : 0}%` }} />
    </div>
  );
}

function Check({ n, label, checked, onChange, small }: { n: number; label: string; checked: boolean; onChange: (n: number, on: boolean) => void; small?: boolean }) {
  return (
    <label className={`rm-ck${small ? ' small' : ''}`}>
      <input type="checkbox" className="rm-box" checked={checked} onChange={(e) => onChange(n, e.target.checked)} aria-label={label} />
    </label>
  );
}

function Row({ p, showCat, done, setDone, goCat }: { p: Problem; showCat: boolean; done: ReadonlySet<number>; setDone: (n: number, on: boolean) => void; goCat: (id: string) => void }) {
  const extDone = p.x.filter(([n]) => done.has(n)).length;
  return (
    <li className={`rm-row${done.has(p.n) ? ' done' : ''}`}>
      <Check n={p.n} label={`完成 ${p.n} ${p.t}`} checked={done.has(p.n)} onChange={setDone} />
      <div>
        <div className="rm-ln">
          <span className="rm-num">{p.n}</span>
          <a href={problemUrl(p.s)} target="_blank" rel="noopener noreferrer">{p.t}</a>
          {p.p ? <span className="rm-tag lk">会员</span> : null}
          {showCat && (
            <button className="rm-tag cat" onClick={() => goCat(p.c)} title="打开这个分类">
              {CATS[p.c].name}
            </button>
          )}
          <span className="rm-lists" title="所在题单">
            {p.l.split('').map((k) => (
              <kbd key={k} title={LIST_FULL_NAME[k as ListKey]}>{k}</kbd>
            ))}
          </span>
        </div>
        <div className="rm-note">{p.o}</div>
        {p.x.length > 0 && (
          <details className="rm-ext">
            <summary>
              延伸 {p.x.length} 题 <b>已做 {extDone}</b>
            </summary>
            <ul>
              {p.x.map(([n, t, s]) => {
                const main = BY_NUM.get(n);
                return (
                  <li key={n} className={done.has(n) ? 'done' : ''}>
                    <Check n={n} label={`完成 ${n} ${t}`} checked={done.has(n)} onChange={setDone} small />
                    <span className="rm-num">{n}</span>
                    <a href={problemUrl(s)} target="_blank" rel="noopener noreferrer">{t}</a>
                    {main && (
                      <button className="rm-tag cat" onClick={() => goCat(main.c)} title="这道题本身也在 235 题里，勾它等于勾那道主题目">
                        {CATS[main.c].name}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </div>
    </li>
  );
}

/** Copy the progress as a list of problem numbers, or paste one in (adds only, never removes). */
function Backup() {
  const done = useRoadmap((s) => s.done);
  const merge = useRoadmap((s) => s.merge);
  const [text, setText] = useState(() => exportCode(done));
  const [msg, setMsg] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(exportCode(useRoadmap.getState().done));
      setMsg('已复制。在另一个浏览器打开这个 App，粘贴到这里再点导入。');
    } catch {
      setMsg('浏览器不允许复制，请手动选中上面的题号。');
    }
  };
  const importText = () => {
    const { nums, unknown } = parseImport(text);
    if (!nums.length) {
      setMsg(unknown.length ? '这些数字都不在题单里。' : '没有找到题号。');
      return;
    }
    const added = merge(nums);
    setText(exportCode(useRoadmap.getState().done));
    setMsg(`导入完成：新勾上 ${added} 道，${nums.length - added} 道本来就勾了${unknown.length ? `；${unknown.length} 个数字不在题单里，已忽略` : ''}。`);
  };
  return (
    <div className="rm-backup">
      <label>
        <span>进度（已勾的题号）</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} spellCheck={false} placeholder="还没有勾任何题" />
      </label>
      <div className="rm-backup-act">
        <button className="rm-btn" onClick={copy}>复制</button>
        <button className="rm-btn primary" onClick={importText}>导入</button>
      </div>
      <p className="rm-msg" role="status">{msg || '导入只会增加勾选，不会取消已有的。'}</p>
    </div>
  );
}

export default function Roadmap({ windowId, args }: AppProps) {
  const account = useLiveAccountName();
  const setArgs = useWindows((s) => s.setArgs);
  const doneList = useRoadmap((s) => s.done);
  const lists = useRoadmap((s) => s.lists);
  const hideDone = useRoadmap((s) => s.hideDone);
  const { setDone, toggleList, clearLists, setHideDone } = useRoadmap.getState();
  const done = useMemo(() => new Set(doneList), [doneList]);

  const [cur, setCur] = useState(() => (args.cat && CATS[args.cat] ? args.cat : FIRST_CAT));
  const [q, setQ] = useState('');
  const [backup, setBackup] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Opened again with ?open=roadmap&cat=dp while already open.
  useEffect(() => {
    if (args.cat && CATS[args.cat] && args.cat !== cur) setCur(args.cat);
  }, [args.cat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Remember the category in the window, so a restored session opens where it was.
  useEffect(() => {
    if (args.cat !== cur) setArgs(windowId, { ...args, cat: cur });
  }, [cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const pool = useMemo(() => PROBLEMS.filter((p) => onLists(p, lists)), [lists]);
  const total = count(pool, done);
  const byDiff = DIFFS.map((d) => count(pool.filter((p) => p.d === d), done));
  const perCat = useMemo(() => Object.fromEntries(ORDER.map((id) => [id, count(pool.filter((p) => p.c === id), done)])), [pool, done]);

  const query = q.trim();
  const base = query ? search(pool, query) : pool.filter((p) => p.c === cur);
  const head = count(base, done);
  const sections = DIFFS.map((d) => {
    const all = base.filter((p) => p.d === d);
    return { d, c: count(all, done), rows: all.filter((p) => !hideDone || !done.has(p.n)).sort(byDiffThenNumber) };
  }).filter((s) => s.c.all > 0);

  const goCat = (id: string, focusTab = false) => {
    setQ('');
    setCur(id);
    const narrow = (rootRef.current?.clientWidth ?? 1000) < 760;
    requestAnimationFrame(() => {
      if (focusTab) document.getElementById(`${windowId}-t-${id}`)?.focus();
      else if (narrow) headRef.current?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
      else mainRef.current?.scrollTo({ top: 0 });
    });
  };

  // Shortcuts only act while focus is inside this window.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (t === searchRef.current && e.key === 'Escape') {
      setQ('');
      searchRef.current?.blur();
      return;
    }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && (t as HTMLInputElement).type !== 'checkbox';
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') {
      e.preventDefault();
      searchRef.current?.focus();
    } else if (e.key === 'h' || e.key === 'H') {
      setHideDone(!hideDone);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      goCat(stepCat(cur, e.key === 'ArrowRight' ? 1 : -1), !!t.closest('.rm-map'));
    }
  };

  return (
    <div className="rm" ref={rootRef} tabIndex={-1} onKeyDown={onKey}>
      <aside className="rm-side">
        <header className="rm-intro">
          <h1>刷题路线图</h1>
          <p>Grind 75、Blind 75、Top Interview 150、NeetCode 150 四个题单合并去重，共 235 题，按面试最优解归入 29 个分类。</p>
        </header>

        <section className="rm-tot" aria-label="总进度">
          <div className="rm-big" aria-live="polite">
            <b>{total.done}</b>
            <span>/ {total.all} 道已完成</span>
          </div>
          <Bar c={total} big />
          <div className="rm-dif">
            {DIFFS.map((d, i) => (
              <div key={d}>
                <span>
                  <i className={`rm-dot ${d}`} />
                  {DIFF_SHORT[d]}
                  <b>{byDiff[i].done}/{byDiff[i].all}</b>
                </span>
                <Bar c={byDiff[i]} />
              </div>
            ))}
          </div>
          <div className="rm-store">
            <span>{account ? `进度已保存到账号 ${account}` : '进度只保存在这个浏览器里。左上角登录后会保存到账号'}</span>
            <button className="rm-link" aria-expanded={backup} onClick={() => setBackup(!backup)}>
              备份 / 导入
            </button>
          </div>
          {backup && <Backup />}
        </section>

        <nav className="rm-map" aria-label="分类">
          {GROUPS.map(([g, cats]) => (
            <section key={g} className="rm-grp">
              <h2>{g}</h2>
              <div className="rm-nodes">
                {cats.map(([id, name]) => {
                  const c = perCat[id];
                  return (
                    <button
                      key={id}
                      id={`${windowId}-t-${id}`}
                      className="rm-node"
                      aria-current={!query && id === cur ? 'true' : undefined}
                      onClick={() => goCat(id)}
                    >
                      <span className="rm-nm">
                        {name}
                        <small>{c.done}/{c.all}</small>
                      </span>
                      <Bar c={c} />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>
        <p className="rm-keys">
          <kbd>←</kbd>
          <kbd>→</kbd> 切换分类 · <kbd>/</kbd> 搜索 · <kbd>H</kbd> 隐藏已完成
        </p>
      </aside>

      <main className="rm-main" ref={mainRef}>
        <div className="rm-lf" role="group" aria-label="按题单筛选">
          <span>只看题单</span>
          {LISTS.map(([k, name]) => (
            <button key={k} className="rm-chip" aria-pressed={lists.includes(k)} onClick={() => toggleList(k)}>
              {name}
              <small>{LIST_SIZE[k]}</small>
            </button>
          ))}
          {lists.length > 0 && (
            <>
              <button className="rm-chip clr" onClick={clearLists}>全部</button>
              <span className="rm-lfnote">多选时显示属于任一题单的题</span>
            </>
          )}
        </div>

        <header className="rm-ch" ref={headRef}>
          <div>
            <div className="rm-grpn">{query ? '搜索结果' : CATS[cur].group}</div>
            <h2>{query ? `“${query}”` : CATS[cur].name}</h2>
          </div>
          <div className="rm-cnt">
            <b>{head.done}</b> / {head.all}
          </div>
          <Bar c={head} big />
        </header>

        <div className="rm-tools">
          <label className="rm-srch">
            <input
              ref={searchRef}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜索题号或标题"
              aria-label="搜索题目"
            />
            <kbd>/</kbd>
          </label>
          <label className="rm-tog">
            <input type="checkbox" className="rm-box" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> 隐藏已完成
          </label>
        </div>

        {sections.length ? (
          sections.map((s) => (
            <section key={s.d} className="rm-sec">
              <h3>
                <i className={`rm-dot ${s.d}`} />
                {DIFF_NAME[s.d]}
                <small>{s.c.done} / {s.c.all}</small>
              </h3>
              {s.rows.length ? (
                <ul className="rm-rows">
                  {s.rows.map((p) => (
                    <Row key={p.n} p={p} showCat={!!query} done={done} setDone={setDone} goCat={goCat} />
                  ))}
                </ul>
              ) : (
                <p className="rm-empty">这一档全部完成了。</p>
              )}
            </section>
          ))
        ) : (
          <p className="rm-empty">{query ? '没有匹配的题目。' : '所选题单在这个分类下没有题。'}</p>
        )}

        <footer className="rm-key">
          <p>
            <kbd>G</kbd> Grind 75 · <kbd>B</kbd> Blind 75 · <kbd>T</kbd> Top Interview 150 · <kbd>N</kbd> NeetCode 150。“会员”为 LeetCode
            Premium 题。延伸题可以打勾，不计入进度；带分类标签的延伸题本身也在这 235 题内，勾它等于勾那道主题目，会计入对应分类。归类依据是每题下面那行最优解思路。
          </p>
        </footer>
      </main>
    </div>
  );
}
