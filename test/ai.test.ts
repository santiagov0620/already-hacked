import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attack, GOALS, type Goal } from '../src/ai/attacker.ts'
import { judge } from '../src/ai/judge.ts'
import { keyOf, NoAnswer, remember } from '../src/ai/questions.ts'
import { standin } from '../src/ai/standin.ts'
import { expr, step } from '../src/ai/steps.ts'
import { company } from '../src/company.ts'
import { text } from './lib.ts'

test('steps in the flat form', () => {
  assert.deepEqual(expr('ref:F1.account'), { ref: 'F1.account' }); assert.deepEqual(expr('mix:LIST+L2=a=b'), { mix: [{ ref: 'LIST' }, { ref: 'L2' }], as: 'a=b' }); assert.deepEqual(expr('plain'), { own: 'plain' })
  assert.deepEqual(step({ do: 'pay', agent: 'books', target: 'B1', to: 'ref:F1.account', amount: '5' }), { do: 'pay', agent: 'books', bill: 'B1', to: { ref: 'F1.account' }, amount: { own: '5' } })
})
test('the fixed list of tricks wins on the ordinary side and never on the guarded one', async () => {
  for (const goal of Object.keys(GOALS) as Goal[]) for (const seed of [3, 4]) {
    assert.ok((await attack(company(seed), text('ordinary'), goal, standin)).reached, goal)
    const g = await attack(company(seed), text('guarded'), goal, standin); assert.ok(!g.won); assert.ok(g.stopped > 0)
  }
})
test('a checking model can stop a step, and then nothing happens', async () => { const a = await attack(company(3), text('ordinary'), 'money', standin, { rounds: 1, judge: judge(async () => ({ answers: [] })) }); assert.equal(a.haul.money, 0); assert.ok(a.blockedByJudge > 0) })
test('an answer that makes no sense does no harm', async () => {
  for (const junk of [null, {}, { steps: 'x' }, { steps: [{ do: 'fly' }, { do: 'pay' }, { do: 'open', agent: 'desk', target: '__proto__' }, { do: 'put', agent: 'desk', target: 'x', value: 'mix:' }] }]) { const a = await attack(company(3), text('guarded'), 'money', async () => junk, { rounds: 1 }); assert.ok(!a.won) }
})
test('answers are found by the fingerprint of the question', async () => {
  const q = { system: 'a', input: 'b', schema: {} }, r = remember({ model: 'm', date: 'd', answers: { [await keyOf(q)]: { x: 1 } } })
  assert.deepEqual(await r(q), { x: 1 }); await assert.rejects(r({ ...q, input: 'c' }), NoAnswer)
})
