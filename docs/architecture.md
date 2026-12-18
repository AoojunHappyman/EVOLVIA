# Architecture

## Composition and ownership

The entry point mounts BrowserRouter and the application shell. The shell owns the worker across route changes. Analytics loads separately to keep chart code out of the initial lab bundle. A future static host must serve index.html for deep links.

| Owner        | Responsibility                                              | Lifetime      |
| ------------ | ----------------------------------------------------------- | ------------- |
| useWorld     | Validated form values and seed                              | Session       |
| usePlayback  | Latest worker status, error, metrics and snapshot reference | Session       |
| useSelection | Specimen identifier shared by the lab and explorer          | Session       |
| useCamera    | Screen-space pan and zoom                                   | Session       |
| usePrefs     | Quality, grid, reduced motion and default speed             | Local storage |
| useDrafts    | Versioned experiment configurations                         | Local storage |
| Renderer     | Terrain bitmap, pointer gesture and animation phase         | Canvas mount  |

Experiment editing starts with a copy of the current immutable world configuration. Editing the draft leaves the lab unchanged. Saving persists the full configuration including its seed. A draft never creates a run.

## Engine boundary

Modules under src/engine have no React or Zustand dependencies. Contracts carry version 1. The browser adapter in src/state.ts posts commands and consumes typed responses. The pure handler in protocol.ts validates the command version, configuration and supported speeds. The worker owns timer creation and cancellation.

1. INIT returns READY, SNAPSHOT, METRICS and STATUS. The client sends the saved default speed.
2. START and PAUSE control a timer at one tick per second multiplied by speed. STEP advances once and pauses. RESET restores tick zero and preserves speed.
3. SET_SPEED reschedules a running timer. UPDATE_CONFIG validates staged inputs without modifying the demonstration. Invalid commands produce ERROR. EVENT is reserved for future engine events.
4. The shell unsubscribes and terminates the worker on unmount.

The fixed sample is also available synchronously to the explorer and initial render. The 32 visible specimens represent a sample. The illustrative population of 120, sparklines and chart series are independent fixtures. Only the preview clock advances.

## Rendering

The renderer subscribes directly to the stores and schedules a frame when invalidated. It reuses a seeded terrain and food bitmap, applies the camera transform and draws each specimen with local membrane and flagellum animation. Positions span 0 to 100 on each axis. Hit testing inverts the camera transform. ResizeObserver updates the backing buffer at up to twice CSS resolution in High quality and once in Standard.

Motion is capped near 30 frames per second. Either the system or application reduced-motion preference suppresses ambient motion. The preview clock remains available. Cleanup cancels pending frames, disconnects the observer and removes handlers and subscriptions.

## Extension points

For larger worlds, keep entity storage in the worker. Deliver bounded snapshots to a renderer-owned buffer and publish only small UI projections through Zustand. Measure structured clone costs before adopting transferable buffers. Separate simulation time from the browser timer and record seed, engine version and tick for repeatability.

A later FastAPI service can validate versioned drafts, assign run identifiers and persist metadata, snapshots and events in PostgreSQL. Introduce a repository adapter and explicit migration of local drafts before switching persistence. No network service is required today.
