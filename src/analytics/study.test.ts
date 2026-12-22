import { it, expect } from 'vitest'
import { describe, interval, standard, cluster, pca, correlate, survival } from './stats'
import { analyze, defaultsFilter } from './study'
import { csv, files } from './export'
import { Engine } from '../engine/engine'
import { defaults } from '../engine/config'
import { collect } from '../engine/metrics'
it('uses sample SD and interpolated quartiles', () => {
  expect(describe([NaN, 1, 2, 3])).toMatchObject({ mean: 2, q1: 1.5, sd: 1 })
  expect(describe([])).toBeNull()
  expect(describe([2])?.sd).toBeNull()
})
it('excludes incomplete pairs before ranking ties', () => {
  expect(correlate([1, 2, 2, 4], [3, 1, 1, NaN], true)).toEqual({ n: 3, r: -1 })
  expect(correlate([1, 1], [2, 3]).r).toBeNull()
})
it('keeps censored observations in the tied risk set', () => {
  expect(
    survival([
      { age: 2, alive: true },
      { age: 2, alive: false },
    ]),
  ).toEqual([{ age: 2, risk: 2, deaths: 1, censored: 1, s: 0.5 }])
})
it('projects collinear features onto a single component', () => {
  const a = pca(
    standard([
      [1, 2, 1],
      [2, 4, 1],
      [3, 6, 1],
    ]),
  )
  expect(a[0].ratio).toBeCloseTo(1)
  expect(a[0].scores[1]).toBeCloseTo(0)
})
it('finds reproducible separated clusters', () => {
  const x = [[0], [1], [10], [11]]
  expect(cluster(x, 2)).toEqual(cluster(x, 2))
  expect(cluster(x, 2)?.wcss).toBe(1)
  expect(cluster(x, 2)?.silhouette).toBeGreaterThan(0.8)
  expect(cluster(x, 5)).toBeNull()
  expect(cluster([[1], [1]], 2)).toBeNull()
})
it('bootstraps paired differences only with replication', () => {
  expect(interval([1])).toBeNull()
  expect(interval([1, 1, 1])).toEqual([1, 1])
  expect(interval([-2, 3, 4])).toEqual(interval([-2, 3, 4]))
})
it('observes a neural world without changing its outcome and exports filtered data', () => {
  const config = { ...defaults, controller: 'neural' as const, shockTick: 35 }
  const a = new Engine(config),
    b = new Engine(config)
  for (let i = 0; i < 60; i++) {
    a.step()
    b.step()
  }
  const d = {
    config,
    version: 1,
    run: 1,
    tick: a.tick,
    rows: a.activity.observations(a.organisms),
    food: [...a.food.values()],
    deaths: collect(a).deaths,
    history: [collect(a)],
    markers: [],
  }
  const report = analyze(d, { ...defaultsFilter, status: 'dead' })
  expect(report.obs).toHaveLength(d.deaths)
  expect(report.km).toEqual([])
  expect(report.neural[0].mean?.n).toBe(d.deaths)
  expect(analyze({ ...d, deaths: 999 }, defaultsFilter).km).toEqual([])
  expect(analyze(d, defaultsFilter).km.length).toBeGreaterThan(0)
  const out = files({ report })
  expect(JSON.parse(out['analysis.json']).report.filters.status).toBe('dead')
  expect(out['observations.csv'].split('\n')).toHaveLength(d.deaths + 1)
  expect(csv([{ x: 'a"b' }])).toContain('"a""b"')
  a.step()
  b.step()
  expect(a.snapshot()).toEqual(b.snapshot())
})
