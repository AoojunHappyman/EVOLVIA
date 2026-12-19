import { useState, useEffect, memo } from 'react'
import { requestBrains, useFrame } from '@/state'
import { layers, offsets, sizes, distance, weightCount, type Brain } from '@/engine/neural'
import type { Detail } from '@/engine/activity'

const inputs = [
  'พลังงาน',
  'อายุ',
  'พร้อมแบ่งตัว',
  'อาหารด้านหน้า',
  'อาหารด้านขวา',
  'ความใกล้อาหาร',
  'พบอาหาร',
  'อาหารรอบตัว',
  'เพื่อนบ้าน',
  'ใกล้ขอบหรือน้ำ',
  'ต้นทุนพื้นที่',
  'ต่างอุณหภูมิ',
  'ความเร็วจริง',
  'แรงขับครั้งก่อน',
]
const outputs = ['เลี้ยว', 'แรงขับ', 'กิน', 'พัก', 'แบ่งตัว']
const name = (i: number) =>
  inputs[i] ?? outputs[i - 38] ?? (i < 30 ? 'H1 · ' + (i - 13) : 'H2 · ' + (i - 29))
const points = sizes.flatMap((n, i) =>
  Array.from({ length: n }, (_, j) => ({ x: 18 + i * 86, y: 14 + ((j + 0.5) * 320) / n })),
)
const links = layers.flatMap((l) =>
  Array.from({ length: l.width * l.count }, (_, i) => ({
    from: l.start + (i % l.width),
    to: l.start + l.width + Math.floor(i / l.width),
    index: l.weights + i,
  })),
)
function useBrains(key: string, frozen = false) {
  const [rows, set] = useState<Detail[] | undefined>()
  useEffect(() => {
    if (!key || frozen) return
    let cancel: (() => void) | undefined
    let lastTick = -1
    function refresh() {
      const tick = useFrame.getState().snapshot.tick
      if (cancel || lastTick === tick) return
      lastTick = tick
      cancel = requestBrains(key.split(','), (r) => {
        set(r)
        cancel = undefined
      })
    }
    refresh()
    const timer = setInterval(refresh, 350)
    return () => {
      clearInterval(timer)
      cancel?.()
    }
  }, [key, frozen])
  return rows
}
const Graph = memo(function Graph({ net }: { net: Brain }) {
  const [node, N] = useState(38)
  const a = net.activation,
    w = net.network.values
  return (
    <>
      <svg className="brainGraph" viewBox="0 0 294 348" aria-label="โครงข่ายประสาท">
        {['เข้า 14', 'H1 · 16', 'H2 · 8', 'ออก 5'].map((label, i) => (
          <text
            key={label}
            x={18 + i * 86}
            y={12}
            fontSize={10}
            textAnchor="middle"
            fill="currentColor"
          >
            {label}
          </text>
        ))}
        {links.map(({ from, to, index }) => (
          <line
            key={index}
            x1={points[from].x}
            y1={points[from].y}
            x2={points[to].x}
            y2={points[to].y}
            stroke={w[index] >= 0 ? '#45f9be' : '#ff778f'}
            strokeWidth={Math.abs(w[index]) * 2}
            opacity={node === from || node === to ? 0.95 : 0.14}
          />
        ))}
        {points.map(({ x, y }, i) => (
          <circle
            key={i}
            role="button"
            tabIndex={0}
            aria-label={name(i)}
            onClick={() => N(i)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') N(i)
            }}
            cx={x}
            cy={y}
            r={7}
            fill={a[i] < 0 ? '#ff778f' : '#45f9be'}
            fillOpacity={Math.abs(a[i])}
            stroke={node === i ? 'white' : '#71a8ba'}
            strokeWidth={node === i ? 3 : 1}
          >
            <title>
              {name(i)} · {a[i].toFixed(4)}
            </title>
          </circle>
        ))}
      </svg>
      <p>เขียวบวก · ชมพูลบ · เส้นหนาตามขนาดน้ำหนัก · ความเข้มจุดตามขนาดค่ากระตุ้น</p>
      <strong>
        {name(node)} · {a[node].toFixed(4)}
      </strong>
      {node >= 14 && <p>Bias {w[weightCount + node - 14].toFixed(4)}</p>}
      <details>
        <summary>น้ำหนักขาเข้าและขาออก</summary>
        {links
          .filter((l) => l.from === node || l.to === node)
          .map((l) => (
            <div className="row" key={l.index}>
              {l.from === node ? '→ ' : '← '}
              {name(l.from === node ? l.to : l.from)}
              <code>{w[l.index].toFixed(4)}</code>
            </div>
          ))}
      </details>
      <details>
        <summary>อินพุตที่ปรับสเกลแล้ว</summary>
        {inputs.map((v, i) => (
          <div key={v} className="row">
            {v}
            <code>{a[i].toFixed(3)}</code>
          </div>
        ))}
      </details>
      <h4>เอาต์พุต · ความตั้งใจ</h4>
      {outputs.map((v, i) => (
        <div key={v} className="row">
          {v}
          <code>{a[i + offsets[3]].toFixed(3)}</code>
        </div>
      ))}
    </>
  )
})
function Live({ id }: { id: string }) {
  const [pause, P] = useState(false)
  const rows = useBrains(id, pause)
  const net = rows?.find((r) => r.id === id)?.net
  if (!net) return <p>{rows ? 'ไม่มีสมองในช่วงที่เก็บไว้' : 'กำลังอ่านสมอง…'}</p>
  const m = net.mutation
  return (
    <section className="evo">
      <h3>สมอง · {net.network.topology}</h3>
      {net.tick ? (
        <>
          <div className="row">
            รอบ {net.tick}
            <button aria-pressed={pause} onClick={() => P(!pause)}>
              {pause ? 'ดูสด' : 'ตรึงภาพ'}
            </button>
          </div>
          <Graph net={net} />
        </>
      ) : (
        <p>รอการตัดสินใจครั้งแรก</p>
      )}
      <p>
        เปลี่ยนน้ำหนัก {m.weights} · ไบแอส {m.biases} · |Δ| เฉลี่ย {m.mean.toFixed(4)} · สูงสุด{' '}
        {m.max.toFixed(4)}
      </p>
      {m.distance !== null && (
        <>
          <p>ระยะจากต้นกำเนิด {m.distance.toFixed(6)}</p>
          {rows?.[1]?.net ? (
            <details>
              <summary>เทียบกับ {rows[1].id}</summary>
              <div className="tree">
                {Array.from(net.network.values, (v, i) => {
                  const old = rows[1].net!.network.values[i]
                  return old === v ? null : (
                    <div key={i}>
                      {i < 392 ? 'W' + i : 'B' + (i - 392)} · {old.toFixed(4)} → {v.toFixed(4)}
                    </div>
                  )
                })}
                {!m.distance && 'พารามิเตอร์ตรงกัน'}
              </div>
            </details>
          ) : (
            <p>ต้นกำเนิดพ้นช่วงเก็บข้อมูล</p>
          )}
        </>
      )}
    </section>
  )
}
export function InspectorBrain({ id }: { id: string }) {
  const active = useFrame((s) => s.active.controller)
  return active === 'neural' ? <Live key={id} id={id} /> : null
}
function distribution(values: Float32Array) {
  const avg = values.reduce((s, v) => s + v, 0) / values.length
  return (
    avg.toFixed(3) +
    ' ± ' +
    Math.sqrt(values.reduce((s, v) => s + (v - avg) ** 2, 0) / values.length).toFixed(3)
  )
}
function Comparison({ ids }: { ids: string }) {
  const rows = useBrains(ids)?.filter((r) => ids.split(',').includes(r.id)) ?? []
  return (
    <>
      <h3>เทียบสมอง · 14 → 16 → 8 → 5</h3>
      <p>น้ำหนักและไบแอสแสดงค่าเฉลี่ย ± SD · ระยะเทียบตัวแรกไม่ได้บอกความต่างทางพฤติกรรมโดยตรง</p>
      {rows.length < ids.split(',').length && <p>บางตัวไม่มีข้อมูลสมองหรือพ้นช่วงเก็บแล้ว</p>}
      <table>
        <thead>
          <tr>
            {[
              'รหัส',
              'น้ำหนัก',
              'ไบแอส',
              'เปลี่ยน',
              'ระยะ',
              'กิน / พัก / แบ่งตัว (% รอบที่ทำจริง)',
              'อาหาร / พลังงานใช้',
              'ลูกที่รอด',
            ].map((n) => (
              <th key={n}>{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const net = r.net!,
              c = r.counts
            return (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{distribution(net.network.values.slice(0, 392))}</td>
                <td>{distribution(net.network.values.slice(392))}</td>
                <td>{net.mutation.weights + net.mutation.biases}</td>
                <td>{distance(rows[0].net!.network, net.network).toFixed(6)}</td>
                <td>
                  {[c.meals, c.paused, c.births]
                    .map((n) => (c.ticks ? ((100 * n) / c.ticks).toFixed(2) : '—'))
                    .join(' / ')}
                </td>
                <td>{r.spent ? (c.meals / r.spent).toFixed(4) : '—'}</td>
                <td>{r.surviving}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}
export function CompareBrains({ ids }: { ids: string[] }) {
  const active = useFrame((s) => s.active.controller)
  return active === 'neural' ? <Comparison key={ids.join()} ids={ids.join()} /> : null
}
