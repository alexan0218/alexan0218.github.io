import { describe, expect, it } from 'vitest';
import { flags, parseLine } from './parse';

describe('terminal parser', () => {
  it('splits words with quotes and escapes', () => {
    expect(parseLine(`echo "hello world" it\\'s 'a b'`).argv).toEqual(['echo', 'hello world', "it's", 'a b']);
    expect(parseLine('  ls   -l  ').argv).toEqual(['ls', '-l']);
    expect(parseLine('echo ""').argv).toEqual(['echo', '']);
  });

  it('extracts > and >> redirection', () => {
    expect(parseLine('echo hi > a.txt')).toEqual({ argv: ['echo', 'hi'], redirect: { path: 'a.txt', append: false } });
    expect(parseLine('echo hi>>a.txt')).toEqual({ argv: ['echo', 'hi'], redirect: { path: 'a.txt', append: true } });
    expect(() => parseLine('echo hi >')).toThrow('missing file');
    expect(() => parseLine('echo "oops')).toThrow('unterminated');
  });

  it('groups single-letter flags', () => {
    const r = flags(['-rf', 'a', '-l', 'b']);
    expect([...r.f].sort()).toEqual(['f', 'l', 'r']);
    expect(r.rest).toEqual(['a', 'b']);
  });
});
