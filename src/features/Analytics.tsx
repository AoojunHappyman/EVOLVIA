import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend } from 'recharts'
import { random } from '@/engine/demo'
const r = random(123)
const data = Array.from({ length: 31 }, (_, tick) => ({
  tick,
  Population: Math.round(70 + tick * 1.7 + 8 * Math.sin(tick / 2) + r() * 5),
  Speed: +(2 + r()).toFixed(2),
  Metabolism: +(1 + r()).toFixed(2),
  Births: Math.round(tick * 1.3 + r()),
  Deaths: Math.round(tick * 0.4),
  Diversity: +(0.7 + r() * 0.14).toFixed(2),
}))
export default function Analytics() {
  return (
    <>
      <p>Demonstration charts · No simulation results yet.</p>
      <div className="charts">
        {[
          ['Population over time', 'Population'],
          ['Average trait values', 'Speed', 'Metabolism'],
          ['Births vs deaths', 'Births', 'Deaths'],
          ['Genetic diversity', 'Diversity'],
        ].map(([title, ...keys]) => (
          <section className="box" key={title}>
            <h3>{title}</h3>
            <LineChart
              responsive
              style={{ width: '100%', height: 245 }}
              data={data}
              margin={{ top: 24, right: 12 }}
            >
              <CartesianGrid stroke="var(--line)" vertical={false} />
              <XAxis dataKey="tick" stroke="var(--muted)" fontSize={11} />
              <YAxis width={40} stroke="var(--muted)" fontSize={11} />
              <Tooltip
                contentStyle={{ background: 'var(--panel)' }}
                labelFormatter={(n) => 'Tick ' + n}
              />
              <Legend />
              {keys.map((k, i) => (
                <Line
                  key={k}
                  dataKey={k}
                  stroke={i ? 'var(--coral)' : 'var(--green)'}
                  dot={false}
                  isAnimationActive={false}
                  strokeWidth={2}
                />
              ))}
            </LineChart>
          </section>
        ))}
      </div>
    </>
  )
}
