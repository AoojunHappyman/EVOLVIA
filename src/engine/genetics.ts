import { hz } from './contracts'
import type { Genome, WorldConfig, Organism } from './contracts'
import { random } from './world'
function gene(
  name: string,
  min: number,
  max: number,
  base: number,
  spread: number,
  description: string,
) {
  return { name, min, max, base, spread, description, scale: max - min }
}
export const registry = {
  speed: gene('ความเร็ว', 30, 100, 61, 19, 'เข้าถึงอาหารเร็วขึ้น แต่ใช้พลังงานตามกำลังสองของความเร็ว'),
  vision: gene('ระยะมองเห็น', 40, 210, 127, 42, 'หาอาหารได้ไกลขึ้น แต่เสียพลังงานในการรับรู้'),
  metabolism: gene(
    'อัตราเผาผลาญ',
    0.4,
    1.6,
    0.89,
    0.25,
    'รับพลังงานจากอาหารได้มากขึ้น แต่ใช้พลังงานพื้นฐานเพิ่ม',
  ),
  size: gene('ขนาดตัว', 8, 25, 16, 5, 'กินอาหารได้ในระยะกว้างขึ้น แต่ใช้พลังงานเพิ่ม'),
  capacity: gene('ความจุพลังงาน', 60, 160, 105, 15, 'สะสมพลังงานได้มาก แต่มีต้นทุนรักษาความจุ'),
  tolerance: gene('ความทนอุณหภูมิ', 0, 1, 0.5, 0.3, 'ลดผลกระทบจากความร้อนและความเย็น แต่มีต้นทุนแม้อากาศปกติ'),
}
export type Gene = keyof typeof registry
export const genes = Object.keys(registry) as Gene[]
export interface Change {
  gene: Gene
  previousValue: number
  newValue: number
  delta: number
}
export type MutationRecord = Change & {
  organismId: string
  parentIds: string[]
  tick: number
  generation: number
}
export function validGenome(g: Genome) {
  return (
    g?.version === 1 &&
    genes.every((k) => Number.isFinite(g[k]) && g[k] >= registry[k].min && g[k] <= registry[k].max)
  )
}
export function inherit(c: WorldConfig, r: () => number, parent?: Genome) {
  if (parent && !validGenome(parent)) throw Error('Invalid parent')
  const changes: Change[] = []
  const values = {} as Record<Gene, number>
  for (const k of genes) {
    const g = registry[k]
    let v = parent ? parent[k] : g.base + ((2 * r() - 1) * g.spread * c.variation) / 100
    if (parent && r() < c.mutation / 100) {
      const before = v
      v = Math.min(g.max, Math.max(g.min, v + ((2 * r() - 1) * g.scale * c.strength) / 100))
      if (before !== v)
        changes.push({ gene: k, previousValue: before, newValue: v, delta: v - before })
    }
    values[k] = v
  }
  const genome = Object.freeze({ version: 1 as const, ...values })
  if (!validGenome(genome)) throw Error('Invalid genome')
  return { genome, changes }
}
export function stats(pop: Organism[], tick: number) {
  const n = pop.length
  let variance = 0,
    distance = 0
  const r = random(tick ^ 7421)
  const traits = {} as Record<
    Gene,
    {
      mean: number
      median: number
      sd: number
      min: number
      max: number
      p10: number
      p90: number
      bins: number[]
      groups: { age: number; children: number }[]
    }
  >
  for (const k of genes) {
    const g = registry[k],
      a = pop.map((o) => o.genome[k]).sort((a, b) => a - b)
    const mean = a.reduce((s, x) => s + x, 0) / (n || 1)
    const sd = a[0] === a[n - 1] ? 0 : Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / n)
    variance += (sd / g.scale) ** 2
    const q = (p: number) => a[Math.round((n - 1) * p)] ?? 0
    const bins = Array<number>(8).fill(0)
    const groups = bins.map(() => ({ age: 0, children: 0 }))
    for (const o of pop) {
      const i = Math.min(7, Math.floor(((o.genome[k] - g.min) * 8) / g.scale))
      bins[i]++
      groups[i].age += o.age / hz
      groups[i].children += o.children
    }
    traits[k] = {
      mean,
      median: n ? (a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2 : 0,
      min: q(0),
      max: q(1),
      p10: q(0.1),
      p90: q(0.9),
      sd,
      bins,
      groups,
    }
  }
  if (n > 1)
    for (let i = 0; i < 128; i++) {
      const j = Math.floor(n * r()),
        a = pop[j],
        b = pop[(j + 1 + Math.floor(r() * (n - 1))) % n]
      for (const k of genes) distance += Math.abs(a.genome[k] - b.genome[k]) / registry[k].scale
    }
  const families = new Map<string, number>(),
    offspring = new Map<number, number>()
  for (const o of pop) {
    families.set(o.founder, (families.get(o.founder) ?? 0) + 1)
    offspring.set(o.children, (offspring.get(o.children) ?? 0) + 1)
  }
  return {
    offspring: [...offspring].sort(([a], [b]) => a - b),
    families: [...families].sort((a, b) => b[1] - a[1]).slice(0, 10),
    traits,
    diversity: (4 * variance) / genes.length,
    distance: distance / (128 * genes.length),
    founders: families.size,
  }
}
