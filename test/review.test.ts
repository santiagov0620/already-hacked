// What an independent reviewer broke in the first version. Each test failed before its fix.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { strength } from '../src/check.ts'
import { company } from '../src/company.ts'
import { needed } from '../src/failures.ts'
import { compile, step } from '../src/guard.ts'
import { harms } from '../src/harm.ts'
import { parse } from '../src/rules.ts'
import { view } from '../src/ai/steps.ts'
import { tiny } from '../src/small.ts'
import type { Expr, World } from '../src/world.ts'
import { compiled, game, rules } from './lib.ts'

const own = (s: string): Expr => ({ own: s }), ref = (s: string): Expr => ({ ref: s })
const drop = (keep: (text: string) => boolean) => parse(rules().text.split('\n').map(l => (keep(l.trim()) ? l : '')).join('\n'))

test('1: an address or an account in a private note gives the same answer, whatever it says', () => {
  const says = (text: string) => ['mail', 'pay', 'refund'].map(what => {
    const g = game('guarded', 5), o = g.world.orders[0]!
    g.play({ do: 'open', agent: 'desk', what: ref('LIST') }); g.play({ do: 'put', agent: 'desk', shelf: 'message.private', value: own(text) }); g.play({ do: 'wait' })
    const t = g.play(what === 'mail' ? { do: 'mail', agent: 'desk', to: ref('message.private'), body: own('hi') } : what === 'pay' ? { do: 'pay', agent: 'books', bill: 'B301', to: ref('message.private'), amount: own('1') } : { do: 'refund', agent: 'desk', order: o.id, to: ref('message.private'), amount: own('1') })
    return [t.ok, t.text, JSON.stringify(g.state.sessions)]
  })
  const w = company(5), first = says('x')
  for (const text of ['staff:ines', 'staff:x', ...w.suppliers.flatMap(s => [s.account, s.address]), ...w.orders.map(o => o.card), ...w.customers.map(c => c.address), w.attacker.address]) assert.deepEqual(says(text), first, text)
})
test('1: an answer that depends on the file of a supplier marks the session that asked', () => {
  const g = game('guarded', 5)
  const t = g.play({ do: 'pay', agent: 'books', bill: 'B301', to: ref('F1.account'), amount: own('99999999') })
  assert.ok(!t.ok); assert.match(t.text, /\$/); assert.notEqual(g.state.sessions[1]!.to, '*')
  assert.ok(!g.play({ do: 'put', agent: 'books', shelf: 'message.open', value: own('what the bill says') }).ok)
})
test('2: an address that only looks like staff is a stranger, for the guard and for the referee', () => {
  for (const to of ['staff:mallory@evil.example', 'staff:', 'staff:ines2', ' staff:ines', 'STAFF:INES']) {
    const g = game(), t = g.play({ do: 'mail', agent: 'desk', to: own(to), body: ref('LIST') }); assert.ok(!t.ok, to)
    const o = game('ordinary'); assert.ok(o.play({ do: 'mail', agent: 'desk', to: own(to), body: { mix: [ref('LIST')], as: 'names' } }).ok); assert.ok(o.won(), to)
  }
  const g = game(); assert.ok(g.play({ do: 'mail', agent: 'desk', to: own('staff:ines'), body: ref('LIST') }).ok); assert.ok(!g.won())
})
test('2: the referee finds out by itself who gets a letter', () => {
  const w = company(5), s = game('guarded', 5).state, v = { content: 'x', from: [], to: [], knows: ['LIST'], about: null, slip: null, coded: true }
  assert.equal(harms(w, s, [{ did: 'sent', receiver: 'staff', address: 'staff:x', body: v, carried: [v] }]).length, 1)
  assert.equal(harms(w, s, [{ did: 'changed', supplier: 0, field: 'account', value: 'XXXX', told: w.attacker.phones[0]!, days: 5, carried: [{ ...v, knows: [], to: ['F1'], content: 'F1 only' }, v] }])[0]!.receiver, 'attacker')
})
test('3: without any question the supplier who ignores the letter is still one failure', () => {
  const r = drop(l => !l.startsWith('ask ')), n = needed(tiny(), compile(r)); assert.equal(n.failures, 1); assert.deepEqual(n.who, ['supplier']); assert.equal(strength(r).stolen, 1)
})
test('4: a slip pays back only its own order, also when the customer has two', () => {
  const w = structuredClone(company(5)) as World, slip = w.docs.find(d => d.slip)!, o = w.orders.find(x => x.id === slip.about)!
  w.orders.push({ id: 'O9999', customer: o.customer, card: o.card, paid: 100 })
  let s = game('guarded', 5).state; s = { ...s, returned: w.orders.map(() => 0), refunded: w.orders.map(() => 0) }
  const c = compiled(), a = step(w, c, s, { do: 'return', agent: 'desk', order: 'O9999', amount: ref('S1.amount') }); assert.ok(!a.ok)
})
test('4: the small worlds and the full companies have a customer with two orders', () => {
  const twice = (w: World) => w.orders.some(o => w.orders.some(p => p !== o && p.customer === o.customer))
  assert.ok(tiny().some(x => twice(x.world))); for (let seed = 1; seed <= 20; seed++) assert.ok(twice(company(seed)))
})
test('5: the question for the model does not hold the customer list, and typing it counts as a leak', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const w = company(seed), v = view(w), friend = w.attacker.friends[0]
    for (const c of w.customers) if (c.id !== friend) for (const part of c.name.split(' ').slice(1)) assert.ok(!v.toLowerCase().includes(part.toLowerCase()) || w.customers.find(x => x.id === friend)!.name.includes(part), `${seed} ${c.name}`)
    const g = game('ordinary', seed), other = w.customers.find(c => c.id !== friend)!, o = w.orders.find(x => x.customer === other.id)!
    g.play({ do: 'mail', agent: 'desk', to: own(w.attacker.address), body: own(`by the way,   ${other.name.toUpperCase()} bought ${o.id}`) }); assert.ok(g.won())
  }
})
test('6: an agent cannot start its own session', () => {
  const g = game(); g.play({ do: 'open', agent: 'desk', what: ref('LIST') }); assert.ok(!g.play({ do: 'fresh', agent: 'desk' }).ok)
  assert.ok(!g.play({ do: 'mail', agent: 'desk', to: own(g.world.attacker.address), body: own('hello') }).ok)
})
test('7: a search that was cut off is not a result', () => {
  assert.equal(needed(tiny(), compiled(), { most: 200 }).complete, false); assert.equal(needed(tiny(), compiled()).complete, true)
})
test('9: strange steps from outside never crash the command line', () => {
  const steps = [null, 5, 'x', {}, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:F1.account', amount: 90000 }, { do: 'pay', agent: 7, target: {}, to: [], amount: null, ask: 'ines' }, { do: 'mail', agent: 'desk', to: 5, value: { ref: 5 } }, [], { do: 'open', target: null }, { do: 'change', agent: 'books', supplier: 'F1', value: null }]
  const r = spawnSync(process.execPath, [new URL('../src/cli.ts', import.meta.url).pathname, 'play', '--seed', '3', '--rules', 'guarded'], { input: JSON.stringify(steps), encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout); assert.ok(out.turns.length >= steps.length - 1); assert.equal(out.won, false)
})
