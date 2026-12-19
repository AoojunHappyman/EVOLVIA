import type { LineageRecord, Organism } from './contracts'

// One record per individual in this world. No references to mutable agent state.
export class Lineage {
  private records = new Map<string, LineageRecord>()
  private dead: string[] = []
  get size() {
    return this.records.size
  }
  descend(id: string) {
    const queue = [id],
      descendants: LineageRecord[] = []
    for (let i = 0; i < queue.length; i++) {
      const node = this.records.get(queue[i])
      if (!node) continue
      if (i && descendants.length < 80) descendants.push(node)
      for (const child of node.childIds) if (this.records.has(child)) queue.push(child)
    }
    return { descendants, count: queue.length - 1 }
  }
  birth(o: Organism) {
    if (this.records.has(o.id)) throw Error('Duplicate organism ID')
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
    this.dead.push(o.id)
    if (this.dead.length > 5000) this.records.delete(this.dead.shift()!)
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
