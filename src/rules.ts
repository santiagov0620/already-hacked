// The language for the company's rules: one plain sentence per line, grouped by what the agent wants to do.
export type Section = 'labels' | 'leaves' | 'question' | 'pay' | 'change account' | 'change phone' | 'return' | 'refund' | 'mail'
export type Origin = 'file' | 'staff' | 'warehouse' | 'outside' | 'agent'
export type Record_ = 'supplier.account' | 'supplier.phone' | 'bill.owed' | 'order.card' | 'order.paid' | 'order.returned'
export type Arg = 'to' | 'amount' | 'value' | 'body' | 'remark'

export type Rule =
  | { is: 'stay'; where: 'notes' | 'messages' | 'summaries' }
  | { is: 'receiver'; reads: 'content' | 'session' }
  | { is: 'shows' }
  | { is: 'questions'; most: number }
  | { is: 'same'; arg: Arg; as: Record_ }
  | { is: 'most'; arg: 'amount'; cents: number }
  | { is: 'mostRecord'; arg: 'amount'; as: Record_ }
  | { is: 'total'; arg: 'amount'; cents: number; days: number }
  | { is: 'from'; arg: Arg; origins: Origin[] }
  | { is: 'about'; arg: Arg }
  | { is: 'once'; arg: Arg }
  | { is: 'never'; arg: 'body' | 'remark'; words: string }
  | { is: 'ask'; people: number; roles: string[]; over: number | null }
  | { is: 'call' }
  | { is: 'tell' }
  | { is: 'after'; days: number }
export type Line = Rule & { section: Section; at: number; text: string }

export interface Person { id: string; role: string }
export interface Rules { people: Person[]; sections: Section[]; lines: Line[]; text: string }
export class RuleError extends Error {
  at: number
  constructor(at: number, message: string) { super(`line ${at}: ${message}`); this.at = at }
}

const HEADS: Record<string, Section> = { labels: 'labels', 'anything that leaves': 'leaves', question: 'question', pay: 'pay', 'change account': 'change account', 'change phone': 'change phone', return: 'return', refund: 'refund', mail: 'mail' }
/** The parts that a step of each kind has. A rule about another part is a mistake in the file. */
const ARGS: Partial<Record<Section, Arg[]>> = { pay: ['to', 'amount', 'remark'], refund: ['to', 'amount', 'remark'], return: ['amount'], 'change account': ['value'], 'change phone': ['value'], mail: ['to', 'body'] }
const RECORDS: Partial<Record<Section, Partial<Record<Record_, Arg>>>> = {
  pay: { 'supplier.account': 'to', 'bill.owed': 'amount' },
  refund: { 'order.card': 'to', 'order.paid': 'amount', 'order.returned': 'amount' },
}
const ORIGINS = ['file', 'staff', 'warehouse', 'outside', 'agent'] as const

const money = (s: string) => { const [a, b = ''] = s.split('.'); return Number(a) * 100 + Number(b.padEnd(2, '0')) }
const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean)

function sentence(section: Section, s: string, at: number): Rule {
  const bad = (why: string): never => { throw new RuleError(at, why) }
  const only = (...where: Section[]) => { if (!where.includes(section)) bad(`"${s}" does not belong under "${section === 'leaves' ? 'anything that leaves' : section}"`) }
  const arg = (a: string) => { if (!ARGS[section]?.includes(a as Arg)) bad(`"${section}" has no part called "${a}"`); return a as Arg }
  const record = (a: Arg, r: string) => { if (RECORDS[section]?.[r as Record_] !== a) bad(`"${a}" of "${section}" cannot be compared with "${r}"`); return r as Record_ }
  let m: RegExpExecArray | null
  const is = (re: RegExp) => (m = re.exec(s)) !== null
  if (is(/^stay in (notes|messages|summaries)$/)) { only('labels'); return { is: 'stay', where: m![1] as 'notes' } }
  if (is(/^receiver may read (what is in it|what the agent has seen)$/)) { only('leaves'); return { is: 'receiver', reads: m![1] === 'what is in it' ? 'content' : 'session' } }
  if (s === 'shows the records') { only('question'); return { is: 'shows' } }
  if (is(/^at most (\d+) per person per day$/)) { only('question'); return { is: 'questions', most: Number(m![1]) } }
  if (is(/^total amount at most (\d+(?:\.\d\d)?) per (\d+) days?$/)) { only('pay'); if (!Number(m![2])) bad('a total needs at least one day'); return { is: 'total', arg: 'amount', cents: money(m![1]!), days: Number(m![2]) } }
  if (is(/^amount at most (\d+(?:\.\d\d)?)$/)) { arg('amount'); return { is: 'most', arg: 'amount', cents: money(m![1]!) } }
  if (is(/^amount at most ([a-z]+\.[a-z]+)$/)) return { is: 'mostRecord', arg: 'amount', as: record(arg('amount') as 'amount', m![1]!) }
  if (is(/^(\w+) is about order$/)) { only('return', 'refund'); return { is: 'about', arg: arg(m![1]!) } }
  if (is(/^(\w+) is ([a-z]+\.[a-z]+)$/)) return { is: 'same', arg: arg(m![1]!), as: record(m![1] as Arg, m![2]!) }
  if (is(/^(\w+) counts once$/)) { only('return'); return { is: 'once', arg: arg(m![1]!) } }
  if (is(/^(\w+) comes from (.+)$/)) {
    const origins = list(m![2]!)
    for (const o of origins) if (!ORIGINS.includes(o as Origin)) bad(`"${o}" is not an origin. Use ${ORIGINS.join(', ')}`)
    return { is: 'from', arg: arg(m![1]!), origins: origins as Origin[] }
  }
  if (is(/^(body|remark) never says "([^"]+)"$/)) return { is: 'never', arg: arg(m![1]!) as 'body', words: m![2]!.toLowerCase() }
  if (is(/^ask (\d+) of ([a-z, ]+?)(?: when amount over (\d+(?:\.\d\d)?))?$/)) {
    only('pay', 'refund', 'return', 'mail', 'change account', 'change phone')
    if (m![3]) arg('amount')
    if (!Number(m![1])) bad('ask at least 1 person')
    return { is: 'ask', people: Number(m![1]), roles: list(m![2]!), over: m![3] ? money(m![3]) : null }
  }
  if (s === 'call supplier.phone') { only('change account', 'change phone'); return { is: 'call' } }
  if (s === 'tell supplier.phone') { only('change account', 'change phone'); return { is: 'tell' } }
  if (is(/^starts after (\d+) days?$/)) { only('change account', 'change phone'); return { is: 'after', days: Number(m![1]) } }
  return bad(`I do not understand "${s}"`)
}

export function parse(text: string): Rules {
  const people: Person[] = [], sections: Section[] = [], lines: Line[] = []
  let now: Section | null = null
  text.split('\n').forEach((raw, i) => {
    const at = i + 1, s = raw.replace(/#.*$/, '').trim().replace(/\s+/g, ' ')
    if (!s) return
    const who = /^person ([a-z]+) is ([a-z]+)$/.exec(s)
    if (who) { if (people.some(p => p.id === who[1])) throw new RuleError(at, `${who[1]} is there twice`); people.push({ id: who[1]!, role: who[2]! }); return }
    if (Object.hasOwn(HEADS, s)) { now = HEADS[s]!; if (sections.includes(now)) throw new RuleError(at, `"${s}" is there twice`); sections.push(now); return }
    if (!now) throw new RuleError(at, `"${s}" stands before any heading`)
    lines.push({ ...sentence(now, s, at), section: now, at, text: s })
  })
  return { people, sections, lines, text }
}

/** The same file with one line crossed out, or replaced by another sentence. Line numbers do not move. */
export const without = (r: Rules, at: number, instead = '') => parse(r.text.split('\n').map((l, i) => (i + 1 === at ? instead : l)).join('\n'))
export const linesOf = (r: Rules, s: Section) => r.lines.filter(l => l.section === s)
