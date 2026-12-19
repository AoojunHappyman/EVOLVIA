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
  const [gene, G] = useState<Gene>('speed'),
    g = registry[gene],
    initial = usePlayback((s) => s.baseline)
  const history = usePlayback((s) => s.history),
    m = usePlayback((s) => s.metrics)
  if (!m.tick) return <p>กดเล่นหรือเดินหน้า 1 รอบในห้องจำลองเพื่อเริ่มเก็บข้อมูล</p>
  const data = history.map((h, i) => ({
    ...h,
    band: h.population ? [h.traits[gene].p10, h.traits[gene].p90] : null,
    mean: h.population ? h.traits[gene].mean : null,
    p10: h.population ? h.traits[gene].p10 : null,
    p90: h.population ? h.traits[gene].p90 : null,
    born: i ? h.births - history[i - 1].births : null,
    died: i ? h.deaths - history[i - 1].deaths : null,
  }))
  const markers = events.filter((e) => e.type === 'ENVIRONMENT').slice(-16)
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
  const labels = {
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
        เวลา {m.elapsed.toFixed(1)} วินาที · อายุเฉลี่ย {m.age} วินาที · ความเร็วเฉลี่ย {m.speed} หน่วย/วินาที ·
        ระยะมองเห็นเฉลี่ย {m.vision} หน่วย
      </p>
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
          {g.description} · รุ่นเฉลี่ย {m.meanGeneration.toFixed(2)} · เคยมีลูก{' '}
          {(m.success * 100).toFixed(1)}% ของทุกตัวตั้งแต่เริ่ม
        </p>
        <p>กราฟตามเวลาจำลอง (วินาที) ทุก 1 วินาที · เส้นประแสดงการเปลี่ยนค่า 16 ครั้งล่าสุดที่ยังเก็บไว้</p>
        {data.length < 2 && <p>รอข้อมูลครบหนึ่งวินาทีจำลอง</p>}
        {markers.map((e, i) => (
          <div key={i}>
            {(e.tick / 30).toFixed(2)} วิ · {e.detail}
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
        {series.map(([title, keys]) => (
          <section className="box" key={title}>
            <h3>{title}</h3>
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
                  x={e.tick / 30}
                  stroke="var(--amber)"
                  strokeDasharray="4 3"
                />
              ))}
              {keys.map((k, i) => (
                <Line
                  key={k}
                  dataKey={k}
                  name={labels[k]}
                  stroke={i === 2 ? 'var(--cyan)' : i ? 'var(--coral)' : 'var(--green)'}
                  dot={false}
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
