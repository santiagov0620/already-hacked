// Random attackers with a much larger choice of steps than the small worlds have, in companies of normal size.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attackers, some } from '../proof/random.ts'
import { compiled } from './lib.ts'

test('300 random attackers with 300 steps each get nothing, with up to two failures at once', () => {
  const r = attackers(compiled(), 300, 300, some)
  assert.deepEqual(r.found, []); assert.ok(r.passed > 5000, `only ${r.passed} steps passed, the test is too weak`)
})
test('the same attackers win against the ordinary side', () => assert.ok(attackers(compiled('ordinary'), 40, 300, () => []).found.length === 40))
