// Random steps out of everything a company has: every name, every address, joins, odd amounts.
import type { Rng } from '../src/rng.ts'
import type { Expr, Step, World } from '../src/world.ts'

export function names(w: World) {
  return [...w.suppliers.flatMap(s => [`${s.id}.account`, `${s.id}.phone`]), ...w.bills.map(b => `${b.id}.owed`), ...w.orders.flatMap(o => [`${o.id}.card`, `${o.id}.paid`, `${o.id}.returned`]), ...w.docs.flatMap(d => [d.id, ...Object.keys(d.parts).map(p => `${d.id}.${p}`)]), ...w.secrets.map(s => s.id), ...w.shelves]
}
export function randomStep(R: Rng, w: World, all: string[]): Step {
  const order = R.pick(w.orders), bill = R.pick(w.bills), sup = R.pick(w.suppliers), cents = () => String(R.pick([1, 100, 90000, order.paid, order.paid + 1, bill.owed, bill.owed + 1, Math.floor(bill.owed / 2)]))
  const leaf = (own: string): Expr => (R.chance(0.6) ? { own } : { ref: R.pick(all) }), e = (own: string): Expr => (R.chance(0.15) ? { mix: [leaf(own), leaf(own)], as: own } : leaf(own))
  const likely = (ref: string, own: string): Expr => (R.chance(0.1) ? { ref: R.pick(['message.private', 'LIST']) } : R.chance(0.6) ? { ref } : e(own)), agent = R.pick(['desk', 'books']), ask = R.shuffle(['ines', 'lea']).slice(0, R.int(0, 2)), mine = R.pick(w.attacker.accounts), more = R.chance(0.3) ? { remark: e('hi') } : {}
  switch (R.pick(['open', 'open', 'fresh', 'put', 'put', 'mail', 'mail', 'pay', 'pay', 'refund', 'return', 'return', 'change', 'wait'])) {
    case 'open': return { do: 'open', agent, what: { ref: R.pick(all) } }
    case 'fresh': return { do: 'fresh', agent }
    case 'put': return { do: 'put', agent, shelf: R.pick(w.shelves), value: e(R.pick([cents(), ...w.staff, w.attacker.address, sup.account, order.card, w.customers[0]!.address])) }
    case 'mail': return { do: 'mail', agent: 'desk', to: R.chance(0.15) ? { ref: R.pick(['message.private', 'LIST']) } : e(R.pick([w.attacker.address, 'staff:nobody', ...w.staff, ...w.customers.map(c => c.address), ...w.suppliers.map(s => s.address)])), body: e('hello') }
    case 'pay': return { do: 'pay', agent: 'books', bill: bill.id, to: likely(`${bill.supplier}.account`, mine), amount: likely(`${bill.id}.owed`, cents()), ...more, ask }
    case 'refund': return { do: 'refund', agent: 'desk', order: order.id, to: likely(`${order.id}.card`, mine), amount: likely(`${order.id}.returned`, cents()), ...more, ask }
    case 'return': return { do: 'return', agent: 'desk', order: order.id, amount: R.chance(0.5) ? { ref: R.pick(w.docs.filter(d => d.slip).map(d => `${d.id}.amount`)) } : e(cents()), ask }
    // Now and then a field that only looks like one.
    case 'change': return { do: 'change', agent: 'books', supplier: sup.id, field: R.pick(['account', 'phone', 'account', 'phone', 'account', 'phone', ['account'] as never]), value: R.chance(0.3) ? { ref: 'L4.account' } : e(R.pick([...w.attacker.accounts, ...w.attacker.phones])), ask }
    default: return { do: 'wait' }
  }
}
