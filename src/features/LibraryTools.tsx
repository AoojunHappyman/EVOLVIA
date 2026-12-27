import { useEffect, useState, useMemo } from 'react'
import { worlds, type Summary } from '@/storage/worlds'
import { useLibrary } from '@/state'
export function usePages(items: Summary[], size = 12) {
  const [page, set] = useState(0)
  const pages = Math.max(1, Math.ceil(items.length / size)),
    index = Math.min(page, pages - 1)
  const visible = useMemo(() => items.slice(index * size, (index + 1) * size), [items, index, size])
  return {
    visible,
    index,
    controls: pages > 1 && (
      <div className="group">
        <button disabled={!index} onClick={() => set(index - 1)}>
          ก่อนหน้า
        </button>
        หน้า {index + 1} / {pages}
        <button disabled={index + 1 >= pages} onClick={() => set(index + 1)}>
          ถัดไป
        </button>
      </div>
    ),
  }
}
export function LibraryTools({ items }: { items: Summary[] }) {
  const [usage, show] = useState('')
  const [ids, choose] = useState<string[]>([])
  const [notice, say] = useState('')
  const selected = items.filter((i) => ids.includes(i.id))
  useEffect(() => {
    let live = true
    navigator.storage
      ?.estimate?.()
      .then(({ usage, quota }) => {
        if (live && quota && usage !== undefined)
          show(
            'พื้นที่เว็บไซต์นี้ · ใช้ ' +
              (usage / 1048576).toFixed(1) +
              ' MB · เหลือประมาณ ' +
              ((quota - usage) / 1048576).toFixed(1) +
              ' MB',
          )
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [items])
  async function remove() {
    if (!confirm('ลบจุดบันทึกในเครื่อง ' + selected.length + ' รายการถาวร?')) return
    try {
      await worlds.removeMany(selected.map((i) => i.id))
      choose([])
      say('ลบรายการที่เลือกแล้ว')
      useLibrary.setState((s) => ({ revision: s.revision + 1 }))
    } catch {
      say('ลบไม่สำเร็จ')
    }
  }
  return (
    <>
      <p>{usage}</p>
      {!!items.length && (
        <details className="runGroup">
          <summary>จัดการหลายรายการในหน้านี้</summary>
          {items.map((i) => (
            <label key={i.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                style={{ width: 'auto' }}
                type="checkbox"
                checked={ids.includes(i.id)}
                onChange={(e) =>
                  choose(e.target.checked ? [...ids, i.id] : ids.filter((id) => id !== i.id))
                }
              />
              {i.name} · รอบ {i.point.tick} · {new Date(i.updated).toLocaleString('th-TH')}
            </label>
          ))}
          <div className="group">
            <button onClick={() => choose(items.map((i) => i.id))}>เลือกทั้งหน้า</button>
            <button onClick={() => choose([])}>ล้างที่เลือก</button>
            <button disabled={!selected.length} onClick={remove}>
              ลบที่เลือก ({selected.length})
            </button>
          </div>
          <p role="status">{notice}</p>
        </details>
      )}
    </>
  )
}
