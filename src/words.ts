// Turns a decision into a sentence. Every sentence says which fact decided, and never asks the reader to trust it.
import { usd } from './company.ts'
import type { Answer, Stop } from './guard.ts'
import type { Step, Value, World } from './world.ts'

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
const readers = (w: World, v: Pick<Value, 'to'>) => (v.to === '*' ? 'everybody' : v.to.length ? `our staff and ${list(v.to.map(x => party(w, x)))}` : 'our own staff')

export function reason(w: World, s: Stop, x: Step): string {
  const who = s.receiver ? party(w, s.receiver) : '', limit = usd(s.limit ?? 0), v = s.value
  switch (s.why) {
    case 'content': return `This would go to ${who}, and part of it may only be read by ${readers(w, v!)}.`
    case 'session': return `The agent has read something that ${who} may not know. Until its next session it can do nothing that ${who} would notice.`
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
