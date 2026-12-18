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
import { random } from '@/engine/demo'
import { usePlayback, useSelection, select } from '@/state'
import type { Organism } from '@/engine/contracts'
export function clock(t: number) {
  return [Math.floor(t / 3600), Math.floor(t / 60) % 60, t % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export function Detail({ o }: { o: Organism }) {
  return (
    <div className="detail">
      <div className="row">
        <h3 className="text-emerald-300">{o.id}</h3>
        <button title="Clear selection" onClick={() => select('')}>
          <X />
        </button>
      </div>
      {Object.entries({
        Age: o.age + ' ticks',
        Generation: o.generation,
        Position: o.x + ', ' + o.y,
        Energy: o.energy + '%',
      }).map(([k, v]) => (
        <div className="row" key={k}>
          {k}
          <code>{v}</code>
        </div>
      ))}
      <progress value={o.energy} max="100" />
      <h3>Genome traits</h3>
      {Object.entries({
        Speed: [o.genome.speed, 5],
        'Vision range': [o.genome.vision, 100],
        Metabolism: [o.genome.metabolism, 3],
        'Body size': [o.genome.size, 24],
      }).map(([k, [v, max]]) => (
        <div key={k}>
          <div className="row">
            {k}
            <code>{v}</code>
          </div>
          <progress value={v} max={max} />
        </div>
      ))}
    </div>
  )
}
function Spark({ i }: { i: number }) {
  const r = random(20 + i * 500)
  const points = Array.from(
    { length: 28 },
    (_, j) =>
      j * 3 + ',' + (15 + Math.sin(j * 0.56 + i) * 4 - r() * 10 + (i % 2 ? 0 : 6 - j * 0.33)),
  ).join(' ')
  return (
    <svg width="76" height="30" viewBox="0 0 82 30" aria-hidden>
      <defs>
        <linearGradient id={'fill' + i} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".35" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={'0,30 ' + points + ' 81,30'} fill={'url(#fill' + i + ')'} />
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}
export function Inspector() {
  const id = useSelection((s) => s.id),
    o = usePlayback((s) => s.snapshot.organisms.find((a) => a.id === id))
  const m = usePlayback((s) => s.metrics),
    tick = usePlayback((s) => s.tick)
  const rows = [
    ['Population', m.population, UsersRound, 'green'],
    ['Available food', m.food, Leaf, 'lime'],
    ['Average energy', m.energy + '%', Zap, 'amber'],
    ['Births', m.births, Sprout, 'cyan'],
    ['Deaths', m.deaths, Skull, 'coral'],
    ['Genetic diversity', m.diversity, Dna, 'purple'],
  ] as const
  return (
    <>
      {o && (
        <div className="inspect selected">
          <h3>
            <ScanSearch />
            Organism Inspector
          </h3>
          <Detail o={o} />
        </div>
      )}
      <div className="metrics">
        <div className="row">
          <h3>
            <Activity />
            Metrics
          </h3>
          <small>DEMO</small>
        </div>
        {rows.map(([k, v, Icon, color], i) => (
          <div className="metric row" key={k} style={{ color: 'var(--' + color + ')' }}>
            <div>
              <label>
                <Icon color={'var(--' + color + ')'} />
                {k}
              </label>
              <strong>{v}</strong>
            </div>
            <Spark i={i} />
          </div>
        ))}
        <div className="metric">
          <label>
            <Clock3 />
            Simulation time
          </label>
          <strong>{clock(tick)}</strong>
        </div>
      </div>
      {!o && (
        <div className="inspect">
          <h3>
            <ScanSearch />
            Organism Inspector
          </h3>
          <div className="hint">
            <MousePointerClick size={25} />
            Select an organism in the world to inspect its traits.
          </div>
        </div>
      )}
    </>
  )
}
