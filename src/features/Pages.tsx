import { useState } from 'react'
import { Controls } from '@/components/Controls'
import { Detail } from '@/components/Inspector'
import { demo } from '@/engine/demo'
import { speeds } from '@/engine/contracts'
import {
  useSelection,
  select,
  useWorld,
  useDrafts,
  saveDraft,
  usePrefs,
  preferences,
  command,
} from '@/state'
export function Explorer() {
  const [q, Q] = useState(''),
    [sort, S] = useState('ID'),
    [speed, V] = useState(0),
    [energy, E] = useState(0)
  const id = useSelection((s) => s.id)
  const data = demo.organisms
    .filter(
      (o) =>
        o.id.toLowerCase().includes(q.toLowerCase()) &&
        o.energy >= energy &&
        o.genome.speed >= speed,
    )
    .sort((a, b) =>
      sort === 'Energy'
        ? b.energy - a.energy
        : sort === 'Speed'
          ? b.genome.speed - a.genome.speed
          : a.id.localeCompare(b.id),
    )
  const o = demo.organisms.find((o) => o.id === id)
  return (
    <>
      <p>สิ่งมีชีวิตตัวอย่าง · พบ {data.length} รายการ</p>
      <div className="filters">
        <label>
          ค้นหา
          <input
            type="search"
            placeholder="รหัสสิ่งมีชีวิต"
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <label>
          เรียงตาม
          <select value={sort} onChange={(e) => S(e.target.value)}>
            <option value="ID">รหัส</option>
            <option value="Energy">พลังงาน</option>
            <option value="Speed">ความเร็ว</option>
          </select>
        </label>
        <label>
          ความเร็วขั้นต่ำ
          <input
            type="number"
            min="0"
            max="5"
            step=".1"
            value={speed}
            onChange={(e) => V(+e.target.value)}
          />
        </label>
        <label>
          พลังงานขั้นต่ำ (%)
          <input
            type="number"
            min="0"
            max="100"
            value={energy}
            onChange={(e) => E(+e.target.value)}
          />
        </label>
      </div>
      <div className="split">
        <section className="box">
          <div className="spec">
            <span>สิ่งมีชีวิต</span>
            <span>พลังงาน</span>
            <span>ความเร็ว</span>
            <span>การมองเห็น</span>
          </div>
          {data.map((a) => (
            <button
              className="spec"
              key={a.id}
              aria-pressed={id === a.id}
              onClick={() => select(a.id)}
            >
              {a.id}
              <span>{a.energy}%</span>
              <span>{a.genome.speed}</span>
              <span>{a.genome.vision}</span>
            </button>
          ))}
        </section>
        <section className="box">
          <h3>ข้อมูลสิ่งมีชีวิต</h3>
          {o ? <Detail o={o} /> : <p>เลือกสิ่งมีชีวิตเพื่อดูรายละเอียด</p>}
        </section>
      </div>
    </>
  )
}
export function Experiments() {
  const [config, set] = useState(useWorld.getState),
    [message, M] = useState('')
  return (
    <>
      <p>บันทึกฉบับร่างไว้ในอุปกรณ์นี้ได้ โหมดตัวอย่างยังไม่รองรับการทดลองจริง</p>
      <form
        className="split"
        onChange={() => M('')}
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget),
            name = String(f.get('name')).trim()
          if (!name) return M('กรุณาระบุชื่อการทดลอง')
          try {
            saveDraft({
              version: 1,
              name,
              description: String(f.get('description')),
              duration: Number(f.get('duration')),
              runs: Number(f.get('runs')),
              world: config,
            })
            M('บันทึกฉบับร่างแล้ว ดูได้ที่หน้าประวัติการทดลอง')
          } catch {
            M('บันทึกลงในอุปกรณ์นี้ไม่ได้')
          }
        }}
      >
        <section className="box space-y-5">
          <h3>รายละเอียดการทดลอง</h3>
          <label>
            ชื่อการทดลอง
            <input name="name" required maxLength={100} />
          </label>
          <label>
            คำอธิบาย
            <textarea name="description" rows={4} />
          </label>
          <label>
            ระยะเวลา (รอบจำลอง)
            <input type="number" name="duration" required min="1" defaultValue="1000" />
          </label>
          <label>
            จำนวนครั้งที่ทดลอง
            <input name="runs" type="number" min="1" defaultValue="1" required />
          </label>
          <button className="primary">บันทึกฉบับร่าง</button>
          <p role="status">{message}</p>
        </section>
        <section className="box">
          <h3>ตั้งค่าโลก</h3>
          <Controls
            config={config}
            set={(c) => {
              set(c)
              M('')
            }}
          />
        </section>
      </form>
    </>
  )
}
export function Archive() {
  const items = useDrafts((s) => s.items),
    [q, Q] = useState(''),
    [filter, F] = useState('All')
  const matches = items.filter((d) => d.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <div className="filters">
        <input
          aria-label="ค้นหาตามชื่อ"
          placeholder="ค้นหาตามชื่อ"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select aria-label="สถานะ" value={filter} onChange={(e) => F(e.target.value)}>
          <option value="All">ทั้งหมด</option>
          <option value="Drafts">ฉบับร่าง</option>
          <option value="Runs">การทดลอง</option>
        </select>
      </div>
      {filter !== 'Runs' && (
        <section className="box">
          <h3>ฉบับร่างในอุปกรณ์นี้</h3>
          {matches.map((d, i) => (
            <details key={i}>
              <summary>{d.name} · ฉบับร่าง</summary>
              <p>{d.description}</p>
              <code>
                {d.runs} ครั้ง · {d.duration} รอบจำลอง · ค่าเริ่มต้นการสุ่ม {d.world.seed}
              </code>
              <p>
                ประชากร {d.world.population} · อาหาร {d.world.abundance}% · อัตราเพิ่มอาหาร{' '}
                {d.world.regeneration}/วินาที · อัตราการกลายพันธุ์ {d.world.mutation}% ·{' '}
                {d.world.temperature}°C
              </p>
            </details>
          ))}
          {!matches.length && <p>ไม่พบฉบับร่างที่ตรงกับเงื่อนไข</p>}
        </section>
      )}
      {filter !== 'Drafts' && (
        <section className="box">
          <h3>ประวัติการดำเนินการทดลอง</h3>
          <p>ยังไม่มีการทดลอง</p>
        </section>
      )}
    </>
  )
}
export function SettingsPage() {
  const p = usePrefs()
  function speed(n: number) {
    usePrefs.setState({ speed: n })
    command({ type: 'SET_SPEED', speed: n })
  }
  return (
    <section className="box max-w-xl space-y-6">
      <h3>การแสดงผลและการเล่น</h3>
      <label className="row">
        ลดการเคลื่อนไหว
        <input
          type="checkbox"
          checked={p.reduced}
          onChange={() => usePrefs.setState({ reduced: !p.reduced })}
        />
      </label>
      <label className="row">
        เส้นตารางพิกัด
        <input
          type="checkbox"
          checked={p.grid}
          onChange={() => usePrefs.setState({ grid: !p.grid })}
        />
      </label>
      <label>
        คุณภาพการแสดงผล
        <select value={p.quality} onChange={(e) => usePrefs.setState({ quality: e.target.value })}>
          <option value="High">สูง</option>
          <option value="Standard">มาตรฐาน</option>
        </select>
      </label>
      <label>
        ความเร็วเริ่มต้นของการจำลอง
        <select value={p.speed} onChange={(e) => speed(+e.target.value)}>
          {speeds.map((n) => (
            <option value={n} key={n}>
              {n}×
            </option>
          ))}
        </select>
      </label>
      <button
        className="outlineBtn"
        onClick={() => {
          usePrefs.setState(preferences)
          speed(1)
        }}
      >
        คืนค่าเริ่มต้น
      </button>
    </section>
  )
}
