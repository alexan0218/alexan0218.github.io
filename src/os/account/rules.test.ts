import { describe, expect, it } from 'vitest';
import { passwordProblem, passwordRules, usernameProblem } from './rules';

// Same cases as the server's tests (alexos-accounts/api/index.test.mjs): the two rule sets must agree.
describe('account rules', () => {
  it('password: at least one uppercase, one lowercase and one allowed symbol, 8 to 64 characters', () => {
    expect(passwordProblem('Grind#75ok')).toBeNull();
    expect(passwordProblem('Aa!aaaaa')).toBeNull();
    expect(passwordProblem('aaaaaaa!')).toMatch(/uppercase/);
    expect(passwordProblem('AAAAAAA!')).toMatch(/lowercase/);
    expect(passwordProblem('Aaaaaaaa')).toMatch(/symbol/);
    expect(passwordProblem('Aa!aaa')).toMatch(/8 to 64/);
    expect(passwordProblem('Aa!' + 'a'.repeat(61))).toBeNull();
    expect(passwordProblem('Aa!' + 'a'.repeat(62))).toMatch(/8 to 64/);
    for (const bad of ['%', '&', '<', '>', '"', "'", '\\', '/', ' ']) expect(passwordProblem(`Aa!aaaaa${bad}`)).toMatch(/only letters/);
    expect(passwordRules('Grind#75ok').every((r) => r.ok)).toBe(true);
  });
  it('username', () => {
    expect(usernameProblem('alex')).toBeNull();
    expect(usernameProblem('Alex_an.0218')).toBeNull();
    expect(usernameProblem('al')).toMatch(/3 to 24/);
    expect(usernameProblem('_alex')).toMatch(/start with/);
    expect(usernameProblem('al ex')).toMatch(/letters, digits/);
  });
});
