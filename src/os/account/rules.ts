/**
 * Username and password rules, checked as you type. The server (~/workspace/alexos-accounts/api/rules.mjs)
 * applies the same rules and has the last word: keep the two in step.
 */

/** Symbols a password may use. Characters that get escaped in URLs, HTML or JSON (% & < > " ' \ / space) are not allowed. */
export const SYMBOLS = '!@#$^*-_+=.?~';

const USERNAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,23}$/;
const PASSWORD_CHARS = /^[A-Za-z0-9!@#$^*\-_+=.?~]*$/;

/** Why a username can't be used, or null if it can. */
export function usernameProblem(name: string): string | null {
  if (name.length < 3 || name.length > 24) return 'Username must be 3 to 24 characters.';
  if (!USERNAME.test(name)) return 'Username can use letters, digits, _ . and -, and must start with a letter or digit.';
  return null;
}

/** The password rules, each with whether `pw` meets it. */
export function passwordRules(pw: string): { rule: string; ok: boolean }[] {
  return [
    { rule: '8 to 64 characters', ok: pw.length >= 8 && pw.length <= 64 },
    { rule: 'an uppercase letter', ok: /[A-Z]/.test(pw) },
    { rule: 'a lowercase letter', ok: /[a-z]/.test(pw) },
    { rule: `a symbol: ${SYMBOLS.split('').join(' ')}`, ok: /[!@#$^*\-_+=.?~]/.test(pw) },
    { rule: 'only letters, digits and those symbols', ok: PASSWORD_CHARS.test(pw) },
  ];
}

/** Why a password can't be used, or null if it can. */
export function passwordProblem(pw: string): string | null {
  const missing = passwordRules(pw).filter((r) => !r.ok).map((r) => r.rule);
  return missing.length ? `Password needs ${missing.join(', ')}.` : null;
}
