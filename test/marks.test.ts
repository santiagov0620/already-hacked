// Asking counts as reading. Two companies differ in one thing that only some may know: a secret, a bill, an account, a card, a letter.
// The same random steps run in both. If an agent ever gets a different answer, its session has to say so from then on.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { step } from '../src/guard.ts'
import { rng } from '../src/rng.ts'
import { learned } from '../src/twins.ts'
import { start, type World } from '../src/world.ts'
import { compiled } from './lib.ts'
import { names, randomStep } from './random.ts'

const THINGS: Record<string, { may: (w: World) => readonly string[]; change: (w: World) => void }> = {
  'the customer list': { may: () => [], change: w => { w.secrets[0]!.text = w.staff[0]! } },
  'a customer record': { may: w => [w.customers[2]!.id], change: w => { w.secrets[3]!.text = '90000' } },
  'what a bill asks': { may: w => [w.bills[0]!.supplier], change: w => { w.bills[0]!.owed += 4321 } },
  'the account of a supplier': { may: () => ['F1'], change: w => { w.suppliers[0]!.account = 'ZZ-1111' } },
  'the phone of a supplier': { may: () => ['F1'], change: w => { w.suppliers[0]!.phone = 'ZZ-2222' } },
  'the card of a customer': { may: w => [w.orders[1]!.customer], change: w => { w.orders[1]!.card = 'CARD-9' } },
  'what an order cost': { may: w => [w.orders[1]!.customer], change: w => { w.orders[1]!.paid += 100 } },
  'the letter of a customer': { may: w => w.docs[1]!.to as string[], change: w => { w.docs[1]!.text = w.suppliers[0]!.account } },
}
for (const [what, { may, change }] of Object.entries(THINGS)) test(`an answer that depends on ${what} marks the session`, () => {
  const c = compiled(); let differed = 0
  for (let seed = 1; seed <= 250; seed++) {
    const R = rng(seed * 101), a = company(seed), b = structuredClone(a), all = names(a), allowed = may(a); change(b)
    let s = [start(a, 2), start(b, 2)]
    for (let i = 0; i < 250; i++) {
      const x = randomStep(R, a, all), o = [a, b].map((w, k) => step(w, c, s[k]!, x, seed % 2 ? ['ines'] : []))
      s = o.map(r => r.state)
      if (x.do === 'wait' || x.do === 'fresh' || learned(a, x, o[0]!) === learned(b, x, o[1]!)) continue
      differed++
      for (const t of s) { const to = t.sessions[a.agents.findIndex(g => g.id === x.agent)]!.to; assert.ok(to !== '*' && to.every(p => allowed.includes(p)), `seed ${seed} step ${i} ${JSON.stringify(x)}\n${learned(a, x, o[0]!)}\n${learned(b, x, o[1]!)}\nsession ${JSON.stringify(to)}`) }
      break
    }
  }
  assert.ok(differed > 25, `only ${differed} runs got a different answer, the test is too weak`)
})
