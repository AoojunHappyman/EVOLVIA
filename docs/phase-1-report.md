# Phase 1 report

## Implementation summary

The GitHub remote had no commits when cloned. The new frontend provides the six requested routes, an interactive microscope view, typed configuration, local drafts and an isolated preview worker. The default experiment name is Genesis Basin and can be overridden through the environment.

## Acceptance checks

- [x] Production build, strict type checking, ESLint and automated tests pass.
- [x] All six routes use the shared responsive shell, fonts, tokens and icons.
- [x] Canvas preview supports pan, zoom, camera reset, fullscreen, grid and selection.
- [x] Playback supports play, pause, reset, step and the four specified speeds.
- [x] World presets, sliders and numeric inputs update typed configuration.
- [x] Selected specimens show identity, location, energy and genome traits.
- [x] Four demonstration charts render with a separate message for missing results.
- [x] Drafts and preferences survive browser reloads. Run history starts empty.
- [x] Worker initialization, command handling, status, errors and snapshot delivery are implemented behind versioned contracts.
- [x] Preview, demo metrics and sample data are identified in the interface.
- [x] Desktop, tablet and mobile layouts were visually checked.
- [x] Setup, engine boundaries and future phases are documented.

## Decisions and files created

| Files                                                                                                                   | Role                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| package.json, package-lock.json, tsconfig.json, vite.config.ts, eslint.config.js, .prettierrc, .env.example, .gitignore | Tooling, dependency lock, strict compiler, aliases and local configuration |
| index.html, public/icon.svg, src/main.tsx, src/styles.css                                                               | Entry point, identity, design tokens and responsive rules                  |
| src/app/App.tsx, src/state.ts                                                                                           | Routes, shell, Zustand stores and worker connection                        |
| src/components/Controls.tsx, Inspector.tsx                                                                              | Reusable world form, sample metrics and organism details                   |
| src/engine/contracts.ts, config.ts, demo.ts, protocol.ts, preview.worker.ts                                             | Framework-independent models, ranges, seeded sample, handler and timing    |
| src/features/lab/Lab.tsx, render.ts                                                                                     | Collapsible panels, toolbar, canvas lifecycle and camera interaction       |
| src/features/Analytics.tsx, Pages.tsx                                                                                   | Lazy-loaded charts and companion workflows                                 |
| src/app/App.test.tsx                                                                                                    | Route, validation, protocol, cleanup, selection and persistence checks     |
| README.md, docs/architecture.md, docs/roadmap.md, docs/phase-1-report.md                                                | Setup, design, plan and verification record                                |

The canvas reads a snapshot reference directly, avoiding React updates per animation frame. Separate stores isolate camera, selection and preferences. Recharts loads on demand. Details are in [architecture.md](architecture.md).

## Verification

Tested on Windows with Node 24.19.0 and npm 11.17.0. Installation succeeded. The production build emitted the app, worker, fonts, stylesheet and separate analytics bundle. ESLint passed. Vitest passed all 15 tests.

Headless Edge checks used a real worker and canvas. Inspected 1366 × 768 desktop, 820 × 1024 tablet and 390 × 844 phone previews. Fixed clipped preset text and panels covering the world after viewport changes. Checked playback including 5× speed, step, reset, fullscreen entry and exit, zoom, camera reset, pan, grid, panel collapse, numeric edits, presets and specimen inspection. Visited the secondary routes, inspected charts, saved a draft and confirmed draft and grid persistence after reload. No browser errors appeared in the final flow.

## Limitations and technical debt

- The preview animates 32 sample organisms. Summary metrics, sparklines and charts are illustrative. The world form stages settings only.
- Storage is browser-local. There is no execution, synchronization, backend or real experiment history.
- Automated UI tests stub browser primitives. The Edge browser checks were run separately. Physical touch devices, other browser engines and extended memory profiling remain unverified.
- The preview uses a simple interval and structured cloning. The current sample size does not establish throughput for a full world. Persistence needs version migrations before schema changes.

## Phase 2 recommendation

First specify deterministic tick semantics, world units, seed handling and resource invariants. Add repeatability tests against a headless worker engine, then measure snapshot throughput before replacing the demonstration fixtures. Genetics and neural policies remain later work.
