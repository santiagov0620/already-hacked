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
export const mayRead = (to: Readers, who: string) => who === 'staff' || to === '*' || to.includes(who)
export const isOrigin = (s: string): s is Origin => (COMMON as string[]).includes(s)
