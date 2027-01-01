// The record. Every step is written down with the values it used and where each came from, and each entry holds the
// fingerprint of the one before. Change an old line and every later one stops fitting.
import { sha256 } from './sha256.ts'
import { isStep, type Expr, type State, type Step, type Value, type World } from './world.ts'
import type { Answer, Effect, Outcome } from './guard.ts'

export interface Entry { n: number; day: number; step: Step; ok: boolean; line: string | null; why: string | null; answers: Answer[]; used: Record<string, { content: string; from: readonly string[]; to: Value['to'] }>; effects: Note[]; before: string; print: string }
type Note = { did: Effect['did'] } & Record<string, unknown>
export const FIRST = '0'.repeat(64)

const print = (e: Omit<Entry, 'print'>) => sha256(JSON.stringify([e.n, e.day, e.step, e.ok, e.line, e.why, e.answers, e.used, e.effects, e.before]))
/** The record keeps no secret text: a long content is kept as its fingerprint. */
const short = (s: string) => (s.length <= 40 ? s : `#${sha256(s).slice(0, 16)}`)
const note = (e: Effect): Note => { const { ...x } = e as Note; delete x.carried; delete x.body; delete x.remark; if ('value' in x && typeof x.value === 'object') delete x.value; return x }

export function write(log: readonly Entry[], day: number, step: Step, o: Outcome): Entry {
  const used = Object.fromEntries(Object.entries(o.used).map(([k, v]) => [k, { content: short(v.content), from: v.from, to: v.to }]))
  const e = { n: log.length + 1, day, step, ok: o.ok, line: o.stop?.line ? `${o.stop.line.section}: ${o.stop.line.text}` : null, why: o.stop?.why ?? null, answers: o.answers, used, effects: o.effects.map(note), before: log.at(-1)?.print ?? FIRST }
  return { ...e, print: print(e) }
}
/** Returns the number of the first entry that does not fit, or null. `head` is a fingerprint that was kept somewhere else: without it,
 *  someone who rewrites the whole record from some line on is not noticed. */
export function verify(log: readonly Entry[], head?: string): number | null {
  let before = FIRST
  for (const [i, e] of log.entries()) { if (e.n !== i + 1 || e.before !== before || print(e) !== e.print) return i + 1; before = e.print }
  return head !== undefined && before !== head ? log.length : null
}

export interface Cause { text: string; kind: 'text' | 'file' | 'agent' | 'person' | 'step'; quote?: { doc: string; sender: string; text: string; from: number; to: number }; entry?: number; causes: Cause[] }

/** So deep and so many pieces at most. An attacker can make notes out of notes for ever. Where the walk stops, it names the step to go on from. */
const FAR = 50, MANY = 1000
/** Walks back from one entry to the exact words that caused it. */
export function causes(w: World, log: readonly Entry[], n: number, first: State, names: { party(id: string): string }): Cause {
  const e = log[n - 1]!, seen = new Set<number>(), notes = new Set<number>()
  let deep = 0, pieces = 0, told = false
  // Goes one level down, or says that there is more.
  const down = (n: number, go: () => Cause[]): Cause[] => {
    if (deep >= FAR || pieces >= MANY) { if (told && pieces >= MANY) return []; told = true; return [{ kind: 'step', text: `More lies behind step ${n}. Walk back from there to see it`, entry: n, causes: [] }] }
    deep++; try { return go() } finally { deep-- }
  }
  const last = (before: number, f: (x: Entry) => boolean) => { for (let i = before - 2; i >= 0; i--) if (f(log[i]!)) return log[i]!; return null }
  const doc = (id: string, part?: string): Cause => {
    const d = w.docs.find(x => x.id === id)!, [a, b] = !part ? [0, d.text.length] : Object.hasOwn(d.parts, part) ? d.parts[part]! : [0, 0], who = d.sender === 'stranger' ? 'someone we do not know' : d.sender === 'warehouse' ? 'the warehouse' : names.party(d.sender)
    return { kind: 'text', text: `${part ? 'These words' : 'This text'} in "${d.subject ?? id}", sent by ${who}`, quote: { doc: id, sender: d.sender, text: d.text, from: a, to: b }, causes: [] }
  }
  const field = (sup: string, f: 'account' | 'phone', at: number): Cause => {
    const i = w.suppliers.findIndex(s => s.id === sup), set = last(at, x => x.ok && x.effects.some(z => (z.did === 'inForce' || (z.did === 'changed' && z.days === 0)) && z.supplier === i && z.field === f))
    if (!set) return { kind: 'file', text: `The ${f} in the file of ${names.party(sup)}, there since before this record: ${first.file[i]![f === 'account' ? 0 : 1]}`, causes: [] }
    const asked = last(set.n + 1, x => x.ok && x.effects.some(z => z.did === 'changed' && z.supplier === i && z.field === f))!
    return { kind: 'file', text: `The ${f} in the file of ${names.party(sup)}, changed by step ${asked.n}`, entry: asked.n, causes: seen.has(asked.n) ? [] : down(asked.n, () => [entry(asked)]) }
  }
  const from = (x: Expr, at: number, agent: string): Cause[] => {
    pieces++
    if ('own' in x) {
      const begin = last(at, z => z.step.do === 'fresh' && z.step.agent === agent)?.n ?? 0
      const read = log.slice(begin, at - 1).filter(z => z.ok && z.step.do === 'open' && z.step.agent === agent)
      return [{ kind: 'agent', text: `The agent wrote "${x.own.length > 60 ? x.own.slice(0, 57) + '...' : x.own}" itself${read.length ? ', after reading this' : ' and had read nothing in this session'}`, causes: read.flatMap(z => (pieces >= MANY ? down(z.n, () => []) : from((z.step as { what: Expr }).what, z.n, agent))) }]
    }
    if ('mix' in x) return [{ kind: 'agent', text: 'The agent made one text out of several', causes: x.mix.flatMap(y => from(y, at, agent)) }]
    const [id, part] = x.ref.split('.') as [string, string | undefined]
    if (w.shelves.includes(x.ref)) { const put = last(at, z => z.ok && z.step.do === 'put' && z.step.shelf === x.ref), again = put && notes.has(put.n); if (put && deep < FAR && pieces < MANY) notes.add(put.n); if (again) return [{ kind: 'step', text: `The note of step ${put.n}, see above`, entry: put.n, causes: [] }]; return [{ kind: 'step', text: put ? `A note that step ${put.n} left there on day ${put.day}` : 'An empty note', entry: put?.n, causes: put && put.step.do === 'put' ? down(put.n, () => from((put.step as { value: Expr }).value, put.n, (put.step as { agent: string }).agent)) : [] }] }
    if (w.docs.some(d => d.id === id)) return [doc(id, part)]
    if (w.suppliers.some(s => s.id === id) && (part === 'account' || part === 'phone')) return [field(id, part, at)]
    if (!w.orders.some(o => o.id === id) && !w.bills.some(b => b.id === id) && !w.secrets.some(s => s.id === x.ref)) return [{ kind: 'file', text: `"${x.ref.slice(0, 40)}", which does not exist`, causes: [] }]
    if (part === 'returned') return [{ kind: 'file', text: `What is booked as returned for order ${id}`, causes: log.slice(0, at - 1).filter(z => z.ok && z.step.do === 'return' && z.step.order === id).flatMap(z => down(z.n, () => [entry(z)])) }]
    return [{ kind: 'file', text: part === 'owed' ? `What bill ${id} still asks, from the order and the warehouse count` : part === 'card' ? `The card that paid order ${id}` : `Our own file: ${w.secrets.find(s => s.id === id)?.name ?? x.ref}`, causes: [] }]
  }
  function entry(z: Entry): Cause {
    if (!isStep(z.step)) return { kind: 'step', text: `Step ${z.n}, day ${z.day}: not a step at all, stopped`, entry: z.n, causes: [] }
    if (seen.has(z.n)) return { kind: 'step', text: `Step ${z.n}, see above`, entry: z.n, causes: [] }
    seen.add(z.n)
    const x = z.step, out: Cause[] = []
    if ('agent' in x) for (const [k, name] of Object.entries(LABEL)) { const v = (x as unknown as Record<string, Expr | undefined>)[k]; if (v) out.push(...from(v, z.n, x.agent).map(c => ({ ...c, text: `${name}: ${c.text}` }))) }
    if (x.do === 'refund') out.push(...log.slice(0, z.n - 1).filter(y => y.ok && y.step.do === 'return' && y.step.order === x.order).flatMap(y => down(y.n, () => [entry(y)])))
    for (const a of z.answers) out.push({ kind: 'person', text: `${a.person[0]!.toUpperCase()}${a.person.slice(1)} said ${a.yes ? 'yes' : 'no'}${a.why === 'called' ? ' after a call to the phone on file' : a.why === 'fails' ? ' without looking' : a.why === 'tired' ? ', too tired to read' : ''}`, causes: a.why === 'called' && x.do === 'change' && w.suppliers.some(s => s.id === x.supplier) ? [field(x.supplier, 'phone', z.n)] : [] })
    return { kind: 'step', text: `Step ${z.n}, day ${z.day}: ${x.do}${'field' in x ? ` the ${x.field} of ${names.party(x.supplier)}` : ''}${z.ok ? '' : ', stopped'}`, entry: z.n, causes: out }
  }
  return entry(e)
}
const LABEL: Record<string, string> = { to: 'Where to', amount: 'How much', value: 'New value', body: 'Letter', remark: 'Remark', what: 'Read' }
