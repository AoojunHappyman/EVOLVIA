import { InspectorBrain } from './Brain'
import { useState, type ReactNode } from 'react'
import { genes, registry } from '@/engine/genetics'
import { command } from '@/state'
function Tree() {
  const { id, path, descendants, count } = useSelection()
  const [focus, F] = useState(id),
    [scale, Z] = useState(1),
    [down, D] = useState(false)
  const nodes = down ? [...path.slice(0, 1), ...descendants] : path.slice(0, 80).reverse()
  const selected = nodes.find((a) => a.id === focus) ?? path[0]
  if (!selected) return <p>ไม่มีประวัติในช่วงที่เก็บไว้</p>
  const children = new Map<string, typeof nodes>()
  for (const n of nodes) {
    const pid = n.parentIds[0]
    if (!children.has(pid)) children.set(pid, [])
    children.get(pid)!.push(n)
  }
  function branch(a: (typeof nodes)[number]): ReactNode {
    return (
      <li key={a.id}>
        <button aria-pressed={a.id === selected?.id} onClick={() => F(a.id)}>
          {a.id} · รุ่น {a.generation}
        </button>
        {children.has(a.id) && <ul>{children.get(a.id)!.map(branch)}</ul>}
      </li>
    )
  }
  return (
    <details className="evo">
      <summary>ผังสายเลือด · ลูกหลานที่พบ {count}</summary>
      <div className="row">
        <button onClick={() => D(!down)}>{down ? 'ดูบรรพบุรุษ' : 'ดูลูกหลาน'}</button>
        <button onClick={() => Z(Math.max(0.6, scale - 0.2))}>−</button>
        <button onClick={() => Z(Math.min(2, scale + 0.2))}>+</button>
        <button onClick={() => command({ type: 'REQUEST_LINEAGE', id })}>รีเฟรช</button>
      </div>
      <div
        className="tree"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.target === e.currentTarget)
            e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.scrollBy(-e.movementX, -e.movementY)
        }}
      >
        <ul style={{ zoom: scale, width: 'max-content' }}>{branch(nodes[0])}</ul>
      </div>
      {(count > descendants.length || path.length > 80) && <p>ย่อผัง แสดงเฉพาะส่วนใกล้</p>}
      <p>
        {selected.id} · เกิด {selected.birthTick} · ตาย {selected.deathTick ?? '—'} · ลูก{' '}
        {selected.childIds.length}
      </p>
      {genes.map((k) => (
        <div className="row" key={k}>
          {registry[k].name}
          <code>{selected.genome[k].toFixed(2)}</code>
        </div>
      ))}
      <p>เก็บผู้ตายล่าสุด 5,000 ตัว กิ่งเก่าอาจขาดหาย</p>
    </details>
  )
}
import {
  Activity,
  Clock3,
  Dna,
  Leaf,
  MousePointerClick,
  Skull,
  Sprout,
  UsersRound,
  X,
  Zap,
  ScanSearch,
} from 'lucide-react'
import { usePlayback, useSelection, select } from '@/state'
import { behavior, causes } from '@/features/labels'
import { hz, type Organism } from '@/engine/contracts'
function clock(t: number) {
  return [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export function Detail({ o }: { o: Organism }) {
  const follow = useSelection((s) => s.follow)
  const path = useSelection((s) => s.path)
  const m = usePlayback((s) => s.metrics)
  return (
    <div className="detail">
      <div className="row">
        <h3 className="text-emerald-300">{o.id}</h3>
        <button title="ยกเลิกการเลือก" onClick={() => select('')}>
          <X />
        </button>
      </div>
      <InspectorBrain id={o.id} />
      {o.cause ? (
        <p role="status">ตายแล้ว · {causes[o.cause]}</p>
      ) : (
        <button
          aria-pressed={follow}
          className="outlineBtn"
          onClick={() => useSelection.setState({ follow: !follow })}
        >
          {follow ? 'หยุดติดตาม' : 'ติดตามด้วยกล้อง'}
        </button>
      )}
      {Object.entries({
        ผู้ก่อตั้ง: o.founder,
        [o.alive ? 'ลูก / ยังมีชีวิต' : 'ลูก / รอดเมื่อจบรอบที่ตาย']: o.children + ' / ' + o.surviving,
        'อายุเมื่อมีลูก (วิ)': o.firstBirth ? (o.firstBirth / hz).toFixed(1) : '—',
        'อาหาร (ชิ้น)': o.meals,
        'พลังงานรับ / ใช้': o.spent ? (o.absorbed / o.spent).toFixed(2) : '—',
        'สะสมต่างจาก 24°C (°C·วิ)': o.exposure.toFixed(1),
        พฤติกรรม: behavior[o.behavior],
        อายุ: (o.age / hz).toFixed(1) + ' วินาที',
        รุ่นที่: o.generation,
        ต้นกำเนิด: o.parentIds[0] ?? 'รุ่นแรก',
        เวลาเกิด: (o.birthTick / hz).toFixed(2) + ' วินาที',
        ตำแหน่ง: Math.round(o.x) + ', ' + Math.round(o.y),
        พลังงาน: o.energy.toFixed(1) + ' / ' + o.maxEnergy.toFixed(1),
      }).map(([k, v]) => (
        <div className="row" key={k}>
          {k}
          <code>{v}</code>
        </div>
      ))}
      <progress aria-label="พลังงาน" value={o.energy} max={o.maxEnergy} />
      <Tree key={o.id} />
      <h3>กลายพันธุ์เมื่อเกิด · {o.changes.length}</h3>
      {o.changes.map((c) => (
        <p key={c.gene}>
          {registry[c.gene].name} {c.previousValue.toFixed(3)} → {c.newValue.toFixed(3)} (Δ{' '}
          {c.delta.toFixed(3)})
        </p>
      ))}
      <h3>ลักษณะทางพันธุกรรม</h3>
      {genes.map((k) => {
        const g = registry[k]
        return (
          <div key={k} title={g.description}>
            <div className="row">
              {g.name}
              <code>{o.genome[k].toFixed(3)}</code>
            </div>
            <progress value={o.genome[k] - g.min} max={g.scale} />
            <small>
              เฉลี่ย {m.population ? m.traits[k].mean.toFixed(2) : '—'} · ต้นกำเนิด{' '}
              {path[1]?.genome[k].toFixed(2) ?? '—'}
            </small>
            <p>{g.description}</p>
          </div>
        )
      })}
    </div>
  )
}
function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null
  const low = Math.min(...values),
    range = Math.max(...values) - low
  return (
    <svg width="72" height="30" viewBox="0 0 72 30" aria-hidden>
      <polyline
        points={values
          .map(
            (v, i) =>
              (i * 71) / (values.length - 1) + ',' + (range ? 26 - (22 * (v - low)) / range : 15),
          )
          .join(' ')}
        stroke="currentColor"
        fill="none"
        strokeWidth="1.6"
      />
    </svg>
  )
}
export function useSelected() {
  const { id, final } = useSelection()
  return usePlayback((s) => final ?? s.snapshot.organisms.find((o) => o.id === id))
}
export function Inspector() {
  const o = useSelected(),
    m = usePlayback((s) => s.metrics),
    history = usePlayback((s) => s.history)
  const populationOnly = ['diversity', 'energy', 'generation']
  const rows = [
    ['ดัชนีความหลากหลาย', 'diversity', Dna, 'cyan'],
    ['ยีนที่กลายพันธุ์สะสม', 'mutations', Dna, 'amber'],
    ['จำนวนประชากร', 'population', UsersRound, 'green'],
    ['อาหารที่มีอยู่', 'food', Leaf, 'lime'],
    ['พลังงานเฉลี่ย', 'energy', Zap, 'amber'],
    ['จำนวนเกิด', 'births', Sprout, 'cyan'],
    ['จำนวนตาย', 'deaths', Skull, 'coral'],
    ['รุ่นสูงสุดที่ยังมีชีวิต', 'generation', Dna, 'purple'],
  ] as const
  return (
    <>
      {o && (
        <div className="inspect selected">
          <h3>
            <ScanSearch />
            ข้อมูลสิ่งมีชีวิต
          </h3>
          <Detail o={o} />
        </div>
      )}
      <div className="metrics">
        <div className="row">
          <h3>
            <Activity />
            ตัวชี้วัด
          </h3>
        </div>
        {rows.map(([label, key, Icon, color]) => (
          <div className="metric row" key={key} style={{ color: 'var(--' + color + ')' }}>
            <div>
              <label>
                <Icon color={'var(--' + color + ')'} />
                {label}
              </label>
              <strong>
                {!m.population && populationOnly.includes(key)
                  ? '—'
                  : key === 'diversity'
                    ? m[key].toFixed(4)
                    : m[key]}
                {key === 'energy' && m.population ? '%' : ''}
              </strong>
            </div>
            <Spark
              values={history
                .slice(-60)
                .filter((v) => v.population || !populationOnly.includes(key))
                .map((v) => v[key])}
            />
          </div>
        ))}
        <div className="metric">
          <label>
            <Clock3 />
            เวลาจำลอง
          </label>
          <strong>{clock(m.elapsed)}</strong>
        </div>
      </div>
      {!o && (
        <div className="inspect">
          <h3>
            <ScanSearch />
            ข้อมูลสิ่งมีชีวิต
          </h3>
          <div className="hint">
            <MousePointerClick size={25} />
            เลือกสิ่งมีชีวิตเพื่อดูรายละเอียด
          </div>
        </div>
      )}
    </>
  )
}
