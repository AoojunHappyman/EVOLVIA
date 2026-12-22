# Architecture

## Data flow

App owns a persistent simulation worker across seven React Router routes. Controls send commands through the adapter in `src/state.ts`. The worker calls Runtime, which owns the clock and Engine. The engine depends only on TypeScript modules. Browser timers, DOM calls and React stay outside the model.

| Owner                  | Responsibility                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| Engine                 | Current world, seeded generator, entities, spatial indices, event queue and cumulative counts |
| Runtime                | Epoch, validated commands, playback status, clock, response cadence                           |
| useWorld               | Editable configuration, including changes pending a restart                                   |
| useFrame               | Latest worker snapshot and terrain configuration used directly by canvas                      |
| usePlayback            | Status, error, metrics, last 600 samples and a slower snapshot for UI consumers               |
| useSelection           | Selected ID, retained terminal state and camera follow flag                                   |
| useCamera              | Screen-space pan and zoom                                                                     |
| usePrefs and useDrafts | Local storage for preferences and independent draft configurations                            |
| Canvas mount           | Cached terrain, previous positions, interpolation, displayed hit areas and gestures           |

Worker messages are structured clones. A single entity snapshot reference feeds canvas. Explorer and inspector receive a sampled reference at most every 250 ms during continuous playback, with final refresh on pause. The explorer renders 15 rows per page. React never advances physics. Death events retain the selected organism even after removal from the living set. The worker separately tracks the living population and up to 5,000 deceased lineage records. A request for a selected ID returns its ancestry and direct child IDs. Reset and reload clear this registry. The adapter holds at most 1,000 events and indexes recently deceased specimens for clicks on delayed UI rows.

## Rendering

Canvas uses requestAnimationFrame to interpolate positions between worker snapshots. A fixed-resolution terrain texture is reused until the world seed or dimensions change. Food is dynamic. The renderer scales the two axes to fit the available area. Distances in the engine use world coordinates. Display circles may therefore appear elliptical. Selection uses the most recently drawn screen coordinates. Tracking follows the selected position until a drag, camera reset, deselection or death.

High quality caps backing resolution at twice CSS resolution. Reduced motion disables interpolation and ambient animation. All population sizes use cached cell textures at three resolutions with animated tails. A short buffer interpolates positions and heading in tick order, with a target delay of about 68 ms. Pause and single-step draw the latest available frame directly. Wheel zoom follows the pointer. Offscreen agents are culled. Cleanup removes listeners and subscriptions, disconnects the resize observer and cancels pending frames.

## Extension points

The [worker protocol](simulation-engine.md) carries typed versioned messages. BehaviorController.decide accepts a frozen Observation of primitive values only. It receives food offsets, eligibility flags, energy, timing, local terrain, temperature and the rest threshold. Engine owns the actual organisms, resources and configuration. validateAction converts unsupported or ineligible requests to RESTING. Engine rechecks contested food and available population slots during resolution. This boundary isolates simulation data passed to the controller. It does not isolate arbitrary code running in the same JavaScript realm. Keep inheritance changes in offspring creation and future policy inference behind that interface. Profile clone costs before introducing packed buffers.

A future FastAPI service could validate versioned drafts, assign run IDs and persist metadata and snapshots in PostgreSQL. Existing local drafts require migration before execution if fields are missing. A future static host should serve index.html for client-side routes.

## Genetics and experiments

The Engine calls genetics.inherit only at creation. A domain-separated stream keyed by serial isolates births. Observer statistics are computed once per sample inside the worker and reused by the charts. Initial distributions survive the rolling window. Trait coloring selects from eight cached colors, with founder ID modulo eight deliberately grouping unrelated lines. Use the inspector for exact ancestry.

Runner creates a disposable module worker for a validated Batch and ignores replies from any previous instance or ID. Progress is emitted every 300 simulated ticks. Cancellation and navigation terminate that worker. Neither path touches live playback. Both use Engine.step and collect. The Node benchmark loads the same TypeScript modules via Vite. See [methodology](experiment-methodology.md).

## Phase 4 controller boundary

The worker owns Activity alongside the physical organism records. The default rule controller still receives a frozen observation. For Random and Neural, Activity tracks one cached intent per ID. The engine gathers local observations, neural.ts normalizes 14 scalars and forward reads only the network and its activation buffer. No external controller receives writable world objects. Every intent passes through decideAction, validateAction and resource arbitration before actions affect the world.

Separate domain tags isolate action and brain randomness. Activity aggregates completed actions, closes a behavioral window every 30 ticks and removes terminal state except for 256 retained neural records. A component can request up to four IDs plus their immediate parents via REQUEST_BRAINS. The adapter discards obsolete epochs, instances and cancelled requests. Graph rendering, selection and freezing affect only the view. The experiment worker also validates message version 1 and batch bounds before invoking the same engine. See [network](neural-network-engine.md), [metrics](behavioral-metrics.md) and [results](controller-evaluation.md).

## Phase 5

See [analytics snapshot, worker lifecycle and retention](analytics-architecture.md).
