import { useState, useEffect } from 'react'
import { create } from 'zustand'
import { Link } from 'react-router-dom'
import { useLibrary, useDrafts } from '@/state'
import { worlds, type Summary } from '@/storage/worlds'
import { usePages } from './LibraryTools'
import type { Saved } from '@/storage/contracts'
import type { ExperimentConfig } from '@/engine/contracts'
import ReplayPanel from './ReplayPanel'

const useBatch = create(() => ({ running: false, notice: '' }))
let job: Worker | undefined
function stop(notice: string) {
  job?.terminate()
  job = undefined
  useBatch.setState({ running: false, notice })
}
export function BatchStatus() {
  const { running, notice } = useBatch()
  return (
    <div className="group">
      <span role="status">{notice}</span>
      {running && (
        <button onClick={() => stop('หยุดแล้ว · เก็บผลที่บันทึกสำเร็จไว้ในประวัติ')}>หยุดชุดทดลอง</button>
      )}
    </div>
  )
}
function start(draft: ExperimentConfig) {
  if (job) return
  const experimentId = draft.experimentId ?? crypto.randomUUID()
  if (!draft.experimentId)
    useDrafts.setState((s) => ({
      items: s.items.map((d) => (d === draft ? { ...d, experimentId } : d)),
    }))
  let index = 0,
    started = new Date().toISOString()
  const worker = new Worker(new URL('../engine/replay.worker.ts', import.meta.url), {
    type: 'module',
  })
  job = worker
  function progress(tick: number) {
    useBatch.setState({
      running: true,
      notice:
        draft.name +
        ' · ครั้ง ' +
        (index + 1) +
        '/' +
        draft.runs +
        ' · รอบ ' +
        tick +
        '/' +
        draft.duration,
    })
  }
  function next() {
    started = new Date().toISOString()
    progress(0)
    worker.postMessage({ type: 'trial', draft, index })
  }
  worker.onerror = () => {
    if (job === worker) stop('เริ่มตัวจำลองไม่ได้')
  }
  worker.onmessage = async ({ data }) => {
    if (job !== worker) return
    if (data.error) return stop('ตรวจสอบค่าของฉบับร่าง · สูงสุด 100 ครั้ง ครั้งละ 1,000,000 รอบ')
    if (!data.point) return progress(data.tick)
    const now = new Date().toISOString()
    try {
      await worlds.put({
        id: crypto.randomUUID(),
        runId: crypto.randomUUID(),
        experimentId,
        experimentName: draft.name,
        name: draft.name.slice(0, 64) + ' · #' + (index + 1),
        started,
        updated: now,
        ended: now,
        phase: data.point.population ? 'FINISHED' : 'EXTINCT',
        point: data.point,
      })
      useLibrary.setState((s) => ({ revision: s.revision + 1 }))
      if (job !== worker) return
      if (++index === draft.runs) stop('บันทึกผลครบ ' + index + ' ครั้งแล้ว')
      else next()
    } catch {
      if (job === worker) stop('บันทึกผลไม่ได้ โปรดตรวจสอบพื้นที่ในเครื่อง')
    }
  }
  next()
}
export function DraftActions({ draft }: { draft: ExperimentConfig }) {
  const busy = useBatch((s) => s.running)
  return (
    <div className="group">
      <button className="primary" disabled={busy} onClick={() => start(draft)}>
        รันชุดทดลอง
      </button>
      {draft.experimentId && (
        <Link to={'/experiments?copy=' + draft.experimentId}>ทำสำเนาและปรับค่า</Link>
      )}
      <button
        onClick={() => {
          if (confirm('ลบฉบับร่างนี้และเก็บผลการทดลองเดิมไว้?'))
            useDrafts.setState((s) => ({ items: s.items.filter((d) => d !== draft) }))
        }}
        disabled={busy}
      >
        ลบฉบับร่าง
      </button>
    </div>
  )
}

export function Runs({ query }: { query: string }) {
  const revision = useLibrary((s) => s.revision)
  const [items, set] = useState<Summary[]>([])
  const drafts = useDrafts((s) => s.items)
  const names = new Map(drafts.map((d) => [d.experimentId, d.name]))
  const [active, select] = useState<Saved>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    let live = true
    worlds
      .list()
      .then((rows) => {
        if (live) {
          set(rows)
          fail(false)
        }
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [revision])
  const groups = new Map<string, Summary[]>()
  const matches = items.filter((item) =>
    [item.name, item.experimentName, names.get(item.experimentId)].some((name) =>
      name?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  )
  const { visible, controls } = usePages(matches)
  for (const item of visible) {
    const group = groups.get(item.experimentId) ?? []
    group.push(item)
    groups.set(item.experimentId, group)
  }
  return (
    <section className="box library">
      <h3>ผลการทดลองและจุดบันทึก · {matches.length} รายการ</h3>
      {controls}
      {active && (
        <ReplayPanel
          key={active.id + active.updated}
          item={active}
          close={() => select(undefined)}
        />
      )}
      {failed ? (
        <p>อ่านประวัติไม่ได้</p>
      ) : (
        !groups.size && (
          <p>
            ยังไม่มีผลที่ตรงกัน · รันฉบับร่างหรือบันทึกโลกจาก <Link to="/worlds">โลกของฉัน</Link>
          </p>
        )
      )}
      {[...groups].map(([id, rows]) => (
        <details key={id} className="runGroup">
          <summary>
            {rows[0].experimentName ?? names.get(id) ?? rows[0].name} ·{' '}
            {new Set(rows.map((v) => v.runId)).size} การรัน · {rows.length} จุดบันทึกในหน้านี้
          </summary>
          <small>ชุด {id.slice(0, 8)} · เรียงตามเวลาบันทึกล่าสุด</small>
          {rows.map((row) => (
            <div className="group backupRow" key={row.id}>
              <span>
                {row.name} · {row.runId.slice(0, 8)} ·{' '}
                {new Date(row.updated).toLocaleString('th-TH')}
                <br />
                Seed {row.point.initial.seed} · {row.point.initial.controller} · รอบ{' '}
                {row.point.tick} · ประชากร {row.point.population} · เกิด {row.point.births} · ตาย{' '}
                {row.point.deaths}
              </span>
              <button
                onClick={async () => {
                  try {
                    select(await worlds.get(row.id))
                  } catch {
                    fail(true)
                    return
                  }
                  requestAnimationFrame(() =>
                    document.getElementById('replay')?.scrollIntoView({ block: 'start' }),
                  )
                }}
              >
                ดูรีเพลย์
              </button>
            </div>
          ))}
        </details>
      ))}
    </section>
  )
}
