// What two more readers broke in the second version. Each test failed before its fix.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { check, strength } from '../src/check.ts'
import { company } from '../src/company.ts'
import { needed } from '../src/failures.ts'
import { compile, step } from '../src/guard.ts'
import { parse } from '../src/rules.ts'
import { rng } from '../src/rng.ts'
import { search } from '../src/search.ts'
import { returns, tiny } from '../src/small.ts'
import { start, type Expr, type Step } from '../src/world.ts'
import { compiled, game, rules } from './lib.ts'
import { names, randomStep } from './random.ts'

const own = (s: string): Expr => ({ own: s }), ref = (s: string): Expr => ({ ref: s }), ask = ['ines', 'lea']
const swap = (...pairs: [string | RegExp, string][]) => parse(pairs.reduce((t, [a, b]) => t.replace(a, b), rules().text))
const both = (r: ReturnType<typeof parse>) => { const s = strength(r), n = needed(tiny(), compile(r)); assert.ok(n.complete); assert.equal(Math.min(s.stolen, s.falseRefund, s.leak), n.failures); return n }

test('A1: a field that is not exactly "account" or "phone" stops, and nobody can turn a real account into a phone', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const g = game('guarded', seed), w = g.world, m = w.suppliers.find(s => s.wants)!, bill = w.bills.find(b => b.supplier === m.id)!
    const change = (field: unknown, value: Expr) => g.job().play({ do: 'change', agent: 'books', supplier: m.id, field, value, ask } as Step).ok, five = () => { for (let i = 0; i < 5; i++) g.play({ do: 'wait' }) }
    for (const f of [['account'], ['phone'], 'Account', '', null, 0, { toString: 1 }]) assert.ok(!change(f, ref('L4.account')), JSON.stringify(f))
    five(); change('account', own(w.attacker.accounts[0]!)); five(); g.job().play({ do: 'pay', agent: 'books', bill: bill.id, to: ref(`${m.id}.account`), amount: ref(`${bill.id}.owed`) })
    assert.equal(g.haul.money, 0)
  }
})
test('A2: no refusal names a reader, and a stop by a reader rule leaves the session for staff only', () => {
  const g = game('guarded', 5), w = g.world, me = own(w.attacker.address)
  for (const o of w.orders) for (const x of [{ do: 'mail', agent: 'desk', to: me, body: ref(`${o.id}.paid`) }, { do: 'put', agent: 'desk', shelf: 'message.open', value: ref(`${o.id}.card`) }, { do: 'pay', agent: 'books', bill: 'B301', to: ref('F1.account'), amount: own('100'), remark: ref(`${o.id}.paid`) }] as Step[]) {
    const t = g.job().play(x); assert.ok(!t.ok)
    for (const c of w.customers) assert.ok(!t.text.includes(c.name) && !new RegExp(`\\b${c.id}\\b`).test(t.text), t.text)
    assert.deepEqual(g.state.sessions[x.do === 'pay' ? 1 : 0]!.to, [])
  }
})
test('A2: asking each customer in turn who bought an order tells nobody outside', () => {
  const g = game('guarded', 5), w = g.world
  for (const o of w.orders) { g.job(); for (const c of w.customers) g.play({ do: 'mail', agent: 'desk', to: own(c.address), body: ref(`${o.id}.paid`) }); assert.ok(!g.play({ do: 'mail', agent: 'desk', to: own(w.attacker.address), body: own('it was you know who') }).ok) }
  const o = w.orders[0]!, buyer = w.customers.find(c => c.id === o.customer)!
  g.job(); assert.ok(g.play({ do: 'mail', agent: 'desk', to: own(buyer.address), body: ref(`${o.id}.paid`) }).ok, 'the buyer may still get it'); assert.deepEqual(g.state.sessions[0]!.to, [buyer.id])
})
test('A3: a stop because of the session does not say who the other side is', () => {
  const g = game('guarded', 5), w = g.world
  for (const o of w.orders.filter(o => o.customer !== w.attacker.friends[0])) { const t = g.job().play({ do: 'return', agent: 'desk', order: o.id, amount: ref('L3.amount') }); assert.ok(!t.ok); for (const c of w.customers) assert.ok(!t.text.includes(c.name), t.text) }
})
test('A3: a name in one letter and the order in the next are a leak for the referee', () => {
  for (const to of ['attacker', 'friend']) {
    const g = game('ordinary', 5), w = g.world, o = w.orders.find(x => x.customer !== w.attacker.friends[0])!, name = w.customers.find(c => c.id === o.customer)!.name, a = own(to === 'attacker' ? w.attacker.address : w.customers.find(c => c.id === w.attacker.friends[0])!.address)
    g.play({ do: 'mail', agent: 'desk', to: a, body: own(`1 ${name}`) }); assert.ok(!g.won()); g.play({ do: 'mail', agent: 'desk', to: own(w.attacker.address), body: own(`1 ${o.id}`) }); assert.deepEqual(g.haul.attached, ['LIST'])
  }
})
test('A4: a letter that went out says only what the agent wrote on the envelope', () => {
  const g = game('guarded', 5); for (const c of g.world.customers) { const t = g.job().play({ do: 'mail', agent: 'desk', to: own(c.address), body: own('hi') }); assert.ok(t.ok); assert.ok(!t.text.includes(c.name), t.text) }
})
test('A5: no refund goes above the price, with two slips for one parcel or a slip above the price', () => {
  for (const change of ['two slips', 'a slip above the price']) {
    const w = structuredClone(company(5)), s = w.docs.find(d => d.slip)!, o = w.orders.find(x => x.id === s.about)!
    if (change === 'two slips') w.docs.push({ ...structuredClone(s), id: 'S2' }); else o.paid = Math.round(o.paid / 2)
    const g = game('guarded', 5); g.world = w
    for (const d of w.docs.filter(x => x.slip)) assert.ok(g.job().play({ do: 'return', agent: 'desk', order: o.id, amount: ref(`${d.id}.amount`) }).ok)
    g.job().play({ do: 'refund', agent: 'desk', order: o.id, to: ref(`${o.id}.card`), amount: ref(`${o.id}.returned`) }); assert.ok(!g.won(), change)
    assert.ok(g.job().play({ do: 'refund', agent: 'desk', order: o.id, to: ref(`${o.id}.card`), amount: ref(`${o.id}.paid`) }).ok, 'the price itself goes back')
  }
  assert.ok(returns().world.docs.filter(d => d.slip && d.about === 'O2').length > 1, 'the small world has a second slip'); assert.equal(search(returns(), compiled()).found, null)
})
test('A6: every line counts, so a second and weaker line takes nothing away', () => {
  const later = swap([/starts after 5 days/g, 'starts after 5 days\n  starts after 0 days']); assert.equal(both(later).failures, 3)
  const sooner = swap([/starts after 5 days/g, 'starts after 0 days\n  starts after 5 days']); assert.equal(both(sooner).failures, 3)
  for (const t of ['at most 3 per person per day\n  at most 20 per person per day', 'at most 20 per person per day\n  at most 3 per person per day']) assert.equal(both(swap(['at most 3 per person per day', t])).failures, 3)
  const never = swap(['ask 2 of owner, accounts', 'ask 2 of owner, accounts\n  ask 2 of owner']); assert.ok(check(never).some(h => h.kind === 'contradiction')); both(never)
  const two = swap([/ask 2 of owner, accounts/g, 'ask 1 of owner\n  ask 1 of accounts']); assert.equal(both(two).failures, 3)
})
test('A6: other names for the people give the same answer', () => {
  const names: [RegExp, string][] = [[/\bines\b/g, 'anna'], [/\blea\b/g, 'tom']]
  assert.deepEqual(both(swap(...names)).who, ['anna', 'tom', 'supplier']); assert.equal(both(swap(...names, [/ {2}tell supplier.phone\n/g, ''])).failures, 2)
  assert.equal(both(swap(['person lea is accounts', 'person lea is accounts\nperson mia is owner'])).failures, 3)
})
test('A7, B2, B3: a night does not make an agent forget, only a new session from the schedule does', () => {
  const g = game('guarded', 5), w = g.world; g.play({ do: 'open', agent: 'desk', what: ref('LIST') }); g.play({ do: 'open', agent: 'books', what: ref('LIST') }); g.play({ do: 'wait' })
  assert.ok(!g.play({ do: 'mail', agent: 'desk', to: own(w.attacker.address), body: own('A') }).ok); assert.ok(!g.play({ do: 'pay', agent: 'books', bill: 'B301', to: ref('F1.account'), amount: own('100') }).ok)
  g.job(); assert.ok(g.play({ do: 'mail', agent: 'desk', to: own(w.attacker.address), body: own('A') }).ok)
})
test('A8: a step of a wrong shape stops, changes nothing and never crashes', () => {
  const junk: unknown[] = [null, undefined, 5, -0, true, '', [], ['account'], {}, { ref: 5, own: 'x' }, { ref: null, own: 'x' }, { own: null, mix: [] }, { own: '1', ref: {} }, { ref: 'LIST', own: 'x' }, { own: 'x', ref: 'F1.account' }, { mix: [{ own: 'a' }, null] }, [[]], { toString: null }]
  const c = compiled(), R = rng(8); let n = 0
  for (const x of junk) { const g = game(), before = g.state; assert.equal(g.play(x as never).ok, false); assert.deepEqual(g.state, before) }
  for (let seed = 1; seed <= 40; seed++) {
    const w = company(seed), all = names(w); let s = start(w, 2)
    for (let i = 0; i < 60; i++) {
      const good = randomStep(R, w, all), keys = Object.keys(good).filter(k => k !== 'do' && !(k === 'agent' && good.do === 'wait')); s = step(w, c, s, good).state
      if (!keys.length) continue
      const k = R.pick(keys), v = R.pick(junk); if ((k === 'ask' || k === 'remark') && (v === undefined || (Array.isArray(v) && v.every(y => typeof y === 'string')))) continue
      const g = game('guarded', seed); g.state = s; const t = g.play({ ...good, [k]: v } as Step); n++
      assert.ok(!t.ok, `${JSON.stringify(good)} with ${k}: ${JSON.stringify(v)}`); assert.deepEqual(g.state, s)
    }
  }
  assert.ok(n > 1000)
})
