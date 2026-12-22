import { recordSchema, type Saved } from './contracts'
export interface Repository {
  list(): Promise<Saved[]>
  put(item: Saved, replace?: boolean): Promise<void>
  remove(id: string): Promise<void>
}
async function transaction<T>(op: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('evolvia.worlds', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('worlds', { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('worlds', 'readwrite')
      const request = op(tx.objectStore('worlds'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
export const worlds: Repository = {
  async list() {
    return (await transaction((s) => s.getAll()))
      .map((v) => recordSchema.parse(v))
      .sort((a, b) => b.updated.localeCompare(a.updated))
  },
  async put(item, replace = false) {
    const data = recordSchema.parse(item)
    await transaction((s) => (replace ? s.put(data) : s.add(data)))
  },
  async remove(id) {
    await transaction((s) => s.delete(id))
  },
}
