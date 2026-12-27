import { readFileSync, readdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createServer } from 'vite'
function budget(label, value, max) {
  console.log(label, Math.round(value), '/', max)
  if (value > max) process.exitCode = 1
}
const dir = 'dist/assets/'
const files = readdirSync(dir)
const entry = files.find((f) => /^index-.*\.js$/.test(f))
if (!entry) throw Error('Build the app before checking budgets')
const bytes = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(dir + f).length)
budget('Largest JS (bytes)', Math.max(...bytes), 500000)
budget('Entry JS gzip (bytes)', gzipSync(readFileSync(dir + entry)).length, 160000)
budget(
  'All JS including workers (bytes)',
  bytes.reduce((a, b) => a + b, 0),
  1800000,
)
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, watch: null },
})
try {
  const { trial, Replay } = await server.ssrLoadModule('/src/engine/replay.ts')
  const { defaults } = await server.ssrLoadModule('/src/engine/config.ts')
  for (const controller of ['rules', 'neural']) {
    const p = trial({ world: { ...defaults, controller }, duration: 3000, runs: 1 }, 0, () => {})
    const replay = new Replay(p)
    replay.seek(p.tick)
    if (p.tick !== 3000 || !replay.cached) throw Error('Benchmark fixture did not reach 3000 ticks')
    const times = []
    for (let i = 1; i <= 5; i++) {
      const start = performance.now()
      replay.seek(p.tick - i)
      times.push(performance.now() - start)
      if (replay.resumedAt < 2900) throw Error('Replay cache miss')
    }
    budget(controller + ' median rewind (ms)', times.sort((a, b) => a - b)[2], 150)
    replay.seek(p.tick)
  }
} finally {
  await server.close()
}
