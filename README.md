# Industrial Digital Twin & SCADA Simulation Platform

A browser-based SCADA training platform for a small demonstration plant: an 11 kV supply and 400 V bus, a VFD-driven conveyor line with product counting and reject sorting, and a pump transfer system between two tanks with level control. Everything is simulated in the browser; there is no backend yet.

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

## Try the demo

1. Open **Plant Overview**: the plant starts in normal production (seed 4217).
2. In the header, switch the role to **Simulation Engineer**.
3. Open **Simulation Lab**, choose _Motor overload and trip_, and start it (2x or 5x speed helps).
4. Watch M-101 current and thermal state rise, the pre-alarm at 85 %, the trip, the conveyor stopping and the production rate falling.
5. Acknowledge the alarm in **Alarms & Events**, wait for the motor to cool below 60 %, then reset and restart M-101 from its faceplate on the **Digital Twin**.

Switch to **Viewer** to see every command rejected, or inject _Controller communication loss_ to see values freeze with BAD quality.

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
  engine/                 PlantEngine, Web Worker entry, message protocol
src/
  services/data-source/   PlantDataSource interface + SimulationSource (Worker)
  store/                  zustand store fed by snapshots at 5 Hz
  components/             mimic symbols, faceplates, charts, alarm table
  features/               one folder per page
  app/                    router and layout shell
docs/models.md            equations, units, assumptions and valid ranges
```

The UI never computes plant behaviour. It talks to a `PlantDataSource` (`subscribe`, `sendCommand`, `control`). Today that is `SimulationSource`, which runs `PlantEngine` in a Web Worker at a fixed 0.1 s step. A later `WebSocketSource` for a FastAPI backend can implement the same interface without touching the pages.

Role checks and interlocks are enforced inside the engine, so a rejected command always comes back with a reason. Because everything runs in the browser, this is training-grade access control, not security.

Stack: React 19, Vite, TypeScript, react-router 7, zustand, ECharts, Tailwind CSS v4, lucide icons, IndexedDB (`idb`) for run history, Vitest.

## Status and known gaps

- **Phase 5 placeholders:** Thermal Process and Utilities pages, editing the equipment registry, generator/standby supply.
- **Trends** cover the live session. 24 h and 7 day views need a backend historian.
- **UI primitives** are hand-built with Tailwind rather than generated with the shadcn/ui CLI.
- **End-to-end tests** (Playwright) are not set up yet; the demo scenario is covered by engine integration tests instead.
- The production bundle has one large chunk (ECharts); splitting it is a follow-up.
