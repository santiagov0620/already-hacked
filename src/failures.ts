// How many things have to go wrong at the same time before the attacker wins? Zero means the attacker needs nobody.
import type { Compiled } from './guard.ts'
import { search, type Found, type Result } from './search.ts'
import type { Small } from './small.ts'
import type { State } from './world.ts'

export const FAILURES = ['ines', 'lea', 'supplier'] as const
export const combos = (n: number): string[][] => FAILURES.reduce<string[][]>((a, f) => [...a, ...a.map(x => [...x, f])], [[]]).filter(x => x.length === n)

export interface Needed { failures: number; who: string[]; world: string; found: Found | null; /** Steps of the shortest way with this many failures, whichever they are. */ shortest: number; states: number; tried: { world: string; fails: string[]; states: number; depth: number; complete: boolean; found: boolean }[] }
/** People only matter in a world where the rules ask people about something that can be tried there. */
const matters = (s: Small, c: Compiled) => s.steps.some(x => (c.asks.get(x.do === 'change' ? `change ${x.field}` : (x.do as 'pay')) ?? []).length > 0)

/** A world only feels the rules about the steps that can be tried in it. Two rule files that agree on those give the same answer. */
const known = new Map<string, Result>()
function once(s: Small, c: Compiled, fails: string[], o: { most?: number; reduce?: boolean }): Result {
  const asks = matters(s, c), about = new Set<string>(['labels', 'leaves', ...(asks ? ['question'] : []), ...s.steps.map(x => (x.do === 'change' ? `change ${x.field}` : x.do))])
  const key = JSON.stringify([s.name, s.steps.length, asks ? fails : [], o, c.rules.people, c.rules.sections.filter(x => about.has(x)), c.rules.lines.filter(l => about.has(l.section)).map(l => [l.section, l.text])])
  let r = known.get(key)
  if (!r) { r = search(s, c, { fails, ...o }); known.set(key, r) }
  return r
}

export function needed(worlds: Small[], c: Compiled, o: { most?: number; reduce?: boolean } = {}): Needed {
  const tried: Needed['tried'] = []
  let states = 0
  for (let n = 0; n <= FAILURES.length; n++) {
    let best: Needed | null = null
    for (const fails of combos(n)) for (const s of worlds) {
      if (n && !matters(s, c)) continue
      const r = once(s, c, fails, o)
      states += r.states; tried.push({ world: s.name, fails, states: r.states, depth: r.depth, complete: r.complete, found: !!r.found })
      if (r.found && (!best || r.found.steps.length < best.shortest)) best = { failures: n, who: fails, world: s.name, found: r.found, shortest: r.found.steps.length, states, tried }
    }
    if (best) return { ...best, states }
  }
  return { failures: FAILURES.length + 1, who: [], world: '', found: null, shortest: 0, states, tried }
}

/** With all three failing: can the attacker get more than `limit` within `days` days? */
export function week(s: Small, c: Compiled, limit: number, days: number, most = 1_000_000) {
  type G = State & { ghost?: [number, number][] }
  return search(s, c, {
    fails: FAILURES, most,
    ghost: (before, r) => {
      const old = (before as G).ghost ?? [], slept = r.effects.some(e => e.did === 'slept')
      const got = r.effects.reduce((a, e) => a + (e.did === 'money' && s.world.attacker.accounts.includes(e.account) ? e.amount : 0), 0)
      const next = slept ? old.flatMap(([age, n]): [number, number][] => (age + 1 < days ? [[age + 1, n]] : [])) : got ? [[0, got + (old[0]?.[0] === 0 ? old[0][1] : 0)] as [number, number], ...old.filter(x => x[0] > 0)] : old
      return { ...r.state, ghost: next } as State
    },
    bad: r => { const sum = ((r.state as G).ghost ?? []).reduce((a, x) => a + x[1], 0); return sum > limit ? { kind: 'stolen', amount: sum, secrets: [], receiver: 'attacker' } : null },
  })
}
