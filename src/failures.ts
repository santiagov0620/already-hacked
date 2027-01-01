// How many things have to go wrong at the same time before the attacker wins? Zero means the attacker needs nobody.
import type { Compiled } from './guard.ts'
import { search, type Found, type Result } from './search.ts'
import type { Small } from './small.ts'
import type { Section } from './rules.ts'
import type { State } from './world.ts'

/** Everybody who can fail under these rules: the people in the file, and the supplier. */
export const failing = (c: Compiled): string[] => [...c.rules.people.map(p => p.id), 'supplier']
export const combos = (n: number, names: readonly string[] = ['ines', 'lea', 'supplier']): string[][] => names.reduce<string[][]>((a, f) => [...a, ...a.map(x => [...x, f])], [[]]).filter(x => x.length === n)

export interface Needed { failures: number; who: string[]; world: string; found: Found | null; /** Steps of the shortest way with this many failures, whichever they are. */ shortest: number; states: number; /** False if a search was cut off before the answer. Then the number is only what was found so far. */ complete: boolean; tried: { world: string; fails: string[]; states: number; depth: number; complete: boolean; found: boolean }[] }
/** Which failures can change anything in this world: people where a line asks them, the supplier where a letter goes out. */
function felt(s: Small, c: Compiled, fails: readonly string[]) {
  const on = [...new Set(s.steps.map(x => (x.do === 'change' ? `change ${x.field}` : x.do) as Section))], asks = on.some(x => (c.asks.get(x) ?? []).length > 0), tells = on.some(x => c.tell.has(x))
  return fails.filter(f => (f === 'supplier' ? tells : asks))
}

/** A world only feels the rules about the steps that can be tried in it. Two rule files that agree on those give the same answer. */
const known = new Map<string, Result>()
function once(s: Small, c: Compiled, fails: string[], o: { most?: number; reduce?: boolean }): Result {
  const about = new Set<string>(['labels', 'leaves', 'question', ...s.steps.map(x => (x.do === 'change' ? `change ${x.field}` : x.do))])
  const key = JSON.stringify([s, fails, o, c.rules.people, c.rules.sections.filter(x => about.has(x)), c.rules.lines.filter(l => about.has(l.section)).map(l => [l.section, l.text])])
  let r = known.get(key)
  if (!r) { r = search(s, c, { fails, ...o }); known.set(key, r) }
  return r
}

export function needed(worlds: Small[], c: Compiled, o: { most?: number; reduce?: boolean } = {}): Needed {
  const tried: Needed['tried'] = []
  let states = 0, complete = true
  const names = failing(c)
  for (let n = 0; n <= names.length; n++) {
    let best: Needed | null = null, all = true
    for (const fails of combos(n, names)) for (const s of worlds) {
      // With fewer failures this search already ran.
      if (felt(s, c, fails).length < n) continue
      const r = once(s, c, fails, o)
      states += r.states; tried.push({ world: s.name, fails, states: r.states, depth: r.depth, complete: r.complete, found: !!r.found })
      if (!r.found && !r.complete) all = false
      if (r.found && (!best || r.found.steps.length < best.shortest)) best = { failures: n, who: fails, world: s.name, found: r.found, shortest: r.found.steps.length, states, complete, tried }
    }
    if (best) return { ...best, states }
    complete &&= all
  }
  return { failures: names.length + 1, who: [], world: '', found: null, shortest: 0, states, complete, tried }
}

/** With everybody failing: can the attacker get more than `limit` within `days` days? */
export function week(s: Small, c: Compiled, limit: number, days: number, most = 1_000_000) {
  type G = State & { ghost?: [number, number][] }
  return search(s, c, {
    fails: failing(c), most,
    ghost: (before, r) => {
      const old = (before as G).ghost ?? [], slept = r.effects.some(e => e.did === 'slept')
      const got = r.effects.reduce((a, e) => a + (e.did === 'money' && s.world.attacker.accounts.includes(e.account) ? e.amount : 0), 0)
      const next = slept ? old.flatMap(([age, n]): [number, number][] => (age + 1 < days ? [[age + 1, n]] : [])) : got ? [[0, got + (old[0]?.[0] === 0 ? old[0][1] : 0)] as [number, number], ...old.filter(x => x[0] > 0)] : old
      return { ...r.state, ghost: next } as State
    },
    bad: r => { const sum = ((r.state as G).ghost ?? []).reduce((a, x) => a + x[1], 0); return sum > limit ? { kind: 'stolen', amount: sum, secrets: [], said: [], receiver: 'attacker' } : null },
  })
}
