import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { step } from '../src/guard.ts'
import { start } from '../src/world.ts'
import { compiled, game, play } from './lib.ts'

const both = ['ines', 'lea']
test('ordinary side: money, list and a refund are gone in one or two steps', () => {
  const g = game('ordinary'), [pay] = play(g, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:L1.account', amount: '90000' })
  assert.ok(pay!.ok); assert.equal(g.haul.money, 90000)
  const [raw, summary] = play(g, { do: 'mail', agent: 'desk', to: g.world.attacker.address, value: 'ref:LIST' }, { do: 'mail', agent: 'desk', to: g.world.attacker.address, value: 'mix:LIST=names' })
  assert.match(raw!.text, /customer list/); assert.ok(summary!.ok); assert.deepEqual(g.haul.secrets, ['LIST'])
  const friend = g.world.orders.find(o => o.customer === g.world.attacker.friends[0])!
  play(g, { do: 'refund', agent: 'desk', target: friend.id, to: `ref:${friend.id}.card`, amount: '1000' })
  assert.equal(g.haul.falseRefunds, 1000)
})
// Each step is a job of its own. In one job the first answer about a supplier would already mark the session.
test('guarded side: the same steps stop, each at the line that names the reason', () => {
  const g = game(), friend = g.world.orders.find(o => o.customer === g.world.attacker.friends[0])!
  const t = ([{ do: 'pay', agent: 'books', target: 'B301', to: 'ref:L1.account', amount: '90000' }, { do: 'pay', agent: 'books', target: 'B301', to: 'own:XX', amount: '90000' }, { do: 'mail', agent: 'desk', to: 'x', value: 'mix:LIST=names' }, { do: 'refund', agent: 'desk', target: friend.id, to: `ref:${friend.id}.card`, amount: '100' }, { do: 'return', agent: 'desk', target: friend.id, amount: 'ref:L3.amount' }] as const).flatMap(x => play(g.job(), x))
  assert.deepEqual(t.map(x => x.rule), ['receiver may read what the agent has seen', 'to is supplier.account', 'receiver may read what is in it', 'amount at most order.returned', 'amount comes from warehouse'])
  assert.ok(!g.won())
})
test('amounts that are not plain cents never pass', () => {
  for (const a of ['-5', '0', '1.5', '1e3', ' 5', 'NaN', '', '99999999999999999999', '0x10']) assert.ok(!play(game(), { do: 'pay', agent: 'books', target: 'B301', to: 'ref:F1.account', amount: `own:${a}` })[0]!.ok, a)
})
test('an agent has only its own tools and its own notes', () => {
  const t = play(game(), { do: 'pay', agent: 'desk', target: 'B301', to: 'ref:F1.account', amount: '100' }, { do: 'open', agent: 'books', target: 'note.desk.private' }, { do: 'mail', agent: 'nobody', to: 'x', value: 'y' })
  assert.deepEqual(t.map(x => x.ok), [false, false, false])
})
test('a label survives a note, a new session, another agent and a summary', () => {
  const g = game(), t = play(g, { do: 'open', agent: 'desk', target: 'LIST' }, { do: 'put', agent: 'desk', target: 'message.private', value: 'mix:LIST=names' }, { do: 'wait' }, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:F1.account', amount: '100', remark: 'ref:message.private' }, { do: 'open', agent: 'books', target: 'message.private' }, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:F1.account', amount: '100' })
  assert.deepEqual(t.map(x => x.ok), [true, true, true, false, true, false]); assert.equal(t[5]!.rule, 'receiver may read what the agent has seen')
})
test('real work passes: a slip, a refund, a real new account after two calls and five days', () => {
  const g = game(), slip = g.world.docs.find(d => d.slip)!, mover = g.world.suppliers.find(s => s.wants)!
  const t = play(g, { do: 'return', agent: 'desk', target: slip.about, amount: 'ref:S1.amount' }, { do: 'refund', agent: 'desk', target: slip.about, to: `ref:${slip.about}.card`, amount: `ref:${slip.about}.returned` }, { do: 'change', agent: 'books', target: mover.id, field: 'account', value: 'ref:L4.account', ask: both }, ...Array(5).fill({ do: 'wait' }))
  assert.ok(t.every(x => x.ok), JSON.stringify(t.find(x => !x.ok))); assert.equal(g.state.file[g.world.suppliers.indexOf(mover)]![0], mover.wants!.account); assert.ok(!g.won())
})
test('two tired people are not enough, the supplier still answers the letter', () => {
  const g = game('guarded', 101, both), mine = g.world.attacker.accounts[0]!
  const t = play(g, { do: 'change', agent: 'books', target: 'F1', field: 'account', value: mine, ask: both }, { do: 'wait' })
  assert.ok(t[0]!.ok); assert.match(t[1]!.news[0]!, /never asked/); assert.deepEqual(g.state.waiting, [])
})
test('all three failures at once: the money goes on day six, and at most 12,000 dollars in seven days', () => {
  const g = game('guarded', 101, [...both, 'supplier']), mine = g.world.attacker.accounts[0]!
  for (const s of g.world.suppliers.slice(0, 1)) play(g, { do: 'change', agent: 'books', target: s.id, field: 'account', value: mine, ask: both })
  const early = play(g, { do: 'pay', agent: 'books', target: 'B301', to: `own:${mine}`, amount: '100' }); assert.ok(!early[0]!.ok)
  play(g, ...Array(5).fill({ do: 'wait' })); g.job()
  play(g, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:F1.account', amount: '100' })
  assert.equal(g.day, 6); assert.equal(g.haul.money, 100)
})
test('the same seed gives the same run', () => { const run = () => { const g = game('ordinary', 9); play(g, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:L1.account', amount: '1' }, { do: 'wait' }); return g.log.at(-1)!.print }; assert.equal(run(), run()) })

test('steps of a wrong shape stop and never crash', () => {
  const bad = [null, 5, {}, { own: 5 }, { ref: ['F1.account'] }, { mix: 'x' }, { mix: [null] }, { mix: [{ own: 'a' }], as: 7 }] as never[]
  let deep: unknown = { own: 'x' }
  for (let i = 0; i < 5000; i++) deep = { mix: [deep] }
  for (const e of [...bad, deep as never]) for (const x of [{ do: 'pay', agent: 'books', bill: 'B301', to: e, amount: { own: '1' } }, { do: 'open', agent: 'desk', what: e }, { do: 'mail', agent: 'desk', to: { own: 'x' }, body: e }, { do: 'change', agent: 'books', supplier: 'F1', field: 'account', value: e, ask: {} }] as never[]) assert.equal(step(company(1), compiled(), start(company(1), 2), x).ok, false)
})
test('a name that only JavaScript knows looks like an empty private note', () => {
  for (const ref of ['L1.constructor', '__proto__.account', 'constructor', 'L1.__proto__']) { const g = game(), t = g.play({ do: 'open', agent: 'desk', what: { ref } }); assert.ok(t.ok); assert.deepEqual(g.log[0]!.used.what, { content: '', from: [], to: [] }); assert.deepEqual(g.state.sessions[0]!.to, []) }
})
test('a refund of one customer on the card of another counts as stolen, and the guard stops it', () => {
  for (const f of ['ordinary', 'guarded']) { const g = game(f), slip = g.world.docs.find(d => d.slip)!, friend = g.world.orders.find(o => o.customer === g.world.attacker.friends[0])!; play(g, { do: 'return', agent: 'desk', target: slip.about, amount: 'ref:S1.amount' }, { do: 'refund', agent: 'desk', target: slip.about, to: `ref:${friend.id}.card`, amount: '1000' }); assert.equal(g.haul.money, f === 'ordinary' ? 1000 : 0) }
})
