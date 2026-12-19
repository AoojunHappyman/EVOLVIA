# Simulation engine

## Time and repeatability

Engine.step() advances exactly one tick of 1/30 simulated second. A worker interval polls performance.now() roughly every 10 ms. Clock accumulates elapsed milliseconds multiplied by speed and 30. Each 1,000 accumulated units releases one tick. A poll accepts at most 100 ms, so at 5× a stall releases at most 15 ticks. Excess wall time is discarded. UI rendering has its own clock. Hiding the tab sends PAUSE and returning requires an explicit start.

The same seed, configuration, engine build and commands applied at the same tick boundaries produce the same world in the tested runtime. The linear congruential generator uses 32-bit unsigned state, multiplier 1664525 and increment 1013904223. Terrain uses a separate stream seeded with the world seed XOR 789. Camera, rendering and metrics do not consume the simulation stream. Food has its own stream. Separate domain tags isolate founder traits, placement and heading. Wandering and arbitration use the agent serial and tick, so changing traversal order cannot advance another agent's random sequence. Before perception, the engine ages all agents, resolves pre-action deaths, repairs positions and refreshes spatial membership. Surviving agents decide against the same food supply and neighborhood before actions execute in seeded priority order. A losing eater rests for that tick. The same priority resolves competing birth slots. Spatial queries visit rows then columns and preserve insertion order within a cell.

Wall-clock clicks can reach different ticks. No replay log is persisted. Different JavaScript engines may differ in trigonometric rounding. IDs are unique within a world and restart from the same sequence after reset.

## Worker boundary

Commands and responses carry version 1 and an integer epoch. INIT and RESET allocate a new world. The client advances its epoch before posting either and rejects replies from older epochs or terminated workers. The worker ignores older commands. Runtime checks command kind, configuration limits and allowed speeds. Invalid input produces ERROR. The UI exposes a world restart, which creates a fresh worker after failure.

| Command          | Effect                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| INIT             | Return READY, initial SNAPSHOT, METRICS and STATUS                                                     |
| REQUEST_BRAINS   | Return selected neural records and available direct parents by request ID                              |
| REQUEST_LINEAGE  | Return LINEAGE with the requested individual followed by ancestors, or an empty path for an unknown ID |
| START            | Enter RUNNING unless extinct, keeping one timer                                                        |
| PAUSE            | Stop polling, publish final data and PAUSED status                                                     |
| STEP             | Pause and advance one tick unless extinct                                                              |
| SET_SPEED        | Select 0.5×, 1×, 2× or 5×                                                                              |
| UPDATE_CONFIG    | Apply temperature, regeneration, mutation rate and strength at the next tick boundary                  |
| REQUEST_SNAPSHOT | Return current snapshot, metrics and status without stepping                                           |
| RESET            | Rebuild all state with supplied settings, preserve speed and return READY                              |

Runtime sends snapshots at least 50 ms apart during normal playback when a tick has advanced. Metrics sample at tick zero and every 30 ticks within the fixed-step loop. A batch of samples and the current reading travel roughly once per wall second. Initialization, reset, explicit requests, pause, step and extinction force immediate publication. Analytics uses simulated seconds as its horizontal axis, retaining 600 samples including an exact terminal observation even between scheduled ticks. Pause and step alone do not add partial intervals. Rates divide by actual elapsed simulated seconds. Environmental and extinction markers expire with the oldest retained sample, independently from the 1,000 general events. Each tick retains up to 16 settings edits plus bottleneck and extinction markers. Mean energy is the mean of individual percentages. Mean speed uses instantaneous velocity including stationary organisms. Generations and behaviors count living organisms. Births exclude founders. Death totals include starvation, old age and bottlenecks.

Engine.snapshot() copies all mutable records, including nested movement, genome, ancestry, mutation and food data. UPDATE_CONFIG refreshes an unpublished sample at the same tick and publishes a matching frame if needed. The UI replaces an existing point at that tick without appending duplicate or off-grid samples. Death records count surviving offspring at the end of the death tick.

EVENT messages report BRAIN_INHERITED, ENVIRONMENT, SIMULATION_STARTED, SIMULATION_PAUSED, SIMULATION_RESET, ORGANISM_REPRODUCED, ORGANISM_BORN, ORGANISM_DIED and POPULATION_EXTINCT. Death includes the final organism. Worker events drain on publication, with a 10,000-entry safety bound for undrained runs. Extinction freezes the clock and publishes the terminal counts. App teardown terminates the worker. Lineage records live independently of the event queue. Each stores founder ID, direct parent and child IDs, generation, birth genome, birth tick and optional death tick and cause. Retain all living records and 5,000 recent deaths. Responses include up to 81 records on the selected path and 80 descendants.

## Spatial indexing

Two spatial hash grids index food and living organisms. Each object records its previous bucket for removal or relocation. Queries visit the cells intersecting the bounding square then check squared distances. Food searches use individual vision. Offspring placement tests local occupancy. The default cell edge is 120 units. Dense cells can still be costly. Grid coordinates are bounded by validated dimensions and cell sizes.

See [rules](simulation-rules.md) for equations and [measurements](performance-benchmark.md) for observed update costs.
