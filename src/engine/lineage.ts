import type { LineageRecord, Organism } from './contracts'

// One record per individual in this world. No references to mutable agent state.
export class Lineage {
  private records = new Map<string, LineageRecord>()
  birth(o: Organism) {
    const parentId = o.parentIds[0]
    const parent = parentId ? this.records.get(parentId) : undefined
    if (parentId && !parent) throw Error('Missing parent')
    parent?.childIds.push(o.id)
    this.records.set(o.id, {
      id: o.id,
      founderId: parent?.founderId ?? o.id,
      parentIds: [...o.parentIds],
      childIds: [],
      generation: o.generation,
      birthTick: o.birthTick,
      genome: { ...o.genome },
    })
  }
  death(o: Organism, tick: number) {
    const record = this.records.get(o.id)!
    record.deathTick = tick
    record.cause = o.cause
  }
  trace(id: string) {
    const path: LineageRecord[] = []
    let record = this.records.get(id)
    while (record) {
      path.push(record)
      record = this.records.get(record.parentIds[0])
    }
    return path
  }
}
