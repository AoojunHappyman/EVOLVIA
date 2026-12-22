import { hz } from '@/engine/contracts'
import Research from '../analytics/Research'
import { capture } from '@/state'
import { intervalRates } from './timeline'
import { useState } from 'react'
import { ReferenceLine } from 'recharts'
import { events } from '@/state'
import { genes, registry, type Gene } from '@/engine/genetics'
import { ComposedChart, Area, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { usePlayback } from '@/state'
import { behavior, causes } from './labels'
function Distribution({ title, counts }: { title: string; counts: [string, number][] }) {
  const total = counts.reduce((sum, [, v]) => sum + v, 0)
  return (
    <section className="box">
      <h3>{title}</h3>
      {!total ? (
        <p>ยังไม่มีข้อมูล</p>
      ) : (
        counts.map(([k, v]) => (
          <div key={k} className="distribution">
            <div className="row">
              {k}
              <code>{v}</code>
            </div>
            <progress aria-label={k} value={v} max={total} />
          </div>
        ))
      )}
    </section>
  )
}
export default function Analytics() {
  const [study, set] = useState(false)
  return (
    <>
      <div className="group">
        <button
          className="outlineBtn"
          style={{ width: 'auto', paddingInline: 18 }}
          aria-pressed={!study}
          onClick={() => set(false)}
        >
          กราฟสด
        </button>
        <button
          className="primary"
          onClick={() => {
            capture()
            set(true)
          }}
        >
          {study ? 'เก็บข้อมูลล่าสุด' : 'วิเคราะห์เชิงลึก'}
        </button>
      </div>
      {study ? <Research /> : <Live />}
    </>
  )
}
function Live() {
  const [gene, G] = useState<Gene>('speed'),
    g = registry[gene],
    initial = usePlayback((s) => s.baseline)
  const [page, setPage] = useState(0)
  const timeline = usePlayback((s) => s.markers)
  const history = usePlayback((s) => s.history),
    m = usePlayback((s) => s.metrics)
  if (!m.tick) return <p>กดเล่นหรือเดินหน้า 1 รอบในห้องจำลองเพื่อเริ่มเก็บข้อมูล</p>
  const data = history.map((h, i) => ({
    ...h,
    ...intervalRates(h, history[i - 1]),
    diversity: h.population ? h.diversity : null,
    distance: h.population ? h.distance : null,
    energy: h.population ? h.energy : null,
    motion: h.activity.move,
    steering: h.activity.steer,
    rested: h.activity.paused,
    brain: h.activity.neural,
    diverse: h.activity.diversity,
    changed: h.activity.controller === 'neural' && h.births ? h.activity.perBirth : null,
    meals: h.activity.meals,
    band: h.population ? [h.traits[gene].p10, h.traits[gene].p90] : null,
    mean: h.population ? h.traits[gene].mean : null,
    p10: h.population ? h.traits[gene].p10 : null,
    p90: h.population ? h.traits[gene].p90 : null,
  }))
  const changes = timeline.filter((e) => e.type === 'ENVIRONMENT')
  const pages = Math.max(1, Math.ceil(changes.length / 16))
  const current = Math.min(pages - 1, page)
  const stop = changes.length - current * 16
  const markers = changes
    .slice(Math.max(0, stop - 16), stop)
    .concat(timeline.filter((e) => e.type === 'POPULATION_EXTINCT'))
  const unit =
    gene === 'speed'
      ? 'หน่วย/วิ'
      : gene === 'capacity'
        ? 'พลังงาน'
        : gene === 'metabolism'
          ? 'พลังงาน/วิ'
          : gene === 'tolerance'
            ? 'สัดส่วน'
            : 'หน่วย'
  const t = m.traits[gene]
  const groups = t.groups,
    offspring = m.offspring
  const a = m.activity
  const labels = {
    motion: 'ความเร็วสัมพัทธ์',
    steering: 'มุมเลี้ยว / π',
    rested: 'พักจริง',
    brain: 'ระยะสมอง',
    diverse: 'พฤติกรรม',
    changed: 'พารามิเตอร์ / เกิด',
    meals: 'มื้อสำเร็จ',
    mean: 'เฉลี่ย',
    p10: 'P10',
    p90: 'P90',
    diversity: 'ดัชนี 0–1',
    distance: 'ระยะเฉลี่ย',
    frequency: 'ยีนเปลี่ยน / เกิด',
    founders: 'สายที่ยังอยู่',
    born: 'เกิด/วิ',
    died: 'ตาย/วิ',
    population: 'จำนวนประชากร',
    food: 'อาหารที่มีอยู่',
    births: 'จำนวนเกิด',
    deaths: 'จำนวนตาย',
    energy: 'พลังงานเฉลี่ย (%)',
  }
  const series = [
    ['การเคลื่อนไหวสะสม (สัดส่วน)', ['motion', 'steering', 'rested']],
    ['ความหลากหลายเชิงพฤติกรรม (0–1)', ['diverse']],
    ['ความต่างสมอง (0–1)', ['brain']],
    ['การเปลี่ยนสมองเฉลี่ยต่อการเกิด', ['changed']],
    ['อาหารที่กินสะสม (ชิ้น)', ['meals']],
    ['ประชากร (ตัว)', ['population']],
    [g.name + ' (' + unit + ')', ['mean', 'p10', 'p90']],
    ['อัตราเกิดและตาย (ตัว/วิ)', ['born', 'died']],
    ['ความหลากหลาย', ['diversity', 'distance']],
    ['การกลายพันธุ์สะสม', ['frequency']],
    ['ผู้ก่อตั้งที่ยังมีตัวแทน', ['founders']],
    ['จำนวนเกิดและตายสะสม', ['births', 'deaths']],
    ['ทรัพยากรอาหาร', ['food']],
    ['พลังงานเฉลี่ย', ['energy']],
  ] as const
  return (
    <>
      <p>
        เวลา {m.elapsed.toFixed(2)} วินาที · อายุเฉลี่ย {m.population ? m.age : '—'} วินาที · ความเร็วเฉลี่ย{' '}
        {m.population ? m.speed : '—'} หน่วย/วินาที · ระยะมองเห็นเฉลี่ย {m.population ? m.vision : '—'}{' '}
        หน่วย
      </p>
      <section className="box evo">
        <h3>พฤติกรรม · {a.controller}</h3>
        <p>
          ตัวอย่างพฤติกรรมเต็มวินาทีล่าสุด {a.observed} ตัว · นับความตั้งใจทุกครั้งที่นำคำสั่งไปใช้ รวมรอบที่ใช้คำสั่งเดิมซ้ำ
          ส่วนผลสำเร็จนับหลังเอนจินตรวจสอบ
        </p>
        <div className="neuralStats">
          {Object.entries({
            'ตั้งใจกิน / กินจริง': a.eat + ' / ' + a.meals,
            'ตั้งใจแบ่ง / สำเร็จ': a.breed + ' / ' + a.births,
            'ตั้งใจพัก / พักจริง (%)': (a.rest * 100).toFixed(1) + ' / ' + (a.paused * 100).toFixed(1),
            พลังงานใช้: a.spent.toFixed(1),
            'พลังงานรับ / ใช้': a.spent ? (a.absorbed / a.spent).toFixed(3) : '—',
            อาหารต่อวินาที: (a.meals / m.elapsed).toFixed(2),
            'ระหว่างมื้อ (วิ)': a.mealInterval?.toFixed(2) ?? '—',
            ลูกที่รอดของตัวที่ยังอยู่: a.surviving,
            'ดัชนีพฤติกรรม 1 วิ': a.diversity?.toFixed(4) ?? '—',
            ...(a.controller === 'neural'
              ? {
                  ระยะสมองเฉลี่ย: a.neural?.toFixed(5) ?? '—',
                  พารามิเตอร์เปลี่ยน: a.mutations,
                  ระยะจากต้นกำเนิดเฉลี่ย: a.births ? a.parentDistance.toFixed(6) : '—',
                }
              : {}),
          }).map(([k, v]) => (
            <div className="row" key={k}>
              {k}
              <code>{v}</code>
            </div>
          ))}
        </div>
        <details>
          <summary>เปรียบเทียบรุ่นของตัวที่ยังอยู่</summary>
          <div className="matrix">
            <table>
              <thead>
                <tr>
                  <th>รุ่น</th>
                  <th>เวลาชีวิตรวม (วิ)</th>
                  <th>ความเร็วสัมพัทธ์</th>
                  <th>มื้อ / 100 วิ</th>
                  <th>ลูก / 100 วิ</th>
                </tr>
              </thead>
              <tbody>
                {a.cohorts.map((c) => (
                  <tr key={c.generation}>
                    <td>{c.generation}</td>
                    <td>{(c.ticks / 30).toFixed(2)}</td>
                    <td>{c.ticks ? c.move.toFixed(3) : '—'}</td>
                    <td>{c.ticks ? ((3000 * c.meals) / c.ticks).toFixed(2) : '—'}</td>
                    <td>{c.ticks ? ((3000 * c.births) / c.ticks).toFixed(2) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <section className="box evo">
        <label>
          เลือกยีน
          <select value={gene} onChange={(e) => G(e.target.value as Gene)}>
            {genes.map((k) => (
              <option key={k} value={k}>
                {registry[k].name}
              </option>
            ))}
          </select>
        </label>
        <p>
          {g.description} · รุ่นเฉลี่ย {m.population ? m.meanGeneration.toFixed(2) : '—'} · เคยมีลูก{' '}
          {(m.success * 100).toFixed(1)}% ของทุกตัวตั้งแต่เริ่ม
        </p>
        <p>
          กราฟตามเวลาจำลอง (วินาที) ทุก 1 วินาทีและจุดสูญพันธุ์ · เส้นเหลืองแสดงการเปลี่ยนค่าตามรายการด้านล่าง
          เส้นแดงแสดงการสูญพันธุ์
        </p>
        {data.length < 2 && <p>รอข้อมูลครบหนึ่งวินาทีจำลอง</p>}
        {pages > 1 && (
          <div className="row">
            <button disabled={current === pages - 1} onClick={() => setPage(current + 1)}>
              เก่ากว่า
            </button>
            เหตุการณ์ {current + 1} / {pages}
            <button disabled={!current} onClick={() => setPage(current - 1)}>
              ใหม่กว่า
            </button>
          </div>
        )}
        {markers.map((e, i) => (
          <div key={i}>
            {(e.tick / hz).toFixed(2)} วิ ·{' '}
            {e.type === 'POPULATION_EXTINCT' ? 'สูญพันธุ์รอบ ' + e.tick : e.detail}
          </div>
        ))}
        <details>
          <summary>การกลายพันธุ์ล่าสุด</summary>
          {events
            .filter((e) => e.type === 'ORGANISM_BORN' && e.detail)
            .slice(-20)
            .reverse()
            .map((e) => (
              <div key={e.id}>
                รอบ {e.tick} · {e.id} ·{' '}
                {e.detail
                  ?.split(', ')
                  .map((k) => registry[k as Gene]?.name)
                  .join(', ')}
              </div>
            ))}
          {!m.mutations && 'ยังไม่มีการกลายพันธุ์'}
        </details>
        {m.population ? (
          <p>
            ต่ำสุด {t.min.toFixed(3)} · มัธยฐาน {t.median.toFixed(3)} · สูงสุด {t.max.toFixed(3)} · SD{' '}
            {t.sd.toFixed(3)}
          </p>
        ) : (
          <p>ไม่มีตัวที่ยังมีชีวิต</p>
        )}
        <div className="matrix">
          <table>
            <thead>
              <tr>
                <th>
                  {g.name} ({unit})
                </th>
                <th>เริ่ม (ตัว)</th>
                <th>ปัจจุบัน (ตัว)</th>
                <th>ลูก / 100 วินาทีชีวิต</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group, i) => {
                const age = group.age
                return (
                  <tr key={i}>
                    <td>
                      {(g.min + (i * g.scale) / 8).toFixed(3)} –{' '}
                      {(g.min + ((i + 1) * g.scale) / 8).toFixed(3)}
                    </td>
                    {[initial, m].map((h, j) => (
                      <td key={j}>
                        <progress max={h.population || 1} value={h.traits[gene].bins[i]} />{' '}
                        {h.traits[gene].bins[i]}
                      </td>
                    ))}
                    <td>{age ? ((100 * group.children) / age).toFixed(2) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p>แท่งแสดงสัดส่วนในแต่ละกลุ่ม อัตราลูกใช้เฉพาะตัวที่ยังอยู่ จึงมีอคติจากการรอดชีวิต</p>
      </section>
      <div className="charts">
        <Distribution
          title="อายุเมื่อเสียชีวิต (วินาที)"
          counts={a.lifetimes.map((v, i) => [
            ['0–<30', '30–<60', '60–<90', '90–<120', '120+'][i],
            v,
          ])}
        />
        {a.controller === 'neural' && (
          <Distribution
            title="ขนาดสัมบูรณ์ของน้ำหนักและไบแอส"
            counts={a.bins.map((v, i) => [
              ['0–<0.25', '0.25–<0.5', '0.5–<0.75', '0.75–<1', '1+'][i],
              v,
            ])}
          />
        )}

        {series
          .filter(
            ([, keys]) =>
              (keys[0] !== 'brain' && keys[0] !== 'changed') || a.controller === 'neural',
          )
          .map(([title, keys]) => (
            <section className="box" key={title}>
              <h3>{title}</h3>
              {!data.some((h) => keys.some((k) => h[k] != null)) && <p>ยังไม่มีข้อมูลในช่วงที่วัดได้</p>}
              <ComposedChart
                responsive
                style={{ width: '100%', height: 258 }}
                data={data}
                margin={{ top: 24, right: 12 }}
              >
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis
                  type="number"
                  height={47}
                  label={{
                    value: 'เวลาจำลอง (วินาที)',
                    position: 'insideBottom',
                    fill: 'var(--muted)',
                    fontSize: 11,
                  }}
                  dataKey="elapsed"
                  domain={['dataMin', 'dataMax']}
                  tickFormatter={(v) => Number(v).toFixed(m.elapsed < 1 ? 3 : 1)}
                  stroke="var(--muted)"
                  fontSize={11}
                />
                <YAxis width={40} stroke="var(--muted)" fontSize={11} />
                <Tooltip
                  formatter={(v) => (typeof v === 'number' ? Number(v.toFixed(4)) : String(v))}
                  contentStyle={{ background: 'var(--panel)' }}
                  labelFormatter={(n) => Number(n).toFixed(2) + ' วินาที'}
                />
                <Legend />
                {keys[0] === 'mean' && (
                  <Area
                    dataKey="band"
                    fill="var(--green)"
                    fillOpacity={0.12}
                    stroke="none"
                    isAnimationActive={false}
                    tooltipType="none"
                    legendType="none"
                  />
                )}
                {markers.map((e, i) => (
                  <ReferenceLine
                    key={i}
                    x={e.tick / hz}
                    stroke={e.type === 'POPULATION_EXTINCT' ? 'var(--coral)' : 'var(--amber)'}
                    strokeDasharray="4 3"
                  />
                ))}
                {keys.map((k, i) => (
                  <Line
                    key={k}
                    dataKey={k}
                    name={labels[k]}
                    stroke={i === 2 ? 'var(--cyan)' : i ? 'var(--coral)' : 'var(--green)'}
                    type={
                      k === 'population' || k === 'births' || k === 'deaths'
                        ? 'stepAfter'
                        : 'linear'
                    }
                    dot={data.length <= 2}
                    isAnimationActive={false}
                    strokeWidth={2}
                  />
                ))}
              </ComposedChart>
            </section>
          ))}
        <Distribution
          title="10 สายผู้ก่อตั้งที่มีตัวแทนมากที่สุด (ตัว)"
          counts={[
            ...m.families,
            ...(m.founders > 10
              ? [
                  ['ที่เหลือ', m.population - m.families.reduce((s, [, v]) => s + v, 0)] as [
                    string,
                    number,
                  ],
                ]
              : []),
          ]}
        />
        <Distribution
          title="จำนวนลูกของตัวที่ยังอยู่"
          counts={offspring.map(([n, v]) => [n + ' ลูก', v])}
        />
        <Distribution
          title="พฤติกรรมปัจจุบัน"
          counts={Object.entries(m.behaviors)
            .filter(([k]) => k !== 'DEAD')
            .map(([k, v]) => [behavior[k as keyof typeof behavior], v])}
        />
        <Distribution
          title="สาเหตุการตาย"
          counts={Object.entries(m.causes).map(([k, v]) => [causes[k as keyof typeof causes], v])}
        />
        <Distribution
          title="จำนวนที่ยังมีชีวิตแยกตามรุ่น"
          counts={Object.entries(m.generations).map(([k, v]) => ['รุ่นที่ ' + k, v])}
        />
      </div>
    </>
  )
}
