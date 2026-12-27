import { useEffect, useState } from 'react'
import Backups from './Backups'
import { useNavigate } from 'react-router-dom'
import {
  useLibrary,
  useSelection,
  saveWorld,
  loadWorld,
  usePlayback,
  select,
  useFrame,
} from '../state'
import { worlds, type Summary } from '../storage/worlds'
import { LibraryTools, usePages } from './LibraryTools'
import { decode, type Saved } from '../storage/contracts'
import { Save, Play, Copy, Download, Trash2, Star } from 'lucide-react'

export default function Worlds() {
  const s = useLibrary(),
    nav = useNavigate(),
    id = useSelection((v) => v.id)
  const [items, set] = useState<Summary[]>([])
  const { visible, index, controls } = usePages(items)
  async function read(id: string, action: (data: Saved) => void) {
    try {
      action(await worlds.get(id))
    } catch {
      useLibrary.setState({ notice: 'เปิดข้อมูลโลกไม่ได้' })
    }
  }
  const tick = usePlayback((v) => v.tick)
  useEffect(() => {
    let active = true
    worlds
      .list()
      .then((list) => {
        if (active) set(list)
      })
      .catch(() => useLibrary.setState({ notice: 'เปิดคลังไม่สำเร็จ' }))
    return () => {
      active = false
    }
  }, [s.revision])
  async function edit(action: () => Promise<void>) {
    try {
      await action()
      useLibrary.setState((v) => ({ revision: v.revision + 1, notice: 'อัปเดตคลังแล้ว' }))
    } catch {
      useLibrary.setState({ notice: 'ทำรายการไม่ได้ ตรวจไฟล์ รุ่น และพื้นที่จัดเก็บ' })
    }
  }
  function open(item: Saved) {
    if (tick && !confirm('เปิดโลกที่บันทึกไว้แทนโลกปัจจุบัน? ความคืบหน้าที่ไม่ได้บันทึกจะหายไป')) return
    loadWorld(item)
  }
  function copy(item: Saved) {
    return worlds.put({
      ...item,
      id: crypto.randomUUID(),
      runId: crypto.randomUUID(),
      name: item.name.slice(0, 60) + ' · สำเนา',
      updated: new Date().toISOString(),
    })
  }
  return (
    <div className="library">
      <section className="box">
        <h3>โลกปัจจุบัน · รอบ {tick}</h3>
        <div className="group">
          <label>
            ชื่อโลก
            <input
              maxLength={60}
              value={s.name}
              onChange={(e) => useLibrary.setState({ name: e.target.value })}
            />
          </label>
          <label>
            บันทึกอัตโนมัติขณะเล่น
            <select
              value={s.auto}
              onChange={(e) => {
                localStorage.setItem('evolvia.auto', e.target.value)
                useLibrary.setState({ auto: +e.target.value })
              }}
            >
              {[0, 30, 60, 300].map((n) => (
                <option key={n} value={n}>
                  {n ? n + ' วินาที' : 'ปิด'}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" disabled={s.busy} onClick={() => saveWorld()}>
            <Save />
            บันทึกจุดใหม่
          </button>
          <button
            disabled={!id && !s.favorite}
            onClick={() =>
              useLibrary.setState({ favorite: s.favorite === id ? undefined : id || undefined })
            }
          >
            <Star />
            {id ? 'เลือกตัวโปรด ' + id : 'ล้างตัวโปรด'}
          </button>
          {s.favorite && (
            <button
              onClick={() => {
                if (useFrame.getState().snapshot.organisms.some((o) => o.id === s.favorite)) {
                  select(s.favorite!)
                  nav('/')
                } else useLibrary.setState({ notice: 'ไม่พบตัวโปรดที่มีชีวิต' })
              }}
            >
              ★ {s.favorite}
            </button>
          )}
        </div>
        <p>
          บันทึกในเบราว์เซอร์ · บันทึกอัตโนมัติทับช่องเดิมของรอบเล่น ·{' '}
          {import.meta.env.MODE === 'pages'
            ? 'เวอร์ชันเว็บสาธารณะใช้ไฟล์ JSON เพื่อสำรองและย้ายโลก'
            : 'เลือกสำรองไปยังเซิร์ฟเวอร์ได้ด้านล่าง'}
        </p>
        <label>
          นำเข้าไฟล์โลก JSON
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file)
                void edit(async () => {
                  if (file.size > 50000000) throw Error()
                  const item = decode(JSON.parse(await file.text()))
                  await worlds.put(item)
                })
            }}
          />
        </label>
        <p role="status">{s.notice}</p>
        <button onClick={() => nav('/')}>กลับห้องจำลอง</button>
      </section>
      {import.meta.env.MODE !== 'pages' && <Backups items={items} />}
      <h3>โลกในเครื่อง ({items.length})</h3>
      {controls}
      <LibraryTools key={index} items={visible} />
      <div className="libraryCards">
        {visible.map((item, i) => (
          <section className="box" key={item.id}>
            <svg
              viewBox="0 0 300 150"
              aria-label="ตำแหน่งประชากรขณะบันทึก"
              style={{
                background: 'radial-gradient(ellipse,#104b48,#041326)',
                width: '100%',
                borderRadius: 12,
              }}
            >
              {item.point.dots.map(([x, y], j) => (
                <circle key={j} cx={x * 300} cy={y * 150} r={1.8} fill="#5df8be" />
              ))}
            </svg>
            <h3>{item.name}</h3>
            <p>
              {new Date(item.updated).toLocaleString('th-TH')} · {item.point.initial.controller}
            </p>
            <p>
              รอบ {item.point.tick} · อยู่ {item.point.population} · เกิด {item.point.births} · ตาย{' '}
              {item.point.deaths}
            </p>
            <div className="group">
              <button className="primary" disabled={s.busy} onClick={() => read(item.id, open)}>
                <Play />
                {index || i ? 'เปิดโลก' : 'เล่นต่อล่าสุด'}
              </button>
              <button
                title="ทำสำเนา"
                onClick={() => edit(async () => copy(await worlds.get(item.id)))}
              >
                <Copy />
              </button>
              <button
                title="ส่งออกโลก"
                onClick={() =>
                  read(item.id, (item) => {
                    const a = document.createElement('a')
                    a.href = URL.createObjectURL(
                      new Blob([JSON.stringify(item)], { type: 'application/json' }),
                    )
                    a.download = item.name + '.json'
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
                  })
                }
              >
                <Download />
              </button>
              <button
                title="ลบจุดบันทึก"
                onClick={() => {
                  if (confirm('ลบ ' + item.name + ' ถาวร?')) void edit(() => worlds.remove(item.id))
                }}
              >
                <Trash2 />
              </button>
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
