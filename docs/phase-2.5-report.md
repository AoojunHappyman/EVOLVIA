# Phase 2.5 verification

The four stabilization changes are in place. Inheritance remains clonal. The new stream layout and arbitration order change outcomes compared with Phase 2, including previously recorded counts for the same seed. Reproduce a run using the same engine revision, seed, configuration and tick-indexed commands.

## Reproduction checks

Run `npm run test -- src/engine/stability.test.ts` for the seven focused tests, or `npm run test` for the full suite.

| Check                                                     | Observed result                                                                                                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Population 100 vs 101, seed 48291                         | All 300 food positions match by ID. The shared founders and terrain also match.                                                                                                       |
| Two agents on the same food, seeds 0 to 99                | Reversing storage order changed zero winners. The first ID won 52 times and the second 48. This finite check cannot prove universal fairness.                                         |
| Two eligible parents and one free population slot         | Storage reversal preserves the winning parent.                                                                                                                                        |
| 450 ticks at 0.5×, 1×, 2× and 5×                          | All 16 records including tick zero agree field for field. Tick 360 captures 85 reproducing agents with the new default streams.                                                       |
| 18,000 ticks, default seed, event queue drained each tick | 2,984 lifecycle events from the engine, 992 births, 117 old-age deaths, 883 starvation deaths and 92 living agents. All 92 paths reach the founder. Highest living generation was 20. |

The event count excludes worker playback commands. A 1,000-event UI buffer cannot truncate the separate worker registry. In Edge, selecting the second generation through Explorer showed ORG-1101 born at tick 360 and its founder ORG-1071. The lab showed the same path. Reset removed selection and restored 100 founders.

## Design and limits

- Terrain retains the existing seed transform. Food placement has a dedicated stream. Placement, heading and founder traits use separate organism and genetics domains. Behavior and priority use keyed draws per serial and tick. Equal starting food layouts can still diverge through consumption and saturation.
- The engine stages decisions before ordering actions by deterministic priority. It checks remaining food and available population slots at execution. Sorting adds work. An agent targeting food consumed earlier in that tick can still move toward its last observation.
- Regular samples are collected inside the tick loop. Worker transport batches them separately from instantaneous readings. Pausing, stepping and requesting extra snapshots do not insert irregular points into the 600-sample history. Instantaneous behavior samples can miss actions lasting less than one simulated second. Birth and death totals remain cumulative.
- Each worker keeps birth genomes and family links for the current world. Child count is derived from child IDs. The UI requests selected ancestry on demand. The full registry grows with cumulative births and is cleared on reset or reload. Long research sessions will need a storage strategy before persistent experiments.
- No mutation, crossover, fitness scoring or neural inference was enabled.

## Performance

One rerun of `npm run benchmark` using the [Phase 2 measurement method](performance-benchmark.md) produced the following results. Each timed window covers 300 ticks before reproductive maturity. The figures exclude rendering, messaging and lineage queries.

| Initial agents | Mean ms/tick | P95 ms | Total ms | Snapshot JSON bytes |
| -------------: | -----------: | -----: | -------: | ------------------: |
|            100 |        0.133 |  0.267 |    40.02 |              56,712 |
|            500 |        0.448 |  0.641 |   134.46 |             236,425 |
|          1,000 |        0.959 |  1.553 |   287.69 |             470,798 |

The earlier 500-agent mean was 0.275 ms. This run was slower. Both the scheduling work and the workload changed, so these measurements cannot isolate the cost of sorting alone.
