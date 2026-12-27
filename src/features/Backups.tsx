import { useState } from 'react'
import { z } from 'zod'
import { Cloud, CloudUpload } from 'lucide-react'
import { worlds, type Summary } from '../storage/worlds'
import { recordSchema, type Saved } from '../storage/contracts'
import { useLibrary } from '../state'

const rows = z.array(
  z.object({
    backup_id: z.uuid(),
    name: z.string(),
    tick: z.number(),
    population: z.number(),
    saved_at: z.string(),
  }),
)
const keyName = 'evolvia.vault'
const page = 10
export default function Backups({ items }: { items: Summary[] }) {
  const [key, setKey] = useState(() => sessionStorage.getItem(keyName) ?? '')
  const [list, setList] = useState<z.infer<typeof rows>>([])
  const [offset, setOffset] = useState(0)
  const [connected, connect] = useState(false)
  const [selected, choose] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, say] = useState('')
  const [show, reveal] = useState(false)
  const item = items.find((v) => v.id === selected) ?? items[0]
  function change(value: string) {
    setKey(value)
    connect(false)
    setList([])
    say('')
    sessionStorage.removeItem(keyName)
  }
  async function request(path = '', method = 'GET', body?: Saved) {
    const res = await fetch('/api/worlds' + path, {
      method,
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
    })
    if (res.status === 409) throw Error('สำรองเวอร์ชันนี้แล้ว')
    if (res.status === 413) throw Error('ไฟล์เกิน 50 MB')
    if (res.status === 422) throw Error('รูปแบบข้อมูลไม่ถูกต้อง')
    if (res.status === 404) throw Error('ไม่พบสำเนา กรุณารีเฟรชคลัง')
    if (!res.ok) throw Error()
    if (res.status !== 204) return res.json()
  }
  async function refresh(start = 0) {
    const result = rows.parse(await request('?limit=11&offset=' + start))
    setList(result)
    setOffset(start)
    connect(true)
    sessionStorage.setItem(keyName, key)
  }
  async function run(action: () => Promise<void>, message: string) {
    setBusy(true)
    say('กำลังทำรายการ…')
    try {
      await action()
      say(message)
    } catch (e) {
      say(
        e instanceof Error && /^[ก-๙]/.test(e.message)
          ? e.message
          : 'ทำรายการไม่ได้ ตรวจสอบ Backend และการเชื่อมต่อ',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <details className="box vault">
      <summary>
        <Cloud size={18} /> คลังสำรองบนเซิร์ฟเวอร์
      </summary>
      <p>
        สร้างกุญแจครั้งแรกแล้วคัดลอกเก็บไว้ในที่ปลอดภัย ใช้กุญแจเดิมบนเซิร์ฟเวอร์เดียวกันเพื่อเปิดคลัง ระบบจำกุญแจเฉพาะแท็บนี้
        หากทำหายจะกู้คืนไม่ได้
      </p>
      <fieldset disabled={busy}>
        <div className="group">
          <input
            autoComplete="off"
            type={show ? 'text' : 'password'}
            aria-label="กุญแจคลัง"
            placeholder="กุญแจคลัง 64 ตัวอักษร"
            value={key}
            onChange={(e) => change(e.target.value.trim())}
          />
          <button onClick={() => reveal(!show)}>{show ? 'ซ่อน' : 'แสดง'}</button>
          {key.length === 64 && (
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(key)
                  reveal(false)
                  say('คัดลอกแล้ว เก็บกุญแจไว้ในที่ปลอดภัย')
                } catch {
                  say('โปรดกดแสดงแล้วคัดลอกกุญแจด้วยตนเอง')
                }
              }}
            >
              คัดลอกกุญแจ
            </button>
          )}
          {key ? (
            <button
              onClick={() => {
                if (confirm('เก็บกุญแจไว้แล้วและต้องการล้างออกจากแท็บนี้?')) {
                  change('')
                  reveal(false)
                }
              }}
            >
              ออกจากคลัง
            </button>
          ) : (
            <button
              onClick={() => {
                change(
                  Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
                    b.toString(16).padStart(2, '0'),
                  ).join(''),
                )
                reveal(true)
              }}
            >
              สร้างกุญแจ
            </button>
          )}
          <button
            className="primary"
            disabled={!/^[a-f0-9]{64}$/.test(key)}
            onClick={() => run(() => refresh(), 'โหลดรายการแล้ว')}
          >
            {connected ? 'รีเฟรชคลัง' : 'เปิดคลัง'}
          </button>
        </div>
        {connected && (
          <>
            {item && (
              <div className="group">
                <select
                  aria-label="เลือกโลกที่จะสำรอง"
                  value={item.id}
                  onChange={(e) => choose(e.target.value)}
                >
                  {items.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · รอบ {v.point.tick} · {new Date(v.updated).toLocaleString('th-TH')}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    run(async () => {
                      await request('', 'POST', await worlds.get(item.id))
                      await refresh()
                    }, 'สำรองโลกแล้ว')
                  }
                >
                  <CloudUpload size={16} />
                  สำรองโลก
                </button>
              </div>
            )}
            {!list.length && <p>ยังไม่มีสำเนาในหน้านี้ ตรวจสอบกุญแจหากเคยสำรองไว้</p>}
            {list.slice(0, page).map((v) => (
              <div className="group backupRow" key={v.backup_id}>
                <span>
                  {v.name} · รอบ {v.tick} · ประชากร {v.population}
                  <br />
                  {new Date(v.saved_at).toLocaleString('th-TH')}
                </span>
                <button
                  onClick={() =>
                    run(async () => {
                      const data = recordSchema.parse(await request('/' + v.backup_id))
                      await worlds.put({
                        ...data,
                        id: crypto.randomUUID(),
                        name: data.name.slice(0, 64) + ' · กู้คืน',
                      })
                      useLibrary.setState((s) => ({ revision: s.revision + 1 }))
                    }, 'เพิ่มสำเนาในรายการโลกในเครื่องแล้ว')
                  }
                >
                  กู้คืนเป็นสำเนา
                </button>
                <button
                  onClick={() => {
                    if (confirm('ลบสำเนาบนเซิร์ฟเวอร์ของ ' + v.name + ' ถาวร?'))
                      void run(async () => {
                        await request('/' + v.backup_id, 'DELETE')
                        await refresh(list.length === 1 ? Math.max(0, offset - page) : offset)
                      }, 'ลบสำเนาแล้ว')
                  }}
                >
                  ลบสำเนา
                </button>
              </div>
            ))}
            {offset > 0 && (
              <button onClick={() => run(() => refresh(offset - page), 'โหลดแล้ว')}>ก่อนหน้า</button>
            )}
            {list.length > page && (
              <button onClick={() => run(() => refresh(offset + page), 'โหลดแล้ว')}>ถัดไป</button>
            )}
          </>
        )}
      </fieldset>
      <p role="status">{notice}</p>
    </details>
  )
}
