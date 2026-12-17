# alexOS

## Visitors' saved data must stay readable

Some apps keep a visitor's data in their own browser (localStorage). For visitors who aren't logged in there is no server copy, so a change that can't read the existing shape erases it for good. Logged-in visitors also have a copy in their account (see below), but the browser copy stays the working copy.

- **Roadmap progress** (`alexos.roadmap`, in `src/apps/roadmap/store.ts`). People rely on this.
  - Follow the contract comment at the top of that file: keep the key and `done`, add fields only, and never drop a tick while loading.
  - `src/apps/roadmap/store.test.ts` loads frozen copies of real saved data. Never edit those fixtures to make a test pass. If the shape changes, add a new fixture beside the old ones, which must keep loading.
- **Flashcards review history** (`alexos.flashcards`, in `src/apps/flashcards/store.ts`), keyed by permanent card ids like `lc-269`. Same rules, same kind of frozen fixtures in `store.test.ts`.
- Both stores save through `src/os/store/guarded.ts`, which sets unreadable data aside, keeps fields it doesn't know, and never lets an older version overwrite a newer save. Use it for any new store of this kind.

## Accounts

Username/password accounts (top-left button, `src/os/shell/AccountMenu.tsx`). The endpoint and DynamoDB table are the AWS stack `AlexOSAccounts` in `~/workspace/alexos-accounts` (local only); its URL is in `src/os/account/config.ts`.

- A session lasts 7 days from login; the token is kept in localStorage under `alexos.account`.
- While logged in, Roadmap and Flashcards progress is saved to the account by `src/os/account/sync.ts`, through one adapter per app (`src/apps/*/sync.ts`): three-way merge against the copy last read (`alexos.account.sync`), so nothing ticked or reviewed in another browser or offline is lost.
- Logging out clears that progress from the browser (it stays in the account). Progress made while logged out is added to the account you log in to next.
- Password rules live in two places that must agree: `src/os/account/rules.ts` (as you type) and `api/rules.mjs` in the stack (the one that counts).

## Flashcards cards are private

The cards themselves (LeetCode statements, your code, mistake notes) never go in this repo or in browser storage. They live in a private S3 bucket and are served only for a passkey-signed request; the pipeline and AWS stack are in `~/workspace/interview-cards` (local only).
