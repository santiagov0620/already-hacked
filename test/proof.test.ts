import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { compile } from '../src/guard.ts'
import { without } from '../src/rules.ts'
import { search } from '../src/search.ts'
import { hidden, letters, loss, money, returns, secrets, tiny } from '../src/small.ts'
import { twins } from '../src/twins.ts'
import { needed, week } from '../src/failures.ts'
import { hunt, MUTANTS } from '../proof/mutants.ts'
import { compiled, json, rules, text } from './lib.ts'

test('money world: complete, nothing found with careful people and with any two failures', () => {
  for (const fails of [[], ['ines', 'lea'], ['lea', 'supplier']]) { const r = search(money(), compiled(), { fails }); assert.ok(r.complete); assert.equal(r.found, null) }
})
test('no small world has a secret with facts, so what the referee remembers of letters cannot change a search', () => {
  for (const s of [returns(), letters(), money(), secrets(), loss(), loss(true), ...tiny(), ...hidden()]) for (const w of [s.world, s.other]) assert.ok(!w?.secrets.some(x => x.facts), s.name)
})
test('people are interchangeable: the reduced search stands for exactly as many states as the full one', () => {
  const full = search(money(), compiled(), { reduce: false }), small = search(money(), compiled()); assert.equal(small.weight, full.states); assert.ok(small.states < full.states)
})
test('crossing out any line of the money, return, refund, label or reader sections opens an attack or lowers the failures', () => {
  const r = rules()
  for (const l of r.lines) { if (l.is === 'total' || (l.is === 'receiver' && l.reads === 'session') || l.is === 'questions') continue; assert.ok(needed(tiny(), compile(without(r, l.at))).failures < 3, l.text) }
})
test('a secret that only steers what an agent does is found by the two copies and by nothing else', () => {
  const c = compile(without(rules(), rules().lines.find(l => l.is === 'receiver' && l.reads === 'session')!.at))
  assert.equal(needed(tiny(), c).failures, 3); assert.ok(twins(hidden()[0]!, c).found)
})
test('the saved proof belongs to the rules in this folder', () => {
  const p = json('proof/results/proof.json'); assert.deepEqual(p.lines, rules().lines.map(l => ({ at: l.at, section: l.section, text: l.text })))
  const w = json('proof/worlds.json'); assert.deepEqual(w.worlds, JSON.parse(JSON.stringify([returns(), letters(), money(), secrets()]))); assert.equal(w.cases[0].rules, text('guarded'))
})
test('the second program finds the same states in the returns world', { skip: spawnSync('python3', ['--version']).status !== 0 && 'no Python here' }, () => {
  assert.match(execFileSync('python3', [new URL('../proof/second.py', import.meta.url).pathname, 'quick'], { encoding: 'utf8' }), /the very same states/)
})
test('with all three failing, $12,000 can leave in seven days, and the line about the total is what stops more', () => {
  assert.equal(week(loss(), compiled(), 1199999, 7).found?.harm.amount, 1200000)
  assert.equal(week(loss(), compile(without(rules(), rules().lines.find(l => l.is === 'total')!.at)), 1200000, 7).found?.harm.amount, 1600000)
})
test('old holes, put back into a copy of the guard, are found again', async () => {
  // The two that need the money world with failures take a minute. They are in proof/results/mutants.json.
  for (const [n, m] of MUTANTS.entries()) if (m.look !== 'money') assert.ok((await hunt(m, n)).found, m.name)
})
test('the numbers in the README are the numbers in the result files', () => {
  assert.equal(spawnSync(process.execPath, [new URL('../proof/readme.ts', import.meta.url).pathname, '--check']).status, 0)
})
