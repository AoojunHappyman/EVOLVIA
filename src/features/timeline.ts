import { hz, type SimulationMetrics } from '@/engine/contracts'
type Point = Pick<SimulationMetrics, 'tick' | 'births' | 'deaths'>
export function intervalRates(current: Point, previous?: Point) {
  if (!previous || current.tick <= previous.tick) return { born: null, died: null }
  const seconds = (current.tick - previous.tick) / hz
  return {
    born: (current.births - previous.births) / seconds,
    died: (current.deaths - previous.deaths) / seconds,
  }
}
