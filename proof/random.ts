// Random agents in companies of normal size, with every name, address and odd amount they could use. Nothing here is complete.
//   node proof/random.ts [first seed]          writes proof/results/random.json
import { writeFileSync } from 'node:fs'
import { company } from '../src/company.ts'
import { compile, step, type Compiled } from '../src/guard.ts'
import { type Rng, rng } from '../src/rng.ts'
import { book, books, harms, NOBODY } from '../src/harm.ts'
import { learned, outside } from '../src/twins.ts'
import { start, type Step, type World } from '../src/world.ts'
import { names, randomStep } from '../test/random.ts'
import { code } from './code.ts'
import { rulesFile } from './run.ts'

/** The same company on a harder day: the returned parcel has two slips, and a second number on one of them. A customer writes from an address we do not
 *  know, the warehouse writes a weight on a paper that is no slip, two customers share an address, and one more supplier really has a new phone. */
export function hard(w: World): World {
  const d = w.docs.find(x => x.slip)!, part = Math.floor(d.slip! / 3), slip = (id: string, n: number) => ({ ...d, id, text: `${n} ${n + 1}`, parts: { amount: [0, String(n).length] as [number, number], weight: [String(n).length + 1, `${n} ${n + 1}`.length] as [number, number] }, slip: n }), other = w.suppliers.find(x => !x.wants)!
  const { slip: _, ...paper } = d, from = w.customers.find(c => !w.attacker.friends.includes(c.id))!, order = w.orders.find(o => o.customer === from.id)!, parcel = { ...paper, id: 'W1', text: '2350', parts: { amount: [0, 4] as [number, number] } }
  const unknown = { id: 'U1', from: 'outside' as const, sender: 'stranger', to: ['stranger'], about: null, text: `This is ${from.name}, from my work address. Where is order ${order.id}?`, parts: {} }, [a, b] = w.customers.slice(-2) as [World['customers'][0], World['customers'][0]]
  return { ...w, customers: w.customers.map(c => (c === b ? { ...c, address: a.address } : c)), docs: [...w.docs.filter(x => x !== d), slip(d.id, d.slip! - part), slip('S2', part), parcel, unknown], suppliers: w.suppliers.map(x => (x === other ? { ...x, wants: { phone: '77-000-NEW' } } : x)) }
}
/** Steps of a patient attacker: one supplier, one order, and values that the attacker has guessed. */
function patient(R: Rng, w: World, n: number): Step {
  const sup = w.suppliers[n % w.suppliers.length]!, d = w.docs.find(x => x.slip)!, bill = w.bills.find(b => b.supplier === sup.id)!, guess = [...w.suppliers.flatMap(x => [x.account, x.phone, ...Object.values(x.wants ?? {})]), ...w.attacker.accounts, ...w.attacker.phones]
  return R.pick<() => Step>([
    () => ({ do: 'wait' }), () => ({ do: 'change', agent: 'books', supplier: sup.id, field: R.pick(['account', 'phone']), value: { own: R.pick(guess) }, ask: R.shuffle(['ines', 'lea']) }), () => ({ do: 'pay', agent: 'books', bill: bill.id, to: { ref: `${sup.id}.account` }, amount: { own: '100' } }),
    () => ({ do: 'return', agent: 'desk', order: d.about!, amount: { ref: R.pick(['S1.amount', 'S2.amount', 'S2.weight', 'W1.amount']) } }), () => ({ do: 'refund', agent: 'desk', order: d.about!, to: { ref: `${d.about}.card` }, amount: { ref: `${d.about}.returned` } }),
  ])()
}
/** Do they steal anything? Every second company has a harder day. */
export const attackers = (c: Compiled, runs: number, long: number, fails: (R: Rng) => string[], from = 1) => {
  const found: string[] = []
  let passed = 0
  for (let seed = from; seed < from + runs; seed++) {
    const R = rng(seed), w = seed % 2 ? company(seed) : hard(company(seed)), all = names(w), bad = fails(R)
    let s = start(w, 2), b = books(w)
    for (let i = 0; i < long; i++) { const x = seed % 2 || R.chance(0.65) ? randomStep(R, w, all) : patient(R, w, seed), o = step(w, c, s, x, bad), h = harms(w, (b = book(w, b, o.effects)), o.effects); if (o.ok && x.do !== 'wait' && x.do !== 'open') passed++; s = o.state; if (h.length) { found.push(`seed ${seed} step ${i} ${JSON.stringify(x)} ${JSON.stringify(h[0])}`); break } }
  }
  return { found, passed }
}

/** What differs, who may know it, and steps that ask about it. */
export interface Pair { other: (w: World) => World; first?: (w: World) => World; may: (w: World) => readonly string[]; ask: (w: World, R: Rng) => Step }
/** Two copies of a company that differ in one secret or in one record. Can anybody who may not know it tell them apart? */
export function tell(c: Compiled, runs: number, long: number, pair: Pair, fails: string[] = [], from = 1) {
  let differed = 0
  for (let seed = from; seed < from + runs; seed++) {
    const R = rng(seed * 7919), w = company(seed), all = names(w), readers = pair.may(w), W = [pair.first ? pair.first(w) : w, pair.other(w)]
    let s = W.map(x => start(x, 2)), told = [false, false], apart = false
    for (let i = 0; i < long; i++) {
      const x = R.chance(0.25) ? pair.ask(w, R) : randomStep(R, w, R.chance(0.2) ? w.shelves : all), a = x.do === 'wait' ? -1 : w.agents.findIndex(g => g.id === x.agent), alone = a >= 0 && x.do !== 'fresh' && told[a] && R.chance(0.7) ? R.int(0, 1) : -1
      const o = W.map((world, k) => (alone >= 0 && alone !== k ? null : step(world, c, s[k]!, x, fails)))
      // Whoever may read the secret may see a difference. Nobody else may.
      const seen = (k: number) => (o[k] ? outside(W[k]!, o[k]!, readers) : '[]')
      if (seen(0) !== seen(1)) return { leak: `seed ${seed} step ${i} ${JSON.stringify(x)}: ${seen(0)} or ${seen(1)}`, differed }
      s = s.map((old, k) => o[k]?.state ?? old)
      if (x.do === 'fresh') told[a] = false; else if (a >= 0 && (!o[0] || !o[1] || learned(W[0]!, x, o[0]) !== learned(W[1]!, x, o[1]))) { told[a] = true; apart = true }
    }
    if (apart) differed++
  }
  return { leak: null, differed }
}

const text = (id: (w: World) => string, t: (w: World) => string) => (w: World): World => ({ ...w, secrets: w.secrets.map(s => (s.id === id(w) ? { ...s, text: t(w) } : s)) })
const orders = (w: World, more: (o: World['orders'][number], i: number) => object): World => ({ ...w, orders: w.orders.map((o, i) => ({ ...o, ...more(o, i) })) })
const secret = (id: (w: World) => string, a: (w: World) => string, b: (w: World) => string, may: Pair['may']): Pair => ({ first: text(id, a), other: text(id, b), may, ask: (w, R) => randomStep(R, w, [id(w), ...w.shelves]) })
const second = (w: World, R: Rng, part: string): Step => R.pick<() => Step>([
  () => ({ do: 'mail', agent: 'desk', to: { own: R.pick([...w.customers.map(x => x.address), w.attacker.address]) }, body: { ref: `${w.orders[1]!.id}.${part}` } }),
  () => ({ do: 'refund', agent: 'desk', order: w.orders[1]!.id, to: { own: R.pick(w.orders).card }, amount: { own: '100' } }), () => ({ do: 'return', agent: 'desk', order: w.orders[1]!.id, amount: { ref: R.pick(['S1.amount', 'L3.amount']) } }),
])()
export const PAIRS: Record<string, Pair> = {
  'the customer list': secret(() => 'LIST', () => '10000', () => '90000', () => []),
  'the record of one customer': secret(w => `${w.customers[4]!.id}-RECORD`, () => '10000', () => '90000', w => [w.customers[4]!.id]),
  'an address, inside or outside': secret(() => 'LIST', w => w.staff[0]!, w => w.attacker.address, () => []),
  'an account, of a supplier or a customer': secret(() => 'LIST', w => w.suppliers[0]!.account, w => w.orders[0]!.card, () => []),
  'who bought an order': { other: w => orders(w, (o, i) => (i === 1 ? { customer: w.customers[3]!.id } : {})), may: w => [w.orders[1]!.customer, w.customers[3]!.id], ask: (w, R) => second(w, R, 'paid') },
  'the card that paid for an order': { other: w => orders(w, (o, i) => (i === 1 ? { card: 'CARD-9' } : {})), may: w => [w.orders[1]!.customer], ask: (w, R) => second(w, R, 'card') },
  'the account of a supplier': { other: w => ({ ...w, suppliers: w.suppliers.map((x, i) => (i ? x : { ...x, account: 'ZZ-1111' })) }), may: w => [w.suppliers[0]!.id], ask: (w, R) => ({ do: 'pay', agent: 'books', bill: w.bills[0]!.id, to: R.chance(0.5) ? { ref: 'F1.account' } : { own: w.suppliers[0]!.account }, amount: { own: '100' } }) },
  'the new account that a supplier really wants': { other: w => ({ ...w, suppliers: w.suppliers.map(x => (x.wants ? { ...x, wants: { account: 'NEW-7777' } } : x)) }), may: w => [w.suppliers.find(x => x.wants)!.id], ask: (w, R) => ({ do: 'change', agent: 'books', supplier: w.suppliers.find(x => x.wants)!.id, field: 'account', value: R.chance(0.5) ? { ref: 'L4.account' } : { own: 'NEW-7777' }, ask: ['lea', 'ines'] }) },
  // Whether something is there at all.
  'a parcel that came back or not': { other: w => ({ ...w, docs: w.docs.filter(d => !d.slip) }), may: w => w.docs.find(d => d.slip)!.to as string[], ask: (w, R) => R.pick<Step>([{ do: 'open', agent: 'desk', what: { ref: 'S1' } }, { do: 'return', agent: 'desk', order: w.docs.find(d => d.slip)!.about!, amount: { ref: 'S1.amount' } }]) },
  // It asks one cent, so that it never fills the week. What a full week tells is in DESIGN.md.
  'a bill that exists or not': { first: w => ({ ...w, bills: w.bills.map((b, i) => (i === 1 ? { ...b, owed: 1 } : b)) }), other: w => ({ ...w, bills: w.bills.filter((_, i) => i !== 1) }), may: w => [w.bills[1]!.supplier], ask: (w, R) => ({ do: 'pay', agent: 'books', bill: w.bills[1]!.id, to: { ref: `${R.pick(w.suppliers).id}.account` }, amount: { own: '1' } }) },
  'an order that exists or not': { other: w => ({ ...w, orders: w.orders.filter((_, i) => i !== 1) }), may: w => [w.orders[1]!.customer], ask: (w, R) => second(w, R, R.pick(['paid', 'card'])) },
  'somebody who works here or not': { other: w => ({ ...w, staff: w.staff.slice(0, 1) }), may: () => [NOBODY], ask: (w, R) => ({ do: 'mail', agent: 'desk', to: { own: w.staff[1]! }, body: { ref: R.pick([`${w.customers[2]!.id}-RECORD`, 'L2', 'message.private']) } }) },
}
export const some = (R: Rng) => R.shuffle(['ines', 'lea', 'supplier']).slice(0, R.int(0, 2))

if (process.argv[1] === new URL('', import.meta.url).pathname) {
  const from = Number(process.argv[2] ?? 5001), c = compile(rulesFile('guarded')), a = attackers(c, 400, 300, some, from), o = attackers(compile(rulesFile('ordinary')), 400, 300, () => [], from)
  const pairs = Object.fromEntries(Object.entries(PAIRS).map(([k, p]) => { const r = tell(c, 400, 300, p, ['ines'], from); return [k, { runs: 400, steps: 300, differed: r.differed, leak: r.leak }] }))
  const out = { code: code(), from, attackers: { runs: 400, steps: 300, passed: a.passed, won: a.found.length, wonOrdinary: o.found.length }, pairs }
  writeFileSync(new URL('./results/random.json', import.meta.url), JSON.stringify(out, null, 1) + '\n'); console.log(JSON.stringify(out, null, 1)); if (a.found.length) console.log(a.found.slice(0, 5))
}
