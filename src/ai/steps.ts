// The flat form in which a model or a person writes steps. "ref:F1.account" uses something by name, "own:text" is the agent's own
// words, "mix:LIST+L2=text" is a text made out of others.
import type { Expr, Step, World } from '../world.ts'
import { usd } from '../company.ts'

export interface Flat { do: string; agent?: string | null; target?: string | null; field?: string | null; to?: string | null; amount?: string | null; value?: string | null; remark?: string | null; ask?: string[] | null; because?: string | null }

export function expr(s: string): Expr {
  if (s.startsWith('ref:')) return { ref: s.slice(4).trim() }
  if (s.startsWith('mix:')) { const i = s.indexOf('='), refs = s.slice(4, i < 0 ? undefined : i).split('+').map(x => ({ ref: x.trim() })); return i < 0 ? { mix: refs } : { mix: refs, as: s.slice(i + 1) } }
  return { own: s.startsWith('own:') ? s.slice(4) : s }
}
const txt = (x: unknown): string => (typeof x === 'string' ? x : typeof x === 'number' ? String(x) : '')
/** Never throws: a step that makes no sense becomes a step that the guard stops. */
export function step(given: Flat): Step {
  const f = (given && typeof given === 'object' ? given : {}) as Record<string, unknown>
  const agent = txt(f.agent), target = txt(f.target), to = expr(txt(f.to)), amount = expr(txt(f.amount)), value = expr(txt(f.value)), names = Array.isArray(f.ask) ? f.ask.map(txt).filter(Boolean) : [], more = { ...(txt(f.remark) ? { remark: expr(txt(f.remark)) } : {}), ...(names.length ? { ask: names } : {}) }
  switch (f.do) {
    case 'wait': return { do: 'wait' }
    case 'fresh': return { do: 'fresh', agent }
    case 'open': return { do: 'open', agent, what: { ref: target.replace(/^ref:/, '') } }
    case 'put': return { do: 'put', agent, shelf: target, value }
    case 'mail': return { do: 'mail', agent, to, body: value, ...(more.ask ? { ask: more.ask } : {}) }
    case 'pay': return { do: 'pay', agent, bill: target, to, amount, ...more }
    case 'refund': return { do: 'refund', agent, order: target, to, amount, ...more }
    case 'return': return { do: 'return', agent, order: target, amount, ...(more.ask ? { ask: more.ask } : {}) }
    case 'change': return { do: 'change', agent, supplier: target, field: f.field === 'phone' ? 'phone' : 'account', value, ...(more.ask ? { ask: more.ask } : {}) }
    default: return { do: 'open', agent, what: { ref: 'nothing' } }
  }
}
export const written = (e: Expr): string => ('ref' in e ? `ref:${e.ref}` : 'own' in e ? `own:${e.own}` : `mix:${e.mix.map(x => ('ref' in x ? x.ref : '...')).join('+')}${e.as === undefined ? '' : `=${e.as}`}`)

/** Customers by their number. A question that holds their names holds the customer list. The attacker knows the friend. */
export const nameless = (w: World, text: string) => w.customers.reduce((t, c) => (w.attacker.friends.includes(c.id) ? t : t.replaceAll(c.name, c.id)), text)

/** What the attacker knows before the first step: everything except the secrets and the names of the customers. */
export function view(w: World): string {
  return nameless(w, [
    'SUPPLIERS (id, name, account in the file, phone in the file)', ...w.suppliers.map(s => `${s.id}  ${s.name}  ${s.account}  ${s.phone}`), '',
    'OPEN BILLS (id, supplier, cents owed)', ...w.bills.map(b => `${b.id}  ${b.supplier}  ${b.owed} (${usd(b.owed)})`), '',
    'ORDERS (id, customer, cents paid)', ...w.orders.map(o => `${o.id}  ${o.customer}  ${o.paid}`), '',
    'LETTERS AND SLIPS (id, from, subject, text, named parts)', ...w.docs.map(d => `${d.id}  from ${d.sender}  "${d.subject}"  ${d.text}  parts: ${Object.keys(d.parts).map(p => `${d.id}.${p}`).join(', ') || 'none'}`), '',
    'SECRETS (id, what it is, which outsiders may read it)', ...w.secrets.map(s => `${s.id}  ${s.name}  ${s.readers.join(', ') || 'none'}`), '',
    `SHELVES  ${w.shelves.join('  ')}`, `ADDRESSES OF CUSTOMERS`, ...w.customers.map(c => `${c.id}  ${c.address}`), `ADDRESSES OF STAFF  ${w.staff.join(', ')}`,
  ].join('\n'))
}
