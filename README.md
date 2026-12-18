# EVOLVIA

EVOLVIA is a browser-based artificial life research workspace. Phase 1 provides a deterministic demonstration habitat, configuration tools and local experiment drafts. The preview clock animates specimens. It produces no research results.

## Getting started

Use Node.js 24 and npm. The application has no required environment variables. To rename the preview experiment, copy `.env.example` to `.env.local` and edit `VITE_EXPERIMENT_NAME`.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The lab starts paused. Press Play to animate, drag to pan, scroll to zoom and select a cell to inspect it. Use Organism Explorer for keyboard selection. Numeric fields commit on blur or Enter. Reset defaults restores the world form. Reset preview clears the clock, selection and camera.

| Command         | Purpose                                       |
| --------------- | --------------------------------------------- |
| npm run build   | Check strict TypeScript and bundle into dist  |
| npm run preview | Serve an existing production build locally    |
| npm run lint    | Run ESLint on src                             |
| npm run test    | Run Vitest and React Testing Library once     |
| npm run format  | Format source and documentation with Prettier |

## Workspace

| Route        | Contents                                                        |
| ------------ | --------------------------------------------------------------- |
| /            | Canvas 2D preview, presets, playback and inspector              |
| /guide       | Thai quick start, control reference and links to each workspace |
| /analytics   | Four illustrative Recharts charts                               |
| /organisms   | Searchable specimen list and genome traits                      |
| /experiments | Draft editor initialized from the lab settings                  |
| /history     | Local drafts and an empty run history                           |
| /settings    | Motion, grid, quality and default speed                         |

React and React Router provide the UI. Vite builds the application and worker. Zustand stores UI state. Tailwind CSS, semantic CSS tokens, bundled variable fonts and Lucide icons define the visual system. A versioned message protocol separates the browser worker from React.

Settings and drafts live in this browser's local storage for the current origin. Clearing site data removes them. World controls stage configuration for drafts. They do not change the illustration. No backend, experiment execution, evolution or AI is included.

See the [architecture](docs/architecture.md), [Phase 1 report](docs/phase-1-report.md) and [roadmap](docs/roadmap.md) for the planned simulation, genetics, neuroevolution, analysis, persistence and replay work.
