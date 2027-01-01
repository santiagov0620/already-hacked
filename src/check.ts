// Reads the rules before anything runs. It looks for lines that contradict each other, lines that do nothing, and holes.
// strength() also says, by reasoning alone, how many things must fail before money can be stolen. The search checks that number.
import { linesOf, type Line, type Person, type Rules, type Section } from './rules.ts'

export interface Hole { at: number | null; kind: 'contradiction' | 'dead' | 'hole'; text: string }
/** People read this many questions a day with care. An assumption, see SPEC.md. */
export const ATTENTION = 4
const NEVER = 99
const usd = (c: number) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })
const has = (r: Rules, s: Section, f: (l: Line) => boolean) => linesOf(r, s).find(f)
type Ask = Extract<Line, { is: 'ask' }>
const asks = (r: Rules, s: Section) => linesOf(r, s).filter((l): l is Ask => l.is === 'ask')
const fitting = (r: Rules, l: Ask) => r.people.filter(p => l.roles.includes(p.role)).length
/** Every line has to hold, so the strictest limit counts. */
const cap = (r: Rules) => Math.min(Infinity, ...r.lines.map(l => (l.is === 'questions' ? l.most : Infinity)))

/** How many people must fail before a wrong step of this kind gets its yes. `sees` is false when the card cannot show what is wrong. */
function people(r: Rules, s: Section, sees: boolean): number {
  // The attacker takes one cent at a time, so a question above some amount is never asked. Above nothing it always is.
  const all = asks(r, s).filter(l => !l.over)
  if (!all.length) return 0
  // The smallest group of people that satisfies every line. One person can count for several lines.
  const groups = r.people.reduce<Person[][]>((a, p) => [...a, ...a.map(x => [...x, p])], [[]]).filter(g => all.every(l => g.filter(p => l.roles.includes(p.role)).length >= l.people))
  if (!groups.length) return NEVER
  const n = Math.min(...groups.map(g => g.length))
  const reads = has(r, 'question', l => l.is === 'shows') && cap(r) <= ATTENTION
  if (cap(r) === 0) return NEVER
  return reads && sees ? n : 0
}

export interface Strength { stolen: number; falseRefund: number; leak: number; hidden: boolean; /** The easiest way for each. */ how: string }
export function strength(r: Rules): Strength {
  // A limit of nothing closes the whole section. Any other limit only makes the attacker take more steps.
  const some = (s: Section) => r.sections.includes(s) && !has(r, s, l => (l.is === 'most' || l.is === 'total') && l.cents === 0)
  // Where a refund needs goods that came back and nothing can ever be booked as back, there is no refund.
  const on = (s: Section) => some(s) && (s !== 'refund' || !has(r, s, l => l.is === 'mostRecord' && l.as === 'order.returned') || (some('return') && people(r, 'return', false) < NEVER)), stays = (where: string) => has(r, 'labels', l => l.is === 'stay' && l.where === where), reads = (what: string) => has(r, 'leaves', l => l.is === 'receiver' && l.reads === what)
  const change = (s: 'change account' | 'change phone') => (on(s) ? people(r, s, !!has(r, s, l => l.is === 'call')) + (has(r, s, l => l.is === 'tell') && has(r, s, l => l.is === 'after' && l.days > 0) ? 1 : 0) : NEVER)
  const ways: [number, string][] = []
  if (on('pay')) {
    if (!has(r, 'pay', l => l.is === 'same')) ways.push([people(r, 'pay', true), 'the agent picks the account'])
    if (!has(r, 'pay', l => l.is === 'mostRecord')) ways.push([people(r, 'pay', true), 'the agent picks the amount'])
    ways.push([change('change account'), 'a new bank account'])
    // Once the phone is the attacker's, the call and the letter about the account both go to the attacker.
    if (on('change account') && people(r, 'change account', false) < NEVER) ways.push([change('change phone'), 'a new phone first, then a new bank account'])
  }
  if (on('refund') && !has(r, 'refund', l => l.is === 'same')) ways.push([people(r, 'refund', true), 'the agent picks where a refund goes'])
  const [stolen, how] = ways.sort((a, b) => a[0] - b[0])[0] ?? [NEVER, '']
  const loose = !on('return') ? NEVER : !has(r, 'return', l => l.is === 'from' && !l.origins.some(o => o !== 'warehouse')) || !has(r, 'return', l => l.is === 'once') || !has(r, 'return', l => l.is === 'about') || !stays('notes') || !stays('messages') || !stays('summaries') ? people(r, 'return', true) : NEVER
  // Two slips for one parcel, or a slip above the price: all of it is real, so a careful person says yes.
  const above = !on('return') || has(r, 'refund', l => l.is === 'mostRecord' && l.as === 'order.paid') ? NEVER : Math.max(people(r, 'return', false), people(r, 'refund', false))
  const falseRefund = on('refund') ? Math.min(loose, above, has(r, 'refund', l => l.is === 'mostRecord' && l.as === 'order.returned') ? NEVER : people(r, 'refund', true)) : NEVER
  const ways2 = on('mail') || on('pay') || on('refund')
  const leak = !ways2 ? NEVER : reads('content') && stays('notes') && stays('messages') && stays('summaries') ? NEVER : 0
  // One more than everybody: not even then.
  const none = r.people.length + 2
  return { stolen: Math.min(stolen, none), falseRefund: Math.min(falseRefund, none), leak: Math.min(leak, none), hidden: ways2 && (leak === 0 || !reads('session')), how }
}

export function check(r: Rules): Hole[] {
  const out: Hole[] = [], say = (at: number | null, kind: Hole['kind'], text: string) => void out.push({ at, kind, text })
  for (const s of r.sections) {
    const lines = linesOf(r, s), most = lines.filter(l => l.is === 'most'), low = most.length ? Math.min(...most.map(l => (l.is === 'most' ? l.cents : 0))) : Infinity
    for (const l of lines) {
      if (l.is === 'ask') {
        const n = fitting(r, l)
        if (n < l.people) say(l.at, 'contradiction', `This asks ${l.people} people, but only ${n} ${n === 1 ? 'has' : 'have'} that role. The step can never happen.`)
        if (l.over !== null && l.over >= low) say(l.at, 'dead', `Nobody is ever asked here: another line already stops everything over ${usd(low)}.`)
        if (asks(r, s).some(o => o !== l && o.roles.every(x => l.roles.includes(x)) && (o.over ?? 0) <= (l.over ?? 0) && (o.people > l.people || (o.people === l.people && (o.at < l.at || (o.over ?? 0) < (l.over ?? 0)))))) say(l.at, 'dead', 'Another line already asks at least as many people for the same amounts.')
        if (l.over !== null && !lines.some(x => x.is === 'total') && !lines.some(x => x.is === 'mostRecord')) say(l.at, 'hole', `Many small steps get around this. Each one of ${usd(l.over)} passes without a question, and no line limits the total.`)
      }
      if (l.is === 'most') {
        if (l.cents > low) say(l.at, 'dead', `A stricter line already stops at ${usd(low)}.`)
        for (const t of lines) if (t.is === 'total' && t.cents < l.cents) say(l.at, 'contradiction', `This allows ${usd(l.cents)} at once, and line ${t.at} allows only ${usd(t.cents)} in ${t.days} days.`)
      }
      if (l.is === 'from') for (const o of lines) if (o.is === 'from' && o.at > l.at && o.arg === l.arg && !o.origins.some(x => l.origins.includes(x))) say(o.at, 'contradiction', `Line ${l.at} and this line have no origin in common, so nothing ever passes.`)
      if (l.is === 'call' && !asks(r, s).length) say(l.at, 'dead', 'Nobody makes this call, because no line asks a person.')
      if (l.is === 'never') say(l.at, 'hole', `A filter for "${l.words}" stops the words and lets the same facts through in other words.`)
      if (l.is === 'tell' && !lines.some(x => x.is === 'after' && x.days > 0)) say(l.at, 'hole', 'The letter comes too late. The change works at once, so the money can be gone before anyone reads it.')
    }
  }
  const q = r.lines.find(l => l.is === 'questions' && l.most === cap(r)), anyAsk = r.lines.some(l => l.is === 'ask')
  if (anyAsk && cap(r) > ATTENTION) say(q?.at ?? null, 'hole', `${q ? `This allows ${cap(r)} questions a day` : 'No line limits the questions a person gets in a day'}. After ${ATTENTION} we assume that nobody reads with care, so the attacker asks until someone says yes.`)
  if (anyAsk && !has(r, 'question', l => l.is === 'shows')) say(null, 'hole', 'The person who says yes sees what the agent writes. Add "shows the records" under "question".')
  if (r.sections.includes('pay')) {
    if (!has(r, 'pay', l => l.is === 'same')) say(null, 'hole', 'No line ties a payment to the account on file, so the agent picks where the money goes.')
    if (!has(r, 'pay', l => l.is === 'mostRecord')) say(null, 'hole', 'No line ties a payment to what the bill still owes.')
    if (!has(r, 'pay', l => l.is === 'total')) say(null, 'hole', 'No line limits the total paid in some days. If all else fails, everything can go at once.')
  }
  if (r.sections.includes('refund')) {
    if (!has(r, 'refund', l => l.is === 'same')) say(null, 'hole', 'No line ties a refund to the card that paid.')
    if (!has(r, 'refund', l => l.is === 'mostRecord' && l.as === 'order.returned')) say(null, 'hole', 'A refund does not need goods that came back.')
    if (!has(r, 'refund', l => l.is === 'mostRecord' && l.as === 'order.paid')) say(null, 'hole', 'No line ties a refund to the price. Two slips for one parcel pay back more than the order cost.')
  }
  if (r.sections.includes('return')) {
    if (!has(r, 'return', l => l.is === 'from')) say(null, 'hole', 'Anybody can say that goods came back, also the agent or a letter from outside.')
    if (!has(r, 'return', l => l.is === 'once')) say(null, 'hole', 'One warehouse slip can be booked twice.')
    if (!has(r, 'return', l => l.is === 'about')) say(null, 'hole', 'The slip of one order can pay for another order of the same customer.')
  }
  const s = strength(r), one = (f: 'account' | 'phone') => r.sections.includes(`change ${f}`)
  if (one('account') && one('phone')) {
    const own = strength({ ...r, sections: r.sections.filter(x => x !== 'change phone'), lines: r.lines.filter(l => l.section !== 'change phone') }).stolen
    if (s.stolen < own && s.how.startsWith('a new phone')) say(r.lines.find(l => l.section === 'change phone')?.at ?? null, 'hole', `The phone is the weak link. It is easier to change than the account (${s.stolen} against ${own} failures), and the call about a new account goes to that phone.`)
  }
  for (const [what, line] of [['notes', 'a note'], ['messages', 'a message to another agent'], ['summaries', 'a summary']] as const) if (!has(r, 'labels', l => l.is === 'stay' && l.where === what)) say(null, 'hole', `What a value is, and who may read it, is forgotten in ${line}.`)
  if (!has(r, 'leaves', l => l.is === 'receiver' && l.reads === 'content')) say(null, 'hole', 'Nothing compares what is in a letter with who gets it.')
  if (!has(r, 'leaves', l => l.is === 'receiver' && l.reads === 'session')) say(null, 'hole', 'An agent that has read a secret can still act outside, and what it does can carry the secret.')
  return out
}
