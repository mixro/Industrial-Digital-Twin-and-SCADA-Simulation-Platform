# Industrial Digital Twin & SCADA Simulation Platform

A browser-based SCADA training platform for a small demonstration plant: an 11 kV supply and 400 V bus with a standby generator, a VFD-driven conveyor line with product counting and reject sorting, a pump transfer system between two tanks with level control, a jacketed process vessel with split-range temperature control, and utilities (compressed air and cooling water). Everything is simulated in the browser; there is no backend yet.

## Quick start

```bash
npm install
npm run dev       # http://localhost:5173
```

Requires Node 20.19 or newer.

| Script                               | What it does                                                    |
| ------------------------------------ | --------------------------------------------------------------- |
| `npm run dev`                        | Vite dev server                                                 |
| `npm run build`                      | Type-check and production build to `dist/`                      |
| `npm run preview`                    | Serve the production build                                      |
| `npm test`                           | Vitest: engineering models, state machines and engine scenarios |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript                                           |

## Learn the plant step by step

Open **Learn** in the side menu. Fourteen short lessons explain the platform, each part of the plant and how to handle faults. Tasks are checked against the live simulation, and a guide stays on screen while you move between pages. Lesson text is in `src/features/learn/lessons.ts`; its tests play the operating and fault lessons on the real engine, so run them after changing the plant.

## Try the demo

1. Open **Plant Overview**: the plant starts in normal production (seed 4217).
2. In the header, switch the role to **Simulation Engineer**.
3. Open **Simulation Lab**, choose _Motor overload and trip_, and start it (2x or 5x speed helps).
4. Watch M-101 current and thermal state rise, the pre-alarm at 85 %, the trip, the conveyor stopping and the production rate falling.
5. Acknowledge the alarm in **Alarms & Events**, wait for the motor to cool below 60 %, then reset and restart M-101 from its faceplate on the **Digital Twin**.

Switch to **Viewer** to see every command rejected, or inject _Controller communication loss_ to see values freeze with BAD quality.

## 3D plant

**3D Plant** (`/plant-3d`) shows the whole plant as a realistic 3D model built with [three.js](https://threejs.org). It reads the same snapshots as the 2D mimic, so tank levels, valve positions, rotating machines, products, alarms, generator exhaust and the lighting all follow the simulation. Geometry and textures are generated in code (`src/features/plant-3d/scene/`), so there are no model files to download. It needs WebGL 2 and lowers its own resolution on slow devices.

## Deploying on Netlify

`netlify.toml` sets the build (`npm run build`, publish `dist`, Node 22) and a single-page-app fallback, so refreshing or opening a link such as `/twin` or `/docs` loads the app instead of Netlify's "Page not found". `public/_redirects` holds the same rule for drag-and-drop deploys of `dist`. Netlify's site URL is used for the link-preview tags automatically.

## Link previews (WhatsApp, social media)

`index.html` carries Open Graph and Twitter card tags with a 1200×630 preview image (`public/og-image.png`). Social sites need absolute image URLs, so set the deployed address when building:

```bash
SITE_URL=https://your-domain.example npm run build
```

On Vercel, Netlify and Cloudflare Pages the site URL is picked up automatically. Without it the tags fall back to relative paths, which most previewers ignore. WhatsApp caches previews, so a link shared before the change may keep its old preview for a while.

## Architecture

```
sim/                      Simulation engine (pure TypeScript, no React)
  models/                 motor, pump, tank, conveyor, electrical
  control/                PI controller
  state-machines/         explicit motor state machine
  alarms/                 alarm definitions and lifecycle engine
  commands/               role permissions
  scenarios/              the 10 predefined scenarios and injectable faults
  plant/                  plant configuration and tag list
  engine/                 PlantEngine, subsystems (thermal, utilities, generator), historian, Web Worker entry, protocol
src/
  services/data-source/   PlantDataSource interface + SimulationSource (Worker)
  store/                  zustand stores: live plant (snapshots at 5 Hz) and registry configuration
  services/persistence/   IndexedDB: alarms, events, scenario runs and historian buckets
  components/             mimic symbols, faceplates, charts, alarm table
  features/               one folder per page
  app/                    router and layout shell
e2e/                      Playwright browser tests
docs/models.md            equations, units, assumptions and valid ranges
```

The UI never computes plant behaviour. It talks to a `PlantDataSource` (`subscribe`, `sendCommand`, `control`). Today that is `SimulationSource`, which runs `PlantEngine` in a Web Worker at a fixed 0.1 s step. A later `WebSocketSource` for a FastAPI backend can implement the same interface without touching the pages.

Role checks and interlocks are enforced inside the engine, so a rejected command always comes back with a reason. Because everything runs in the browser, this is training-grade access control, not security.

Stack: React 19, Vite, TypeScript, react-router 7, zustand, ECharts, Tailwind CSS v4, lucide icons, IndexedDB (`idb`) for history, Vitest, Playwright.

## Status and known gaps

- **Browser-only storage.** The registry, alarm limits and the historian live in this browser (localStorage and IndexedDB). A backend would replace them with a shared configuration store and a real historian.
- **Registry-only equipment** can be documented but is not simulated; adding simulated equipment means extending `sim/`.
- **Access control** is enforced in the engine but runs in the browser, so it is training-grade, not security.
- **UI primitives** are hand-built with Tailwind rather than generated with the shadcn/ui CLI.
- The production bundle has one large chunk (ECharts); splitting it is a follow-up.
