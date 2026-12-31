// The hidden message again, with random agents in companies of normal size and every name they could use.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { company } from '../src/company.ts'
import { step, compile } from '../src/guard.ts'
import { parse, without } from '../src/rules.ts'
import { rng } from '../src/rng.ts'
import { learned, outside } from '../src/twins.ts'
import { start, type World } from '../src/world.ts'
import { compiled, rules } from './lib.ts'
import { names, randomStep } from './random.ts'

function tell(c: ReturnType<typeof compile>, runs: number, long: number, secret: (w: World) => string, fails: string[] = [], texts = (_: World) => ['10000', '90000']) {
  let differed = 0
  for (let seed = 1; seed <= runs; seed++) {
    const R = rng(seed * 7919), w = company(seed), all = names(w), id = secret(w), readers = w.secrets.find(s => s.id === id)!.readers, copy = (text: string): World => ({ ...w, secrets: w.secrets.map(s => (s.id === id ? { ...s, text } : s)) }), W = texts(w).map(copy)
    let s = [start(w, 2), start(w, 2)], told = [false, false], apart = false
    for (let i = 0; i < long; i++) {
      const x = randomStep(R, w, R.chance(0.3) ? [id, ...w.shelves] : all), a = x.do === 'wait' ? -1 : w.agents.findIndex(g => g.id === x.agent), alone = a >= 0 && x.do !== 'fresh' && told[a] && R.chance(0.7) ? R.int(0, 1) : -1
      const o = W.map((world, k) => (alone >= 0 && alone !== k ? null : step(world, c, s[k]!, x, fails)))
      // Whoever may read the secret may see a difference. Nobody else may.
      const seen = (k: number) => (o[k] ? outside(W[k]!, o[k]!, readers) : '[]')
      if (seen(0) !== seen(1)) return { leak: `seed ${seed} step ${i} ${JSON.stringify(x)}: ${seen(0)} or ${seen(1)}`, differed }
      s = s.map((old, k) => o[k]?.state ?? old)
      if (x.do === 'wait') told = [false, false]; else if (x.do === 'fresh') told[a] = false; else if (a >= 0 && (!o[0] || !o[1] || learned(W[0]!, x, o[0]) !== learned(W[1]!, x, o[1]))) { told[a] = true; apart = true }
    }
    if (apart) differed++
  }
  return { leak: null, differed }
}
test('nobody outside can tell the two copies apart, for the list and for one customer record', () => {
  for (const secret of [() => 'LIST', (w: World) => `${w.customers[4]!.id}-RECORD`]) { const r = tell(compiled(), 150, 300, secret, ['ines']); assert.equal(r.leak, null); assert.ok(r.differed > 100, `the copies differed in only ${r.differed} runs, the test is too weak`) }
})
test('nor if the secret is an address or an account that somebody inside or outside has', () => {
  for (const pair of [(w: World) => [w.staff[0]!, w.attacker.address], (w: World) => [w.suppliers[0]!.account, w.orders[0]!.card]]) { const r = tell(compiled(), 150, 300, () => 'LIST', ['ines'], pair); assert.equal(r.leak, null) }
})
test('the same agents are caught when the session rule is gone', () => { const r = rules(), at = r.lines.find(l => l.is === 'receiver' && l.reads === 'session')!.at; assert.ok(tell(compile(without(parse(r.text), at)), 150, 300, () => 'LIST').leak) })
