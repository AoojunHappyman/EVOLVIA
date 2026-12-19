import { createServer } from 'vite'
import { serialize } from 'node:v8'
import os from 'node:os'
import { writeFileSync } from 'node:fs'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: 'node_modules/.vite-neural',
  server: { middlewareMode: true, watch: null, hmr: false },
})
try {
  const load = (n) => server.ssrLoadModule('/src/engine/' + n + '.ts')
  const { Engine } = await load('engine'),
    { defaults } = await load('config'),
    { batch, presets } = await load('experiments'),
    { brain, forward } = await load('neural'),
    { random } = await load('world')
  console.log(process.version, os.release(), os.cpus()[0].model, os.totalmem() / 2 ** 30)
  if (process.argv.includes('--evaluate')) {
    const data = []
    for (const preset of Object.keys(presets).filter((n) => n.startsWith('AI '))) {
      const start = performance.now()
      batch({ id: 1, preset, seed: 48291, runs: 5, ticks: 5400 }, (v) => {
        if (!v.results) return
        console.log(preset, v.results.length, (performance.now() - start) / 1000)
        for (const r of v.results) {
          const m = r.end,
            a = m.activity
          data.push({
            study: preset.slice(3, 4),
            arm: r.arm,
            seed: r.seed,
            tick: m.tick,
            extinct: Number(!m.population),
            living: m.population,
            life: r.lifespan,
            meals: a.meals,
            perSec: a.meals / 180,
            perEnergy: a.efficiency,
            births: m.births,
            physical: m.population ? m.diversity : null,
            neural: a.neural,
            behavior: r.behavior,
            changes: a.mutations,
            available: r.transfer?.available,
            selected: r.transfer?.selected,
            copies: r.transfer?.copies,
            populationTicks: r.populationTicks.join('/'),
            population: r.population.join('/'),
          })
        }
      })
    }
    const keys = Object.keys(data[0])
    writeFileSync(
      'docs/controller-runs-4.5.csv',
      [keys.join(','), ...data.map((row) => keys.map((k) => row[k] ?? '').join(','))].join('\n') +
        '\n',
    )
    for (const name of new Set(data.map((r) => r.study + ' ' + r.arm))) {
      const rows = data.filter((r) => r.study + ' ' + r.arm === name)
      const stat = (k) => {
        const vals = rows.map((r) => r[k]).filter((v) => v != null)
        if (!vals.length) return '—'
        const avg = vals.reduce((s, x) => s + x, 0) / vals.length,
          sd = Math.sqrt(vals.reduce((s, x) => s + (x - avg) ** 2, 0) / (vals.length - 1))
        return [avg, sd].map((v) => Number(v.toPrecision(3))).join('±')
      }
      console.log(
        [
          name,
          rows.length,
          rows.filter((r) => r.extinct).length,
          ...[
            'living',
            'life',
            'perSec',
            'perEnergy',
            'births',
            'physical',
            'neural',
            'behavior',
            'changes',
          ].map(stat),
        ].join('|'),
      )
    }
  } else {
    for (const population of [100, 500, 1000])
      for (const controller of ['rules', 'random', 'neural']) {
        const config = { ...defaults, population, controller }
        const warm = new Engine(config)
        for (let i = 0; i < 100; i++) warm.step()
        const e = new Engine(config),
          times = []
        for (let i = 0; i < 300; i++) {
          const start = performance.now()
          e.step()
          times.push(performance.now() - start)
        }
        const total = times.reduce((a, b) => a + b)
        const rows = e.activity.inspect(['ORG-1001'], e.organisms)
        const bytes = rows.length
          ? serialize({ version: 1, epoch: 1, type: 'BRAINS', request: 1, rows }).length
          : 0
        console.log(
          population,
          controller,
          (total / 300).toFixed(3),
          times.sort((a, b) => a - b)[284].toFixed(3),
          total.toFixed(1),
          Math.round((e.activity.inferences * 1000) / total),
          rows.length ? population * 421 * 4 : 0,
          Buffer.byteLength(JSON.stringify(e.snapshot())),
          bytes,
        )
      }
    const b = brain(defaults, random(42))
    b.activation.fill(0.25, 0, 14)
    for (let i = 0; i < 1000; i++) forward(b)
    const start = performance.now()
    for (let i = 0; i < 100000; i++) forward(b)
    console.log('us per forward', (performance.now() - start) / 100)
  }
} finally {
  await server.close()
}
