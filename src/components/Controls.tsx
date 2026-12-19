import { Dices, UsersRound, Leaf, RefreshCw, Dna, Thermometer, RotateCcw } from 'lucide-react'
import { bounds, defaults, fields, presets, type Field } from '@/engine/config'
import type { WorldConfig } from '@/engine/contracts'
const names = {
  population: 'ประชากรเริ่มต้น',
  abundance: 'ปริมาณอาหาร',
  regeneration: 'อัตราเพิ่มอาหาร',
  mutation: 'อัตราการกลายพันธุ์',
  temperature: 'อุณหภูมิ',
  seed: 'ค่าเริ่มต้นการสุ่ม',
}
const tips = {
  population: 'จำนวนเริ่มต้น 1–1,000 ตัว ใช้เมื่อเริ่มโลกใหม่',
  abundance: 'สัดส่วนอาหารเริ่มต้นจากจำนวนสูงสุด ใช้เมื่อเริ่มโลกใหม่',
  regeneration: 'จำนวนอาหารที่เพิ่มต่อวินาทีจำลอง มีผลทันที',
  mutation: 'โอกาสต่อยีน มีผลกับลูกที่เกิดใหม่เท่านั้น',
  temperature: 'ยิ่งห่างจาก 24°C ยิ่งใช้พลังงานมาก มีผลทันที',
  seed: 'ใช้ค่าเดิมและการตั้งค่าเดิมเพื่อสร้างโลกซ้ำเมื่อเริ่มโลกใหม่',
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
  regeneration: '/วินาที',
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
    const value = Math.max(min, Math.min(max, Math.round(n)))
    set({
      ...config,
      [k]: value,
      maxPopulation:
        k === 'population' ? Math.max(value, config.maxPopulation) : config.maxPopulation,
    })
  }
  return (
    <div className="controls">
      <label className="preset">
        รูปแบบโลก
        <select value={preset ?? ''} onChange={(e) => set(presets[e.target.value])}>
          <option value="" disabled>
            กำหนดเอง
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
          <div title={tips[k]} className={'field ' + k} key={k}>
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
                    title="สุ่มค่าใหม่"
                    onClick={() => update(k, crypto.getRandomValues(new Uint32Array(1))[0] % max)}
                  >
                    <Dices />
                  </button>
                )}
              </div>
            </div>
            {k !== 'seed' && (
              <input
                aria-label={'แถบเลื่อน' + names[k]}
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
      <details className="evo">
        <summary>พันธุกรรมและคอขวด</summary>
        <p>แบ่งตัวแบบไม่อาศัยเพศ · อัตราและความแรงมีผลกับลูกที่เกิดใหม่</p>
        <label>
          ชุดการกลายพันธุ์
          <select
            value={config.mutation}
            onChange={(e) => set({ ...config, mutation: +e.target.value })}
          >
            {![0, 1, 5, 25].includes(config.mutation) && (
              <option value={config.mutation}>กำหนดเอง</option>
            )}
            {[0, 1, 5, 25].map((v, i) => (
              <option key={v} value={v}>
                {['ปิด', 'ต่ำ', 'สมดุล', 'สูง'][i]} · {v}%
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ['strength', 'ความแรง (%)'],
            ['variation', 'ความแปรผันเริ่มต้น (%)'],
            ['maxPopulation', 'เพดานประชากร'],
            ['shockTick', 'รอบคอขวด (0 ปิด)'],
            ['shockLoss', 'ลดประชากร (%)'],
          ] as const
        ).map(([k, label]) => {
          const min = k === 'maxPopulation' ? config.population : 0,
            max = k === 'shockTick' ? 1000000 : k === 'maxPopulation' ? 1000 : 100
          return (
            <label key={k}>
              {label}
              {k !== 'strength' && ' · เริ่มใหม่'}
              <input
                type="number"
                min={min}
                max={max}
                key={config[k]}
                defaultValue={config[k]}
                onBlur={(e) => {
                  const v = Math.max(min, Math.min(max, Math.round(+e.target.value || 0)))
                  e.target.value = String(v)
                  set({ ...config, [k]: v })
                }}
              />
            </label>
          )
        })}
      </details>
      <button type="button" className="outlineBtn" onClick={() => set(defaults)}>
        <RotateCcw />
        คืนค่าเริ่มต้น
      </button>
    </div>
  )
}
