# Phase 2 report

## Implementation summary

The existing Thai application now runs a deterministic artificial-life world in a dedicated Web Worker. The seven routes, draft editor, local preferences and Canvas 2D lab remain in place. Live data replaces demonstration organisms, metrics, chart fixtures and sparklines. The guide describes controls, terrain, colors and survival conditions.

## Architecture changes and rules

The worker owns the fixed-step engine. React sends commands and consumes sampled data. Independent canvas interpolation uses more frequent frames. Epoch checking prevents a reset from mixing runs. The spatial hash indexes food and organisms separately. A replaceable priority controller receives local sensory data.

The default world has 100 founders and 300 resources. Each second comprises 30 ticks. Agents move on land, seek nearby food, rest, spend energy and divide when mature and sufficiently fed. A clone receives the same genome and 38% of parental capacity from its parent. Starvation and old age terminate life. No genetic variation is introduced by reproduction. See [engine](simulation-engine.md), [rules](simulation-rules.md) and [architecture](architecture.md).

## Acceptance checks

- [x] Seeded terrain, bounded movement, valid spawns and food regeneration with limits.
- [x] Vision-limited perception, independent movement, single-use resources, energy accounting and rest.
- [x] Clonal offspring, generation and parent tracking, cooldown, both death causes and extinction.
- [x] Spatial hash insertion, motion, radius search, removal and local offspring occupancy.
- [x] Worker validation, single timer, pause, step, speed, clean resets, stale response rejection, error recovery and hidden-tab pause.
- [x] Live lab, status, Thai tooltips, debug view, camera follow, inspector and final state on death.
- [x] Live metrics, bounded history and event buffers, four time series and three distributions.
- [x] Search, behavior and generation filters, sort, pagination and locate from Explorer.
- [x] Automated tests, build, lint, browser checks, measured benchmark and updated documentation.
- [x] Separate inheritance and controller boundaries for future work. Mutation remains disabled.

## Verification

Before changes, the production build, lint and 17 tests passed. After the replacement, npm run build passed strict TypeScript and Vite bundling, npm run lint passed and npm run test passed 33 tests in five files. Tests cover repeatable tick sequences, different seeds, map safety, perception, contested resources, energy caps, movement costs, rest, reproduction, lineage, mortality, grid changes, playback, command handling, transport cadence, UI persistence, selection, bounded retention and worker cleanup. They use explicit ticks or injected elapsed time for model transitions.

Headless Edge checks used the real browser worker. Inspected desktop, tablet and phone viewports, active analytics and selected-agent tracking. Verified single step, speed, pause, reset while running, zero food and extinction with retained cause. A one-agent run at −20 °C with zero food and regeneration ended at age 14.6 simulated seconds. A separate 500-agent smoke check at 5× advanced 165 ticks in approximately 1.1 seconds. The production bundle also loaded the worker, advanced the clock, rendered five series across four charts plus three distributions, opened the guide and returned to 100 agents at tick zero after reset.

## Measurements

The [benchmark](performance-benchmark.md) measured average engine step costs of 0.090, 0.275 and 0.522 ms for 100, 500 and 1,000 initial agents. A separate 180-second simulated run reached living generation 10 and retained 101 agents. Browser FPS and peak memory remain unmeasured.

## Files created and modified

| Path                                                                                                                                                         | Work                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| src/engine/contracts.ts, config.ts, protocol.ts                                                                                                              | Extended entity/configuration contracts, validation and worker lifecycle        |
| src/engine/world.ts, grid.ts, behavior.ts, engine.ts, metrics.ts, simulation.worker.ts                                                                       | Added clock, terrain, spatial queries, behaviors, simulation, metrics and timer |
| src/engine/demo.ts, preview.worker.ts                                                                                                                        | Removed Phase 1 fixtures and preview worker                                     |
| src/state.ts, src/app/App.tsx                                                                                                                                | Worker adapter, retention, reset, selection and application status              |
| src/components/Controls.tsx, Inspector.tsx                                                                                                                   | World control hints and live organism and metric views                          |
| src/features/lab/Lab.tsx, render.ts, src/styles.css                                                                                                          | Playback, responsive world, terrain rendering, interpolation and tracking       |
| src/features/Analytics.tsx, Pages.tsx, Guide.tsx, labels.ts                                                                                                  | Charts, explorer, Thai guide and state labels                                   |
| src/app/App.test.tsx, src/state.test.ts, src/engine/{engine,protocol,world}.test.ts                                                                          | UI and model verification                                                       |
| package.json, scripts/benchmark.mjs                                                                                                                          | Reproducible local benchmark                                                    |
| README.md, docs/architecture.md, docs/roadmap.md, docs/simulation-engine.md, docs/simulation-rules.md, docs/performance-benchmark.md, docs/phase-2-report.md | Setup, rules, decisions, measurements and handoff                               |

## Limitations and technical debt

- This is a rule-based model with heuristic parameters. Terrain collisions use agent centers. Steering is local and has no route planner. Creation order breaks competition ties.
- High-density scenes simplify glyphs. Snapshots still clone entire entity records. Profile messaging, rendering and memory over longer runs and on physical mobile devices.
- Live metrics summarize samples. Brief behaviors may occur between samples. Reset or reload discards history. Drafts persist locally without batch execution. Older drafts may lack new configuration fields.
- Tests establish repeatability in the measured runtime. Cross-engine bitwise equality, long-run stability and real-world biological validity have not been established.

## Phase 3 recommendations

Version the genome and inheritance policy before introducing mutation. Establish no-mutation controls, isolate random streams for inheritance and add reproducibility and lineage tests. Define what genetic diversity means before charting it. Keep later neural inference behind BehaviorController. Work ends at Phase 2.
