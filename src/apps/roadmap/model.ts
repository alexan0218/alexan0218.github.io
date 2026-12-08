/**
 * LeetCode study roadmap: Grind 75 ∪ Blind 75 ∪ Top Interview 150 ∪ NeetCode 150 (235 problems), each filed
 * under one of 29 roadmap categories by its best interview solution, with follow-up problems.
 * The data comes from the claude.ai dashboard "刷题路线图" and is kept as is in problems.json.
 */
import raw from './problems.json';

export type Diff = 'E' | 'M' | 'H';
export type ListKey = 'G' | 'B' | 'T' | 'N';

export interface Problem {
  /** LeetCode number. */
  n: number;
  /** Title. */
  t: string;
  /** URL slug on leetcode.com. */
  s: string;
  d: Diff;
  /** Category id (see GROUPS). */
  c: string;
  /** One line on the best interview solution: the reason for the category. */
  o: string;
  /** Lists the problem is on, e.g. "GBTN". */
  l: string;
  /** LeetCode Premium. */
  p: 0 | 1;
  /** Follow-up problems: [number, title, slug]. */
  x: [number, string, string][];
}

export const PROBLEMS = raw as Problem[];

/** Roadmap groups and their categories, in display order. */
export const GROUPS: [string, [string, string][]][] = [
  ['数组操作', [['prefix', '前缀和'], ['diff', '差分数组'], ['matrix', '二维数组']]],
  ['双指针技巧', [['twoptr', '数组双指针'], ['window', '滑动窗口'], ['bsearch', '二分搜索']]],
  ['链表', [['list', '链表技巧']]],
  ['基础数据结构', [['stack', '栈与队列'], ['mono', '单调栈 / 队列'], ['hash', '哈希']]],
  ['高级数据结构', [['bst', '二叉搜索树'], ['heap', '堆'], ['trie', '字典树'], ['design', '数据结构设计']]],
  ['二叉树', [['tree', '递归遍历'], ['level', '层序遍历']]],
  ['图论', [['graph', '图'], ['uf', '并查集'], ['topo', '拓扑排序']]],
  ['遍历视角', [['backtrack', '回溯算法'], ['dfs', '深度优先搜索']]],
  ['子问题视角', [['divide', '分治算法'], ['dp', '动态规划']]],
  ['广度优先', [['bfs', '广度优先搜索'], ['shortest', '最短路径']]],
  ['其他算法', [['math', '数学'], ['bit', '位运算'], ['greedy', '贪心算法'], ['interval', '区间问题']]],
];

export interface Category {
  id: string;
  name: string;
  group: string;
}

export const CATS: Record<string, Category> = {};
/** Category ids in roadmap order (← / → step through these). */
export const ORDER: string[] = [];
for (const [group, cats] of GROUPS) {
  for (const [id, name] of cats) {
    CATS[id] = { id, name, group };
    ORDER.push(id);
  }
}
export const FIRST_CAT = 'twoptr';

export const BY_NUM = new Map(PROBLEMS.map((p) => [p.n, p]));

export const LISTS: [ListKey, string][] = [
  ['G', 'Grind 75'],
  ['B', 'Blind 75'],
  ['T', 'Top 150'],
  ['N', 'NeetCode 150'],
];
export const LIST_FULL_NAME: Record<ListKey, string> = { G: 'Grind 75', B: 'Blind 75', T: 'Top Interview 150', N: 'NeetCode 150' };

export const DIFFS: Diff[] = ['E', 'M', 'H'];
export const DIFF_NAME: Record<Diff, string> = { E: '简单 · Easy', M: '中等 · Medium', H: '困难 · Hard' };
export const DIFF_SHORT: Record<Diff, string> = { E: '简单', M: '中等', H: '困难' };

/** Every problem number that can be ticked: the 235 main problems and all follow-ups (569 in all). */
export const TICKABLE = new Set<number>([...PROBLEMS.map((p) => p.n), ...PROBLEMS.flatMap((p) => p.x.map((x) => x[0]))]);

export const problemUrl = (slug: string) => `https://leetcode.com/problems/${slug}/`;

/** On any of the selected lists (no selection = all lists). */
export const onLists = (p: Problem, lists: readonly ListKey[]) => !lists.length || lists.some((k) => p.l.includes(k));

export interface Count {
  done: number;
  all: number;
}

export function count(ps: readonly Problem[], done: ReadonlySet<number>): Count {
  let d = 0;
  for (const p of ps) if (done.has(p.n)) d++;
  return { done: d, all: ps.length };
}

/** Search by number prefix ("15" → 15, 150, 153…) or by title words, case-insensitive. */
export function search(ps: readonly Problem[], query: string): Problem[] {
  const q = query.trim().toLowerCase();
  if (!q) return ps.slice();
  return ps.filter((p) => String(p.n).startsWith(q) || p.t.toLowerCase().includes(q));
}

/** Easy, then Medium, then Hard; by number within each. */
export const byDiffThenNumber = (a: Problem, b: Problem) => DIFFS.indexOf(a.d) - DIFFS.indexOf(b.d) || a.n - b.n;

/** The category `delta` steps from `cur`, wrapping around. */
export function stepCat(cur: string, delta: number): string {
  const i = ORDER.indexOf(cur);
  return ORDER[(((i < 0 ? 0 : i) + delta) % ORDER.length + ORDER.length) % ORDER.length];
}

/** Progress as text: the ticked problem numbers, ascending, comma-separated. */
export const exportCode = (done: Iterable<number>) => [...done].sort((a, b) => a - b).join(', ');

/**
 * Read problem numbers out of pasted text: an export code, a JSON array, or the claude.ai dashboard's saved
 * progress ({"done": [...]}) all work. Numbers that aren't on the roadmap are reported, not kept.
 */
export function parseImport(text: string): { nums: number[]; unknown: number[] } {
  const seen = new Set<number>();
  const nums: number[] = [];
  const unknown: number[] = [];
  for (const m of text.matchAll(/\d+/g)) {
    const n = Number(m[0]);
    if (seen.has(n)) continue;
    seen.add(n);
    (TICKABLE.has(n) ? nums : unknown).push(n);
  }
  return { nums, unknown };
}
