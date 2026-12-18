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
  mutation: 'ยังไม่รองรับการกลายพันธุ์',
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
    set({ ...config, [k]: Math.max(min, Math.min(max, Math.round(n))) })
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
        if (k === 'mutation')
          return (
            <div className="row mutation" title={tips[k]} key={k}>
              <span>{names[k]}</span>
              <small>Phase 3</small>
            </div>
          )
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
      <button type="button" className="outlineBtn" onClick={() => set(defaults)}>
        <RotateCcw />
        คืนค่าเริ่มต้น
      </button>
    </div>
  )
}
