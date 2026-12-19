import { useState } from 'react'
import {
  ArrowRight,
  Clock3,
  Leaf,
  Play,
  RotateCcw,
  Snowflake,
  Sprout,
  Star,
  Sun,
  Orbit,
  Trophy,
  UsersRound,
  Pause,
} from 'lucide-react'
import { missions, portion, stars, coolSeconds, type MissionRun } from '@/engine/missions'
import { hz } from '@/engine/contracts'
import { command, reset, usePlayback, useRecords, usePrefs } from '@/state'
import { useShallow } from 'zustand/react/shallow'
import './missions.css'

const icons = [Sprout, Sun, Orbit]
function confirmReplace() {
  const s = usePlayback.getState()
  return (
    s.mission?.finished ||
    s.phase === 'EXTINCT' ||
    (!s.playing && !s.tick) ||
    window.confirm('เริ่มโลกใหม่และล้างความคืบหน้ารอบนี้? สถิติดาวที่เก็บแล้วจะยังอยู่')
  )
}
export function launch(index: number) {
  if (!confirmReplace()) return false
  command({ type: 'MISSION', index })
  return true
}
function Stars({ count }: { count: number }) {
  return (
    <span className="stars" role="img" aria-label={count + ' จาก 3 ดาว'}>
      {[1, 2, 3].map((n) => (
        <Star
          key={n}
          fill={n <= count ? 'currentColor' : 'none'}
          className={n <= count ? 'earned' : ''}
        />
      ))}
    </span>
  )
}
function FreePlay({ close }: { close?: () => void }) {
  const playing = usePlayback((s) => s.playing)
  const tick = usePlayback((s) => s.tick)
  const extinct = usePlayback((s) => s.phase === 'EXTINCT')
  return (
    <button
      className="freePlay"
      onClick={() => {
        if (extinct) reset()
        command({ type: playing ? 'PAUSE' : 'START' })
        close?.()
      }}
    >
      {playing ? <Pause /> : <Play />}
      {playing ? 'หยุดชั่วคราว' : extinct ? 'เล่นอิสระอีกครั้ง' : tick ? 'เล่นอิสระต่อ' : 'เล่นอิสระ'}
    </button>
  )
}
export function MissionPanel({ close }: { close: () => void }) {
  const run = usePlayback(useShallow((s) => s.mission))
  const playing = usePlayback((s) => s.playing)
  const [choice, choose] = useState(run?.index ?? 0)
  const best = useRecords((s) => s.best)
  const total = missions.reduce((sum, m, i) => sum + stars(m, best[i] ?? 0), 0)
  const mission = missions[choice]
  const same = run?.index === choice
  return (
    <>
      <div className="missionPanel">
        <div className="row">
          <h3>เลือกภารกิจ</h3>
          <span className="tally">
            <Trophy size={15} />
            {total} / {missions.length * 3} ดาว
          </span>
        </div>
        {missions.map((m, i) => {
          const Icon = icons[i]
          return (
            <button
              key={m.name}
              className={'quest quest' + i}
              aria-pressed={choice === i}
              onClick={() => choose(i)}
            >
              <span className="questIcon">
                <Icon />
              </span>
              <span>
                <b>{m.name}</b>
                <span>
                  {['เริ่มต้น', 'ท้าทาย', 'ขั้นสูง'][i]} · {m.seconds} วิ
                </span>
              </span>
              <Stars count={stars(m, best[i] ?? 0)} />
            </button>
          )
        })}
        <div className="brief">
          <strong>
            {mission.metric === 'births' ? 'ให้เกิดอย่างน้อย' : 'ให้รอดอย่างน้อย'} {mission.targets[0]} ตัว
            {mission.metric === 'births' ? 'ใน' : 'เมื่อครบ'} {mission.seconds} วิ
          </strong>
          <p>{mission.hint}</p>
          <div className="goals">
            {mission.targets.map((g, i) => (
              <span key={g}>
                <Stars count={i + 1} />
                {g}
              </span>
            ))}
          </div>
          {best[choice] !== undefined && <p>สถิติสูงสุด {best[choice]} ตัว</p>}
        </div>
        <p>{run ? 'กลับไปเล่นอิสระเพื่อสร้างโลกใหม่ด้วยค่าเดิม' : 'แตะเซลล์เพื่อดูข้อมูลและติดตามด้วยกล้อง'}</p>
      </div>
      <div className="missionActions">
        {same && !run.finished ? (
          <button
            className="primary"
            onClick={() => {
              command({ type: playing ? 'PAUSE' : 'START' })
              if (!playing) close()
            }}
          >
            {playing ? <Pause /> : <Play />}
            {playing ? 'หยุดชั่วคราว' : 'เล่นภารกิจต่อ'}
          </button>
        ) : (
          <button
            className="primary"
            onClick={() => {
              if (launch(choice)) close()
            }}
          >
            {same ? <RotateCcw /> : <Play fill="currentColor" />}
            {same ? 'เริ่มด่านนี้ใหม่' : 'เริ่มภารกิจ'}
          </button>
        )}
        {run ? (
          <button
            className="freePlay"
            onClick={() => {
              if (confirmReplace()) {
                reset()
                close()
              }
            }}
          >
            กลับไปเล่นอิสระ
          </button>
        ) : (
          <FreePlay close={close} />
        )}
      </div>
    </>
  )
}
export function QuickBar({ open }: { open: () => void }) {
  const population = usePlayback((s) => s.metrics.population)
  return (
    <div className="quickBar">
      <button onClick={open}>
        <Trophy />
        เลือกภารกิจ
      </button>
      <span>
        <UsersRound size={15} />
        {population}
      </span>
      <FreePlay />
    </div>
  )
}
export function MissionBar({ run, open }: { run: MissionRun; open: () => void }) {
  const tick = usePlayback((s) => s.tick)
  const metrics = usePlayback((s) => s.metrics)
  const m = missions[run.index]
  const score = metrics[m.metric]
  const count = stars(m, score)
  const remaining = Math.ceil(m.seconds - tick / hz)
  const cool = Math.ceil((run.cooledUntil - tick) / hz)
  const reduced = usePrefs((s) => s.reduced)
  const births = m.metric === 'births'
  const shock = Math.ceil((m.world.shockTick - tick) / hz)
  return (
    <section className={'missionBar' + (reduced ? '' : ' animated')} aria-label="สถานะภารกิจ">
      <button onClick={open} className="missionName" title="เลือกภารกิจ">
        <Trophy />
        {m.name}
      </button>
      {run.finished ? (
        <strong role="status" className="result">
          <Stars count={count} />
          {count ? 'ผ่านภารกิจ' : 'ลองอีกครั้ง'} · {m.metric === 'births' ? 'เกิด' : 'รอด'} {score} ตัว
        </strong>
      ) : (
        <>
          <div className="progressGoal">
            <div className="row">
              <span>
                {births ? 'เกิด' : 'ยังอยู่'} {score} · เป้า {m.targets[0]}
              </span>
              {births && <Stars count={count} />}
            </div>
            <progress value={tick} max={m.seconds * hz} aria-label="เวลาที่ผ่านไปในภารกิจ" />
          </div>
          <span className="countdown">
            <Clock3 size={16} />
            {remaining} วิ
          </span>
        </>
      )}
      <div className="powers">
        {run.finished ? (
          <>
            <button onClick={() => launch(run.index)}>
              <RotateCcw />
              เล่นซ้ำ
            </button>
            {count > 0 && run.index + 1 < missions.length ? (
              <button className="primary" onClick={() => launch(run.index + 1)}>
                ด่านถัดไป
                <ArrowRight />
              </button>
            ) : (
              <button className="primary" onClick={open}>
                เลือกด่าน
              </button>
            )}
          </>
        ) : (
          <>
            <span className="powerInfo" key={run.drops}>
              {shock > 0
                ? 'ภัยใน ' + shock + ' วิ'
                : m.metric === 'births' && tick < 12 * hz
                  ? 'เริ่มแบ่งตัวที่ 12 วิ'
                  : metrics.temperature + '°C'}{' '}
              · อาหาร {metrics.food}
            </span>
            <button
              className="drop"
              disabled={!run.drops || metrics.food >= m.world.maxFood}
              onClick={() => command({ type: 'ASSIST', power: 'food' })}
            >
              <Leaf />
              โปรยอาหาร +{portion}
              <b>×{run.drops}</b>
            </button>
            {m.world.temperature > 24 && (
              <button
                className="cool"
                disabled={!!run.cooledUntil}
                onClick={() => command({ type: 'ASSIST', power: 'cool' })}
              >
                <Snowflake />
                {cool > 0
                  ? 'เย็น ' + cool + ' วิ'
                  : run.cooledUntil
                    ? 'ใช้แล้ว'
                    : 'ลดร้อน ' + coolSeconds + ' วิ'}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}
