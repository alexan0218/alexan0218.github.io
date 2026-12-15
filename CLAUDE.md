# alexOS

## Visitors' saved data must stay readable

Some apps keep a visitor's data only in their own browser (localStorage). There is no server copy, so a change that can't read the existing shape erases it for good.

- **Roadmap progress** (`alexos.roadmap`, in `src/apps/roadmap/store.ts`). People rely on this.
  - Follow the contract comment at the top of that file: keep the key and `done`, add fields only, and never drop a tick while loading.
  - `src/apps/roadmap/store.test.ts` loads frozen copies of real saved data. Never edit those fixtures to make a test pass. If the shape changes, add a new fixture beside the old ones, which must keep loading.
- **Flashcards review history** (`alexos.flashcards`, in `src/apps/flashcards/store.ts`), keyed by permanent card ids like `lc-269`. Same rules, same kind of frozen fixtures in `store.test.ts`.
- Both stores save through `src/os/store/guarded.ts`, which sets unreadable data aside, keeps fields it doesn't know, and never lets an older version overwrite a newer save. Use it for any new store of this kind.

## Flashcards cards are private

The cards themselves (LeetCode statements, your code, mistake notes) never go in this repo or in browser storage. They live in a private S3 bucket and are served only for a passkey-signed request; the pipeline and AWS stack are in `~/workspace/interview-cards` (local only).
