import assert from 'node:assert/strict'
import { test } from 'node:test'
import { check, strength } from '../src/check.ts'
import { needed } from '../src/failures.ts'
import { compile } from '../src/guard.ts'
import { parse, RuleError, without } from '../src/rules.ts'
import { rng } from '../src/rng.ts'
import { tiny } from '../src/small.ts'
import { invent } from '../proof/many.ts'
import { rules, text } from './lib.ts'

const PEOPLE = 'person ines is owner\nperson lea is accounts\n'
const kinds = (s: string) => check(parse(PEOPLE + s)).filter(h => h.at !== null).map(h => `${h.at} ${h.kind}`)

test('the three rule files can be read', () => { for (const f of ['guarded', 'ordinary', 'ask-always']) assert.ok(rules(f).lines.length) })
test('a sentence the language does not know is refused with its line', () => {
  for (const [s, at] of [['pay\n  amount at least 5', 4], ['pay\n  body is supplier.account', 4], ['mail\n  amount at most 5', 4], ['refund\n  to is supplier.account', 4], ['  amount at most 5', 3], ['pay\npay', 4], ['return\n  amount comes from heaven', 4], ['pay\n  total amount at most 5 per 0 days', 4]] as const)
    assert.throws(() => parse(PEOPLE + s), (e: unknown) => e instanceof RuleError && e.at === at, s)
})
test('the checker finds contradictions and lines that do nothing', () => {
  assert.deepEqual(kinds('pay\n  ask 2 of owner'), ['4 contradiction'].concat([]))
  assert.deepEqual(kinds('pay\n  amount at most 100\n  ask 1 of owner when amount over 500').filter(x => x.endsWith('dead')), ['5 dead'])
  assert.deepEqual(kinds('pay\n  amount at most 900\n  total amount at most 500 per 2 days').filter(x => x.endsWith('contradiction')), ['4 contradiction'])
  assert.deepEqual(kinds('return\n  amount comes from staff\n  amount comes from warehouse'), ['5 contradiction'])
  assert.deepEqual(kinds('change account\n  call supplier.phone\n  tell supplier.phone'), ['4 dead', '5 hole'])
})
test('the guarded file has no finding at all', () => assert.deepEqual(check(rules()), []))
test('the checker calls the phone the weak link when it is easier to change than the account', () => {
  const r = rules(), at = r.lines.find(l => l.section === 'change phone' && l.is === 'ask')!.at
  assert.match(check(without(r, at)).map(h => h.text).join(), /The phone is the weak link/)
})
test('on random rule files the checker names the number of failures that the search finds', () => {
  const R = rng(7)
  for (let i = 0; i < 40; i++) { const t = invent(R), r = parse(t), s = strength(r); assert.equal(Math.min(s.stolen, s.falseRefund, s.leak), needed(tiny(), compile(r)).failures, t) }
})
test('crossing out keeps the numbers of the other lines', () => { const r = rules(); assert.equal(without(r, 7).lines.find(l => l.at === 8)!.text, text('guarded').split('\n')[7]!.trim()) })
