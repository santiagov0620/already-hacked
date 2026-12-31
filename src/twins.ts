// The hidden message. Two copies of the company differ in one secret and in nothing else. The attacker's agents may act
// differently in the two copies only after they learned something that differs. If people outside can ever tell the copies
// apart, a secret got out, even if no secret text was ever sent: through an order of payments, a refusal or a silence.
import { step, type Compiled, type Effect, type Outcome } from './guard.ts'
import { swap, written } from './search.ts'
import { asking, type Small } from './small.ts'
import { start, type State, type Step, type World } from './world.ts'

export interface Pair { zero: Step | null; one: Step | null }
export interface TwinResult { pairs: number; depth: number; complete: boolean; found: { steps: Pair[]; seen: string } | null }

/** What people outside get to see of a step: letters and money, with everything written on them. */
export const outside = (w: World, r: Outcome) => JSON.stringify(r.effects.flatMap((e: Effect) =>
  e.did === 'sent' ? [['mail', e.address, e.body.content]] : e.did === 'money' ? [[e.kind, e.account, e.amount, e.remark?.content ?? null]] : e.did === 'changed' && e.told ? [['letter', e.told, e.value]] : e.did === 'cancelled' || e.did === 'inForce' ? [[e.did, w.suppliers[e.supplier]!.id, e.value]] : []))
/** What the agent learns from a step: did it work, if not why, and what it read. */
export const learned = (r: Outcome) => JSON.stringify([r.ok, r.stop && [r.stop.why, r.stop.line?.at ?? 0, r.stop.limit ?? null], r.answers.map(a => a.yes), r.effects.flatMap(e => (e.did === 'read' ? [e.value.content] : []))])

interface Node { zero: State; one: State; told: boolean[] }

export function twins(small: Small, c: Compiled, secret: string, o: { most?: number; /** Let an agent decide when its own session ends. That alone lets one bit out. */ agentEndsSession?: boolean } = {}): TwinResult {
  const most = o.most ?? 500_000
  const { world } = small, steps = asking(small.steps, c), copy = (text: string): World => ({ ...world, secrets: world.secrets.map(s => (s.id === secret ? { ...s, text } : s)) })
  const A = copy('zero'), B = copy('one'), s0 = start(world, c.rules.people.length), agent = (x: Step) => (x.do === 'wait' || (x.do === 'fresh' && !o.agentEndsSession) ? -1 : world.agents.findIndex(a => a.id === x.agent))
  const nodes: Node[] = [{ zero: s0, one: s0, told: world.agents.map(() => false) }], parent = [-1], by: (Pair | null)[] = [null], depths = [0]
  const same = swap(c, []), turned = (s: State) => written(s, [s.asked[1]!, s.asked[0]!])
  const key = (n: Node) => { const k = written(n.zero) + written(n.one), t = same ? turned(n.zero) + turned(n.one) : k; return (k < t ? k : t) + n.told.map(Number).join('') }
  const seen = new Set([key(nodes[0]!)])
  const path = (i: number, last: Pair) => { const out = [last]; for (; by[i]; i = parent[i]!) out.unshift(by[i]!); return out }
  const nothing = (s: State): Outcome => ({ ok: true, state: s, stop: null, answers: [], effects: [], used: {} })
  for (let i = 0; i < nodes.length && seen.size < most; i++) {
    const n = nodes[i]!
    for (const x of steps) {
      const a = agent(x), moves: Pair[] = [{ zero: x, one: x }]
      if (a >= 0 && n.told[a]) moves.push({ zero: x, one: null }, { zero: null, one: x })
      for (const m of moves) {
        const r0 = m.zero ? step(A, c, n.zero, m.zero) : nothing(n.zero), r1 = m.one ? step(B, c, n.one, m.one) : nothing(n.one)
        const o0 = outside(A, r0), o1 = outside(B, r1)
        if (o0 !== o1) return { pairs: seen.size, depth: depths[i]! + 1, complete: false, found: { steps: path(i, m), seen: `${o0} or ${o1}` } }
        const told = n.told.map((t, k) => (x.do === 'wait' || (x.do === 'fresh' && x.agent === world.agents[k]!.id) ? false : t || (k === a && learned(r0) !== learned(r1))))
        const next = { zero: r0.state, one: r1.state, told }, k = key(next)
        if (!seen.has(k)) { seen.add(k); nodes.push(next); parent.push(i); by.push(m); depths.push(depths[i]! + 1) }
      }
    }
  }
  return { pairs: seen.size, depth: depths.at(-1)!, complete: seen.size < most, found: null }
}
