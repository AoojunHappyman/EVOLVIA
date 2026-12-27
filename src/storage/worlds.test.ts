import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { worlds } from './worlds'
import { decode } from './contracts'
import { Runtime } from '../engine/protocol'
import { defaults } from '../engine/config'

it('migrates v1 without exposing full checkpoints in lists and validates replacements', async () => {
  const runtime = new Runtime(() => {})
  runtime.handle({ version: 1, epoch: 1, type: 'INIT', config: defaults })
  const original = decode(runtime.checkpoint())
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('evolvia.worlds', 1)
    req.onupgradeneeded = () =>
      req.result.createObjectStore('worlds', { keyPath: 'id' }).add(original)
    req.onsuccess = () => {
      req.result.close()
      resolve()
    }
    req.onerror = () => reject(req.error)
  })
  expect(await worlds.get(original.id)).toEqual(original)
  const list = await worlds.list()
  expect(list).toHaveLength(1)
  expect(list[0].point).not.toHaveProperty('state')
  expect(list[0].point).not.toHaveProperty('edits')
  const item = { ...original, id: original.runId, experimentName: 'ก'.repeat(100) }
  await worlds.put(item, true)
  await expect(
    worlds.put({ ...item, id: crypto.randomUUID(), experimentId: crypto.randomUUID() }),
  ).rejects.toThrow()
  await worlds.put({ ...item, name: 'updated' }, true)
  await expect(worlds.put({ ...item, experimentId: crypto.randomUUID() }, true)).rejects.toThrow()
  await expect(worlds.put(item)).rejects.toThrow()
  expect((await worlds.get(item.id)).name).toBe('updated')
  expect((await worlds.list()).find((v) => v.id === item.id)?.experimentName).toBe(
    item.experimentName,
  )
  await worlds.removeMany([item.id, original.id])
  expect(await worlds.list()).toEqual([])
  await expect(worlds.get(item.id)).rejects.toThrow()
})
