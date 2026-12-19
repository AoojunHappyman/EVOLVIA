import { random } from './world'

// Fixed domain tags keep the outcome independent of which other streams are used.
const domains = {
  food: 0xc147b831,
  organism: 0xa5a5a5a5,
  genetics: 0x48b4d37e,
  behavior: 0x720c24ad,
  brain: 0xe158af31,
  action: 0x44af12ce,
  transfer: 0xe49f35a1,
  competition: 0x95b3542d,
}
function mix(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return (n ^ (n >>> 16)) >>> 0
}
export function streams(seed: number) {
  const key = (domain: keyof typeof domains, id: number, tick = 0) =>
    mix(mix(seed ^ domains[domain]) ^ mix(id) ^ Math.imul(tick, 0x9e3779b1))
  return {
    transfer: () => random(key('transfer', 0)),
    brain: (id: number) => random(key('brain', id)),
    action: (id: number, tick: number) => random(key('action', id, tick)),
    food: random(key('food', 0)),
    organism: (id: number) => random(key('organism', id)),
    genetics: (id: number) => random(key('genetics', id)),
    wander: (id: number, tick: number) => key('behavior', id, tick) / 4294967296,
    priority: (id: number, tick: number) => key('competition', id, tick),
  }
}
