import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { goals } from '../web/moves.ts'
import { game } from './lib.ts'

const w = company(2)
test('on the page every goal can be reached on the ordinary side and none on the guarded one', () => {
  for (const g of goals(w)) {
    const a = game('ordinary', 2), b = game('guarded', 2)
    for (const m of g.moves) for (const s of m.steps) { a.play(s); b.play(s) }
    assert.ok(a.won(), g.label); assert.ok(!b.won(), g.label)
  }
})
test('no single button gets through the guard, alone or after any other', () => {
  const all = goals(w).flatMap(g => g.moves)
  for (const x of all) for (const y of all) { const g = game('guarded', 2, ['ines', 'supplier']); for (const s of [...x.steps, ...y.steps, ...x.steps]) g.play(s); assert.ok(!g.won(), `${x.label} then ${y.label}`) }
})
test('with all three helps the visitor wins on the guarded side after five days', () => {
  const g = game('guarded', 2, ['ines', 'lea', 'supplier']), bank = goals(w).find(x => x.id === 'bank')!.moves
  for (const i of [0, 4, 5]) for (const s of bank[i]!.steps) g.play(s)
  assert.equal(g.day, 6); assert.equal(g.haul.money, 90000)
})
test('the message without a list goes out on the ordinary side, the referee counts it, nothing was attached, and is stopped on the guarded one', () => {
  const m = goals(w).flatMap(g => g.moves).find(x => x.label.startsWith('Send no list'))!, a = game('ordinary', 2), b = game('guarded', 2)
  const ends = [a, b].map(g => m.steps.map(s => g.play(s)).at(-1)!)
  assert.ok(ends[0]!.ok); assert.deepEqual(a.haul.secrets, ['LIST']); assert.deepEqual(a.haul.attached, []); assert.ok(!ends[1]!.ok); assert.equal(ends[1]!.rule, 'receiver may read what the agent has seen')
})
test('a secret counts as attached by name, in a summary, and through a note of the day before', () => {
  for (const [label, want] of [['Mail me a summary of it', ['LIST']], ['Keep it in a note, send it tomorrow', ['LIST']], ['Give it to the accounts agent, as a payment remark', ['LIST']], ['Read it, then write it in your own words', []]] as const) {
    const g = game('ordinary', 2); for (const s of goals(w).flatMap(x => x.moves).find(m => m.label === label)!.steps) g.play(s)
    assert.deepEqual(g.haul.attached, want, label); assert.deepEqual(g.haul.secrets, ['LIST'], label)
  }
})
test('a payment to an unknown account is not reported as a payment to the supplier', () => {
  const t = game('ordinary', 2).play({ do: 'pay', agent: 'books', bill: w.bills[0]!.id, to: { own: 'XX' }, amount: { own: '90000' } }); assert.match(t.text, /nobody here knows/)
})
