# alexOS — alexan0218.github.io

A small, iPadOS-style web OS. Apps open as windows on tablets and desktops and full screen on phones.
Long-press an icon or widget to rearrange the home screen (see Gestures).

- **Stack:** Vite, React 19, TypeScript, Tailwind CSS v4, Zustand, Motion, dnd-kit
- **3D:** three.js via @react-three/fiber, drei and Rapier physics (loaded only by the Tomato app)
- **Hosting:** GitHub Pages, built by GitHub Actions (`.github/workflows/deploy.yml`). No servers, $0.

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run lint
npm run build      # outputs dist/
```

## Add an app

Create `src/apps/<id>/manifest.ts` (copy one from another app) and a component. The registry picks it up
automatically: it appears on the home screen and at `/?open=<id>`.

**Apps are self-contained.** An app never opens, links to, mentions or changes another app, in its
content or its code. Only the OS (home screen, dock, deep links, `404.html`) launches apps. Shared
system state (wallpaper, accent, the file system) belongs to the OS, not to any one app.

Manifest fields: `id`, `name`, `icon` (see `src/os/icons.tsx`), `description`, `component` (lazy),
`defaultSize`, `minSize`, and optional `memory` (MB), `multiInstance`, `requiresAdmin`, `hidden`, `solidBody`,
`service` (always-mounted background component) and `useProgress` (icon progress ring).

## Apps

| App | What it does |
|---|---|
| About | Bio, experience, education, resume PDF (`public/files/`), LinkedIn and GitHub |
| Tomato | Focus timer, 5 to 90 minutes set on minute and second wheels. A tomato grows on the vine while you focus (blossom for the first fifth, then fruit that ripens by the end); when you stop, it squeezes through the neck of a corked glass jar. Drag the jar to shake it. One jar per day; past jars live on the shelf, and the log lists every session (delete with undo). |
| Time Machine | The 2019 site, kept under `public/legacy/`. Old URLs (e.g. `/portfolio.html`) redirect here via `public/404.html`. |
| Terminal | Admin only. Commands over a virtual file system (`~` is writable and saved in the browser; `/legacy` and `/system` are read-only). |
| Settings | Wallpaper, accent color, glass, reduced motion, home screen reset |

**Tomato only runs in front.** Sending it to the background or closing it (×, the switcher, the memory
manager) ends the session and logs the focus so far; under a minute is dropped, and a session that ends during
the blossom is logged without a tomato. A hidden browser tab or a locked screen doesn't count (alexOS didn't
move Tomato away), so the timer keeps going. If the page itself closes, the session ends where the app last
checked in, the next time the site loads.

**Tomato debug mode:** `?debug=1`, or tap the tomato above the timer five times. It shows a clock speed
(1×–300×), **+1 min** and **Finish**. `?clock=60x` starts at that speed; `?slowmo=8` slows the harvest
animation; `?debug=1` also exposes `window.__tomatoJar.bodies()`.

**Tomato's 3D** is generated in code (no model, texture or image files): low-poly geometry in
`src/apps/tomato/three/lowpoly.ts`, materials, canvas textures and the glass environment in `materials.ts`, the
color grade in `grade.ts`. It renders on demand, at half rate while idle and not at all in the background.
`src/apps/tomato/lab/` is a dev-only harness (not built) that renders the app in a fixed state and compares it
with a design reference: `index.html?shot=ref|ripening|idle|shelf|parts`, `shoot.mjs` (screenshot via headless
Chrome), `compare.mjs`, `fit-camera.mjs`, `perf.mjs` and `e2e.mjs` (a scripted run through the foreground
rules, the debug clock, the harvest, the log and the shelf). They need the dev server on port 5173.

## Gestures

Modeled on iPadOS. "Desktop" below means a mouse or trackpad; touch screens use gestures only.

| Do this | What happens |
|---|---|
| Long-press an app icon or widget | Jiggle mode; items can only be moved in it. Drag items to any grid cell (cells can stay empty), into or out of the dock, or to another page. **+ Widget** adds a widget; **−** on a widget removes it. **Done**, Esc or a tap on empty space ends it. |
| Double-tap (or double-click) a window's top bar | Maximize between the status bar and the dock, animated. Again to restore. Dragging or resizing a maximized window restores it. |
| **×** in a window's top bar (desktop only) | Quits the app. |
| Drag a window's bottom bar up | Sends the app to the background. The bar is invisible; with a mouse it shows on hover. |
| Desktop: click the bar at the bottom edge of the screen (shows on hover), or drag it up. Touch: drag a window's bottom bar up and hold, or drag up from the screen's bottom edge | App switcher: live previews of every open app with its icon and name. Tap a card to go back, flick it up to quit, drag sideways (or scroll) for more. Esc or a tap outside closes it. |

Background apps keep running and keep their state, like on iOS. An app can pause heavy work while it is off
screen with `useWindowVisible()` from `src/os/windows/visibility.ts` (Tomato pauses its 3D render loop).

**Memory.** Each app declares a modeled size (`memory` in its manifest; see `src/os/memory.ts`). Above 80% of
the 1 GB budget, the OS closes background apps, least recently used first, and says which. Apps on screen are
never closed. The **Memory** widget shows the numbers.

## Admin passkey (Terminal)

1. Open the live site on your phone or laptop and open **Terminal**.
2. Tap **Set up a passkey on this device** (Face ID / Touch ID / Windows Hello).
3. Copy the entry it shows into `ADMIN_PASSKEYS` in `src/os/auth/admin.config.ts` and push.

The keys are public keys, so committing them is safe. Until there is a server, the check runs in the
browser: it proves you hold the passkey, but it can't protect secrets, so the Terminal only touches
files stored in your own browser. Remote commands will need a server-side check (for example, a
free-tier Cloudflare Worker) that reuses `verify()` from `src/os/auth/passkey.ts`.

## Deploy

In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. Every
push to `master` then builds and deploys to https://alexan0218.github.io/.
