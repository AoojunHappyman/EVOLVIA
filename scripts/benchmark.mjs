import { createServer } from 'vite'
import os from 'node:os'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: 'node_modules/.vite-benchmark',
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
})
try {
  const { Engine } = await server.ssrLoadModule('/src/engine/engine.ts')
  const { defaults } = await server.ssrLoadModule('/src/engine/config.ts')
  const { batch, run } = await server.ssrLoadModule('/src/engine/experiments.ts')
  const { stats, inherit } = await server.ssrLoadModule('/src/engine/genetics.ts')
  const { random } = await server.ssrLoadModule('/src/engine/world.ts')
  if (process.argv.includes('--evaluate')) {
    const start = performance.now()
    batch({ id: 1, preset: 'ฐาน A / B / C', seed: 48291, runs: 5, ticks: 5400 }, (v) => {
      if (!v.results) return
      console.log('seconds', (performance.now() - start) / 1000)
      for (const arm of new Set(v.results.map((r) => r.arm))) {
        const rows = v.results.filter((r) => r.arm === arm)
        const summary = (f) => {
          const a = rows.map(f).filter((x) => x != null)
          if (!a.length) return '—'
          const avg = a.reduce((s, x) => s + x, 0) / a.length
          return (
            avg.toFixed(4) +
            ' ± ' +
            Math.sqrt(a.reduce((s, x) => s + (x - avg) ** 2, 0) / (a.length - 1)).toFixed(4)
          )
        }
        console.log(
          arm,
          [
            (r) => r.lifespan,
            (r) => r.end.births,
            (r) => r.end.population,
            (r) => r.end.diversity,
            (r) => 100 * r.end.success,
            (r) => r.end.traits.speed.mean - r.initial.traits.speed.mean,
            (r) => r.end.mutations,
            (r) => Number(!r.end.population),
          ].map(summary),
        )
      }
      for (const r of v.results)
        console.log(
          r.arm,
          r.seed,
          r.lifespan?.toFixed(2),
          r.end.births,
          r.end.population,
          r.end.diversity.toFixed(5),
          r.end.success.toFixed(4),
          (r.end.traits.speed.mean - r.initial.traits.speed.mean).toFixed(3),
          r.end.mutations,
        )
    })
    for (const regeneration of [8, 1]) {
      const m = run(48291, 1800, { regeneration }).end
      console.log(regeneration, m.population, m.food, m.energy)
    }
  } else {
    console.log(
      process.version,
      os.release(),
      os.cpus()[0].model,
      Math.round(os.totalmem() / 2 ** 30),
      'GiB',
      defaults,
    )
    for (const population of [100, 500, 1000]) {
      const config = { ...defaults, population }
      const warm = new Engine(config)
      for (let i = 0; i < 100; i++) warm.step()
      const e = new Engine(config)
      const times = [],
        heap = process.memoryUsage().heapUsed
      const start = performance.now()
      for (let i = 0; i < 300; i++) {
        const before = performance.now()
        e.step()
        times.push(performance.now() - before)
      }
      const total = performance.now() - start
      const delta = process.memoryUsage().heapUsed - heap
      times.sort((a, b) => a - b)
      const r = random(12)
      function time(n, f) {
        const t = performance.now()
        for (let i = 0; i < n; i++) f()
        return ((performance.now() - t) * 1000) / n
      }
      console.log({
        statsUS: time(100, () => stats(e.organisms, e.tick)),
        inheritUS: time(20000, () => inherit(config, r, e.organisms[0].genome)),
        lineageBytes: Buffer.byteLength(JSON.stringify([...e.lineage.records.values()])),
        population,
        final: e.organisms.length,
        food: e.food.size,
        mean: total / times.length,
        p95: times[284],
        max: times.at(-1),
        total,
        heapDelta: delta,
        snapshotBytes: Buffer.byteLength(JSON.stringify(e.snapshot())),
      })
    }
    const e = new Engine(defaults)
    for (let i = 0; i < 5400 && e.organisms.length; i++) e.step()
    console.log(
      'Long run',
      e.tick,
      e.organisms.length,
      e.births,
      e.causes,
      Math.max(0, ...e.organisms.map((o) => o.generation)),
    )
    console.log(e.lineage.size, Buffer.byteLength(JSON.stringify([...e.lineage.records.values()])))
  }
} finally {
  await server.close()
}
