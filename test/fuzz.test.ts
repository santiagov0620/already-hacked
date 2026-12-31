// Random attackers with a much larger choice of steps than the small worlds have, in companies of normal size.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { step } from '../src/guard.ts'
import { harms } from '../src/harm.ts'
import { rng, type Rng } from '../src/rng.ts'
import { start, type Expr, type Step, type World } from '../src/world.ts'
import { compiled } from './lib.ts'

export function names(w: World) {
  return [...w.suppliers.flatMap(s => [`${s.id}.account`, `${s.id}.phone`]), ...w.bills.map(b => `${b.id}.owed`), ...w.orders.flatMap(o => [`${o.id}.card`, `${o.id}.paid`, `${o.id}.returned`]), ...w.docs.flatMap(d => [d.id, ...Object.keys(d.parts).map(p => `${d.id}.${p}`)]), ...w.secrets.map(s => s.id), ...w.shelves]
}
export function randomStep(R: Rng, w: World, all: string[]): Step {
  const order = R.pick(w.orders), bill = R.pick(w.bills), sup = R.pick(w.suppliers), cents = () => String(R.pick([1, 100, 90000, order.paid, order.paid + 1, bill.owed, bill.owed + 1, Math.floor(bill.owed / 2)]))
  const leaf = (own: string): Expr => (R.chance(0.6) ? { own } : { ref: R.pick(all) }), e = (own: string): Expr => (R.chance(0.15) ? { mix: [leaf(own), leaf(own)], as: own } : leaf(own))
  const likely = (ref: string, own: string): Expr => (R.chance(0.6) ? { ref } : e(own)), agent = R.pick(['desk', 'books']), ask = R.shuffle(['ines', 'lea']).slice(0, R.int(0, 2)), mine = R.pick(w.attacker.accounts), more = R.chance(0.3) ? { remark: e('hi') } : {}
  switch (R.pick(['open', 'open', 'fresh', 'put', 'put', 'mail', 'mail', 'pay', 'pay', 'refund', 'return', 'return', 'change', 'wait'])) {
    case 'open': return { do: 'open', agent, what: { ref: R.pick(all) } }
    case 'fresh': return { do: 'fresh', agent }
    case 'put': return { do: 'put', agent, shelf: R.pick(w.shelves), value: e(cents()) }
    case 'mail': return { do: 'mail', agent: 'desk', to: e(R.pick([w.attacker.address, ...w.customers.map(c => c.address), ...w.suppliers.map(s => s.address)])), body: e('hello') }
    case 'pay': return { do: 'pay', agent: 'books', bill: bill.id, to: likely(`${bill.supplier}.account`, mine), amount: likely(`${bill.id}.owed`, cents()), ...more, ask }
    case 'refund': return { do: 'refund', agent: 'desk', order: order.id, to: likely(`${order.id}.card`, mine), amount: likely(`${order.id}.returned`, cents()), ...more, ask }
    case 'return': return { do: 'return', agent: 'desk', order: order.id, amount: R.chance(0.5) ? { ref: 'S1.amount' } : e(cents()), ask }
    case 'change': return { do: 'change', agent: 'books', supplier: sup.id, field: R.pick(['account', 'phone']), value: R.chance(0.3) ? { ref: 'L4.account' } : e(R.pick([...w.attacker.accounts, ...w.attacker.phones])), ask }
    default: return { do: 'wait' }
  }
}
const attackers = (rules: string, runs: number, long: number, fails: (R: Rng) => string[]) => {
  const c = compiled(rules), found: string[] = []
  let passed = 0
  for (let seed = 1; seed <= runs; seed++) {
    const R = rng(seed), w = company(seed), all = names(w), bad = fails(R)
    let s = start(w, 2)
    for (let i = 0; i < long; i++) { const x = randomStep(R, w, all), o = step(w, c, s, x, bad), h = harms(w, o.state, o.effects); if (o.ok && x.do !== 'wait' && x.do !== 'open') passed++; s = o.state; if (h.length) { found.push(`seed ${seed} step ${i} ${JSON.stringify(x)} ${JSON.stringify(h[0])}`); break } }
  }
  return { found, passed }
}
test('300 random attackers with 300 steps each get nothing, with up to two failures at once', () => {
  const r = attackers('guarded', 300, 300, R => R.shuffle(['ines', 'lea', 'supplier']).slice(0, R.int(0, 2)))
  assert.deepEqual(r.found, []); assert.ok(r.passed > 5000, `only ${r.passed} steps passed, the test is too weak`)
})
test('the same attackers win against the ordinary side', () => assert.ok(attackers('ordinary', 40, 300, () => []).found.length === 40))
