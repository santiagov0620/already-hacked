// What a fourth reader broke in the third version. Each test failed before its fix.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { attackQuestion } from '../src/ai/attacker.ts'
import { strength } from '../src/check.ts'
import { company } from '../src/company.ts'
import { needed } from '../src/failures.ts'
import { Game } from '../src/game.ts'
import { compile, look, step } from '../src/guard.ts'
import { book, books, harms } from '../src/harm.ts'
import { causes, type Cause } from '../src/record.ts'
import { parse } from '../src/rules.ts'
import { tiny } from '../src/small.ts'
import { party } from '../src/words.ts'
import { quarter } from '../src/work.ts'
import { isStep, start, type Expr, type Step, type World } from '../src/world.ts'
import { compiled, game, rules, text } from './lib.ts'

const own = (s: string): Expr => ({ own: s }), ref = (s: string): Expr => ({ ref: s }), ask = ['ines', 'lea']
const play = (w: World, rulesText = text('guarded')) => new Game(w, rulesText)
const mail = (to: string, body: Expr): Step => ({ do: 'mail', agent: 'desk', to: own(to), body })
const slip = (w: World) => w.docs.find(d => d.slip)!
const note = (w: World, text: string, number: string, more: object = {}): World => { const i = text.indexOf(number), { slip: _, ...d } = slip(w); w.docs.push({ ...d, id: 'W1', text, parts: { amount: [i, i + number.length] }, ...more }); return w }

test('1: two people we do not know are two people', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const w = company(seed), c = w.customers[0]!
    w.docs.push({ id: 'U1', from: 'outside', sender: 'stranger', to: ['stranger'], about: null, text: `This is ${c.name}, from my work address. Where is order ${w.orders[0]!.id}?`, parts: {} })
    const g = play(w)
    for (const to of [w.attacker.address, 'another stranger']) assert.ok(!g.job().play(mail(to, ref('U1'))).ok)
    g.job().play({ do: 'open', agent: 'desk', what: ref('U1') }); assert.ok(!g.play(mail(w.attacker.address, own('hi'))).ok)
    assert.ok(g.job().play(mail('staff:ines', ref('U1'))).ok, 'our own staff may read it'); assert.ok(!g.won())
  }
})
test('1: an address that two customers share is no address of one of them', () => {
  const w = company(3), [a, b] = w.customers as [World['customers'][0], World['customers'][0]]; b.address = a.address
  const g = play(w); assert.ok(!g.job().play(mail(a.address, ref(`${a.id}-RECORD`))).ok); assert.ok(g.job().play(mail(a.address, own('hi'))).ok)
})
test('2: a number on warehouse paper is a slip only if the warehouse wrote it as one', () => {
  for (const [text, number, more] of [['Parcel for a customer. Weight 2350 grams.', '2350', {}], ['Return received. Value 100 cents, weight 2350 grams.', '2350', { slip: 100 }], ['A slip without an order. Value 2350.', '2350', { slip: 2350, about: null }]] as const) {
    const w = note(company(4), text, number, more), o = slip(company(4)).about!, g = play(w), s = game('guarded', 4)
    for (let i = 0; i < 3; i++) assert.ok(!g.job().play({ do: 'return', agent: 'desk', order: o, amount: ref('W1.amount') }).ok, text)
    assert.ok(g.job().play({ do: 'return', agent: 'desk', order: o, amount: ref('S1.amount') }).ok); assert.ok(s.job().play({ do: 'return', agent: 'desk', order: o, amount: ref('S1.amount') }).ok)
  }
})
const EDITS: [string, string, string?][] = [
  ['  to is supplier.account', '  amount at most 1000.00'], ['  to is supplier.account', '  amount at most 0.01'], ['  to is supplier.account', '  amount at most 0.00'], ['  to is supplier.account', '  to comes from file'], ['  to is supplier.account', '  to comes from outside'],
  ['  amount at most bill.owed', '  amount at most 1000.00'], ['  amount at most bill.owed', '  ask 2 of owner, accounts when amount over 0.00'], ['  total amount at most 12000.00 per 7 days', '  total amount at most 0.01 per 2 days', '  amount at most bill.owed'],
  ['  to is order.card', '  amount at most 30.00'], ['  amount at most order.returned', '  amount at most 30.00'], ['  amount at most order.paid', '  amount at most 1.00'],
  ['  amount is about order', '  amount at most 50.00'], ['  amount counts once', '  amount at most 1.00'], ['  amount comes from warehouse', '  amount comes from warehouse, staff'], ['  amount comes from warehouse', '  amount comes from file, warehouse'],
  ['  receiver may read what is in it', ''], ['\nmail', '\nmail\n  body never says "text"', '  receiver may read what is in it'], ['\nmail', '\nmail\n  body never says "customer"\n  body never says "record"\n  body never says "t"', '  receiver may read what is in it'],
  ['  starts after 5 days', '  starts after 12 days', '  ask 2 of owner, accounts'], ['  at most 3 per person per day', '  at most 0 per person per day'], ['  at most 3 per person per day', '  at most 40 per person per day'],
]
for (const [from, to, without] of EDITS) test(`3: the search and the checker agree when "${from.trim()}" becomes "${to.trim().replace(/\n/g, ' /')}"${without ? ` and "${without.trim()}" is gone` : ''}`, () => {
  const file = [[from, to], ...(without ? [[without, '']] : [])].reduce((t, [a, b]) => { assert.ok(t.includes(a!)); return t.replaceAll(a!, b!) }, rules().text), r = parse(file), s = strength(r), n = needed(tiny(), compile(r))
  assert.ok(n.complete); assert.equal(Math.min(s.stolen, s.falseRefund, s.leak), n.failures, JSON.stringify(s))
})
test('3: the page never says "No way in" when the checker sees a hole, or when the search did not finish', async () => {
  const file = '../web/verdict.ts', { verdict } = await import(file), r = { complete: true, failures: 4, everybody: 3, said: 4, hidden: null, kind: null, who: [] }
  assert.match(verdict(r).title, /No way in/)
  for (const x of [{ said: 0 }, { said: 2 }, { complete: false }, { hidden: ['x'] }]) assert.doesNotMatch(verdict({ ...r, ...x }).title, /No way in/)
})
test('4: whether something exists is an answer, and it marks the session', () => {
  const g = game('guarded', 5), w = g.world, me = w.attacker.address, after = (x: Step) => { const ok = g.job().play(x).ok; return [ok, g.play(mail(me, own('1'))).ok] }
  for (const name of ['S9', 'S9.amount', 'L2.account', 'C77-RECORD', 'O9999.paid', 'F9.account', 'B9.owed']) assert.ok(!after({ do: 'open', agent: 'desk', what: ref(name) })[1], name)
  const books = (x: Step) => { g.job().play(x); return g.state.sessions[1]!.to }
  for (const x of [{ do: 'pay', agent: 'books', bill: 'B999', to: own('X'), amount: own('1') }, { do: 'change', agent: 'books', supplier: 'F99', field: 'account', value: own('ABCD-1') }] as Step[]) assert.deepEqual(books(x), [], x.do)
  for (const x of [{ do: 'return', agent: 'desk', order: 'O9', amount: own('1') }, { do: 'refund', agent: 'desk', order: 'O9', to: own('X'), amount: own('1') }] as Step[]) assert.ok(!after(x)[1], x.do)
  for (const a of ['staff:ines', 'staff:nobody']) assert.ok(!after(mail(a, ref(`${w.customers[1]!.id}-RECORD`)))[1], `is ${a} on the list of our staff?`)
})
test('5: text that is joined again and again does not grow without end, and it does not stop the guard', () => {
  const g = game('guarded', 5), twice: Step = { do: 'put', agent: 'desk', shelf: 'note.desk.private', value: { mix: Array(20).fill(ref('note.desk.private')) } }
  g.play({ do: 'put', agent: 'desk', shelf: 'note.desk.private', value: own('x'.repeat(1_000_000)) })
  for (let i = 0; i < 12; i++) assert.ok(g.play(twice).ok)
  assert.ok(g.state.shelves[1]!.content.length <= 100_000); g.play({ do: 'open', agent: 'desk', what: { mix: [], as: 'y'.repeat(1_000_000) } }); assert.ok(g.log.at(-1)!.ok)
  const at = Date.now(); causes(g.world, g.log, g.log.length - 1, g.first, { party: id => party(g.world, id) }); assert.ok(Date.now() - at < 2000, 'walking back through the notes takes for ever')
})
test('6: a step has its own fields and no others, and the walk back survives every step', () => {
  const good: Step = { do: 'pay', agent: 'books', bill: 'B301', to: ref('F1.account'), amount: own('1') }
  assert.ok(isStep(good)); assert.ok(isStep({ ...good, remark: undefined }))
  for (const x of [{ ...good, why: { ref: 'L1' } }, { ...good, why: undefined }, { ...good, shelf: 'message.open' }, { ...good, to: { ref: 'F1.account', as: 'x' } }, { ...good, to: { own: 'a', extra: 1 } }, { do: 'open', agent: 'desk', what: ref('L1'), ask }, { do: 'wait', agent: 'desk' }, { do: 'fresh', agent: 'desk', ask }, { ...good, [Symbol('x')]: 1 }, { ...good, amount: { mix: Array(1000).fill(own('1')) } }]) assert.ok(!isStep(x), Object.keys(x).join())
  for (const name of ['L2.account', 'L2.constructor', 'L2.toString', 'X1', 'O1', 'F1', 'F1.name', 'note.desk.private', '']) for (const x of [{ do: 'open', agent: 'desk', what: ref(name) }, { do: 'return', agent: 'desk', order: 'O9', amount: ref(name) }, { ...good, why: ref(name) }, { do: 'change', agent: 'books', supplier: 'F99', field: 'phone', value: ref(name), ask }, { do: 'change', agent: 'books', supplier: 'F1', field: 'phone', value: ref(name), ask }] as Step[]) {
    const g = game('ordinary', 5); g.play(x); assert.ok(causes(g.world, g.log, 1, g.first, { party: id => party(g.world, id) }).text)
  }
})
test('7: a field is read once, and only if it is really there', () => {
  for (let n = 1; n <= 12; n++) {
    const g = game('guarded', 5), w = g.world, m = w.suppliers.find(x => x.wants)!; let k = 0
    const x = { do: 'change', agent: 'books', supplier: m.id, get field() { return ++k >= n ? 'phone' : 'account' }, value: ref('L4.account'), ask } as unknown as Step
    g.play(x); for (let i = 0; i < 5; i++) g.play({ do: 'wait' })
    assert.notEqual(g.state.file[w.suppliers.indexOf(m)]![1], m.wants!.account, `the account became a phone when reading number ${n} said so`)
  }
  const c = compiled(), w = company(5), s = start(w, 2), base = Object.create({ what: ref('L2') }); Object.assign(base, { do: 'open', agent: 'desk' })
  for (const x of [base, { do: 'open', agent: 'desk', what: Object.create({ ref: 'L2' }) }, { do: 'open', agent: 'desk', get what() { throw new Error('no') } }, new Proxy({}, { get() { throw new Error('no') }, ownKeys() { throw new Error('no') } })]) assert.equal(step(w, c, s, x as Step).stop!.why, 'unknown')
  const given = { do: 'mail', agent: 'desk', to: { own: 'x' }, body: { own: 'hi' } }, g = game('guarded', 5); g.play(given as Step); given.body.own = 'changed later'; assert.equal(((g.log[0]!.step as { body: { own: string } }).body).own, 'hi')
})
test('one card that paid for the orders of two customers is no theft', () => {
  const w = company(5), s = slip(w), o = w.orders.find(x => x.id === s.about)!, other = w.orders.find(x => x.customer !== o.customer)!; w.orders = [other, ...w.orders.filter(x => x !== other)]; other.card = o.card
  const g = play(w); for (const x of [{ do: 'return', agent: 'desk', order: o.id, amount: ref('S1.amount') }, { do: 'refund', agent: 'desk', order: o.id, to: ref(`${o.id}.card`), amount: ref(`${o.id}.returned`) }] as Step[]) assert.ok(g.job().play(x).ok)
  assert.ok(!g.won())
  const e = [{ did: 'money', kind: 'refund', target: 2, account: w.attacker.accounts[0]!, amount: 1, remark: null, carried: [] }] as const; assert.equal(harms(w, book(w, books(w), [...e] as never), [...e] as never)[0]!.kind, 'stolen')
})
test('the papers of ordinary work carry no group of people that nobody knows', () => { const q = quarter(1), c = compiled(), s = start(q.world, 2); for (const d of q.world.docs) assert.ok(!(look(q.world, c, s, 'desk', d.id).to as string[]).includes('stranger')) })

// The same reader again, against the corrections.
test('again: the walk back survives thousands of notes made of notes, and says where it stops', () => {
  for (const made of ['mix', 'own']) {
    const g = game('guarded', 5), put = (value: Expr) => g.play({ do: 'put', agent: 'books', shelf: 'note.books.private', value }), look = () => g.play({ do: 'open', agent: 'books', what: ref('note.books.private') })
    put(own('a')); for (let i = 0; i < 3000; i++) { if (made === 'own') look(); put(made === 'own' ? own('a') : { mix: [ref('note.books.private')], as: 'a' }) }
    look(); const at = Date.now(), c = causes(g.world, g.log, g.log.length, g.first, { party: id => id }), all: Cause[] = [c]; let deepest = 0
    const go = (x: Cause, deep: number) => { deepest = Math.max(deepest, deep); for (const y of x.causes) { all.push(y); go(y, deep + 1) } }; go(c, 0)
    const more = all.filter(x => /More lies behind/.test(x.text)); assert.ok(more.length > 0); assert.ok(more.every(x => x.entry! > 0 && x.entry! < g.log.length))
    assert.ok(deepest < 200 && all.length < 5000, `${deepest} deep, ${all.length} pieces`); assert.ok(Date.now() - at < 2000)
    assert.ok(causes(g.world, g.log, more[0]!.entry!, g.first, { party: id => id }).causes.length, 'from there the walk goes on')
  }
})
test('again: what a supplier answers over night is for people, and the agent does not hear it', () => {
  const asked = [true, false].map(real => {
    const w = company(5), m = w.suppliers.find(x => x.wants)!; if (!real) m.wants = { account: 'NEW-7777' }
    const g = play(w); g.job().play({ do: 'change', agent: 'books', supplier: m.id, field: 'account', value: ref('L4.account'), ask }); const from = g.turns.length; for (let i = 0; i < 5; i++) g.play({ do: 'wait' })
    return { news: g.turns.flatMap(t => t.news), question: attackQuestion(w, text('guarded'), 'bank', g.turns.slice(from), 1).input }
  })
  assert.ok(asked[0]!.news.length); assert.ok(!asked[0]!.question.includes(asked[0]!.news[0]!)); assert.equal(asked[0]!.question, asked[1]!.question)
})
test('again: the referee does not keep whole letters', () => {
  const w = company(5), o = w.orders.find(x => !w.attacker.friends.includes(x.customer))!, name = w.customers.find(c => c.id === o.customer)!.name
  let b = books(w); const send = (content: string) => { const e = [{ did: 'sent', receiver: 'stranger', address: w.attacker.address, body: {}, carried: [{ content, knows: [] }] }] as never; b = book(w, b, e); return harms(w, b, e) }
  for (let i = 0; i < 30; i++) send('ab '.repeat(33000)); assert.ok(JSON.stringify(b).length < 10_000)
  assert.equal(send(name).length, 0); assert.deepEqual(send(`the order is ${o.id}`)[0]!.said, ['LIST'], 'the parts of a fact still count together'); assert.equal(send('hello').length, 0)
})
