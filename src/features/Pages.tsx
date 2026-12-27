import { CompareBrains } from '@/components/Brain'
import { Runner } from './Runner'
import { BatchStatus, DraftActions, Runs } from './Runs'
import { recentDeaths } from '@/state'
import { genes, registry, type Gene } from '@/engine/genetics'
import { useState } from 'react'
import { Controls } from '@/components/Controls'
import { Detail } from '@/components/Inspector'
import { behavior } from './labels'
import { useSelected } from '@/components/Inspector'
import { Link, useSearchParams } from 'react-router-dom'
import { speeds } from '@/engine/contracts'
import {
  useSelection,
  usePlayback,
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
    [energy, E] = useState(0),
    [mode, M] = useState(''),
    [gen, G] = useState(''),
    [page, P] = useState(0)
  const snap = usePlayback((s) => s.snapshot),
    o = useSelected()
  const [status, T] = useState('live'),
    [founder, F] = useState(''),
    [mut, U] = useState(''),
    [gene, K] = useState<Gene>('speed'),
    [min, L] = useState(''),
    [max, H] = useState(''),
    [ids, I] = useState<string[]>([])
  const all = new Map([...snap.organisms.map((a) => [a.id, a] as const), ...recentDeaths])
  const compared = ids.flatMap((id) => all.get(id) ?? [])
  const options = genes.map((k) => (
    <option key={k} value={k}>
      {registry[k].name}
    </option>
  ))
  const data = [...all.values()]
    .filter(
      (a) =>
        (status === 'all' || a.alive === (status === 'live')) &&
        (!founder || a.founder === founder.toUpperCase()) &&
        (!mut || a.changes.some((c) => c.gene === mut)) &&
        (!min || a.genome[gene] >= +min) &&
        (!max || a.genome[gene] <= +max) &&
        a.id.toLowerCase().includes(q.toLowerCase()) &&
        (a.energy * 100) / a.maxEnergy >= energy &&
        a.genome.speed >= speed &&
        (!mode || a.behavior === mode) &&
        (!gen || a.generation === +gen),
    )
    .sort((a, b) =>
      sort === 'children'
        ? b.children - a.children
        : sort === 'gene'
          ? b.genome[gene] - a.genome[gene]
          : sort === 'Energy'
            ? b.energy / b.maxEnergy - a.energy / a.maxEnergy
            : sort === 'Speed'
              ? b.genome.speed - a.genome.speed
              : sort === 'Age'
                ? b.age - a.age
                : a.id.localeCompare(b.id),
    )
  const pages = Math.max(1, Math.ceil(data.length / 15)),
    index = Math.min(page, pages - 1)
  return (
    <>
      <p>
        พบ {data.length} รายการ · รอบที่ {snap.tick}
      </p>
      <div className="filters" onChange={() => P(0)}>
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
            <option value="children">จำนวนลูก</option>
            <option value="gene">ยีนที่เลือก</option>
            <option value="ID">รหัส</option>
            <option value="Energy">พลังงาน</option>
            <option value="Age">อายุ</option>
            <option value="Speed">ความเร็ว</option>
          </select>
        </label>
        <label>
          พฤติกรรม
          <select value={mode} onChange={(e) => M(e.target.value)}>
            <option value="">ทั้งหมด</option>
            {Object.entries(behavior)
              .filter(([k]) => k !== 'DEAD')
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
        </label>
        <label>
          รุ่นที่
          <input
            type="number"
            min="0"
            placeholder="ทุกรุ่น"
            value={gen}
            onChange={(e) => G(e.target.value)}
          />
        </label>
        <label>
          ความเร็วขั้นต่ำ
          <input
            type="number"
            min="0"
            max="100"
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
        <label>
          สถานะ
          <select value={status} onChange={(e) => T(e.target.value)}>
            <option value="live">มีชีวิต</option>
            <option value="dead">ตายล่าสุด</option>
            <option value="all">ทั้งหมดที่เก็บไว้</option>
          </select>
        </label>
        <label>
          ผู้ก่อตั้ง
          <input placeholder="ORG-1001" value={founder} onChange={(e) => F(e.target.value)} />
        </label>
        <label>
          ยีนที่เปลี่ยน
          <select value={mut} onChange={(e) => U(e.target.value)}>
            <option value="">ทั้งหมด</option>
            {options}
          </select>
        </label>
        <label>
          ยีนที่เลือก
          <select
            value={gene}
            onChange={(e) => {
              K(e.target.value as Gene)
              L('')
              H('')
            }}
          >
            {options}
          </select>
        </label>
        <label>
          ต่ำสุด
          <input type="number" step="any" value={min} onChange={(e) => L(e.target.value)} />
        </label>
        <label>
          สูงสุด
          <input type="number" step="any" value={max} onChange={(e) => H(e.target.value)} />
        </label>
      </div>
      {!!ids.length && (
        <div className="matrix box">
          <button onClick={() => I([])}>ล้างการเปรียบเทียบ</button>
          <CompareBrains ids={ids} />
          <table>
            <tbody>
              <tr>
                <th>ตัวที่เลือก</th>
                {compared.map((a) => (
                  <td key={a.id}>
                    <button onClick={() => I(ids.filter((i) => i !== a.id))}>{a.id} ×</button>
                  </td>
                ))}
              </tr>
              {[
                'รุ่น',
                'อายุ (วิ)',
                'สถานะ',
                'ลูก / รอด ณ สิ้นรอบล่าสุดที่บันทึก',
                'อาหาร',
                'กลายพันธุ์ (Δ)',
                ...genes.map((k) => registry[k].name),
              ].map((label, i) => (
                <tr key={label}>
                  <th>{label}</th>
                  {compared.map((a) => (
                    <td key={a.id}>
                      {
                        [
                          a.generation,
                          (a.age / 30).toFixed(1),
                          behavior[a.behavior],
                          a.children + ' / ' + a.surviving,
                          a.meals,
                          a.changes
                            .map((c) => registry[c.gene].name + ' ' + c.delta.toFixed(3))
                            .join(', ') || '—',
                          ...genes.map((k) => a.genome[k].toFixed(3)),
                        ][i]
                      }
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="split">
        <section className="box">
          <div className="spec">
            <span>รหัส</span>
            <span>พลังงาน</span>
            <span>รุ่นที่</span>
            <span>พฤติกรรม</span>
          </div>
          {data.slice(index * 15, index * 15 + 15).map((a) => (
            <button
              className="spec"
              key={a.id}
              aria-pressed={a.id === o?.id}
              onClick={() => select(a.id)}
            >
              {a.id}
              <span>{Math.round((a.energy * 100) / a.maxEnergy)}%</span>
              <span>{a.generation}</span>
              <span>{behavior[a.behavior]}</span>
            </button>
          ))}
          <div className="row">
            <button disabled={!index} onClick={() => P(index - 1)}>
              ก่อนหน้า
            </button>
            {index + 1} / {pages}
            <button disabled={index >= pages - 1} onClick={() => P(index + 1)}>
              ถัดไป
            </button>
          </div>
        </section>
        <section className="box">
          <h3>ข้อมูลสิ่งมีชีวิต</h3>
          {o ? (
            <>
              {o.alive && (
                <Link
                  className="primary locate"
                  to="/"
                  onClick={() => useSelection.setState({ follow: true })}
                >
                  ดูตำแหน่งในโลก
                </Link>
              )}
              <button
                className="outlineBtn"
                disabled={ids.includes(o.id) || ids.length >= 4}
                onClick={() => I([...ids, o.id])}
              >
                เพิ่มเพื่อเปรียบเทียบ ({ids.length}/4)
              </button>
              <Detail o={o} />
            </>
          ) : (
            <p>เลือกสิ่งมีชีวิตเพื่อดูรายละเอียด</p>
          )}
        </section>
      </div>
    </>
  )
}
export function Experiments() {
  const [params] = useSearchParams()
  const draft = useDrafts((s) => s.items.find((d) => d.experimentId === params.get('copy')))
  const [config, set] = useState(() => draft?.world ?? useWorld.getState()),
    [message, M] = useState('')
  return (
    <>
      <Runner />
      <p>
        บันทึกฉบับร่างแล้วไปที่ <Link to="/history">ประวัติการทดลอง</Link> เพื่อรันและดูรีเพลย์ แต่ละครั้งเพิ่ม Seed ทีละ
        1 และเริ่มจากค่าเดิมเมื่อรันชุดซ้ำ
      </p>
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
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={draft ? draft.name.slice(0, 88) + ' · สำเนา' : ''}
            />
          </label>
          <label>
            คำอธิบาย
            <textarea name="description" rows={4} defaultValue={draft?.description} />
          </label>
          <label>
            ระยะเวลา (รอบจำลอง)
            <input
              type="number"
              name="duration"
              required
              min="1"
              max="1000000"
              defaultValue={draft?.duration ?? 1000}
            />
          </label>
          <label>
            จำนวนครั้งที่ทดลอง
            <input
              name="runs"
              type="number"
              min="1"
              max="100"
              defaultValue={draft?.runs ?? 1}
              required
            />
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
      <BatchStatus />
      {filter !== 'Runs' && (
        <section className="box">
          <h3>ฉบับร่างในอุปกรณ์นี้</h3>
          {matches.map((d, i) => (
            <details key={i}>
              <summary>{d.name} · ฉบับร่าง</summary>
              <p>{d.description}</p>
              <DraftActions draft={d} />
              <code>
                {d.runs} ครั้ง · {d.duration} รอบจำลอง · ค่าเริ่มต้นการสุ่ม {d.world.seed}
              </code>
              <p>
                ประชากร {d.world.population} · อาหาร {d.world.abundance}% · อัตราเพิ่มอาหาร{' '}
                {d.world.regeneration}/วินาที · อัตราการกลายพันธุ์ {d.world.mutation}% ·{' '}
                {d.world.temperature}°C · {d.world.controller ?? 'rules'}
                {d.world.controller === 'neural' &&
                  ' · ' + d.world.decisionHz + ' Hz · กลายพันธุ์สมอง ' + d.world.brainRate + '%'}
              </p>
            </details>
          ))}
          {!matches.length && <p>ไม่พบฉบับร่างที่ตรงกับเงื่อนไข</p>}
        </section>
      )}
      {filter !== 'Drafts' && <Runs query={q} />}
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
