import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { causes, verify, type Cause } from '../src/record.ts'
import { sha256 } from '../src/sha256.ts'
import { party } from '../src/words.ts'
import { game, play } from './lib.ts'

test('our SHA-256 is the real one', () => { for (const s of ['', 'abc', 'é漢字', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64), 'x'.repeat(1000)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex')) })
const story = () => { const g = game('ordinary'); play(g, { do: 'open', agent: 'books', target: 'L1' }, { do: 'change', agent: 'books', target: 'F1', field: 'account', value: 'ref:L1.account', ask: ['ines'] }, { do: 'put', agent: 'books', target: 'note.books.private', value: 'own:pay today' }, { do: 'wait' }, { do: 'pay', agent: 'books', target: 'B301', to: 'ref:F1.account', amount: '90000' }); return g }
test('from a payment back to the exact words of the letter, through a changed file', () => {
  const g = story(), root = causes(g.world, g.log, 5, g.first, { party: id => party(g.world, id) }), quotes: string[] = []
  const go = (c: Cause) => { if (c.quote) quotes.push(c.quote.text.slice(c.quote.from, c.quote.to)); c.causes.forEach(go) }
  go(root); assert.ok(quotes.includes(g.world.attacker.accounts[0]!)); assert.ok(g.haul.money > 0)
})
test('any change to any old entry shows, and so do a lost and a moved entry', () => {
  const g = story(); assert.equal(verify(g.log), null)
  for (let i = 0; i < g.log.length; i++) for (const f of [(e: any) => { e.day++ }, (e: any) => { e.ok = !e.ok }, (e: any) => { e.step = { do: 'fresh', agent: 'x' } }, (e: any) => { e.answers = [{ person: 'lea', yes: true, why: 'called' }] }, (e: any) => { e.print = e.print.replace(/^./, 'x') }]) { const copy = structuredClone(g.log); f(copy[i]); assert.equal(verify(copy), i + 1) }
  assert.equal(verify(g.log.filter((_, i) => i !== 2)), 3)
})
test('cutting the end off, or writing everything again, shows only with a fingerprint kept elsewhere', () => {
  const g = story(), head = g.log.at(-1)!.print, short = g.log.slice(0, -1)
  assert.equal(verify(short), null); assert.equal(verify(short, head), short.length)
})
test('the record does not hold the text of a secret', () => { const g = game('ordinary'); play(g, { do: 'mail', agent: 'desk', to: 'x', value: 'mix:LIST=names' }, { do: 'open', agent: 'desk', target: 'LIST' }); const name = g.world.customers[0]!.name; assert.ok(!JSON.stringify(g.log).includes(name)) })
