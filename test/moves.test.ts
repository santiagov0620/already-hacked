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
