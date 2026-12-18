# Phase 2 performance benchmark

This is the historical Phase 2 baseline. See the [Phase 2.5 report](phase-2.5-report.md) for the updated engine and timing measurements.

Run `npm run benchmark` at the repository root after installation. The script uses Vite's module loader and Node's monotonic clock. It creates a separate 100-tick warmup world for each size, then times 300 steps of a fresh engine. The measured window covers 10 simulated seconds. P95 is sorted sample 285. Mean divides loop wall time by 300. Total excludes initialization, warmup, module loading and final JSON serialization.

## Environment and configuration

One local run on Windows 10.0.26300, AMD Ryzen 7 7435HS, 16 GiB RAM and Node v24.19.0. Seed 48291. World size 2,400 × 1,600, population limit 1,000, spatial cells 120, temperature 24 °C, 300 initial resources, cap 400 and regeneration eight per second. All other values match the balanced preset. Only starting population changes.

| Start / end agents | End food | Mean ms | P95 ms | Max ms | 300 steps ms | Snapshot JSON bytes | Heap delta bytes |
| ------------------ | -------: | ------: | -----: | -----: | -----------: | ------------------: | ---------------: |
| 100 / 100          |       90 |   0.090 |  0.196 |  0.705 |        26.96 |              58,231 |       +1,927,344 |
| 500 / 500          |        5 |   0.275 |  0.375 |  1.179 |        82.50 |             237,352 |       −3,680,328 |
| 1,000 / 1,000      |        2 |   0.522 |  0.814 |  1.151 |       156.67 |             471,739 |       −1,161,280 |

Combined measured loops took 266.13 ms. Heap deltas are process-wide changes in heapUsed without forced collection. Negative values reflect garbage collection during the window. These measurements cannot establish peak memory or exclude leaks. JSON sizes are UTF-8 estimates, distinct from structured-clone wire sizes.

## Interpretation

The default 12-second maturity threshold falls outside the timed window. Populations at higher density rapidly deplete food, reducing search work. The table describes this specific workload. It excludes worker messaging, chart updates, canvas rendering and browser scheduling. It cannot predict frame rate. Profile those separately before expanding the default cap or switching to packed snapshot buffers.

The script also runs an untimed 5,400-tick check using the default configuration. It ended with 101 living agents, 342 births, 314 starvation deaths, 27 old-age deaths and highest living generation 10. Accounting balances as 100 + 342 − 314 − 27 = 101. This is one reproducible scenario, not evidence of long-term equilibrium.
