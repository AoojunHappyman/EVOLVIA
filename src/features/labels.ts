import type { Behavior, Death, SimulationStatus } from '@/engine/contracts'
export const behavior: Record<Behavior, string> = {
  WANDERING: 'สำรวจ',
  SEEKING_FOOD: 'หาอาหาร',
  EATING: 'กินอาหาร',
  RESTING: 'พัก',
  REPRODUCING: 'แบ่งตัว',
  DEAD: 'ตาย',
}
export const causes: Record<Death, string> = {
  BOTTLENECK: 'คอขวด',
  STARVATION: 'พลังงานหมด',
  OLD_AGE: 'หมดอายุขัย',
}
export const phases: Record<SimulationStatus['phase'], string> = {
  READY: 'พร้อม',
  RUNNING: 'กำลังจำลอง',
  PAUSED: 'หยุดชั่วคราว',
  EXTINCT: 'สูญพันธุ์',
  ERROR: 'เกิดข้อผิดพลาด',
}
