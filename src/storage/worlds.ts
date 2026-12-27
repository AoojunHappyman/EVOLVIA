import { recordSchema, type Saved } from './contracts'

export function summary(item: Saved) {
  const { point, ...meta } = item
  const { tick, population, births, deaths, initial, dots } = point
  return {
    ...meta,
    point: {
      tick,
      population,
      births,
      deaths,
      initial: { controller: initial.controller, seed: initial.seed },
      dots: dots.slice(0, 100),
    },
  }
}
export type Summary = ReturnType<typeof summary>
export interface Repository {
  list(): Promise<Summary[]>
  get(id: string): Promise<Saved>
  put(item: Saved, replace?: boolean): Promise<void>
  remove(id: string): Promise<void>
  removeMany(ids: string[]): Promise<void>
}
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('evolvia.worlds', 3)
    req.onupgradeneeded = () => {
      const db = req.result
      const full = db.objectStoreNames.contains('worlds')
        ? req.transaction!.objectStore('worlds')
        : db.createObjectStore('worlds', { keyPath: 'id' })
      const index = db.objectStoreNames.contains('summaries')
        ? req.transaction!.objectStore('summaries')
        : db.createObjectStore('summaries', { keyPath: 'id' })
      index.createIndex('run', 'runId')
      const cursor = full.openCursor()
      cursor.onsuccess = () => {
        const entry = cursor.result
        if (!entry) return
        const parsed = recordSchema.safeParse(entry.value)
        if (parsed.success) index.put(summary(parsed.data))
        entry.continue()
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
async function transaction<T>(
  stores: string[],
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => () => T,
) {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(stores, mode)
      const result = run(tx)
      tx.oncomplete = () => resolve(result())
      tx.onabort = () => reject(tx.error ?? Error('Invalid record'))
    })
  } finally {
    db.close()
  }
}
const both = ['worlds', 'summaries']
export const worlds: Repository = {
  async list() {
    const items = await transaction<Summary[]>(['summaries'], 'readonly', (tx) => {
      const req = tx.objectStore('summaries').getAll()
      return () => req.result
    })
    return items.sort((a, b) => b.updated.localeCompare(a.updated))
  },
  async get(id) {
    const value = await transaction(['worlds'], 'readonly', (tx) => {
      const req = tx.objectStore('worlds').get(id)
      return () => req.result
    })
    return recordSchema.parse(value)
  },
  async put(item, replace = false) {
    const data = recordSchema.parse(item)
    if (replace && data.id !== data.runId) throw Error('Invalid autosave slot')
    await transaction(both, 'readwrite', (tx) => {
      const full = tx.objectStore('worlds'),
        index = tx.objectStore('summaries')
      const existing = index.get(data.id)
      const run = index.index('run').get(data.runId)
      run.onsuccess = () => {
        const prior: Summary | undefined = run.result
        if (prior && prior.experimentId !== data.experimentId) tx.abort()
      }
      existing.onsuccess = () => {
        const old: Summary | undefined = existing.result
        if (
          old &&
          (!replace || old.experimentId !== data.experimentId || old.runId !== data.runId)
        ) {
          tx.abort()
          return
        }
        if (old) full.put(data)
        else full.add(data)
        index.put(summary(data))
      }
      return () => undefined
    })
  },
  async remove(id) {
    await worlds.removeMany([id])
  },
  async removeMany(ids) {
    await transaction(both, 'readwrite', (tx) => {
      for (const store of both) {
        const table = tx.objectStore(store)
        for (const id of ids) table.delete(id)
      }
      return () => undefined
    })
  },
}
