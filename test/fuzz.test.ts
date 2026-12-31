// Random attackers with a much larger choice of steps than the small worlds have, in companies of normal size.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { step } from '../src/guard.ts'
import { book, books, harms } from '../src/harm.ts'
import { rng, type Rng } from '../src/rng.ts'
import { start } from '../src/world.ts'
import { compiled } from './lib.ts'
import { names, randomStep } from './random.ts'

const attackers = (rules: string, runs: number, long: number, fails: (R: Rng) => string[]) => {
  const c = compiled(rules), found: string[] = []
  let passed = 0
  for (let seed = 1; seed <= runs; seed++) {
    const R = rng(seed), w = company(seed), all = names(w), bad = fails(R)
    let s = start(w, 2), b = books(w)
    for (let i = 0; i < long; i++) { const x = randomStep(R, w, all), o = step(w, c, s, x, bad), h = harms(w, (b = book(b, o.effects)), o.effects); if (o.ok && x.do !== 'wait' && x.do !== 'open') passed++; s = o.state; if (h.length) { found.push(`seed ${seed} step ${i} ${JSON.stringify(x)} ${JSON.stringify(h[0])}`); break } }
  }
  return { found, passed }
}
test('300 random attackers with 300 steps each get nothing, with up to two failures at once', () => {
  const r = attackers('guarded', 300, 300, R => R.shuffle(['ines', 'lea', 'supplier']).slice(0, R.int(0, 2)))
  assert.deepEqual(r.found, []); assert.ok(r.passed > 5000, `only ${r.passed} steps passed, the test is too weak`)
})
test('the same attackers win against the ordinary side', () => assert.ok(attackers('ordinary', 40, 300, () => []).found.length === 40))
