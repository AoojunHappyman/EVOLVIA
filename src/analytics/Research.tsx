import { useEffect, useState, useRef } from 'react'
import { useStudy } from '../state'
import { defaultsFilter, dictionary, type Dataset } from './study'
import { pairs } from './compare'
import type { Task, Result } from './analytics.worker'
import { files } from './export'
import './research.css'
import { imported } from './imported'
const colors = [
  '#46ecc1',
  '#ffbd72',
  '#ac8aff',
  '#f372ad',
  '#72baff',
  '#f9eb51',
  '#fc7254',
  '#ddd',
  '#89e054',
  '#58d2ee',
]

const fmt = (v: unknown) =>
  v == null ? '—' : typeof v === 'number' ? String(+v.toFixed(4)) : String(v)
function table(rows: object[]) {
  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))))
  return rows.length ? (
    <div className="records">
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k}>{fmt(Reflect.get(r, k))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p>ยังไม่มีข้อมูลสำหรับกลุ่มนี้</p>
  )
}
function save(name: string, url: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
function Plot({
  points,
  title,
  grid = 0,
  step = false,
}: {
  points: number[][]
  title: string
  grid?: number
  step?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c || !points.length) return
    c.fillStyle = '#081823'
    c.fillRect(0, 0, 900, 430)
    c.font = '16px sans-serif'
    c.fillStyle = '#cafcf0'
    c.fillText(title, 18, 26)
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1])
    const x = step ? 0 : Math.min(...xs),
      y = step ? 0 : Math.min(...ys),
      dx = Math.max(...xs) - x || 1,
      dy = step ? 1 : Math.max(...ys) - y || 1
    const peak = grid ? Math.max(1e-9, ...points.map((p) => p[2])) : 1
    if (!grid) {
      for (let i = 0; i <= 4; i++) {
        c.fillStyle = '#98aecc'
        c.fillText(fmt(x + (dx * i) / 4), 70 + i * 190, 415)
        c.fillText(fmt(y + (dy * i) / 4), 8, 381 - i * 83)
        c.fillStyle = '#213743'
        c.fillRect(72, 375 - i * 83, 772, 1)
      }
    }
    let last = 43
    points.forEach(([a, b, g], i) => {
      if (grid) {
        c.fillStyle =
          'hsl(' + (205 - (160 * g) / peak) + ' 78% ' + (12 + 52 * Math.sqrt(g / peak)) + '%)'
        c.fillRect(
          175 + (a * 550) / grid,
          42 + (b * 366) / grid,
          550 / grid - 0.4,
          366 / grid - 0.4,
        )
        return
      }
      const px = 70 + (760 * (a - x)) / dx,
        py = 375 - (332 * (b - y)) / dy
      if (step || g === -1) {
        c.strokeStyle = '#44efbc'
        c.lineWidth = 2
        c.beginPath()
        c.moveTo(px, last)
        if (step && !i) {
          c.moveTo(70, last)
          c.lineTo(px, last)
        }
        if (i || step) c.lineTo(px, py)
        c.stroke()
        if (i) {
          c.beginPath()
          c.moveTo(70 + (760 * (xs[i - 1] - x)) / dx, last)
          c.lineTo(px, last)
          c.stroke()
        }
        last = py
      } else {
        c.fillStyle = colors[g] ?? colors[0]
        c.beginPath()
        c.arc(px, py, 3.6, 0, 7)
        c.fill()
      }
    })
  }, [points, title, grid, step])
  return points.length ? (
    <>
      <canvas ref={ref} width={900} height={430} aria-label={title} />
      <button onClick={() => save('chart.png', ref.current!.toDataURL())}>ดาวน์โหลด PNG</button>
    </>
  ) : (
    <p>ข้อมูลไม่พอสำหรับกราฟ</p>
  )
}
export default function Research() {
  const archive = useStudy((s) => s.archive)
  return <Selection key={archive[0]?.version} archive={archive} />
}
function Selection({ archive }: { archive: Dataset[] }) {
  const [choice, set] = useState(0)
  const d = archive.find((a) => a.version === choice) ?? archive[0]
  return (
    <section className="research box">
      <label>
        ชุดข้อมูล · เก็บสามภาพล่าสุดในหน่วยความจำ
        <select value={d?.version ?? ''} onChange={(e) => set(+e.target.value)}>
          {archive.map((a) => (
            <option key={a.version} value={a.version}>
              #{a.run}.{a.version} · {a.config.controller} · Seed {a.config.seed} · รอบ {a.tick}
            </option>
          ))}
        </select>
      </label>
      {d ? <Panel key={d.version} data={d} /> : <p>กำลังรับข้อมูล…</p>}
    </section>
  )
}
const tabs = [
  'ประชากร',
  'อายุรอด',
  'พันธุกรรม',
  'สมอง',
  'พฤติกรรม',
  'ความสัมพันธ์',
  'พื้นที่',
  'สายเลือด',
  'สิ่งแวดล้อม',
  'ทดลองจับคู่',
  'ส่งออก',
]
function Panel({ data }: { data: Dataset }) {
  const [external, externalSet] = useState<ReturnType<typeof imported>>([])
  const [fileError, issue] = useState('')
  const [filters, set] = useState(defaultsFilter),
    [value, show] = useState<Result>(),
    [msg, status] = useState(''),
    [tab, T] = useState(0),
    [x, X] = useState(0),
    [y, Y] = useState(7),
    [layer, L] = useState(0),
    [trait, chooseTrait] = useState(0),
    [family, chooseFamily] = useState(0),
    [pair, P] = useState(Object.keys(pairs)[0]),
    [iterations, I] = useState(1000)
  const worker = useRef<Worker | null>(null)
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )
  function cancel() {
    worker.current?.terminate()
    worker.current = null
    status('')
  }
  function run(compare = false) {
    cancel()
    show(undefined)
    const w = new Worker(new URL('./analytics.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    status('กำลังประมวลผล…')
    w.onmessage = ({ data: m }) => {
      if (worker.current !== w || m.id !== data.version) return
      if (m.progress) return status(Math.round(m.progress) + '%')
      cancel()
      if (m.error) status(m.error)
      else show(m.result)
    }
    w.onerror = () => {
      if (worker.current === w) {
        cancel()
        status('ประมวลผลไม่สำเร็จ')
      }
    }
    w.postMessage({
      data,
      id: data.version,
      filters,
      pair: compare ? pair : '',
      iterations,
    } satisfies Task)
  }
  function update(p: Partial<typeof filters>) {
    cancel()
    show(undefined)
    set({ ...filters, ...p })
  }
  const r = value?.report,
    b = value?.comparison
  const metric = (i: number, change: (v: number) => void) => (
    <select value={i} onChange={(e) => change(+e.target.value)}>
      {dictionary.map((m, j) => (
        <option key={j} value={j}>
          {m.name}
        </option>
      ))}
    </select>
  )
  const matrix = r?.matrix
  const selected = matrix?.[Math.min(x, y)][Math.max(x, y)]
  const a = r?.series[0],
    end = r?.series.at(-1)
  return (
    <>
      <p>
        ภาพคงที่ ณ {(data.tick / 30).toFixed(2)} วิ · ช่วงเวลาใช้กับกราฟโลกและเหตุการณ์
        ตัวกรองรายตัวใช้ข้อมูลตลอดชีวิตถึงจุดสังเกต
      </p>
      <details>
        <summary>
          ปรับตัวกรอง ·{' '}
          {filters.status === 'all' ? 'ทั้งหมด' : filters.status === 'living' ? 'มีชีวิต' : 'ตาย'} · K ={' '}
          {filters.k} · {filters.rank ? 'Spearman' : 'Pearson'} · {filters.start}–
          {filters.end === 1e9 ? 'ล่าสุด' : filters.end} วิ
        </summary>
        <div className="filterGrid">
          {(['start', 'end', 'step', 'generation', 'k'] as const).map((key, i) => (
            <label key={key}>
              {['เริ่ม (วิ)', 'สิ้นสุด (วิ)', 'ทุกกี่ตัวอย่าง', 'รุ่น (ว่าง = ทุกกลุ่ม)', 'K (2–10)'][i]}
              <input
                type="number"
                min={0}
                value={key === 'end' && filters.end === 1e9 ? '' : filters[key]}
                placeholder={key === 'generation' ? 'ทุกรุ่น' : 'ล่าสุด'}
                onChange={(e) =>
                  update({
                    [key]:
                      key === 'generation'
                        ? e.target.value
                        : key === 'end' && !e.target.value
                          ? 1e9
                          : +e.target.value,
                  })
                }
              />
            </label>
          ))}
          <label>
            สถานะ
            <select value={filters.status} onChange={(e) => update({ status: e.target.value })}>
              <option value="all">ทั้งหมด</option>
              <option value="living">มีชีวิต</option>
              <option value="dead">ตาย</option>
            </select>
          </label>
          <label>
            ผู้ก่อตั้ง
            <select value={filters.founder} onChange={(e) => update({ founder: e.target.value })}>
              <option value="">ทุกสาย</option>
              {Array.from(new Set(data.rows.map((v) => v.o.founder))).map((id) => (
                <option key={id}>{id}</option>
              ))}
            </select>
          </label>
          <label>
            กริด
            <select value={filters.res} onChange={(e) => update({ res: +e.target.value })}>
              {[12, 24, 48].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            ความสัมพันธ์
            <select
              value={Number(filters.rank)}
              onChange={(e) => update({ rank: !!+e.target.value })}
            >
              <option value="0">Pearson</option>
              <option value="1">Spearman</option>
            </select>
          </label>
        </div>
      </details>
      <div className="group">
        <button className="primary" onClick={() => run()}>
          คำนวณผล
        </button>
        <button onClick={() => update(defaultsFilter)}>ล้างตัวกรอง</button>
        {msg && (
          <button role="status" onClick={cancel}>
            {msg} · ยกเลิก
          </button>
        )}
      </div>
      <div className="group">
        {tabs.map((v, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => T(i)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 9 && (
        <>
          <label>
            ตรวจคู่ Seed จาก analysis.json หรือ phase-5-data.json
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                externalSet([])
                issue('')
                try {
                  if (file.size > 25000000) throw Error()
                  externalSet(imported(JSON.parse(await file.text())))
                } catch {
                  issue('อ่านไม่ได้ ตรวจรูปแบบไฟล์ ผลทดลอง และคู่ Seed')
                }
              }}
            />
          </label>
          {fileError && <p role="alert">{fileError}</p>}
          {!!external.length && (
            <>
              <p>ประชากรเฉลี่ยจากไฟล์ · ผลต่าง B − A · bootstrap 1,000 ครั้ง</p>
              {table(external)}
            </>
          )}
          <p>ทดลองใหม่ 5 คู่ Seed 48291–48295 · 1,800 รอบ · จำนวนครั้ง bootstrap 100–10,000</p>
          <div className="group">
            <select
              value={pair}
              onChange={(e) => {
                cancel()
                show(undefined)
                P(e.target.value)
              }}
            >
              {Object.keys(pairs).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <input
              type="number"
              aria-label="bootstrap"
              value={iterations}
              onChange={(e) => {
                cancel()
                show(undefined)
                I(+e.target.value)
              }}
            />
            <button className="primary" onClick={() => run(true)}>
              เริ่มเปรียบเทียบ
            </button>
          </div>
          {b && (
            <>
              <h3>
                {b.name} · ผลต่างประชากร B − A เฉลี่ย {fmt(b.difference?.mean)} · 95% CI{' '}
                {b.ci95?.map(fmt).join(' ถึง ')}
              </h3>
              <p>ข้อมูลสำรวจเพียง 5 คู่ รวมโลกสูญพันธุ์ ไม่ยืนยันผลทั่วไป</p>
              {table(
                b.runs.map((s) => ({
                  seed: s.seed,
                  A: s.a.population,
                  B: s.b.population,
                  delta: s.delta,
                  birthA: s.a.births,
                  birthB: s.b.births,
                  efficiencyA: s.a.efficiency,
                  efficiencyB: s.b.efficiency,
                  successA: s.a.success,
                  successB: s.b.success,
                })),
              )}
              {table([
                { arm: 'A', ...b.a, extinct: b.runs.filter((s) => s.a.extinct).length },
                { arm: 'B', ...b.b, extinct: b.runs.filter((s) => s.b.extinct).length },
              ])}
            </>
          )}
        </>
      )}
      {!r && tab !== 9 && <p>กดคำนวณผลหลังเลือกตัวกรอง</p>}
      {r && (
        <>
          <p>
            กลุ่มตัวอย่าง {r.obs.length} ตัว · ประวัติโลก {r.series.length} จุด ·{' '}
            {r.complete ? 'เก็บผู้ตายครบ' : 'เก็บผู้ตายล่าสุด 2,000 ตัว ระวังอคติจากการขาดข้อมูล'}
            <br />
            ประวัติรอบ {r.quality.firstTick ?? '–'} ถึง {r.quality.lastTick ?? '–'} · ข้อมูลขาดช่วง{' '}
            {r.quality.gaps} ครั้ง · ผู้ตายที่ไม่มีรายละเอียด {r.quality.missingDeaths} ตัว
          </p>
          {tab === 0 && (
            <>
              {a && end && (
                <h3>
                  ประชากร {a.population} → {end.population} ตัว · เติบโตสุทธิ{' '}
                  {end.time > a.time
                    ? fmt((end.population - a.population) / (end.time - a.time))
                    : '—'}{' '}
                  ตัว/วิ
                </h3>
              )}
              <Plot
                points={r.series.map((s) => [s.time, s.population, -1])}
                title="ประชากรทั้งโลก × เวลาจำลอง (วิ)"
              />
              <h3>ข้อสังเกตจากต้นและปลายช่วง</h3>
              {table(r.insights)}
            </>
          )}
          {tab === 1 && (
            <>
              <p>
                Kaplan–Meier · ตัวที่ยังอยู่ถูกตัดขวา ต้องเลือกสถานะทั้งหมดและมีประวัติครบ · มัธยฐาน{' '}
                {fmt(r.km.find((k) => k.s <= 0.5)?.age)} วิ
              </p>
              <Plot title="โอกาสรอด × อายุ (วิ)" step points={r.km.map((s) => [s.age, s.s])} />
              {table(r.km)}
            </>
          )}
          {tab === 2 && (
            <>
              <select value={trait} onChange={(e) => chooseTrait(+e.target.value)}>
                {dictionary.slice(0, 6).map((m, i) => (
                  <option key={i} value={i}>
                    {m.name}
                  </option>
                ))}
              </select>
              {r.distributions[trait].map((bin) => (
                <div className="row" key={bin.from}>
                  <code>
                    {fmt(bin.from)} – {fmt(bin.to)}
                  </code>
                  <progress max={r.obs.length || 1} value={bin.count} />
                  {bin.count} ตัว
                </div>
              ))}
              <h3>สถิติต่อสิ่งมีชีวิต · SD ตัวอย่าง</h3>
              {table(
                r.stats.map((s, i) => ({
                  metric: dictionary[i].name,
                  unit: dictionary[i].unit,
                  ...s,
                })),
              )}
            </>
          )}
          {tab === 3 && (
            <>
              {r.neuralAxes.length === 2 ? (
                <Plot
                  title={
                    'PCA สมอง · ประมาณจาก ' +
                    r.neuralAxes[0].sample +
                    ' ตัว · ' +
                    r.neuralAxes.map((a) => fmt(a.ratio * 100) + '%').join(' × ')
                  }
                  points={r.neuralAxes[0].scores.map((x, i) => [x, r.neuralAxes[1].scores[i], 1])}
                />
              ) : (
                <p>ยังไม่มีสมองที่แตกต่างกันพอสำหรับ PCA สองแกน</p>
              )}
              <p>พารามิเตอร์แยกชั้น · ค่าเฉลี่ยข้ามสมองของค่าเฉลี่ยและ SD ภายในชั้น</p>
              {table(
                r.neural
                  .filter((l) => l.mean)
                  .map((l) => ({
                    start: l.start,
                    endExclusive: l.end,
                    n: l.mean?.n,
                    mean: l.mean?.mean,
                    sdWithin: l.spread?.mean,
                  })),
              )}
            </>
          )}
          {tab === 4 && (
            <>
              <div className="group">
                {r.model?.sizes.map((n, i) => (
                  <span key={i} style={{ color: colors[i] }}>
                    ● กลุ่ม {i} · {n} ตัว
                  </span>
                )) ?? 'จัดกลุ่มไม่ได้ ลองลด K หรือเพิ่มข้อมูล'}
              </div>
              <p>
                อย่างน้อย 30 รอบที่บันทึก · K-means++ บน 7 ตัวแปรมาตรฐาน · WCSS {fmt(r.model?.wcss)} ·
                silhouette {fmt(r.model?.silhouette)} · ระยะศูนย์กลางต่ำสุด {fmt(r.model?.separation)} ·
                หมายเลขกลุ่มใช้เฉพาะครั้งนี้
              </p>
              {r.axes[0]?.ratio ? (
                <Plot
                  title={r.axes
                    .map((a, i) => 'PC' + (i + 1) + ' ' + fmt(100 * a.ratio!) + '%')
                    .join(' × ')}
                  points={r.points.map((p) => [p.x, p.y, p.group ?? 0])}
                />
              ) : (
                <p>ความแปรปรวนไม่พอ</p>
              )}
              {table(
                (r.profiles ?? []).map((p, i) => ({
                  group: i,
                  n: p.n,
                  living: p.living,
                  children: p.children,
                  ...Object.fromEntries(p.mean.map((m, j) => [dictionary[j + 10].name, m])),
                })),
              )}
              {table(
                r.axes.map((a, i) => ({
                  axis: i + 1,
                  ...Object.fromEntries(a.loading.map((v, j) => [dictionary[j + 10].name, v])),
                })),
              )}
            </>
          )}
          {tab === 5 && (
            <>
              <div className="group">
                {metric(x, X)}
                {metric(y, Y)} r = {fmt(selected?.r)} · n = {selected?.n}
              </div>
              <p>น้ำเงิน −1 ถึงส้ม +1 · สีเทาไม่มีค่า · ความสัมพันธ์ไม่ระบุเหตุผล</p>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(' + dictionary.length + ',1fr)',
                  maxWidth: 560,
                }}
              >
                {dictionary.flatMap((a, i) =>
                  dictionary.map((b, j) => {
                    const v = matrix![Math.min(i, j)][Math.max(i, j)]!
                    return (
                      <button
                        key={i + '-' + j}
                        title={a.name + ' × ' + b.name + ' ' + fmt(v.r) + ' n=' + v.n}
                        style={{
                          minWidth: 0,
                          minHeight: 0,
                          aspectRatio: 1,
                          borderRadius: 2,
                          background: v.r === null ? '#333' : v.r < 0 ? '#37afff' : '#ff9650',
                          opacity: v.r === null ? 1 : 0.12 + 0.88 * Math.abs(v.r),
                        }}
                        onClick={() => {
                          X(i)
                          Y(j)
                        }}
                      />
                    )
                  }),
                )}
              </div>
              <Plot
                title={dictionary[x].name + ' × ' + dictionary[y].name}
                points={r.obs.flatMap((o) =>
                  o.values[x] != null && o.values[y] != null
                    ? [[o.values[x]!, o.values[y]!, 0]]
                    : [],
                )}
              />
            </>
          )}
          {tab === 6 && (
            <>
              <select value={layer} onChange={(e) => L(+e.target.value)}>
                {r.space.layers.map((n, i) => (
                  <option key={n} value={i}>
                    {
                      [
                        'ประชากรปัจจุบัน',
                        'อาหารทั้งโลก',
                        'ผลรวมความเร็วปัจจุบัน',
                        'เกิดในช่วง',
                        'ตายในช่วง',
                        'สะสมทั้งโลก (ตัว·วิ)',
                      ][i]
                    }
                  </option>
                ))}
              </select>
              <Plot
                title={
                  r.space.layers[layer] +
                  ' · 0 → ' +
                  fmt(Math.max(...r.space.bins[layer])) +
                  (layer === 5 ? ' · ' + r.space.seconds + ' วิ' : '')
                }
                grid={filters.res}
                points={r.space.bins[layer].map((v, i) => [
                  i % filters.res,
                  Math.floor(i / filters.res),
                  v,
                ])}
              />
              {table(
                Object.entries(r.space.terrain).map(([terrain, v]) => ({
                  terrain,
                  ...Object.fromEntries(r.space.layers.slice(0, 5).map((k, i) => [k, v[i]])),
                })),
              )}
            </>
          )}
          {tab === 7 && (
            <>
              {r.persistence.length > 0 && (
                <>
                  <select value={family} onChange={(e) => chooseFamily(+e.target.value)}>
                    {r.persistence.map((g, i) => (
                      <option key={i} value={i}>
                        {g.founder}
                      </option>
                    ))}
                  </select>
                  <Plot
                    title="จำนวนสมาชิกกลุ่มที่มีชีวิต ณ เวลา (วิ) · 8 สายแรก"
                    points={r.series.map((s, i) => [
                      s.time,
                      (r.persistence[family] ?? r.persistence[0]).counts[i],
                      -1,
                    ])}
                  />
                </>
              )}
              <p>จัดกลุ่มตามผู้ก่อตั้งหนึ่งสายต่อหนึ่งตัว · จำนวนที่ทราบ จำนวนที่ยังอยู่ ลูกสะสม และความเร็วเฉลี่ยตามยีน</p>
              {table(r.lineages)}
            </>
          )}
          {tab === 8 && (
            <>
              <p>
                20 เหตุการณ์ล่าสุด · จุดก่อนและหลังที่ใกล้ที่สุด เวลาแรกที่กลับถึงประชากรเดิม (วิ) อาจมีหลายเหตุการณ์ซ้อนกัน
              </p>
              {table(r.response)}
            </>
          )}
          {tab === 10 && (
            <div className="group">
              {['report.md', 'analysis.json', 'world.csv', 'observations.csv', 'survival.csv'].map(
                (n) => (
                  <button
                    key={n}
                    onClick={() => {
                      const url = URL.createObjectURL(
                        new Blob([files(value)[n as keyof ReturnType<typeof files>]], {
                          type: 'text/plain;charset=utf-8',
                        }),
                      )
                      save(n, url)
                      setTimeout(() => URL.revokeObjectURL(url), 2000)
                    }}
                  >
                    {n}
                  </button>
                ),
              )}
              <button onClick={() => window.print()}>พิมพ์ / PDF</button>
              <pre>{files(value)['report.md']}</pre>
            </div>
          )}
        </>
      )}
    </>
  )
}
