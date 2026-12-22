import { random } from '../engine/world'
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
const avg = (a: number[]) => sum(a) / a.length
export function describe(values: number[]) {
  const a = values.filter(Number.isFinite).sort((a, b) => a - b),
    n = a.length
  if (!n) return null
  const q = (p: number) => {
    const x = p * (n - 1),
      i = Math.floor(x)
    return a[i] + (a[Math.ceil(x)] - a[i]) * (x - i)
  }
  const mean = avg(a),
    ss = sum(a.map((x) => (x - mean) ** 2))
  return {
    n,
    mean,
    min: a[0],
    p10: q(0.1),
    q1: q(0.25),
    median: q(0.5),
    q3: q(0.75),
    p90: q(0.9),
    max: a[n - 1],
    iqr: q(0.75) - q(0.25),
    sd: n > 1 ? Math.sqrt(ss / (n - 1)) : null,
  }
}
export function interval(d: number[], iterations = 1000, seed = 42) {
  if (
    d.length < 2 ||
    !d.every(Number.isFinite) ||
    !Number.isInteger(iterations) ||
    iterations < 100 ||
    iterations > 10000
  )
    return null
  const r = random(seed),
    a = Array.from({ length: iterations }, () =>
      avg(d.map(() => d[Math.floor(r() * d.length)])),
    ).sort((a, b) => a - b)
  return [a[Math.floor(0.025 * iterations)], a[Math.ceil(0.975 * iterations) - 1]]
}
function ranks(a: number[]) {
  const idx = a.map((_, i) => i).sort((i, j) => a[i] - a[j]),
    out: number[] = []
  for (let i = 0; i < a.length;) {
    let j = i + 1
    while (j < a.length && a[idx[j]] === a[idx[i]]) j++
    const rank = (i + j + 1) / 2
    while (i < j) out[idx[i++]] = rank
  }
  return out
}
export function correlate(a: number[], b: number[], rank = false) {
  const ids = a.map((_, i) => i).filter((i) => Number.isFinite(a[i]) && Number.isFinite(b[i]))
  function center(v: number[]) {
    const raw = ids.map((i) => v[i]),
      x = rank ? ranks(raw) : raw,
      m = avg(x)
    return x.map((n) => n - m)
  }
  const x = center(a),
    y = center(b),
    scale = Math.sqrt(sum(x.map((v) => v * v)) * sum(y.map((v) => v * v)))
  return {
    n: ids.length,
    r: scale ? Math.max(-1, Math.min(1, sum(x.map((v, i) => v * y[i])) / scale)) : null,
  }
}
export function survival(rows: { age: number; alive: boolean }[]) {
  const sorted = rows
    .filter((r) => Number.isFinite(r.age) && r.age >= 0)
    .sort((a, b) => a.age - b.age)
  const curve = []
  let s = 1
  for (let i = 0; i < sorted.length;) {
    const age = sorted[i].age,
      risk = sorted.length - i
    let deaths = 0,
      censored = 0
    while (i < sorted.length && sorted[i].age === age)
      if (sorted[i++].alive) censored++
      else deaths++
    s *= 1 - deaths / risk
    curve.push({ age, risk, deaths, censored, s })
  }
  return curve
}
const dot = (a: number[], b: number[]) => sum(a.map((v, j) => v * b[j]))
const dist = (a: number[], b: number[]) => sum(a.map((v, j) => (v - b[j]) ** 2))
export function standard(rows: number[][]) {
  if (
    !rows.length ||
    !rows[0].length ||
    rows.some((r) => r.length !== rows[0].length || !r.every(Number.isFinite))
  )
    throw Error('ข้อมูลไม่สมบูรณ์')
  const stats = rows[0].map((_, i) => describe(rows.map((r) => r[i]))!)
  return rows.map((r) => r.map((v, i) => (stats[i].sd ? (v - stats[i].mean) / stats[i].sd! : 0)))
}
export function pca(x: number[][]) {
  const cols = x[0].map((_, j) => x.map((r) => r[j])),
    a = cols.map((c) => cols.map((d) => dot(c, d)))
  const v = cols.map((_, i) => cols.map((_, j): number => Number(i === j)))
  for (let it = 0; it < 100 * a.length ** 2; it++) {
    let p = 0,
      q = 0,
      m = 1e-10
    for (let i = 0; i < a.length; i++)
      for (let j = i + 1; j < a.length; j++)
        if (Math.abs(a[i][j]) > m) {
          m = Math.abs(a[i][j])
          p = i
          q = j
        }
    if (!q) break
    const t = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]),
      c = Math.cos(t),
      s = Math.sin(t)
    function rotate(r: number[]) {
      const l = r[p],
        h = r[q]
      r[p] = c * l - s * h
      r[q] = s * l + c * h
    }
    a.forEach(rotate)
    v.forEach(rotate)
    for (let j = 0; j < a.length; j++) {
      const l = a[p][j],
        h = a[q][j]
      a[p][j] = c * l - s * h
      a[q][j] = s * l + c * h
    }
  }
  const vals = a.map((r, i) => Math.max(0, r[i])),
    total = sum(vals)
  return vals
    .map((value, i) => {
      const loading = v.map((r) => r[i])
      return { ratio: total ? value / total : null, loading, scores: x.map((r) => dot(r, loading)) }
    })
    .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))
    .slice(0, 2)
}
export function cluster(x: number[][], k: number, seed = 42) {
  if (!Number.isInteger(k) || k < 2 || k > x.length || k > 10) return null
  const rand = random(seed),
    centers = [x[Math.floor(rand() * x.length)]]
  while (centers.length < k) {
    const d = x.map((r) => Math.min(...centers.map((c) => dist(c, r))))
    if (!sum(d)) return null
    let t = rand() * sum(d)
    centers.push(x[d.findIndex((n) => (t -= n) < 0)])
  }
  let groups: number[][] = [],
    ids: number[] = [],
    steps = 0
  for (; steps < 100; steps++) {
    groups = centers.map(() => [])
    ids = x.map((r, i) => {
      const d = centers.map((c) => dist(c, r)),
        j = d.indexOf(Math.min(...d))
      groups[j].push(i)
      return j
    })
    if (groups.some((g) => !g.length)) return null
    let change = 0
    groups.forEach((g, i) => {
      const next = x[0].map((_, j) => avg(g.map((l) => x[l][j])))
      change += dist(next, centers[i])
      centers[i] = next
    })
    if (change < 1e-10) break
  }
  const silhouette =
    x.length <= 500 && x.length > k
      ? avg(
          x.map((r, i) => {
            const ds = groups.map(
              (g, j) =>
                sum(g.map((l) => Math.sqrt(dist(r, x[l])))) / (g.length - Number(ids[i] === j)),
            )
            const a = ds[ids[i]],
              b = Math.min(...ds.filter((_, j) => j !== ids[i]))
            return a ? (b - a) / Math.max(a, b) : 0
          }),
        )
      : null
  return {
    ids,
    centers,
    steps: Math.min(100, steps + 1),
    sizes: groups.map((g) => g.length),
    silhouette,
    wcss: sum(x.map((r, i) => dist(r, centers[ids[i]]))),
    separation: Math.min(
      ...centers.flatMap((c, i) => centers.slice(i + 1).map((d) => Math.sqrt(dist(c, d)))),
    ),
  }
}
