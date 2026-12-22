import { random } from '../engine/world'
// Matrix-free power iteration with orthogonal deflation on centered parameters.
export function brainProjection(values: Float32Array[]) {
  const r = random(42),
    p = values[0].length
  const sample =
    values.length > 256
      ? Array.from({ length: 256 }, (_, i) => values[Math.floor((i * values.length) / 256)])
      : values
  const mean = new Float64Array(p)
  for (const v of sample) for (let i = 0; i < p; i++) mean[i] += v[i] / sample.length
  const rows = sample.map((v) => Float64Array.from(v, (x, i) => x - mean[i]))
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0
    for (let j = 0; j < p; j++) s += a[j] * b[j]
    return s
  }
  const total = rows.reduce((s, v) => s + dot(v, v), 0)
  const axes: { loading: number[]; ratio: number; scores: number[]; sample: number }[] = []
  if (total < 1e-10) return axes
  for (let k = 0; k < 2; k++) {
    const axis = Float64Array.from(mean, () => r() - 0.5)
    for (let t = 0; t < 40; t++) {
      const next = new Float64Array(p)
      for (const row of rows) {
        const a = dot(row, axis)
        for (let j = 0; j < p; j++) next[j] += row[j] * a
      }
      if (k) {
        const first = axes[0].loading
        let s = 0
        for (let j = 0; j < p; j++) s += first[j] * next[j]
        for (let j = 0; j < p; j++) next[j] -= s * first[j]
      }
      const norm = Math.sqrt(dot(next, next))
      if (norm < 1e-10) return axes
      for (let j = 0; j < p; j++) axis[j] = next[j] / norm
    }
    axes.push({
      loading: Array.from(axis),
      sample: sample.length,
      ratio: rows.reduce((s, v) => s + dot(v, axis) ** 2, 0) / total,
      scores: values.map((v) =>
        dot(
          Float64Array.from(v, (x, j) => x - mean[j]),
          axis,
        ),
      ),
    })
  }
  return axes
}
