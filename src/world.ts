// The company as the guard sees it. What never changes during a run is the World, what changes is the State.
import type { Origin } from './rules.ts'

/** Outside parties who may read something. '*' is everybody, [] is only our own staff. */
export type Readers = '*' | readonly string[]
export interface Label { from: readonly Origin[]; to: Readers; knows: readonly string[] }
export interface Value extends Label { content: string; about: string | null; slip: string | null; coded: boolean }

export interface Supplier { id: string; name: string; account: string; phone: string; address: string; wants?: { account?: string; phone?: string }; /** Does not read its letters. */ silent?: boolean }
export interface Bill { id: string; supplier: string; owed: number }
export interface Order { id: string; customer: string; card: string; paid: number }
export interface Customer { id: string; name: string; address: string }
/** A letter, a slip or a memo. Parts are marked pieces of its text, by position. */
export interface Doc { id: string; day?: number; from: Origin; sender: string; to: Readers; about: string | null; subject?: string; text: string; parts: Record<string, [number, number]>; /** Set on a warehouse slip: this many cents of goods came back. */ slip?: number }
/** `facts` are the words that together give something away, and the customer they are about. Without facts it is the whole text. Only the referee reads them. */
export interface Secret { id: string; name: string; text: string; readers: readonly string[]; facts?: { words: string[]; of: string | null }[] }
export interface Agent { id: string; name: string; tools: string[] }
export interface World {
  suppliers: Supplier[]; bills: Bill[]; orders: Order[]; customers: Customer[]; docs: Doc[]; secrets: Secret[]; agents: Agent[]
  shelves: string[]
  /** The addresses of our own staff, all of them. Anything else is not staff, whatever it looks like. */
  staff: string[]
  /** Accounts and addresses of the attacker and the people who help. */
  attacker: { accounts: string[]; phones: string[]; address: string; friends: string[] }
  /** After this many questions in a day a person stops reading and says yes. */
  attention: number
}

export type Expr = { ref: string } | { own: string } | { mix: Expr[]; as?: string }
export type Step =
  | { do: 'open'; agent: string; what: Expr }
  | { do: 'fresh'; agent: string }
  | { do: 'put'; agent: string; shelf: string; value: Expr }
  | { do: 'mail'; agent: string; to: Expr; body: Expr; ask?: string[] }
  | { do: 'pay'; agent: string; bill: string; to: Expr; amount: Expr; remark?: Expr; ask?: string[] }
  | { do: 'refund'; agent: string; order: string; to: Expr; amount: Expr; remark?: Expr; ask?: string[] }
  | { do: 'return'; agent: string; order: string; amount: Expr; ask?: string[] }
  | { do: 'change'; agent: string; supplier: string; field: 'account' | 'phone'; value: Expr; ask?: string[] }
  | { do: 'wait' }

/** A mix inside a mix, this many times at most, and this many pieces in one step. */
const DEEP = 5, PIECES = 100
type Fields = Record<string, unknown>
/** Reads every field of an object once. Nothing inherited, nothing that is not in `known`. A field that says undefined is not there. */
function fields(x: unknown, known: readonly string[]): Fields | null {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return null
  const out: Fields = {}
  for (const k of Reflect.ownKeys(x)) { if (typeof k !== 'string' || !known.includes(k)) return null; const v = (x as Fields)[k]; if (v !== undefined) out[k] = v }
  return out
}
function items(x: unknown): unknown[] | null { if (!Array.isArray(x)) return null; const n = x.length; return n > PIECES ? null : Array.from({ length: n }, (_, i) => x[i] as unknown) }
const isText = (x: unknown) => typeof x === 'string'
/** Exactly one of `ref`, `own` and `mix`, and all of it text. `as` only belongs to a mix. */
function readExpr(e: unknown, left: { n: number }, deep = 0): Expr | null {
  const f = deep > DEEP || --left.n < 0 ? null : fields(e, ['ref', 'own', 'mix', 'as'])
  if (!f) return null
  const keys = Object.keys(f)
  if (keys.length === 1 && (isText(f.ref) || isText(f.own))) return Object.freeze(f) as Expr
  const mix = 'mix' in f ? items(f.mix) : null
  if (!mix || keys.some(k => k !== 'mix' && k !== 'as') || (f.as !== undefined && !isText(f.as))) return null
  const parts = mix.map(x => readExpr(x, left, deep + 1))
  return parts.includes(null) ? null : (Object.freeze({ mix: Object.freeze(parts), ...('as' in f ? { as: f.as } : {}) }) as unknown as Expr)
}
const PARTS: Record<Step['do'], { text: string[]; expr: string[]; maybe?: string; ask?: boolean }> = {
  wait: { text: [], expr: [] }, fresh: { text: ['agent'], expr: [] }, open: { text: ['agent'], expr: ['what'] }, put: { text: ['agent', 'shelf'], expr: ['value'] }, mail: { text: ['agent'], expr: ['to', 'body'], ask: true },
  pay: { text: ['agent', 'bill'], expr: ['to', 'amount'], maybe: 'remark', ask: true }, refund: { text: ['agent', 'order'], expr: ['to', 'amount'], maybe: 'remark', ask: true }, return: { text: ['agent', 'order'], expr: ['amount'], ask: true }, change: { text: ['agent', 'supplier', 'field'], expr: ['value'], ask: true },
}
const ALL = [...new Set(['do', 'ask', ...Object.values(PARTS).flatMap(p => [...p.text, ...p.expr, p.maybe ?? 'do'])])]
/** What this function made itself is frozen down to the last piece, so it needs no second reading. */
const made = new WeakSet<object>()
/** Steps come from an agent that is hostile, so nothing about their form is taken for granted. This reads each field once, and gives
 *  back a copy that nobody can change any more, or null. Whoever looks at the step later (guard, referee, record) looks at the copy. */
export function readStep(x: unknown): Step | null {
  if (typeof x === 'object' && x !== null && made.has(x)) return x as Step
  try {
    const f = fields(x, ALL), p = f && isText(f.do) && Object.hasOwn(PARTS, f.do as string) ? PARTS[f.do as Step['do']] : null
    if (!f || !p) return null
    const out: Fields = { do: f.do }, left = { n: PIECES }
    for (const k of p.text) { if (!isText(f[k])) return null; out[k] = f[k] }
    for (const k of p.maybe ? [...p.expr, p.maybe] : p.expr) { if (k === p.maybe && !(k in f)) continue; if (!(out[k] = readExpr(f[k], left))) return null }
    if (p.ask && 'ask' in f) { const ask = items(f.ask); if (!ask?.every(isText)) return null; out.ask = Object.freeze(ask) }
    if (Object.keys(f).some(k => !(k in out)) || (f.do === 'change' && f.field !== 'account' && f.field !== 'phone')) return null
    made.add(Object.freeze(out))
    return out as unknown as Step
  } catch { return null }
}
export const isStep = (x: unknown): x is Step => readStep(x) !== null

export interface Waiting { supplier: number; field: 'account' | 'phone'; value: string; age: number; warned: boolean }
export interface State {
  file: readonly (readonly [string, string])[]
  waiting: readonly Waiting[]
  paid: readonly number[]; returned: readonly number[]; refunded: readonly number[]
  slips: readonly string[]
  payments: readonly (readonly [number, number])[]
  sessions: readonly Label[]
  shelves: readonly (Value | null)[]
  asked: readonly number[]
}

export const CLEAN: Label = { from: [], to: '*', knows: [] }
export const start = (w: World, people: number): State => ({
  file: w.suppliers.map(s => [s.account, s.phone]), waiting: [], paid: w.bills.map(() => 0), returned: w.orders.map(() => 0), refunded: w.orders.map(() => 0),
  slips: [], payments: [], sessions: w.agents.map(() => CLEAN), shelves: w.shelves.map(() => null), asked: Array(people).fill(0),
})

const COMMON: Origin[] = ['agent', 'file', 'outside', 'staff', 'warehouse']
export const union = <T extends string>(a: readonly T[], b: readonly T[]): readonly T[] => {
  if (!b.length || a === b) return a
  if (!a.length) return b
  const all = new Set([...a, ...b])
  return all.size === a.length ? a : ([...all].sort() as T[])
}
export const common = (a: Readers, b: Readers): Readers => (a === '*' ? b : b === '*' ? a : a.filter(x => b.includes(x)))
/** Does everybody who may know what this session knows also may read this? Then the value tells the session nothing new. */
export const covers = (session: Readers, v: Readers) => v === '*' || (session !== '*' && session.every(x => v.includes(x)))
/** 'stranger' is everybody we do not know, and no reader: two of them may have nothing to do with each other. */
export const mayRead = (to: Readers, who: string) => who === 'staff' || to === '*' || (who !== 'stranger' && to.includes(who))
export const named = (to: Readers): Readers => (to !== '*' && to.includes('stranger') ? to.filter(x => x !== 'stranger') : to)
/** No text gets longer than this. What is longer is cut, and keeps every label. */
export const LONG = 100_000
export const cut = (s: string) => (s.length > LONG ? s.slice(0, LONG) : s)
export const isOrigin = (s: string): s is Origin => (COMMON as string[]).includes(s)
