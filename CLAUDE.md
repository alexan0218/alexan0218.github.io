# alexOS

## Visitors' saved data must stay readable

Some apps keep a visitor's data only in their own browser (localStorage). There is no server copy, so a change that can't read the existing shape erases it for good.

- **Roadmap progress** (`alexos.roadmap`, in `src/apps/roadmap/store.ts`). People rely on this.
  - Follow the contract comment at the top of that file: keep the key and `done`, add fields only, and never drop a tick while loading.
  - `src/apps/roadmap/store.test.ts` loads frozen copies of real saved data. Never edit those fixtures to make a test pass. If the shape changes, add a new fixture beside the old ones, which must keep loading.
