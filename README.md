# alexOS — anjihaialex.com

A small, iPadOS-style web OS. Apps open as windows on tablets and desktops and full screen on phones.
Long-press an icon to rearrange the home screen.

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
automatically: it appears on the home screen, in Terminal `apps` / `open`, and at `/?open=<id>`.

Manifest fields: `id`, `name`, `icon` (see `src/os/icons.tsx`), `description`, `component` (lazy),
`defaultSize`, `minSize`, and optional `multiInstance`, `requiresAdmin`, `hidden`, `solidBody`,
`service` (always-mounted background component) and `useProgress` (icon progress ring).

## Apps

| App | What it does |
|---|---|
| About | Bio, links, resume |
| Tomato | Focus timer. A tomato grows on the vine while you focus; when you stop, it squeezes through the neck of a corked glass jar. One jar per day; past jars live on the shelf. |
| Time Machine | The 2019 site, kept under `public/legacy/`. Old URLs (e.g. `/blog.html`) redirect here via `public/404.html`. |
| Terminal | Admin only. Commands over a virtual file system (`~` is writable and saved in the browser; `/legacy` and `/system` are read-only). |
| Settings | Wallpaper, accent color, glass, reduced motion, resets |

Dev-only URL parameters for the Tomato app: `?clock=60x` speeds up time, `?slowmo=8` slows the harvest
animation, `?debug=1` exposes `window.__tomatoJar.bodies()` for tests.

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
push to `master` then builds and deploys. `public/CNAME` keeps the custom domain.
