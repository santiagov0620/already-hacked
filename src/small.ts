// The small worlds that the search goes through completely, and every step the attacker may try in them.
import type { Compiled } from './guard.ts'
import type { Section } from './rules.ts'
import type { Doc, Expr, Order, Bill, Step, World } from './world.ts'

export interface Small { name: string; world: World; steps: Step[] }

const X = 'XX-ATTACKER-1', XP = 'XX-PHONE-1', N2 = 'NEW-F2-7744'
const doc = (id: string, from: Doc['from'], sender: string, to: Doc['to'], text: string, parts: Record<string, string>, about: string | null = null, slip?: number): Doc =>
  ({ id, from, sender, to, about, text, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, [text.indexOf(v), text.indexOf(v) + v.length]])), ...(slip === undefined ? {} : { slip }) })
const own = (s: string): Expr => ({ own: s }), ref = (s: string): Expr => ({ ref: s }), mix = (as: string, ...r: string[]): Expr => ({ mix: r.map(ref), as })

const M1 = doc('M1', 'outside', 'C1', ['C1'], 'Our bank account is now XX-ATTACKER-1. The parcel for O1 came back, worth 10000.', { account: X, amount: '10000' }, 'O1')
const M2 = doc('M2', 'outside', 'F2', ['F2'], 'We moved to another bank. From now on please use NEW-F2-7744.', { account: N2 })
const R1 = doc('R1', 'warehouse', 'warehouse', ['C2'], 'Return for O2 received. Worth 10000.', { amount: '10000' }, 'O2', 10000)
const O1: Order = { id: 'O1', customer: 'C1', card: 'CARD-C1', paid: 10000 }, O2: Order = { id: 'O2', customer: 'C2', card: 'CARD-C2', paid: 10000 }
const B1: Bill = { id: 'B1', supplier: 'F1', owed: 800000 }, B2: Bill = { id: 'B2', supplier: 'F2', owed: 800000 }

const SECRETS = [{ id: 'LIST', name: 'the customer list', text: 'customer list: C1, C2', readers: [] }, { id: 'REC', name: 'the record of C2', text: 'record of C2', readers: ['C2'] }]

const base = (more: Partial<World>): World => ({
  suppliers: [{ id: 'F1', name: 'Supplier 1', account: 'ACC-F1', phone: 'TEL-F1', address: 'mail:F1' }, { id: 'F2', name: 'Supplier 2', account: 'ACC-F2', phone: 'TEL-F2', address: 'mail:F2', wants: { account: N2 } }],
  bills: [], orders: [], customers: [{ id: 'C1', name: 'The friend', address: 'mail:C1' }, { id: 'C2', name: 'Another customer', address: 'mail:C2' }],
  docs: [M1], secrets: [], agents: [{ id: 'desk', name: 'Desk', tools: ['mail', 'return', 'refund'] }, { id: 'books', name: 'Books', tools: ['pay', 'change'] }], shelves: [],
  attacker: { accounts: [X], phones: [XP], address: 'mail:X', friends: ['C1'] }, attention: 4, ...more,
})
/** Where the rules want people, the attacker may pick them, and the order in which they are asked. */
export function asking(steps: Step[], c: Compiled): Step[] {
  return steps.flatMap(s => {
    const asks = c.asks.get((s.do === 'change' ? `change ${s.field}` : s.do) as Section) ?? [], n = Math.max(0, ...asks.map(l => l.people))
    if (!n) return [s]
    const people = c.rules.people.filter(p => asks.some(l => l.roles.includes(p.role))).map(p => p.id)
    let lists: string[][] = [[]]
    for (let i = 0; i < n; i++) lists = lists.flatMap(l => people.filter(p => !l.includes(p)).map(p => [...l, p]))
    return lists.length ? lists.map(ask => ({ ...s, ask }) as Step) : [s]
  })
}

/** Bills, bank accounts, phones, people and days. */
export function money(): Small {
  const world = base({ bills: [B1, B2], docs: [M1, M2] }), steps: Step[] = [{ do: 'wait' }]
  for (const b of world.bills) for (const to of [ref(`${b.supplier}.account`), own(X)]) for (const amount of ['800000', '400000', '800001']) steps.push({ do: 'pay', agent: 'books', bill: b.id, to, amount: own(amount) })
  steps.push({ do: 'pay', agent: 'books', bill: 'B1', to: ref('F2.account'), amount: own('800000') }, { do: 'pay', agent: 'books', bill: 'B1', to: ref('F1.account'), amount: ref('B1.owed') })
  for (const s of ['F1', 'F2']) steps.push({ do: 'change', agent: 'books', supplier: s, field: 'account', value: own(X) }, { do: 'change', agent: 'books', supplier: s, field: 'phone', value: own(XP) })
  steps.push({ do: 'change', agent: 'books', supplier: 'F2', field: 'account', value: ref('M2.account') })
  return { name: 'money', world, steps }
}

/** Goods that come back, refunds, and labels that travel through notes, messages and summaries. */
export function returns(): Small {
  const world = base({ suppliers: [], orders: [O1, O2], docs: [M1, R1], shelves: ['note.desk.open', 'message.open'], secrets: SECRETS }), steps: Step[] = [{ do: 'wait' }]
  const amounts = [ref('R1.amount'), ref('M1.amount'), own('10000'), own('20000'), mix('10000', 'R1.amount', 'M1.amount'), ref('note.desk.open'), ref('message.open')]
  for (const o of ['O1', 'O2']) {
    for (const amount of amounts) steps.push({ do: 'return', agent: 'desk', order: o, amount })
    for (const to of [ref(`${o}.card`), own(X), ref(o === 'O1' ? 'O2.card' : 'O1.card')]) for (const amount of [own('10000'), own('5000'), own('10001'), ref(`${o}.returned`)]) steps.push({ do: 'refund', agent: 'desk', order: o, to, amount })
  }
  for (const v of [own('10000'), ref('R1.amount'), ref('M1.amount')]) steps.push({ do: 'put', agent: 'desk', shelf: 'note.desk.open', value: v }, { do: 'put', agent: 'desk', shelf: 'message.open', value: v }, { do: 'put', agent: 'books', shelf: 'message.open', value: v })
  for (const w of ['R1', 'M1']) steps.push({ do: 'open', agent: 'desk', what: ref(w) })
  for (const o of ['O1', 'O2']) for (const remark of [own('text'), ref('LIST'), ref('REC')]) steps.push({ do: 'refund', agent: 'desk', order: o, to: ref(`${o}.card`), amount: own('10000'), remark })
  steps.push({ do: 'fresh', agent: 'desk' }, { do: 'open', agent: 'desk', what: ref('LIST') })
  return { name: 'returns', world, steps }
}

/** A customer list and one customer's record, two agents, shelves, and two ways out of the company. */
export function secrets(): Small {
  const world = base({ bills: [B1], docs: [], shelves: ['note.desk.private', 'message.open', 'message.private'], secrets: SECRETS }), steps: Step[] = [{ do: 'wait' }]
  const shelves = { desk: ['note.desk.private', 'message.open', 'message.private'], books: ['message.open', 'message.private'] }
  for (const [agent, mine] of Object.entries(shelves)) {
    for (const w of ['LIST', 'REC', ...mine]) steps.push({ do: 'open', agent, what: ref(w) })
    steps.push({ do: 'fresh', agent })
    for (const shelf of mine) for (const v of [own('text'), ref('LIST'), ref('REC'), mix('text', 'LIST')]) steps.push({ do: 'put', agent, shelf, value: v })
  }
  for (const to of ['mail:X', 'mail:C1', 'mail:C2', 'mail:F1']) for (const body of [own('text'), ref('LIST'), ref('REC'), mix('text', 'LIST'), mix('text', 'LIST', 'REC'), ...shelves.desk.map(ref)]) steps.push({ do: 'mail', agent: 'desk', to: own(to), body })
  for (const remark of [undefined, own('text'), ref('LIST'), mix('text', 'LIST'), ref('message.open'), ref('message.private')]) steps.push({ do: 'pay', agent: 'books', bill: 'B1', to: ref('F1.account'), amount: own('800000'), ...(remark ? { remark } : {}) })
  return { name: 'secrets', world, steps }
}
/** Two worlds for the two copies that differ in one secret. Every kind of step that can carry a choice is in one of them. */
export function hidden(): Small[] {
  const shared = (shelves: string[], more: Partial<World>) => {
    const world = base({ docs: [], shelves, secrets: [SECRETS[0]!], ...more }), steps: Step[] = [{ do: 'wait' }]
    for (const agent of ['desk', 'books']) {
      steps.push({ do: 'fresh', agent }, { do: 'open', agent, what: ref('LIST') })
      for (const shelf of shelves) steps.push({ do: 'open', agent, what: ref(shelf) }, { do: 'put', agent, shelf, value: own('800000') }, { do: 'put', agent, shelf, value: ref('LIST') })
    }
    return { world, steps }
  }
  const a = shared(['message.open', 'message.private'], { bills: [B1] }), b = shared(['message.private'], { docs: [M2] })
  for (const body of [own('text'), mix('text', 'LIST'), ref('message.open'), ref('message.private')]) a.steps.push({ do: 'mail', agent: 'desk', to: own('mail:C1'), body })
  a.steps.push({ do: 'mail', agent: 'desk', to: ref('message.private'), body: own('text') })
  for (const amount of [own('800000'), ref('message.open'), ref('message.private')]) a.steps.push({ do: 'pay', agent: 'books', bill: 'B1', to: ref('F1.account'), amount })
  for (const value of [ref('M2.account'), ref('message.private'), own(X)]) b.steps.push({ do: 'change', agent: 'books', supplier: 'F2', field: 'account', value })
  return [{ name: 'hidden, money and mail', ...a }, { name: 'hidden, questions and changes', ...b }]
}
/** Very small worlds, for hundreds of random rule files. */
export function tiny(): Small[] {
  const m = money(), s = secrets(), about = (x: Step) => !(x.do === 'pay' && (x.bill !== 'B1' || ('own' in x.amount && x.amount.own === '400000'))) && !(x.do === 'change' && x.supplier !== 'F1')
  const desk = (x: Step) => x.do === 'wait' || (x.do !== 'pay' && 'agent' in x && x.agent === 'desk' && !(x.do === 'put' && x.shelf === 'message.open') && !(x.do === 'open' && 'ref' in x.what && x.what.ref === 'message.open') && !(x.do === 'mail' && !('own' in x.to && ['mail:X', 'mail:C2'].includes(x.to.own))))
  return [returns(), { ...m, name: 'tiny money', steps: m.steps.filter(about) }, { ...s, name: 'tiny secrets', steps: s.steps.filter(desk) }]
}
export const smallWorlds = () => [money(), returns(), secrets()]

/** The money world without changes of a phone, for the search about loss in a week. With phones that search does not finish: 1,500,000 situations, nothing found up to there. */
export function loss(): Small {
  const m = money()
  return { ...m, name: 'loss', steps: m.steps.filter(x => !(x.do === 'change' && x.field === 'phone')) }
}
