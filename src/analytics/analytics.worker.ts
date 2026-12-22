import { analyze, type Dataset, type Filters } from './study'
import { compare } from './compare'
export type Task = { id: number; data: Dataset; filters: Filters; pair: string; iterations: number }
export type Result = { report: ReturnType<typeof analyze>; comparison?: ReturnType<typeof compare> }
self.onmessage = ({ data: t }: MessageEvent<Task>) => {
  try {
    if (
      !Number.isSafeInteger(t?.id) ||
      !Number.isSafeInteger(t.data.version) ||
      !Array.isArray(t.data.rows)
    )
      throw Error('ข้อมูลไม่ถูกต้อง')
    const progress = (value: number) => self.postMessage({ id: t.id, progress: value })
    progress(1)
    const report = analyze(t.data, t.filters, (n) => progress(t.pair ? n * 0.2 : n))
    const comparison = t.pair
      ? compare(t.pair, t.iterations, (n) => progress(15 + n * 0.85))
      : undefined
    self.postMessage({ id: t.id, result: { report, comparison } })
  } catch (e) {
    self.postMessage({ id: t?.id, error: String(e) })
  }
}
