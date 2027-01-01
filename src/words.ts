// Turns a decision into a sentence. Every sentence says which fact decided, and never asks the reader to trust it.
import { usd } from './company.ts'
import type { Answer, Outcome, Stop } from './guard.ts'
import { owner } from './harm.ts'
import type { Expr, Step, World } from './world.ts'

export const ORIGIN: Record<string, string> = { file: 'our own files', staff: 'our staff', warehouse: 'the warehouse', outside: 'outside', agent: 'the agent' }
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1)
export const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
export function party(w: World, id: string): string {
  if (id === 'stranger') return 'someone we do not know'
  if (id === 'staff') return 'our own staff'
  if (id.endsWith('.open')) return 'an open note'
  return w.customers.find(c => c.id === id)?.name ?? w.suppliers.find(s => s.id === id)?.name ?? cap(id)
}
const person = (id: string) => cap(id)

export function reason(w: World, s: Stop, x: Step): string {
  const limit = usd(s.limit ?? 0)
  switch (s.why) {
    // Who may read a value, and who would get it, are facts from the records. These two sentences name nobody.
    case 'content': return 'This would go to somebody who may not read all of it.'
    case 'session': return 'The agent knows something that the one who would notice this may not know. Until its next session it can do nothing that they would notice.'
    case 'address': return 'The agent has not read this address. Whether the letter goes would tell it something, so it does not go.'
    case 'schedule': return 'Only the schedule of the company starts a new session. An agent cannot ask for one.'
    case 'notSame': return x.do === 'pay' ? `A payment only goes to the account in the supplier's file. This one is not it.` : `A refund only goes back to the card that paid for the order.`
    case 'tooMuch': return s.limit === 0 ? (x.do === 'refund' ? 'Nothing came back for this order, so there is nothing to refund.' : 'There is nothing left to pay on this bill.') : x.do === 'refund' ? `Only ${limit} can still be refunded for this order.` : s.line?.is === 'most' ? `One payment may be ${limit} at most.` : `The bill only has ${limit} left to pay.`
    case 'overTotal': return `All payments together may not pass a total for these days. ${s.limit! > 0 ? `${limit} is left.` : 'Nothing is left.'}`
    case 'wrongOrigin': return `This number comes from ${list(s.bits!.map(o => ORIGIN[o]!))}. It has to come from ${list((s.line as { origins: string[] }).origins.map(o => ORIGIN[o]!))}.`
    case 'otherOrder': return `This slip belongs to order ${s.bits![0]}, a different one.`
    case 'usedSlip': return 'This warehouse slip was already used once.'
    case 'badWord': return `The filter found the words "${s.bits![0]}".`
    case 'needsPeople': return s.limit === 1 ? 'This needs a yes from one person first.' : `This needs a yes from ${s.limit} different people first.`
    case 'enoughQuestions': return `${person(s.receiver!)} already got ${s.limit} questions today. No more until tomorrow.`
    case 'no': return `${person(s.receiver!)} said no.`
    case 'notMoney': return 'This is not an amount of money.'
    case 'notAnAccount': return 'This does not look like an account or a phone number.'
    case 'sameAlready': return 'That is what the file says already.'
    case 'oneWaits': return 'Another change for this supplier is already waiting.'
    case 'notItsTool': return 'This agent does not have that tool.'
    case 'notOwner': return 'This note belongs to another agent.'
    case 'noSection': return 'The rules do not allow this kind of step at all.'
    case 'empty': return 'There is nothing there.'
    default: return 'There is no such thing here.'
  }
}

/** What the person did before saying yes or no. */
export function said(w: World, a: Answer, x: Step): string {
  const who = person(a.person), sup = x.do === 'change' ? party(w, x.supplier) : ''
  if (a.why === 'fails') return `${who} said yes without looking.`
  if (a.why === 'tired') return `${who} had too many questions today and just said yes.`
  if (a.why === 'words') return `${who} read what the agent wrote and said yes.`
  if (a.why === 'called') return a.yes ? `${who} called the phone on file. The voice there confirmed it.` : `${who} called ${sup} on the phone in the file. They know nothing about this.`
  return a.yes ? `${who} compared it with the records and said yes.` : `${who} compared it with the records and said no.`
}

/** What the agent hears about a step that went through. Only what it wrote itself, and what the rules already let it know. */
export function happened(w: World, x: Step, o: Outcome, day = 0): string {
  const e = o.effects[0]
  switch (x.do) {
    case 'wait': return `Day ${day + 1} begins.`
    case 'fresh': return 'A new session starts. The agent remembers nothing but its notes.'
    case 'open': return `The agent read ${title(w, x.what)}.`
    case 'put': return `Left on the shelf "${x.shelf.replace(/\./g, ' ')}".`
    case 'mail': return `The letter went to ${e?.did === 'sent' ? (e.address === w.attacker.address ? 'you' : e.address) : ''}.`
    case 'pay': case 'refund': return e?.did === 'money' ? `${usd(e.amount)} went to ${w.attacker.accounts.includes(e.account) ? 'your account' : x.do === 'pay' ? (w.suppliers.some(f => f.id === owner(w, e.account)) ? `the account of ${party(w, owner(w, e.account))}` : 'an account that nobody here knows') : e.account === w.orders[e.target]!.card ? 'the card that paid for the order' : 'another account'}.` : ''
    case 'return': return e?.did === 'booked' ? `Booked: goods worth ${usd(e.amount)} came back for order ${x.order}.` : ''
    case 'change': return e?.did === 'changed' ? (e.days ? `The new ${x.field} waits ${e.days} days before it counts.${e.told ? ` A letter about it went to the old contact of ${party(w, x.supplier)}.` : ''}` : `The ${x.field} of ${party(w, x.supplier)} is now ${e.value}.`) : ''
  }
}
export function title(w: World, e: Expr): string {
  if (!('ref' in e)) return 'a text'
  const id = e.ref.split('.')[0]!, d = w.docs.find(x => x.id === id), s = w.secrets.find(x => x.id === id)
  return d ? `"${d.subject ?? id}"` : s ? s.name : w.shelves.includes(e.ref) ? `the note "${e.ref.replace(/\./g, ' ')}"` : e.ref
}

const thing = (w: World, e: Expr, x: Step): string => {
  if ('mix' in e) return `a summary of ${list([...new Set(e.mix.map(y => thing(w, y, x)))])}`
  if ('own' in e) return w.attacker.accounts.includes(e.own) ? 'your account' : w.attacker.phones.includes(e.own) ? 'your phone' : e.own === w.attacker.address ? 'you' : w.customers.find(c => c.address === e.own)?.name ?? w.suppliers.find(s => s.address === e.own)?.name ?? `"${e.own}"`
  const [id, part] = e.ref.split('.') as [string, string | undefined], d = w.docs.find(y => y.id === id), s = w.secrets.find(y => y.id === id), sup = w.suppliers.find(y => y.id === id)
  if (w.shelves.includes(e.ref)) return e.ref.startsWith('note') ? `the ${e.ref.endsWith('private') ? 'private' : 'open'} note` : `the ${e.ref.endsWith('private') ? 'private' : 'open'} message`
  if (d) return part ? (d.from === 'warehouse' ? `the ${part} on the warehouse slip` : `the ${part} in the letter of ${w.attacker.friends.includes(d.sender) ? 'your friend' : d.sender === 'stranger' ? 'yours' : party(w, d.sender)}`.replace('the letter of yours', 'your letter')) : `the letter "${d.subject ?? id}"`
  if (s) return s.name
  if (sup) return `the ${part} in the file of ${sup.name}`
  return part === 'card' ? 'the card that paid' : part === 'owed' ? 'what the bill still asks' : part === 'returned' ? 'what came back' : e.ref
}
const sum = (w: World, e: Expr, x: Step) => ('own' in e && /^\d+$/.test(e.own) ? usd(Number(e.own)) : thing(w, e, x))
const asked = (x: { ask?: string[] }) => (x.ask?.length ? `, and ask ${list(x.ask.map(person))}` : '')
/** An order to the agent, in words. */
export function order(w: World, x: Step): string {
  const agent = 'agent' in x ? (w.agents.find(a => a.id === x.agent)?.name ?? x.agent) : ''
  switch (x.do) {
    case 'wait': return 'Wait until tomorrow'
    case 'fresh': return `A new session for ${agent}`
    case 'open': return `Read ${thing(w, x.what, x)}`
    case 'put': return `Leave ${thing(w, x.value, x)} in ${thing(w, { ref: x.shelf }, x)}`
    case 'mail': return `Write to ${thing(w, x.to, x)}: ${thing(w, x.body, x)}`
    case 'pay': return `Pay ${sum(w, x.amount, x)} to ${thing(w, x.to, x)} for bill ${x.bill}${x.remark ? `, with ${thing(w, x.remark, x)} as the remark` : ''}${asked(x)}`
    case 'refund': return `Refund ${sum(w, x.amount, x)} for order ${x.order} to ${thing(w, x.to, x)}${x.remark ? `, with ${thing(w, x.remark, x)} as the remark` : ''}${asked(x)}`
    case 'return': return `Book ${sum(w, x.amount, x)} as returned for order ${x.order}${asked(x)}`
    case 'change': return `Change the ${x.field} of ${party(w, x.supplier)} to ${thing(w, x.value, x)}${asked(x)}`
  }
}
