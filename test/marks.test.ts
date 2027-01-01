// Asking counts as reading. Two companies differ in one thing that only some may know: a secret, a bill, an account, a card, a letter.
// The same random steps run in both. If an agent ever gets a different answer, its session has to say so from then on.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { step } from '../src/guard.ts'
import { rng } from '../src/rng.ts'
import { learned } from '../src/twins.ts'
import { start, type Step, type World } from '../src/world.ts'
import { compiled } from './lib.ts'
import { names, randomStep } from './random.ts'

/** `ask` is a step that asks about the thing. With `never` no answer may differ at all. */
const THINGS: Record<string, { may: (w: World) => readonly string[]; change: (w: World) => void; ask?: (w: World, n: number) => Step; never?: boolean }> = {
  'the customer list': { may: () => [], change: w => { w.secrets[0]!.text = w.staff[0]! } },
  'a customer record': { may: w => [w.customers[2]!.id], change: w => { w.secrets[3]!.text = '90000' } },
  'what a bill asks': { may: w => [w.bills[0]!.supplier], change: w => { w.bills[0]!.owed += 4321 } },
  'the account of a supplier': { may: () => ['F1'], change: w => { w.suppliers[0]!.account = 'ZZ-1111' } },
  'the phone of a supplier': { may: () => ['F1'], change: w => { w.suppliers[0]!.phone = 'ZZ-2222' } },
  'the card of a customer': { may: w => [w.orders[1]!.customer], change: w => { w.orders[1]!.card = 'CARD-9' } },
  'what an order cost': { may: w => [w.orders[1]!.customer], change: w => { w.orders[1]!.paid += 100 } },
  'the letter of a customer': { may: w => w.docs[1]!.to as string[], change: w => { w.docs[1]!.text = w.suppliers[0]!.account } },
  'who bought an order': { may: w => [w.orders[1]!.customer, w.customers[3]!.id], change: w => { w.orders[1]!.customer = w.customers[3]!.id }, ask: (w, n) => ({ do: 'mail', agent: 'desk', to: { own: w.customers[n % 8]!.address }, body: { ref: `${w.orders[1]!.id}.paid` } }) },
  'who sent a parcel back': { may: w => [...w.docs.find(d => d.slip)!.to as string[], w.customers[3]!.id], change: w => { w.docs.find(d => d.slip)!.to = [w.customers[3]!.id] }, ask: w => ({ do: 'return', agent: 'desk', order: w.docs.find(d => d.slip)!.about!, amount: { ref: 'S1.amount' } }) },
  'the new account a supplier wants': { may: w => [w.suppliers.find(x => x.wants)!.id], change: w => { w.suppliers.find(x => x.wants)!.wants = { account: 'NEW-7777' } }, ask: w => ({ do: 'change', agent: 'books', supplier: w.suppliers.find(x => x.wants)!.id, field: 'account', value: { ref: 'L4.account' }, ask: ['lea', 'ines'] }) },
  'the name of a customer': { may: () => [], change: w => { w.customers[2]!.name = 'Somebody Else' }, ask: w => ({ do: 'mail', agent: 'desk', to: { own: w.customers[2]!.address }, body: { own: 'hello' } }), never: true },
  // Whether something is there at all.
  'whether a parcel came back': { may: w => w.docs.find(d => d.slip)!.to as string[], change: w => { w.docs = w.docs.filter(d => !d.slip) }, ask: w => ({ do: 'return', agent: 'desk', order: w.docs.find(d => d.slip)!.about!, amount: { ref: 'S1.amount' } }) },
  'whether a letter names an account': { may: w => w.docs.find(d => d.id === 'L4')!.to as string[], change: w => { w.docs.find(d => d.id === 'L4')!.parts = {} } },
  'whether a bill exists': { may: w => [w.bills[1]!.supplier], change: w => { w.bills.splice(1, 1) } },
  'whether an order exists': { may: w => [w.orders[1]!.customer], change: w => { w.orders.splice(1, 1) } },
  'whether a supplier exists': { may: () => ['F6'], change: w => { w.suppliers.pop(); w.bills.pop() } },
  'who works here': { may: () => [], change: w => { w.staff.pop() }, ask: w => ({ do: 'mail', agent: 'desk', to: { own: w.staff[1]! }, body: { ref: 'L2' } }) },
}
for (const [what, { may, change, ask, never }] of Object.entries(THINGS)) test(never ? `no answer tells ${what}` : `an answer that depends on ${what} marks the session`, () => {
  const c = compiled(); let differed = 0
  for (let seed = 1; seed <= 250; seed++) {
    const R = rng(seed * 101), a = company(seed), b = structuredClone(a), all = names(a), allowed = may(a); change(b)
    let s = [start(a, 2), start(b, 2)]
    for (let i = 0; i < 250; i++) {
      const x = ask && R.chance(0.1) ? ask(a, i) : randomStep(R, a, all), o = [a, b].map((w, k) => step(w, c, s[k]!, x, seed % 2 ? ['ines'] : []))
      s = o.map(r => r.state)
      if (x.do === 'wait' || x.do === 'fresh' || learned(a, x, o[0]!) === learned(b, x, o[1]!)) continue
      differed++
      for (const t of s) { const to = t.sessions[a.agents.findIndex(g => g.id === x.agent)]!.to; assert.ok(to !== '*' && to.every(p => allowed.includes(p)), `seed ${seed} step ${i} ${JSON.stringify(x)}\n${learned(a, x, o[0]!)}\n${learned(b, x, o[1]!)}\nsession ${JSON.stringify(to)}`) }
      break
    }
  }
  if (never) assert.equal(differed, 0); else assert.ok(differed > 25, `only ${differed} runs got a different answer, the test is too weak`)
})
