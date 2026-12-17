/**
 * alexOS accounts endpoint (AWS Lambda function URL, stack "AlexOSAccounts" in ~/workspace/alexos-accounts).
 * Not a secret: everything past register/login needs a session token.
 */
const ENDPOINT = 'https://njhqvg2yxho4x7syfafwvwhyte0crozg.lambda-url.us-west-2.on.aws/';

/**
 * On the dev server only, a local copy of the endpoint can stand in (`npm run local` in alexos-accounts):
 *   localStorage['alexos.dev.accountsUrl'] = 'http://localhost:8787/'
 */
function devOverride(): string | null {
  if (!import.meta.env.DEV) return null;
  try {
    return localStorage.getItem('alexos.dev.accountsUrl');
  } catch {
    return null;
  }
}

export const ACCOUNTS_URL = devOverride() || ENDPOINT;
