import {
  hz,
  type WorldConfig,
  type SimulationMetrics,
  type SimulationEvent,
  type FoodResource,
} from '../engine/contracts'
import type { Activity } from '../engine/activity'
import { genes, registry } from '../engine/genetics'
import { landscape } from '../engine/world'
import { cluster, pca, standard, describe, correlate, survival, sum } from './stats'
export type Sample = {
  occupancy?: { tick: number; cells: Uint16Array }[]
  edits?: import('../storage/contracts').Edit[]
  initial?: WorldConfig
  current?: SimulationMetrics
  config: WorldConfig
  tick: number
  deaths: number
  food: FoodResource[]
  rows: ReturnType<Activity['observations']>
}
export type Dataset = Sample & {
  datasetId?: string
  runId?: string
  experimentId?: string
  version: number
  run: number
  history: SimulationMetrics[]
  markers: SimulationEvent[]
}
export const defaultsFilter = {
  start: 0,
  end: 1e9,
  status: 'all',
  generation: '',
  founder: '',
  k: 3,
  res: 24,
  rank: false,
  step: 1,
}
export type Filters = typeof defaultsFilter
const measures = [
  'age',
  'children',
  'meals',
  'energy',
  'move',
  'steer',
  'rest',
  'feeding',
  'breed',
  'gain',
  'cost',
  'brain',
]
export const names = [...genes, ...measures]
export const dictionary = names.map((id, i) => ({
  id,
  name:
    i < 6
      ? registry[genes[i]].name
      : [
          'อายุ',
          'ลูก',
          'มื้อ',
          'พลังงาน',
          'การเคลื่อนที่',
          'เลี้ยว',
          'พัก',
          'ขอกิน',
          'ขอแบ่งตัว',
          'ได้รับ',
          'ใช้ไป',
          'ขนาดสมอง RMS',
        ][i - 6],
  unit: [
    'หน่วย/วิ',
    'หน่วย',
    'หน่วย/วิ',
    'หน่วย',
    'สัดส่วน',
    'หน่วย',
    'วิ',
    'ตัว',
    'ครั้ง',
    '%',
    'เท่าความเร็ว',
    'π',
    'สัดส่วน',
    'สัดส่วน',
    'สัดส่วน',
    'พลังงาน/วิ',
    'พลังงาน/วิ',
    'RMS',
  ][i],
  source: i < 6 ? 'genome' : i < 10 ? 'organism' : id === 'brain' ? 'network' : 'activity',
  aggregation: i === 7 || i === 8 ? 'สะสม' : i >= 10 && i < 17 ? 'เฉลี่ยตลอดชีวิต' : 'ณ จุดสังเกต',
  missing: 'ตัดออกเฉพาะคู่ที่ขาด',
  interval: 'ครั้งเดียว ณ รอบที่เลือกหรือเมื่อสิ้นชีวิต',
  range:
    i < 6
      ? [registry[genes[i]].min, registry[genes[i]].max]
      : i === 9
        ? [0, 100]
        : i >= 11 && i <= 14
          ? [0, 1]
          : null,
  limitation: 'สมาชิกในโลกเดียวกันไม่เป็นตัวอย่างอิสระ',
}))
export function spatial(d: Dataset, rows: Sample['rows'], f: Filters) {
  const { width, height } = d.config,
    world = landscape(d.config),
    n = f.res
  const layers = ['living', 'food', 'movement', 'birth', 'death']
  const bins = layers.map(() => Array<number>(n * n).fill(0))
  const terrain = {
    forest: layers.map(() => 0),
    grass: layers.map(() => 0),
    desert: layers.map(() => 0),
    water: layers.map(() => 0),
  }
  function add(i: number, p: { x: number; y: number }, value = 1) {
    if (!(p.x >= 0 && p.y >= 0 && p.x < width && p.y < height)) return
    bins[i][Math.floor((p.x * n) / width) + n * Math.floor((p.y * n) / height)] += value
    terrain[world.at(p.x, p.y)][i] += value
  }
  for (const { o, origin } of rows) {
    if (o.alive) {
      add(0, o)
      add(2, o, Math.hypot(o.velocity.x, o.velocity.y))
    }
    const within = (tick: number) => tick >= f.start * hz && tick <= f.end * hz
    if (o.parentIds.length && within(o.birthTick)) add(3, origin)
    if (!o.alive && within(o.birthTick + o.age)) add(4, o)
  }
  d.food.forEach((p) => add(1, p))
  const samples = d.occupancy?.filter((s) => s.tick >= f.start * hz && s.tick <= f.end * hz) ?? []
  if (samples.length) {
    const totals = Array<number>(n * n).fill(0)
    for (const { cells } of samples)
      cells.forEach((v, i) => {
        totals[Math.floor(((i / 48) * n) / 48) * n + Math.floor(((i % 48) * n) / 48)] += v
      })
    bins.push(totals)
    layers.push('occupancy')
  }
  return { layers, bins, terrain, lake: world.lake, seconds: samples.length }
}
export function analyze(
  d: Dataset,
  f: Filters,
  progress = (n: number) => {
    void n
  },
) {
  if (
    ![12, 24, 48].includes(f.res) ||
    !Number.isInteger(f.k) ||
    f.k < 2 ||
    f.k > 10 ||
    !['all', 'living', 'dead'].includes(f.status) ||
    !Number.isInteger(f.step) ||
    f.step < 1 ||
    f.start < 0 ||
    f.end < f.start ||
    ![f.start, f.end].every(Number.isFinite) ||
    d.rows.length > 7000 ||
    d.history.length > 600 ||
    !Number.isInteger(d.tick)
  )
    throw Error('ตรวจสอบช่วงเวลาและข้อมูล')
  const rows = d.rows
    .filter(
      ({ o }) =>
        (!f.generation || o.generation === +f.generation) &&
        (!f.founder || o.founder === f.founder) &&
        (f.status === 'all' || o.alive === (f.status === 'living')),
    )
    .sort((a, b) => a.o.id.localeCompare(b.o.id))
  const obs = rows.map(({ o, counts: c, brain }) => {
    const t = c.ticks
    const values: (number | null)[] = [
      ...genes.map((g) => o.genome[g]),
      o.age / hz,
      o.children,
      o.meals,
      (o.energy / o.maxEnergy) * 100,
      ...[c.move, c.steer, c.paused, c.eat, c.breed].map((v) => (t ? v / t : null)),
      o.age ? (o.absorbed * hz) / o.age : null,
      o.age ? (o.spent * hz) / o.age : null,
      brain ? Math.sqrt(sum(Array.from(brain, (v) => v * v)) / brain.length) : null,
    ]
    return {
      id: o.id,
      organismKey: d.runId ? d.runId + '/' + o.id : o.id,
      founder: o.founder,
      parent: o.parentIds[0],
      generation: o.generation,
      alive: o.alive,
      age: o.age / hz,
      cause: o.cause,
      ticks: t,
      values,
    }
  })
  const cols = names.map((_, i) => obs.map((o) => o.values[i] ?? NaN))
  const stats = cols.map(describe)
  const distributions = genes.map((key, i) => {
    const { min, scale } = registry[key]
    const bins = Array<number>(8).fill(0)
    for (const v of cols[i])
      if (Number.isFinite(v)) bins[Math.min(7, Math.max(0, Math.floor((8 * (v - min)) / scale)))]++
    return bins.map((count, j) => ({
      from: min + (j * scale) / 8,
      to: min + ((j + 1) * scale) / 8,
      count,
    }))
  })
  const complete = d.deaths === d.rows.filter((r) => !r.o.alive).length
  const km = complete && f.status === 'all' ? survival(obs) : []
  const eligible = obs.filter((o) => o.ticks >= hz)
  const features = eligible.map((o) => o.values.slice(10, 17) as number[])
  const x = features.length ? standard(features) : []
  const model = cluster(x, f.k)
  const axes = x.length >= 2 ? pca(x) : []
  const profiles = model?.centers.map((_, i) => {
    const members = eligible.filter((_, j) => model.ids[j] === i)
    return {
      n: members.length,
      living: members.filter((o) => o.alive).length,
      children: sum(members.map((o) => o.values[7]!)),
      mean: features[0].map((_, j) => sum(members.map((o) => o.values[j + 10]!)) / members.length),
    }
  })
  progress(35)
  const matrix = cols.map((a, i) => cols.map((b, j) => (j < i ? null : correlate(a, b, f.rank))))
  progress(70)
  const networks = rows.flatMap((r) => (r.brain ? [r.brain] : []))
  const neuralAxes = networks.length >= 2 ? brainProjection(networks) : []
  const neural = [
    [0, 224],
    [224, 352],
    [352, 392],
    [392, 421],
  ].map(([start, end]) => {
    const means = networks.map((net) => describe(Array.from(net.subarray(start, end)))!)
    return {
      start,
      end,
      mean: describe(means.map((m) => m.mean)),
      spread: describe(means.map((m) => m.sd!)),
    }
  })
  const families = new Map<
    string,
    { founder: string; known: number; living: number; children: number; speed: number }
  >()
  for (const { o } of rows) {
    const g = families.get(o.founder) ?? {
      founder: o.founder,
      known: 0,
      living: 0,
      children: 0,
      speed: 0,
    }
    g.known++
    g.living += Number(o.alive)
    g.children += o.children
    g.speed += o.genome.speed
    families.set(o.founder, g)
  }
  const lineages = [...families.values()]
    .map((g) => ({ ...g, speed: g.speed / g.known }))
    .sort((a, b) => b.living - a.living || b.known - a.known)
  const window = d.history.filter((m) => m.elapsed >= f.start && m.elapsed <= f.end)
  const series = window
    .filter((_, i) => i % f.step === 0 || i === window.length - 1)
    .map((m) => ({
      time: m.elapsed,
      population: m.population,
      births: m.births,
      deaths: m.deaths,
      energy: m.population ? m.energy : null,
      diversity: m.population ? m.diversity : null,
      founders: m.founders,
      food: m.food,
      mutations: m.mutations,
      speed: m.population ? m.traits.speed.mean : null,
      rest: m.population ? m.behaviors.RESTING / m.population : null,
      temperature: m.temperature,
      neural: m.activity.neural,
    }))
  const a = series[0],
    b = series.at(-1)
  const insights = []
  if (a && b && b.time > a.time) {
    for (const key of [
      'population',
      'diversity',
      'founders',
      'mutations',
      'speed',
      'rest',
    ] as const) {
      const start = a[key],
        end = b[key]
      if (start !== null && end !== null && start !== end)
        insights.push({
          key,
          start,
          end,
          delta: end - start,
          from: a.time,
          to: b.time,
          n: series.length,
          rule: 'ปลายช่วงต่างจากต้นช่วง ไม่บ่งเหตุผล',
        })
    }
  }
  const response = d.markers
    .filter((e) => e.type === 'ENVIRONMENT' && e.tick >= f.start * hz && e.tick <= f.end * hz)
    .slice(-20)
    .map((e) => {
      const prev = window.filter((m) => m.tick < e.tick).at(-1),
        post = window.find((m) => m.tick > e.tick)
      const recovery =
        prev && post && post.population < prev.population
          ? window.find((m) => m.tick > post.tick && m.population >= prev.population)
          : undefined
      return {
        tick: e.tick,
        event: e.detail,
        beforeTick: prev?.tick,
        afterTick: post?.tick,
        speedBefore: prev?.population ? prev.traits.speed.mean : null,
        speedAfter: post?.population ? post.traits.speed.mean : null,
        diversityBefore: prev?.population ? prev.diversity : null,
        diversityAfter: post?.population ? post.diversity : null,
        restingBefore: prev?.behaviors.RESTING,
        restingAfter: post?.behaviors.RESTING,
        before: prev?.population,
        after: post?.population,
        energyBefore: prev?.population ? prev.energy : null,
        energyAfter: post?.population ? post.energy : null,
        births: prev && post ? post.births - prev.births : null,
        recovery: recovery ? (recovery.tick - e.tick) / hz : null,
      }
    })
  const persistence = complete
    ? lineages.slice(0, 8).map((g) => {
        const members = rows.filter((r) => r.o.founder === g.founder)
        return {
          founder: g.founder,
          counts: series.map(
            (s) =>
              members.filter(
                ({ o }) =>
                  o.birthTick <= Math.round(s.time * hz) &&
                  (o.alive || o.birthTick + o.age > Math.round(s.time * hz)),
              ).length,
          ),
        }
      })
    : []
  return {
    schema: 1,
    engineVersion,
    neuralAxes,
    runId: d.runId,
    datasetId: d.datasetId,
    experimentId: d.experimentId,
    initial: d.initial,
    changes: d.edits,
    quality: {
      missingDeaths: d.deaths - d.rows.filter((r) => !r.o.alive).length,
      firstTick: d.history[0]?.tick,
      lastTick: d.history.at(-1)?.tick,
      gaps: d.history.filter((m, i) => i && m.tick - d.history[i - 1].tick > hz).length,
    },
    distributions,
    persistence,
    run: d.run,
    version: d.version,
    config: d.config,
    tick: d.tick,
    filters: f,
    complete,
    stats,
    obs,
    km,
    neural,
    model,
    profiles,
    axes,
    points: eligible.map((o, i) => ({
      id: o.id,
      x: axes[0]?.scores[i],
      y: axes[1]?.scores[i],
      group: model?.ids[i],
    })),
    matrix,
    space: spatial(d, rows, f),
    lineages,
    series,
    insights,
    response,
    dictionary,
  }
}
export type Report = ReturnType<typeof analyze>
import { brainProjection } from './brainProjection'
import { engineVersion } from '../storage/contracts'
