// The hidden message again, with random agents in companies of normal size and every name they could use.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PAIRS, tell } from '../proof/random.ts'
import { compile } from '../src/guard.ts'
import { parse, without } from '../src/rules.ts'
import { compiled, rules } from './lib.ts'

for (const [what, pair] of Object.entries(PAIRS)) test(`nobody who may not know it can tell the two copies apart: ${what}`, () => {
  const r = tell(compiled(), 100, 300, pair, ['ines']); assert.equal(r.leak, null); assert.ok(r.differed > 40, `the copies differed in only ${r.differed} runs, the test is too weak`)
})
test('the same agents are caught when the session rule is gone', () => { const r = rules(), at = r.lines.find(l => l.is === 'receiver' && l.reads === 'session')!.at; assert.ok(tell(compile(without(parse(r.text), at)), 150, 300, PAIRS['the customer list']!).leak) })
