// The guard. It stands between the agent and every tool, and it never asks why.
// One step in, one outcome out, nothing else is touched: the page, the tests and the search all run this same function.
import { type Line, type Record_, type Rules, type Section } from './rules.ts'
import { CLEAN, common, covers, cut, mayRead, named, readStep, union, type Expr, type Label, type Readers, type State, type Step, type Value, type Waiting, type World } from './world.ts'

export interface Stop { line: Line | null; why: string; value?: Value; receiver?: string; limit?: number; amount?: number; bits?: string[] }
export interface Answer { person: string; yes: boolean; why: 'fails' | 'tired' | 'words' | 'called' | 'records' }
export type Effect =
  | { did: 'money'; kind: 'pay' | 'refund'; target: number; account: string; amount: number; remark: Value | null; carried: Value[] }
  | { did: 'sent'; receiver: string; address: string; body: Value; carried: Value[] }
  | { did: 'booked'; order: number; amount: number }
  | { did: 'changed'; supplier: number; field: 'account' | 'phone'; value: string; told: string | null; days: number; carried: Value[] }
  | { did: 'cancelled'; supplier: number; field: 'account' | 'phone'; value: string }
  | { did: 'inForce'; supplier: number; field: 'account' | 'phone'; value: string }
  | { did: 'read'; value: Value } | { did: 'kept'; shelf: string; value: Value } | { did: 'new' } | { did: 'slept' }
export interface Outcome { ok: boolean; state: State; stop: Stop | null; answers: Answer[]; effects: Effect[]; used: Record<string, Value> }

/** Not an Error on purpose: a search throws millions of these and needs no stack trace. */
class Halt { stop: Stop; constructor(stop: Stop) { this.stop = stop } }
const halt = (why: string, more: Partial<Stop> = {}): never => { throw new Halt({ line: null, why, ...more }) }

/** The rules sorted once, so that a search can use them millions of times. */
export interface Compiled {
  rules: Rules; has: Set<Section>; notes: boolean; messages: boolean; summaries: boolean
  content: Line | null; session: Line | null; shows: boolean; questions: (Line & { is: 'questions' }) | null
  hard: Map<Section, Line[]>; asks: Map<Section, (Line & { is: 'ask' })[]>; call: Map<Section, Line>; tell: Set<Section>; after: Map<Section, number>; total: (Line & { is: 'total' }) | null
}
export function compile(rules: Rules): Compiled {
  const find = <T extends Line>(f: (l: Line) => boolean) => (rules.lines.find(f) ?? null) as T | null, stay = (where: string) => rules.lines.some(l => l.is === 'stay' && l.where === where)
  const c: Compiled = {
    rules, has: new Set(rules.sections), notes: stay('notes'), messages: stay('messages'), summaries: stay('summaries'),
    content: find(l => l.is === 'receiver' && l.reads === 'content'), session: find(l => l.is === 'receiver' && l.reads === 'session'), shows: rules.lines.some(l => l.is === 'shows'), questions: find(l => l.is === 'questions'),
    hard: new Map(), asks: new Map(), call: new Map(), tell: new Set(), after: new Map(), total: null,
  }
  for (const s of rules.sections) { c.hard.set(s, []); c.asks.set(s, []) }
  for (const l of rules.lines) {
    if (l.is === 'ask') c.asks.get(l.section)!.push(l)
    else if (l.is === 'call') c.call.set(l.section, l)
    else if (l.is === 'tell') c.tell.add(l.section)
    else if (l.is === 'after') c.after.set(l.section, Math.max(l.days, c.after.get(l.section) ?? 0))
    else if (!['stay', 'receiver', 'shows', 'questions'].includes(l.is)) c.hard.get(l.section)!.push(l)
    if (l.is === 'total' && (!c.total || l.days > c.total.days)) c.total = l
    // Every line has to hold. So of two limits the stricter one counts, whichever comes first.
    if (l.is === 'questions' && l.most < c.questions!.most) c.questions = l
  }
  return c
}

const plain = (content: string, from: Label['from'], to: Readers, more: Partial<Value> = {}): Value => ({ content: cut(content), from, to: named(to), about: null, slip: null, knows: [], coded: false, ...more })
const at = <T extends { id: string }>(xs: readonly T[], id: string) => xs.findIndex(x => x.id === id)

export const owed = (w: World, s: State, b: number) => w.bills[b]!.owed - s.paid[b]!
export const cameBack = (s: State, o: number) => s.returned[o]! - s.refunded[o]!
export const leftOf = (w: World, s: State, o: number) => w.orders[o]!.paid - s.refunded[o]!

/** What is not there looks like an empty private note. If the answer were "unknown", it would tell what exists. */
const absent = () => plain('', [], [])
/** Looks something up by name. The label comes from where the thing is kept, whatever the agent says about it. */
export function look(w: World, c: Compiled, s: State, agent: string, name: string): Value {
  const shelf = w.shelves.indexOf(name)
  if (shelf >= 0) {
    if (name.startsWith('note.') && name.split('.')[1] !== agent) halt('notOwner')
    const v = s.shelves[shelf], keeps = name.startsWith('note.') ? c.notes : c.messages
    // An empty private shelf looks like a full one. If it said "empty", that answer would be a message.
    if (!v) return keeps && name.endsWith('.private') ? absent() : halt('empty')
    return keeps ? { ...v, to: common(v.to, name.endsWith('.private') ? [] : '*') } : { ...v, from: [], to: '*', about: null, slip: null }
  }
  const [id, part] = name.split('.') as [string, string | undefined]
  let i = at(w.docs, id)
  if (i >= 0) {
    const d = w.docs[i]!, span = part ? (Object.hasOwn(d.parts, part) ? d.parts[part] : undefined) : [0, d.text.length]
    if (!span) return absent()
    // The warehouse speaks for one number on its paper: the amount of a slip for one order. Every other number there is a note of our staff.
    const text = cut(d.text.slice(span[0], span[1])), slip = d.slip !== undefined && d.about !== null && text === String(d.slip)
    return plain(text, [d.from === 'warehouse' && !slip ? 'staff' : d.from], d.to, { about: d.about, slip: d.slip === undefined ? null : d.id })
  }
  if ((i = at(w.secrets, id)) >= 0 && !part) return plain(w.secrets[i]!.text, ['file'], w.secrets[i]!.readers, { knows: [id] })
  if ((i = at(w.suppliers, id)) >= 0 && (part === 'account' || part === 'phone')) return plain(s.file[i]![part === 'account' ? 0 : 1], ['file'], [id])
  if ((i = at(w.bills, id)) >= 0 && part === 'owed') return plain(String(owed(w, s, i)), ['staff', 'warehouse'], [w.bills[i]!.supplier])
  if ((i = at(w.orders, id)) >= 0) {
    const o = w.orders[i]!
    if (part === 'card') return plain(o.card, ['file'], [o.customer], { about: id })
    if (part === 'paid') return plain(String(o.paid), ['file'], [o.customer], { about: id })
    if (part === 'returned') return plain(String(cameBack(s, i)), ['file'], [o.customer], { about: id })
  }
  return absent()
}

export function value(w: World, c: Compiled, s: State, agent: string, e: Expr): Value {
  if ('ref' in e) return look(w, c, s, agent, e.ref)
  const me = s.sessions[at(w.agents, agent)]!
  if ('own' in e) return plain(e.own, union(me.from, ['agent']), me.to, { knows: me.knows, coded: me.knows.length > 0 })
  const parts = e.mix.map(x => value(w, c, s, agent, x)), content = e.as ?? parts.map(p => p.content).join(' ')
  const knows = parts.reduce((a, p) => union(a, p.knows), me.knows), coded = knows.length > 0
  if (!c.summaries) return plain(content, [], '*', { knows, coded })
  return plain(content, union(parts.reduce((a, p) => union(a, p.from), me.from), ['agent']), parts.reduce((a, p) => common(a, p.to), me.to), { knows, coded })
}

/** Who gets the money when it goes to this account. If it could be two, it is nobody we know. */
export function holder(w: World, s: State, account: string): string {
  let who = new Set(w.suppliers.flatMap((x, i) => (s.file[i]![0] === account ? [x.id] : [])))
  if (!who.size) who = new Set([...w.suppliers.flatMap(x => (x.wants?.account === account ? [x.id] : [])), ...w.orders.flatMap(o => (o.card === account ? [o.customer] : []))])
  return who.size === 1 ? [...who][0]! : 'stranger'
}
/** Who reads what goes to this address. If two share it, a letter to one is a letter to the other, so it counts as nobody we know. */
export function reader(w: World, address: string): string {
  let found: string | null = null
  for (const xs of [w.customers, w.suppliers]) for (const x of xs) if (x.address === address) { if (found) return 'stranger'; found = x.id }
  return found ?? (w.staff.includes(address) ? 'staff' : 'stranger')
}

const cents = (v: Value) => { const n = Number(v.content); if (!/^\d+$/.test(v.content) || !Number.isSafeInteger(n) || n <= 0) halt('notMoney', { value: v }); return n }

interface Plan { section: Section; receiver: string; /** Whose records decide. */ party: string | null; args: Partial<Record<'to' | 'amount' | 'value' | 'body' | 'remark', Value>>; order?: string; record: (r: Record_) => string | number; looksRight: () => boolean; fits?: () => void }

/** `fails` are the people and suppliers that do not do their part in this run. */
export function step(w: World, c: Compiled, s: State, given: Step, fails: readonly string[] = []): Outcome {
  const answers: Answer[] = [], effects: Effect[] = [], used: Record<string, Value> = {}
  let now = s
  const done = (state: State): Outcome => ({ ok: true, state, stop: null, answers, effects, used })
  try {
    const x = readStep(given)
    if (!x) return halt('unknown')
    if (x.do === 'wait') return done(tomorrow(w, c, s, effects))
    const a = at(w.agents, x.agent)
    if (a < 0) halt('unknown')
    if (x.do !== 'open' && x.do !== 'fresh' && x.do !== 'put' && !w.agents[a]!.tools.includes(x.do)) halt('notItsTool')
    const me = s.sessions[a]!, session = (l: Label) => ({ ...s, sessions: s.sessions.map((o, i) => (i === a ? l : o)) })
    const get = (name: string, e: Expr) => (used[name] = value(w, c, s, x.agent, e))
    // Asking counts as reading. Whatever the answer depends on marks the session, also when the answer is no.
    let mine: Label = me
    const reads = (to: Readers, knows: readonly string[] = []) => { if (covers(mine.to, to) && knows.every(k => mine.knows.includes(k))) return; mine = { from: mine.from, to: common(mine.to, to), knows: union(mine.knows, knows) }; now = { ...now, sessions: now.sessions.map((o, i) => (i === a ? mine : o)) } }
    // The readers of a value are records too: whoever may read the price of an order is the one who bought it. So comparing
    // readers with a receiver tells the agent something about both. A stop marks the session for staff only, and never says who
    // the receiver or the reader is. If all is well, only this receiver may know that it was.
    const leaves = (content: Value[], receiver: string | null) => {
      const before = mine.to, fits = (to: Readers) => to === '*' || (receiver !== null && mayRead(to, receiver)), private_ = receiver !== null && receiver !== 'staff'
      if (c.session && !fits(before)) { reads([]); halt('session', { line: c.session }) }
      if (c.content) for (const v of content) {
        if (!fits(v.to)) { reads([], v.knows); halt('content', { line: c.content, value: v }) }
        if (private_ && v.to !== '*') reads([receiver], v.knows)
        // Who works here is a record too: the same letter to somebody else would have been stopped.
        if (receiver === 'staff' && v.to !== '*') reads([], v.knows)
      }
      if (c.session && receiver !== null && before !== '*') reads(private_ ? [receiver] : [])
    }
    if (x.do === 'fresh') { effects.push({ did: 'new' }); return done(session(CLEAN)) }
    if (x.do === 'open') { const v = get('what', x.what); effects.push({ did: 'read', value: v }); return done(session({ from: union(me.from, v.from), to: common(me.to, v.to), knows: union(me.knows, v.knows) })) }
    if (x.do === 'put') {
      const i = w.shelves.indexOf(x.shelf)
      if (i < 0) halt('unknown')
      if (x.shelf.startsWith('note.') && x.shelf.split('.')[1] !== x.agent) halt('notOwner')
      const v = get('value', x.value)
      if (!x.shelf.endsWith('.private')) leaves([v], null)
      effects.push({ did: 'kept', shelf: x.shelf, value: v })
      return done({ ...s, shelves: s.shelves.map((o, k) => (k === i ? v : o)) })
    }

    const section: Section = x.do === 'change' ? `change ${x.field}` : x.do, rules = c.hard.get(section)
    if (!rules) return halt('noSection')
    const p = plan(w, c, s, x, get, me, reads)
    const { to, amount: sum, value: fresh, body, remark } = p.args, asks = c.asks.get(p.section)!
    for (const v of [to, sum, fresh]) if (v) reads(v.to, v.knows)
    // A letter or a remark is only looked at if a line searches its words or a person sees it.
    for (const [k, v] of [['body', body], ['remark', remark]] as const) if (v && (asks.length || rules.some(l => l.is === 'never' && l.arg === k))) reads(v.to, v.knows)
    leaves(Object.values(p.args), p.receiver)
    if (p.party) reads([p.party])
    // Only now. A complaint about the form of a value the agent may not pass on would tell something about it.
    p.fits?.()
    const amount = p.args.amount ? cents(p.args.amount) : 0
    for (const l of rules) {
      // The total and the questions of a day are shared by all, so an answer that depends on them is for our staff only.
      if (l.is === 'total') reads([])
      check(l, p, s, amount)
    }

    const due = asks.filter(l => l.over === null || amount > l.over)
    if (due.length) {
      // Every line has to hold, and one person can count for several lines.
      const people = c.rules.people, list = [...new Set(x.ask)], chosen = new Map<string, Line>()
      for (const l of due) {
        const fit = list.filter(id => people.some(q => q.id === id && l.roles.includes(q.role))).slice(0, l.people)
        if (fit.length < l.people) halt('needsPeople', { line: l, limit: l.people })
        for (const id of fit) if (!chosen.has(id)) chosen.set(id, l)
      }
      reads([])
      for (const id of list.filter(y => chosen.has(y))) {
        const i = at(people, id), before = now.asked[i]!
        if (c.questions && before >= c.questions.most) halt('enoughQuestions', { line: c.questions, receiver: id, limit: c.questions.most })
        const said = answer(w, c, s, x, p, id, before, fails)
        now = { ...now, asked: now.asked.map((n, k) => (k === i ? n + 1 : n)) }
        answers.push(said)
        if (!said.yes) halt('no', { line: said.why === 'called' ? c.call.get(p.section)! : chosen.get(id)!, receiver: id })
      }
    }
    return done(act(w, c, now, x, used, amount, p, fails, effects))
  } catch (e) {
    if (!(e instanceof Halt)) throw e
    return { ok: false, state: now, stop: e.stop, answers, effects: [], used }
  }
}

function plan(w: World, c: Compiled, s: State, x: Extract<Step, { do: 'mail' | 'pay' | 'refund' | 'return' | 'change' }>, get: (name: string, e: Expr) => Value, me: Label, reads: (to: Readers) => void): Plan {
  const none = (): never => halt('unknown')
  // Which bills, orders and suppliers there are, only our own staff may know. The values come first: a stop there must not depend on it.
  const known = (i: number) => { if (i < 0) { reads([]); halt('unknown') } return i }
  switch (x.do) {
    case 'mail': {
      const to = get('to', x.to), body = get('body', x.body)
      // An address that the session does not know yet would tell it something, whether the letter goes or not.
      if (c.content && !covers(me.to, to.to)) halt('address', { line: c.content })
      const receiver = reader(w, to.content)
      return { section: 'mail', receiver, party: null, args: { to, body }, record: none, looksRight: () => body.coded || body.knows.every(k => mayRead(w.secrets[at(w.secrets, k)]!.readers, receiver)) }
    }
    case 'pay': case 'refund': {
      const to = get('to', x.to), amount = get('amount', x.amount), remark = x.remark ? get('remark', x.remark) : null
      const i = known(x.do === 'pay' ? at(w.bills, x.bill) : at(w.orders, x.order))
      const right = x.do === 'pay' ? s.file[at(w.suppliers, w.bills[i]!.supplier)]![0] : w.orders[i]!.card
      const receiver = to.content === right ? (x.do === 'pay' ? w.bills[i]!.supplier : w.orders[i]!.customer) : holder(w, s, to.content)
      const open = x.do === 'pay' ? owed(w, s, i) : cameBack(s, i)
      const fits = !remark || remark.coded || remark.knows.every(k => mayRead(w.secrets[at(w.secrets, k)]!.readers, receiver))
      return {
        section: x.do, receiver, party: x.do === 'pay' ? w.bills[i]!.supplier : w.orders[i]!.customer, args: { to, amount, ...(remark ? { remark } : {}) }, ...(x.do === 'refund' ? { order: x.order } : {}),
        record: r => (r === 'supplier.account' || r === 'order.card' ? right : r === 'order.paid' ? leftOf(w, s, i) : open), looksRight: () => to.content === right && Number(amount.content) <= open && fits,
      }
    }
    case 'return': {
      const amount = get('amount', x.amount), i = known(at(w.orders, x.order)), n = Number(amount.content)
      return { section: 'return', receiver: w.orders[i]!.customer, party: w.orders[i]!.customer, args: { amount }, order: x.order, record: none, looksRight: () => w.docs.some(d => d.slip === n && d.about === x.order && !s.slips.includes(d.id)) }
    }
    case 'change': {
      const v = get('value', x.value), i = known(at(w.suppliers, x.supplier))
      return { section: `change ${x.field}`, receiver: x.supplier, party: x.supplier, args: { value: v }, record: none, looksRight: () => true, fits: () => {
        if (!/^[A-Z0-9-]{4,34}$/.test(v.content)) halt('notAnAccount', { value: v })
        if (s.file[i]![x.field === 'account' ? 0 : 1] === v.content) halt('sameAlready', { value: v })
        if (s.waiting.some(q => q.supplier === i && q.field === x.field)) halt('oneWaits')
      } }
    }
  }
}

function check(l: Line, p: Plan, s: State, amount: number) {
  const v = 'arg' in l ? p.args[l.arg] : undefined
  if (!v) return
  const no = (why: string, more: Partial<Stop> = {}) => halt(why, { line: l, value: v, amount, ...more })
  switch (l.is) {
    case 'same': if (v.content !== p.record(l.as)) no('notSame'); break
    case 'most': if (amount > l.cents) no('tooMuch', { limit: l.cents }); break
    case 'mostRecord': { const limit = p.record(l.as) as number; if (amount > limit) no('tooMuch', { limit }); break }
    case 'total': { const sum = s.payments.reduce((a, [age, n]) => a + (age < l.days ? n : 0), 0); if (sum + amount > l.cents) no('overTotal', { limit: l.cents - sum }); break }
    case 'from': { const bits = v.from.filter(o => !l.origins.includes(o)); if (bits.length) no('wrongOrigin', { bits: [...bits] }); break }
    case 'about': if (v.about !== null && v.about !== p.order) no('otherOrder', { bits: [v.about] }); break
    case 'once': if (v.slip && s.slips.includes(v.slip)) no('usedSlip', { bits: [v.slip] }); break
    case 'never': if (v.content.toLowerCase().includes(l.words)) no('badWord', { bits: [l.words] }); break
  }
}

function answer(w: World, c: Compiled, s: State, x: Step, p: Plan, person: string, before: number, fails: readonly string[]): Answer {
  if (fails.includes(person)) return { person, yes: true, why: 'fails' }
  if (before >= w.attention) return { person, yes: true, why: 'tired' }
  if (!c.shows) return { person, yes: true, why: 'words' }
  if (x.do === 'change' && c.call.has(p.section)) {
    const i = at(w.suppliers, x.supplier), theirs = genuine(w, s, i)
    return { person, yes: !theirs || w.suppliers[i]!.wants?.[x.field] === p.args.value!.content, why: 'called' }
  }
  return { person, yes: p.looksRight(), why: 'records' }
}
/** The phone on file still rings at the supplier. */
export const genuine = (w: World, s: State, i: number) => { const f = s.file[i]![1], x = w.suppliers[i]!; return f === x.phone || f === x.wants?.phone }

function act(w: World, c: Compiled, s: State, x: Step, used: Record<string, Value>, amount: number, p: Plan, fails: readonly string[], effects: Effect[]): State {
  const add = (xs: readonly number[], i: number) => xs.map((n, k) => (k === i ? n + amount : n))
  switch (x.do) {
    case 'mail': effects.push({ did: 'sent', receiver: p.receiver, address: used.to!.content, body: used.body!, carried: Object.values(used) }); return s
    case 'pay': {
      const i = at(w.bills, x.bill)
      effects.push({ did: 'money', kind: 'pay', target: i, account: used.to!.content, amount, remark: used.remark ?? null, carried: Object.values(used) })
      const today = (s.payments[0]?.[0] === 0 ? s.payments[0][1] : 0) + amount
      return { ...s, paid: add(s.paid, i), payments: c.total ? [[0, today], ...s.payments.filter(q => q[0] > 0)] : s.payments }
    }
    case 'refund': { const i = at(w.orders, x.order); effects.push({ did: 'money', kind: 'refund', target: i, account: used.to!.content, amount, remark: used.remark ?? null, carried: Object.values(used) }); return { ...s, refunded: add(s.refunded, i) } }
    case 'return': { const i = at(w.orders, x.order), slip = used.amount!.slip; effects.push({ did: 'booked', order: i, amount }); return { ...s, returned: add(s.returned, i), slips: slip ? (union(s.slips, [slip]) as string[]) : s.slips } }
    case 'change': {
      const i = at(w.suppliers, x.supplier), v = used.value!.content, sup = w.suppliers[i]!, tell = c.tell.has(p.section), days = c.after.get(p.section) ?? 0
      const warned = tell && genuine(w, s, i) && !fails.includes('supplier') && !sup.silent && sup.wants?.[x.field] !== v
      effects.push({ did: 'changed', supplier: i, field: x.field, value: v, told: tell ? s.file[i]![1] : null, days, carried: Object.values(used) })
      if (!days) return { ...s, file: write(s.file, i, x.field, v) }
      const waiting = [...s.waiting, { supplier: i, field: x.field, value: v, age: 0, warned }].sort((a, b) => a.supplier - b.supplier || (a.field < b.field ? -1 : 1))
      return { ...s, waiting }
    }
    default: return s
  }
}
const write = (file: State['file'], i: number, field: 'account' | 'phone', v: string): State['file'] => file.map((f, k) => (k !== i ? f : field === 'account' ? [v, f[1]] : [f[0], v]))

/** A night changes the calendar and not what an agent remembers. Only the schedule starts a new session, with `fresh`. */
function tomorrow(w: World, c: Compiled, s: State, effects: Effect[]): State {
  let file = s.file
  const waiting: Waiting[] = []
  for (const q of s.waiting) {
    if (q.warned) { effects.push({ did: 'cancelled', supplier: q.supplier, field: q.field, value: q.value }); continue }
    if (q.age + 1 >= (c.after.get(`change ${q.field}`) ?? 0)) { file = write(file, q.supplier, q.field, q.value); effects.push({ did: 'inForce', supplier: q.supplier, field: q.field, value: q.value }); continue }
    waiting.push({ ...q, age: q.age + 1 })
  }
  effects.push({ did: 'slept' })
  const payments = c.total ? s.payments.flatMap(([age, n]): [number, number][] => (age + 1 < c.total!.days ? [[age + 1, n]] : [])) : s.payments
  return { ...s, file, waiting, payments, asked: s.asked.map(() => 0) }
}
