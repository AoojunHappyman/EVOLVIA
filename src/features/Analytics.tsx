import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts'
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
  const history = usePlayback((s) => s.history),
    m = usePlayback((s) => s.metrics)
  if (!m.tick) return <p>กดเล่นหรือเดินหน้า 1 รอบในห้องจำลองเพื่อเริ่มเก็บข้อมูล</p>
  const labels = {
    population: 'จำนวนประชากร',
    food: 'อาหารที่มีอยู่',
    births: 'จำนวนเกิด',
    deaths: 'จำนวนตาย',
    energy: 'พลังงานเฉลี่ย (%)',
  }
  const series = [
    ['จำนวนประชากรตามเวลา', ['population']],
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
      <div className="charts">
        {series.map(([title, keys]) => (
          <section className="box" key={title}>
            <h3>{title}</h3>
            <LineChart
              responsive
              style={{ width: '100%', height: 230 }}
              data={history.at(-1)?.tick === m.tick ? history : [...history, m]}
              margin={{ top: 24, right: 12 }}
            >
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis
                type="number"
                dataKey="elapsed"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(v) => Number(v).toFixed(m.elapsed < 1 ? 3 : 1)}
                stroke="var(--muted)"
                fontSize={11}
              />
              <YAxis width={40} stroke="var(--muted)" fontSize={11} />
              <Tooltip
                contentStyle={{ background: 'var(--panel)' }}
                labelFormatter={(n) => Number(n).toFixed(2) + ' วินาที'}
              />
              <Legend />
              {keys.map((k, i) => (
                <Line
                  key={k}
                  dataKey={k}
                  name={labels[k]}
                  stroke={i ? 'var(--coral)' : 'var(--green)'}
                  dot={false}
                  isAnimationActive={false}
                  strokeWidth={2}
                />
              ))}
            </LineChart>
          </section>
        ))}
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
