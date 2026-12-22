import { createServer } from 'vite'
import os from 'node:os'
import { writeFileSync } from 'node:fs'
const server = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null, hmr: false },
})
try {
  const load = (n) => server.ssrLoadModule('/src/' + n + '.ts')
  const { Engine } = await load('engine/engine'),
    { defaults } = await load('engine/config'),
    { collect } = await load('engine/metrics'),
    { pairs, compare } = await load('analytics/compare'),
    { analyze, defaultsFilter, spatial } = await load('analytics/study'),
    { describe, standard, pca, cluster, correlate, survival, interval } =
      await load('analytics/stats')
  const benchmark = []
  for (const population of [100, 500, 1000]) {
    const e = new Engine({ ...defaults, population }),
      history = [collect(e)]
    const time = (fn) => {
      const t = performance.now()
      fn()
      return +(performance.now() - t).toFixed(3)
    }
    const simulation = time(() => {
      for (let i = 1; i <= 450; i++) {
        e.step()
        if (i % 30 === 0) history.push(collect(e))
      }
    })
    const rows = e.activity.observations(e.organisms),
      d = {
        run: 1,
        version: 1,
        config: e.config,
        rows,
        tick: e.tick,
        history,
        markers: [],
        food: [...e.food.values()],
        deaths: history.at(-1).deaths,
      }
    let report
    const before = process.memoryUsage().heapUsed
    const total = time(() => (report = analyze(d, defaultsFilter)))
    const heapDelta = process.memoryUsage().heapUsed - before
    const x = standard(report.obs.filter((o) => o.ticks >= 30).map((o) => o.values.slice(10, 17))),
      cols = x[0].map((_, i) => x.map((r) => r[i]))
    benchmark.push({
      population,
      n: x.length,
      simulation,
      total,
      heapDelta,
      descriptive: time(() => cols.map(describe)),
      correlation: time(() => cols.map((a) => cols.map((b) => correlate(a, b)))),
      cluster: time(() => cluster(x, 3)),
      pca: time(() => pca(x)),
      km: time(() => survival(report.obs)),
      space: time(() => spatial(d, rows, defaultsFilter)),
      bootstrap: time(() => interval([1, 2, 3, 4, 5])),
      clusters: report.model?.sizes,
      variance: report.axes.map((a) => a.ratio),
      kmEnd: report.km.at(-1),
      insights: report.insights,
    })
  }
  const studies = Object.keys(pairs)
    .slice(0, 4)
    .map((name) => compare(name))
  const { files } = await load('analytics/export')
  const validation = []
  for (const study of studies)
    for (const row of study.runs)
      for (const [index, arm] of [row.a, row.b].entries()) {
        const config = { ...study.config[index], seed: row.seed }
        const e = new Engine(config),
          history = [collect(e)]
        while (e.tick < study.horizon && e.organisms.length) {
          e.step()
          if (e.tick % 30 === 0 || !e.organisms.length) history.push(collect(e))
        }
        const m = collect(e)
        if (m.population !== arm.population || m.tick !== arm.tick || m.births !== arm.births)
          throw Error('Mismatch')
        const report = analyze(
          {
            version: 1,
            run: validation.length + 1,
            config,
            tick: e.tick,
            history,
            markers: [],
            rows: e.activity.observations(e.organisms),
            food: [...e.food.values()],
            deaths: m.deaths,
          },
          defaultsFilter,
        )
        const exported = files({ report })
        if (
          JSON.parse(exported['analysis.json']).report.obs.length !==
          config.population + m.births
        )
          throw Error('Export')
        validation.push({
          name: study.name,
          index,
          seed: row.seed,
          n: report.obs.length,
          kmEnd: report.km.at(-1),
          speed: report.stats[0],
          clusters: report.model?.sizes,
          variance: report.axes.map((a) => a.ratio),
          speedChildren: report.matrix[0][7],
          insights: report.insights.length,
        })
      }
  const results = {
    machine: [os.cpus()[0].model, os.cpus().length, os.totalmem(), os.release(), process.version],
    benchmark,
    studies,
    validation,
  }
  writeFileSync('docs/phase-5-data.json', JSON.stringify(results, null, 2))
  console.log(
    benchmark.map(({ population, simulation, total }) => ({ population, simulation, total })),
    studies.map((s) => [s.name, s.a.mean, s.b.mean, s.ci95]),
  )
} finally {
  await server.close()
}
