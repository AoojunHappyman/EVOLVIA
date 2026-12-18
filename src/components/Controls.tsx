import { Dices, UsersRound, Leaf, RefreshCw, Dna, Thermometer, RotateCcw } from 'lucide-react'
import { bounds, defaults, fields, presets, type Field } from '@/engine/config'
import type { WorldConfig } from '@/engine/contracts'
const names = {
  population: 'Initial population',
  abundance: 'Food abundance',
  regeneration: 'Food regeneration',
  mutation: 'Mutation rate',
  temperature: 'Temperature',
  seed: 'Environmental seed',
}
const icons = {
  population: UsersRound,
  abundance: Leaf,
  regeneration: RefreshCw,
  mutation: Dna,
  temperature: Thermometer,
  seed: Dices,
}
const units = {
  population: '',
  abundance: '%',
  regeneration: '/s',
  mutation: '%',
  temperature: '°C',
  seed: '',
}
export function Controls({ config, set }: { config: WorldConfig; set: (c: WorldConfig) => void }) {
  const preset = Object.keys(presets).find((name) =>
    fields.every((k) => presets[name][k] === config[k]),
  )
  function update(k: Field, n: number) {
    const [min, max] = bounds[k]
    set({ ...config, [k]: Math.max(min, Math.min(max, Math.round(n))) })
  }
  return (
    <div className="controls">
      <label className="preset">
        World preset
        <select value={preset ?? ''} onChange={(e) => set(presets[e.target.value])}>
          <option value="" disabled>
            Custom
          </option>
          {Object.keys(presets).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {fields.map((k) => {
        const Icon = icons[k],
          [min, max] = bounds[k],
          value = config[k]
        return (
          <div className={'field ' + k} key={k}>
            <div className="row">
              <label htmlFor={k}>
                <Icon size={16} />
                {names[k]}
              </label>
              <div className="number">
                <input
                  id={k}
                  type="number"
                  min={min}
                  max={max}
                  key={value}
                  defaultValue={value}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      e.currentTarget.blur()
                    }
                  }}
                  onBlur={(e) => {
                    const n = e.target.valueAsNumber
                    e.target.value = String(value)
                    if (Number.isFinite(n)) update(k, n)
                  }}
                />
                {units[k]}
                {k === 'seed' && (
                  <button
                    type="button"
                    title="Randomize seed"
                    onClick={() => update(k, Math.floor(Math.random() * max))}
                  >
                    <Dices />
                  </button>
                )}
              </div>
            </div>
            {k !== 'seed' && (
              <input
                aria-label={names[k] + ' slider'}
                type="range"
                min={min}
                max={max}
                value={value}
                style={{
                  background:
                    'linear-gradient(to right,var(--green) ' +
                    ((value - min) / (max - min)) * 100 +
                    '%,var(--line) 0)',
                }}
                onChange={(e) => update(k, +e.target.value)}
              />
            )}
          </div>
        )
      })}
      <button type="button" className="outlineBtn" onClick={() => set(defaults)}>
        <RotateCcw />
        Reset defaults
      </button>
    </div>
  )
}
