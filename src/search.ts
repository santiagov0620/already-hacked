// Goes through every state that an attacker can reach, one step at a time, so the first break-in it finds is a shortest one.
// It calls the same guard as the page. If it runs out of new states, no sequence of steps of any length gets through.
import { type Compiled, type Outcome, step } from './guard.ts'
import { book, books, type Books, type Harm, harms } from './harm.ts'
import { asking, type Small } from './small.ts'
import { start, type Label, type State, type Step, type Value } from './world.ts'

export interface Found { steps: Step[]; harm: Harm }
export interface Result { states: number; depth: number; complete: boolean; found: Found | null; weight: number; tried: number }
export interface Options { fails?: readonly string[]; most?: number; reduce?: boolean; keep?: (key: string) => void; bad?: (o: Outcome, harms: Harm[]) => Harm | null; every?: (states: number, depth: number) => void
  /** Something the referee keeps beside the state, for claims about time. */
  ghost?: (before: State, o: Outcome) => State }

const label = (l: Label) => [l.from, l.to, l.knows]
const held = (v: Value | null) => v && [v.content, v.from, v.to, v.about, v.slip, v.knows, v.coded ? 1 : 0]
/** The written form from SPEC.md. */
export const written = (s: State, asked: readonly number[] = s.asked) =>
  JSON.stringify([s.file, s.waiting.map(q => [q.supplier, q.field, q.value, q.age, q.warned ? 1 : 0]), s.paid, s.returned, s.refunded, s.slips, s.payments, s.sessions.map(label), s.shelves.map(held), asked, ...('ghost' in s ? [s.ghost] : [])])

/** People with the same role in the search are interchangeable: "Ines got two questions" and "Lea got two" are one case. */
export const swap = (c: Compiled, fails: readonly string[]) => {
  const p = c.rules.people
  if (p.length !== 2 || fails.includes(p[0]!.id) !== fails.includes(p[1]!.id)) return false
  return c.rules.lines.every(l => l.is !== 'ask' || p.every(x => l.roles.includes(x.role)))
}

export function search(small: Small, c: Compiled, o: Options = {}): Result {
  const { world } = small, steps = asking(small.steps, c), fails = o.fails ?? [], most = o.most ?? 2_000_000, twins = (o.reduce ?? true) && swap(c, fails)
  const first = start(world, c.rules.people.length), seen = new Set<string>(), states: State[] = [first], ledgers: Books[] = [books(world)], parent = [-1], by = [-1]
  let weight = 0, tried = 0
  const add = (s: State, b: Books) => {
    // The two books only part if the guard counts wrong. Then the state is another one.
    const wrong = b.paid.some((n, i) => n !== s.paid[i]) || b.refunded.some((n, i) => n !== s.refunded[i]) ? JSON.stringify(b) : ''
    let k = written(s)
    if (twins && s.asked[0] !== s.asked[1]) { const [a, b] = s.asked as [number, number]; k = written(s, [Math.min(a, b), Math.max(a, b)]) }
    k += wrong
    if (seen.has(k)) return false
    seen.add(k); o.keep?.(k); weight += twins && s.asked[0] !== s.asked[1] ? 2 : 1
    return true
  }
  add(first, ledgers[0]!)
  let from = 0, depth = 0
  const path = (i: number, last: number) => { const out = [steps[last]!]; for (; by[i]! >= 0; i = parent[i]!) out.unshift(steps[by[i]!]!); return out }
  while (from < states.length) {
    const to = states.length
    for (let i = from; i < to; i++) {
      const s = states[i]!
      for (let k = 0; k < steps.length; k++) {
        const r = step(world, c, s, steps[k]!, fails); tried++
        if (small.jobs && r.state !== s) r.state = { ...r.state, sessions: s.sessions }
        if (o.ghost && r.state !== s) r.state = o.ghost(s, r)
        if (r.state === s && !r.effects.length) continue
        const ledger = book(world, ledgers[i]!, r.effects), hurt = harms(world, ledger, r.effects), bad = o.bad ? o.bad(r, hurt) : hurt[0]
        if (bad) return { states: seen.size, depth: depth + 1, complete: false, found: { steps: path(i, k), harm: bad }, weight, tried }
        if (!o.bad && hurt.length) continue
        // Under rules where one slip counts again and again, the goods that came back would grow for ever. More than three times
        // the price lets an attacker do nothing that twice the price does not, so such a state is not followed.
        if (r.state.returned.some((n, o) => n > 3 * world.orders[o]!.paid)) continue
        if (r.state !== s && add(r.state, ledger)) { states.push(r.state); ledgers.push(ledger); parent.push(i); by.push(k) }
      }
      if (seen.size > most) return { states: seen.size, depth, complete: false, found: null, weight, tried }
    }
    o.every?.(seen.size, depth)
    // States behind us are never read again.
    for (let i = from; i < to; i++) states[i] = ledgers[i] = undefined as never
    from = to
    if (states.length > to) depth++
  }
  return { states: seen.size, depth, complete: true, found: null, weight, tried }
}
