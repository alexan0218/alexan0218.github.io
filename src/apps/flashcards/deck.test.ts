import { describe, expect, it } from 'vitest';
import { parseDeck } from './deck';

const sub = (id: string, status: string, at: number, extra: Record<string, unknown> = {}) => ({ id, at, status, lang: 'Python3', code: `code ${id}`, ...extra });

describe('solutions on the back of a card', () => {
  it('reads each solution with its mistake comments, line by line', () => {
    const deck = parseDeck({
      version: 2,
      problems: [
        {
          id: 'lc-1',
          number: 1,
          title: 'Two Sum',
          submissions: [sub('w1', 'Wrong Answer', 1), sub('a1', 'Accepted', 2), sub('a2', 'Accepted', 3)],
          solutions: [
            {
              id: 'a1',
              at: 2,
              lang: 'Python3',
              runtime: '3 ms',
              memory: '17 MB',
              label: 'Hash map',
              attempt: false,
              code: 'def f():\n    seen = {}\n    return []',
              marks: [
                { line: 2, tries: [{ n: 1, status: 'Wrong Answer', say: 'returned `None`' }] },
                { line: -1, tries: [{ n: 1, status: 'Wrong Answer', say: 'top note' }] },
              ],
            },
            { id: 'a2', at: 3, lang: 'Python3', runtime: null, memory: null, label: 'Brute force', attempt: false, code: 'x', marks: [] },
          ],
        },
      ],
    });
    const [p] = deck.problems;
    expect(p.solutions.map((s) => s.label)).toEqual(['Hash map', 'Brute force']);
    expect(p.solutions[0].marks).toEqual([
      { line: -1, tries: [{ n: 1, status: 'Wrong Answer', say: 'top note' }] },
      { line: 2, tries: [{ n: 1, status: 'Wrong Answer', say: 'returned `None`' }] },
    ]);
    expect(p.submissions).toHaveLength(3);
  });

  it('moves a comment for a line past the end to the top, and drops malformed pieces', () => {
    const deck = parseDeck({
      problems: [
        {
          id: 'lc-2',
          number: 2,
          title: 'P',
          submissions: [sub('a', 'Accepted', 1)],
          solutions: [
            { id: 'a', code: 'one line', marks: [{ line: 9, tries: [{ n: 1, status: 'Wrong Answer', say: 'x' }] }, { line: 0, tries: [] }, 'junk'] },
            { id: 'no code' },
          ],
        },
      ],
    });
    expect(deck.problems[0].solutions).toHaveLength(1);
    expect(deck.problems[0].solutions[0].marks).toEqual([{ line: -1, tries: [{ n: 1, status: 'Wrong Answer', say: 'x' }] }]);
  });

  it('builds a back from the history for a deck made before solutions existed', () => {
    const deck = parseDeck({
      version: 1,
      problems: [
        {
          id: 'lc-3',
          number: 3,
          title: 'Old',
          submissions: [sub('w1', 'Wrong Answer', 1, { note: 'off by one' }), sub('a1', 'Accepted', 2, { runtime: '1 ms' }), sub('w2', 'Time Limit Exceeded', 3)],
        },
        { id: 'lc-4', number: 4, title: 'Never solved', submissions: [sub('w', 'Wrong Answer', 1, { note: 'wrong base case' })] },
      ],
    });
    const [old, unsolved] = deck.problems;
    expect(old.solutions).toHaveLength(1);
    expect(old.solutions[0]).toMatchObject({ id: 'a1', attempt: false, runtime: '1 ms', code: 'code a1' });
    expect(old.solutions[0].marks).toEqual([
      {
        line: -1,
        tries: [
          { n: 1, status: 'Wrong Answer', say: 'off by one' },
          { n: 3, status: 'Time Limit Exceeded', say: '' },
        ],
      },
    ]);
    expect(unsolved.solutions[0]).toMatchObject({ id: 'w', attempt: true });
  });
});
