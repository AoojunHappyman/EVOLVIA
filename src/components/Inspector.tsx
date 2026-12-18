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
  const record = path[0]
  return (
    <div className="detail">
      <div className="row">
        <h3 className="text-emerald-300">{o.id}</h3>
        <button title="ยกเลิกการเลือก" onClick={() => select('')}>
          <X />
        </button>
      </div>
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
        พฤติกรรม: behavior[o.behavior],
        อายุ: (o.age / hz).toFixed(1) + ' วินาที',
        รุ่นที่: o.generation,
        ต้นกำเนิด: o.parentIds[0] ?? 'รุ่นแรก',
        เวลาเกิด: (o.birthTick / hz).toFixed(2) + ' วินาที',
        ตำแหน่ง: Math.round(o.x) + ', ' + Math.round(o.y),
        พลังงาน: o.energy.toFixed(1) + ' / ' + o.maxEnergy,
      }).map(([k, v]) => (
        <div className="row" key={k}>
          {k}
          <code>{v}</code>
        </div>
      ))}
      <progress aria-label="พลังงาน" value={o.energy} max={o.maxEnergy} />
      {record && (
        <details className="ancestry">
          <summary>สายเลือด · รุ่นที่ {record.generation}</summary>
          <div>
            ผู้ก่อตั้งสาย <code>{record.founderId}</code>
          </div>
          <div>ลูก {record.childIds.length} ตัว</div>
          {record.childIds.length > 0 && <code>{record.childIds.join(', ')}</code>}
          <h4>ย้อนจากตัวที่เลือกถึงรุ่นแรก</h4>
          <ol>
            {path.map((a) => (
              <li key={a.id}>
                <strong>
                  {a.id} · รุ่นที่ {a.generation}
                </strong>
                <div>
                  เกิดรอบ {a.birthTick} ·{' '}
                  {a.deathTick === undefined ? 'ยังมีชีวิต' : 'ตายรอบ ' + a.deathTick}
                </div>
                <details>
                  <summary>ลักษณะเมื่อเกิด</summary>
                  ความเร็ว {a.genome.speed.toFixed(2)} · ระยะมองเห็น {a.genome.vision.toFixed(2)} ·
                  อัตราเผาผลาญ {a.genome.metabolism.toFixed(2)} · ขนาด {a.genome.size.toFixed(2)} ·
                  ความจุพลังงาน {a.genome.capacity}
                </details>
              </li>
            ))}
          </ol>
        </details>
      )}
      <h3>ลักษณะทางพันธุกรรม</h3>
      {Object.entries({
        ความเร็ว: [o.genome.speed, 80],
        ระยะการมองเห็น: [o.genome.vision, 170],
        อัตราเผาผลาญ: [o.genome.metabolism, 1.2],
        ขนาดตัว: [o.genome.size, 21],
      }).map(([k, [v, max]]) => (
        <div key={k}>
          <div className="row">
            {k}
            <code>{v.toFixed(2)}</code>
          </div>
          <progress aria-label={k} value={v} max={max} />
        </div>
      ))}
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
  const rows = [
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
                {m[key]}
                {key === 'energy' ? '%' : ''}
              </strong>
            </div>
            <Spark values={history.slice(-60).map((v) => v[key])} />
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
