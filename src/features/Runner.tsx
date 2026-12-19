import { useState, useEffect, useRef } from 'react'
import { presets, type Batch, type Response, type Result } from '@/engine/experiments'
import { genes, registry } from '@/engine/genetics'
export function Runner() {
  const worker = useRef<Worker | null>(null),
    id = useRef(0)
  const [progress, P] = useState<number | null>(null),
    [rows, R] = useState<Result[]>([]),
    [message, M] = useState('')
  useEffect(
    () => () => {
      worker.current?.terminate()
      worker.current = null
    },
    [],
  )
  function stop(message: string) {
    worker.current?.terminate()
    worker.current = null
    P(null)
    M(message)
  }
  function start(b: Batch) {
    P(0)
    R([])
    M('')
    try {
      const w = new Worker(new URL('../engine/experiment.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.current = w
      w.onmessage = ({ data }: MessageEvent<Response & { version: 1 }>) => {
        if (worker.current !== w || data?.id !== id.current) return
        if (data.version !== 1) return stop('รุ่นข้อมูลการทดลองไม่ตรงกัน')
        if ('progress' in data) P(data.progress)
        else if ('error' in data) stop(data.error)
        else {
          R(data.results)
          stop(
            b.preset +
              ' · ' +
              b.ticks +
              ' รอบ · เสร็จ ' +
              data.results.length +
              ' โลก · สูญพันธุ์ ' +
              data.results.filter((r) => !r.end.population).length +
              ' โลก',
          )
        }
      }
      w.onerror = w.onmessageerror = () => {
        if (worker.current === w) stop('เกิดข้อผิดพลาดในการทดลอง')
      }
      w.postMessage({ version: 1, ...b })
    } catch {
      stop('เปิดระบบทดลองไม่ได้')
    }
  }
  return (
    <section className="box evo">
      <h3>เปรียบเทียบโลกจำลอง</h3>
      <p>
        ชุด AI ปิดการกลายพันธุ์กายภาพ · AI E นำสมองที่รอดไปทดสอบโดยปิดการกลายพันธุ์ เทียบกับสมองสุ่มในโลกคู่เดียวกัน
        ข้ามคู่ทดสอบถ้าต้นทางสูญพันธุ์ ใช้ค่ามาตรฐานและ Seed ต่อเนื่องชุดเดียวกันทุกกลุ่ม เหตุการณ์เกิดกลางการทดลอง
        ออกจากหน้านี้เพื่อปิดการทดลองและล้างผล
      </p>
      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault()
          if (worker.current) return
          const f = new FormData(e.currentTarget)
          start({
            id: ++id.current,
            preset: String(f.get('preset')),
            seed: Number(f.get('seed')),
            runs: Number(f.get('runs')),
            ticks: Number(f.get('ticks')),
          })
        }}
      >
        <label>
          ชุดทดลอง
          <select name="preset" disabled={progress !== null}>
            {Object.keys(presets).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {(
          [
            ['seed', 'Seed แรก', 48291, 0, 999999990],
            ['runs', 'จำนวน Seed', 5, 1, 10],
            ['ticks', 'รอบต่อโลก', 5400, 60, 10800],
          ] as const
        ).map(([k, label, v, min, max]) => (
          <label key={k}>
            {label}
            <input
              name={k}
              disabled={progress !== null}
              required
              type="number"
              min={min}
              max={max}
              defaultValue={v}
            />
          </label>
        ))}
        {progress === null ? (
          <button className="primary">เริ่มทดลอง</button>
        ) : (
          <button key="cancel" type="button" onClick={() => stop('ยกเลิกแล้ว')}>
            ยกเลิก · {Math.floor(progress * 100)}%
          </button>
        )}
      </form>
      {progress !== null && <progress max={1} value={progress} />}
      <p role="status">{message}</p>
      {[...new Set(rows.map((r) => r.arm))].map((arm) => {
        const group = rows.filter((r) => r.arm === arm)
        return (
          <div className="row" key={arm}>
            <strong>{arm}</strong>
            <small>
              เกิดเฉลี่ย {(group.reduce((s, r) => s + r.end.births, 0) / group.length).toFixed(1)} ·
              สูญพันธุ์ {group.filter((r) => !r.end.population).length}/{group.length}
            </small>
          </div>
        )
      })}
      {!!rows.length && (
        <>
          <p>
            อายุเฉลี่ยเฉพาะผู้ตาย · ประสิทธิภาพ = พลังงานรับ / ใช้ · ฟื้นเมื่อประชากรกลับถึงระดับก่อนเหตุการณ์หลังลดลง ·
            — ไม่มีข้อมูล
          </p>
          <div className="matrix">
            <table>
              <thead>
                <tr>
                  {[
                    'กลุ่ม / รายละเอียด',
                    'Seed',
                    'เหลือ (ต่ำ–สูง)',
                    'เกิด',
                    'มีลูก %',
                    'อายุ (วิ)',
                    'ประสิทธิภาพ',
                    'ความหลากหลาย',
                    'สายที่เหลือ',
                    'ฟื้น (วิ)',
                    'อาหาร / วิ',
                    'อาหาร / พลังงานใช้',
                    'ระยะสมอง',
                    'หลากหลายพฤติกรรม',
                    'เปลี่ยน / เกิด',
                  ].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.arm + r.seed}>
                    <td>
                      <details>
                        <summary>{r.arm}</summary>
                        {r.events.map((v) => (
                          <div key={v.tick + v.type}>
                            รอบ {v.tick} · {v.detail ?? 'สูญพันธุ์'}
                          </div>
                        ))}
                        {r.before && r.after && (
                          <p>
                            {r.before.tick === r.after.tick
                              ? 'ก่อน → หลังคอขวด รอบ ' + r.after.tick
                              : 'รอบ ' + r.before.tick + ' → ' + r.after.tick}{' '}
                            · ประชากร {r.before.population} → {r.after.population} · สาย{' '}
                            {r.before.founders} → {r.after.founders} · ดัชนี{' '}
                            {r.before.population ? r.before.diversity.toFixed(4) : '—'} →{' '}
                            {r.after.population ? r.after.diversity.toFixed(4) : '—'}
                          </p>
                        )}
                        {r.transfer && (
                          <p>
                            ผู้รอดต้นทาง {r.transfer.available} · เลือก {r.transfer.selected} · สำเนาเพิ่ม{' '}
                            {r.transfer.copies}
                          </p>
                        )}
                        {r.arm === 'ต้นทาง' && !r.end.population && (
                          <p>ข้ามการทดสอบในโลกใหม่เพราะไม่มีผู้รอด</p>
                        )}
                        <p>ประชากรทุก 10 วินาทีและจุดจบ · {r.population.join(' → ')}</p>
                        <p>
                          จบที่รอบ {r.end.tick} · {(r.end.tick / 30).toFixed(2)} วินาที
                        </p>
                        ค่าเฉลี่ย ± SD เริ่ม → จบ
                        {genes.map((k) => (
                          <div key={k}>
                            {registry[k].name}{' '}
                            {[r.initial, r.end]
                              .map((m) =>
                                m.population
                                  ? m.traits[k].mean.toFixed(2) + ' ± ' + m.traits[k].sd.toFixed(2)
                                  : '—',
                              )
                              .join(' → ')}
                          </div>
                        ))}
                      </details>
                    </td>
                    <td>{r.seed}</td>
                    <td>
                      {r.end.population} ({r.low}–{r.high})
                    </td>
                    <td>{r.end.births}</td>
                    <td>{(100 * r.end.success).toFixed(1)}</td>
                    <td>{r.lifespan?.toFixed(2) ?? '—'}</td>
                    <td>{r.efficiency?.toFixed(2) ?? '—'}</td>
                    <td>{r.end.population ? r.end.diversity.toFixed(4) : '—'}</td>
                    <td>{r.end.founders}</td>
                    <td>{r.recovery?.toFixed(2) ?? '—'}</td>
                    <td>{(r.end.activity.meals / (r.horizon / 30)).toFixed(3)}</td>
                    <td>{r.end.activity.efficiency?.toFixed(4) ?? '—'}</td>
                    <td>{r.end.activity.neural?.toFixed(5) ?? '—'}</td>
                    <td>{r.behavior?.toFixed(4) ?? '—'}</td>
                    <td>
                      {r.end.activity.controller === 'neural'
                        ? r.end.activity.perBirth.toFixed(2)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
