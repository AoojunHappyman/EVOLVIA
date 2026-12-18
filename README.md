# EVOLVIA

EVOLVIA is a Thai-language artificial-life laboratory. Phase 2.5 runs a bounded, seeded ecosystem in a dedicated browser worker. Autonomous agents follow explicit rules for movement, feeding, energy use, rest, clonal reproduction and death. The numerical rules are illustrative and have no biological calibration.

## Getting started

Use Node.js 24 and npm. No environment variables are required. To rename the world in the header, copy `.env.example` to `.env.local` and edit `VITE_EXPERIMENT_NAME`.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Press **เล่น** to start or **เดินหน้า 1 รอบ** for a single 1/30 second update. Drag to pan, scroll to zoom and click a cell to inspect it. Select **ติดตามด้วยกล้อง** to track its position. Open **สายเลือด** to inspect founder identity, children, birth traits and the chain of ancestors. Use the upper scan icon to see its vision radius, heading, target and spatial grid. The lower scan icon resets the camera.

Temperature and food regeneration change immediately. After editing population, starting food or seed, press **เริ่มโลกใหม่ด้วยค่านี้**. Restarting clears the current history. For a reproducible comparison, restart with the same configuration, use single steps and change settings at the same tick numbers. Switching away from the browser tab pauses playback.

| Command           | Purpose                                         |
| ----------------- | ----------------------------------------------- |
| npm run build     | Strict TypeScript and Vite production build     |
| npm run preview   | Serve the production build locally              |
| npm run lint      | Check source with ESLint                        |
| npm run test      | Run Vitest and React Testing Library            |
| npm run benchmark | Measure 300 ticks at three starting populations |
| npm run format    | Format source and documentation                 |

## Workspace

| Route        | Contents                                                      |
| ------------ | ------------------------------------------------------------- |
| /            | Canvas 2D world, playback, live metrics and inspector         |
| /guide       | Thai instructions, controls and survival rules                |
| /analytics   | Four time series and three distributions for the active world |
| /organisms   | Live search, filters, sorting, selection and camera tracking  |
| /experiments | Local experiment draft editor seeded from the current form    |
| /history     | Saved drafts and an empty batch-run history                   |
| /settings    | Reduced motion, grid, quality and default speed               |

React Router keeps the worker alive across routes. Zustand connects the worker to the renderer and UI. Recharts loads on demand. Tailwind CSS, Lucide and locally bundled fonts provide the visual system.

Only preferences and draft configurations persist in browser storage. Reloading starts a fresh world. Batch execution, persistent run history, genetic mutation, neural policies and backend services remain outside Phase 2.5.

Read the [architecture](docs/architecture.md), [engine](docs/simulation-engine.md), [rules](docs/simulation-rules.md), [benchmark](docs/performance-benchmark.md), [Phase 2.5 report](docs/phase-2.5-report.md) and [roadmap](docs/roadmap.md).
