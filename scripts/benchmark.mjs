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
    console.log({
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
} finally {
  await server.close()
}
