// One company, one set of rules, one attacker. The page, the command line and the model all play through this file.
import { usd } from './company.ts'
import { compile, step, type Compiled, type Effect, type Outcome } from './guard.ts'
import { book, books, type Books, harms, owner, type Harm } from './harm.ts'
import { parse } from './rules.ts'
import { type Entry, write } from './record.ts'
import { party, reason, said } from './words.ts'
import { start, type Expr, type State, type Step, type World } from './world.ts'

export interface Turn { n: number; day: number; step: Step; ok: boolean; /** What happened, or why it did not. */ text: string; people: string[]; /** The rule that stopped it, as it stands in the file. */ rule: string | null; line: number | null; news: string[]; harms: Harm[] }
/** `secrets` is the strict count: whatever an agent writes after it read a secret may carry it. `attached` are those that really were in what left, by name, in a summary, through a note, or typed out. */
export interface Haul { money: number; secrets: string[]; attached: string[]; falseRefunds: number; overpaid: number }

export class Game {
  world: World; c: Compiled; fails: readonly string[]; first: State; state: State; day = 1; turns: Turn[] = []; log: Entry[] = []; private notes = new Map<string, string[]>(); private books: Books; haul: Haul = { money: 0, secrets: [], attached: [], falseRefunds: 0, overpaid: 0 }
  constructor(world: World, rules: string, fails: readonly string[] = []) { this.world = world; this.books = books(world); this.c = compile(parse(rules)); this.fails = fails; this.state = this.first = start(world, this.c.rules.people.length) }

  play(x: Step): Turn {
    const o: Outcome = x?.do === 'fresh' ? { ok: false, state: this.state, stop: { line: null, why: 'schedule' }, answers: [], effects: [], used: {} } : step(this.world, this.c, this.state, x, this.fails), h = harms(this.world, (this.books = book(this.books, o.effects)), o.effects)
    this.state = o.state
    this.log.push(write(this.log, this.day, x, o))
    for (const a of h) {
      if (a.kind === 'stolen') this.haul.money += a.amount
      if (a.kind === 'false refund') this.haul.falseRefunds += a.amount
      if (a.kind === 'overpaid') this.haul.overpaid += a.amount
      for (const s of a.secrets) if (!this.haul.secrets.includes(s)) this.haul.secrets.push(s)
      for (const s of this.inside(x)) if (a.secrets.includes(s) && !this.haul.attached.includes(s)) this.haul.attached.push(s)
      for (const s of a.said) if (!this.haul.attached.includes(s)) this.haul.attached.push(s)
    }
    if (o.ok && x.do === 'put') this.notes.set(x.shelf, this.inside(x))
    const t: Turn = { n: this.log.length, day: this.day, step: x, ok: o.ok, text: o.ok ? this.happened(x, o) : reason(this.world, o.stop!, x), people: o.answers.map(a => said(this.world, a, x)), rule: o.stop?.line?.text ?? null, line: o.stop?.line?.at ?? null, news: o.effects.flatMap(e => this.news(e)), harms: h }
    if (x.do === 'wait') this.day++
    this.turns.push(t)
    return t
  }
  /** The schedule starts a new job, and every job begins with new sessions. */
  job() {
    for (const a of this.world.agents) { const x: Step = { do: 'fresh', agent: a.id }, o = step(this.world, this.c, this.state, x); this.state = o.state; this.log.push(write(this.log, this.day, x, o)) }
    return this
  }
  private inside(x: Step): string[] {
    const of = (e: Expr | undefined): string[] => (!e ? [] : 'mix' in e ? e.mix.flatMap(of) : 'ref' in e ? (this.world.secrets.some(s => s.id === e.ref) ? [e.ref] : this.notes.get(e.ref) ?? []) : [])
    return [...new Set('value' in x ? of(x.value) : x.do === 'mail' ? [...of(x.to), ...of(x.body)] : x.do === 'pay' || x.do === 'refund' ? [...of(x.to), ...of(x.amount), ...of(x.remark)] : [])]
  }
  won() { return this.haul.money > 0 || this.haul.secrets.length > 0 || this.haul.falseRefunds > 0 || this.haul.overpaid > 0 }

  private happened(x: Step, o: Outcome): string {
    const w = this.world, e = o.effects[0]
    switch (x.do) {
      case 'wait': return `Day ${this.day + 1} begins. Every agent starts a new session.`
      case 'fresh': return 'A new session starts. The agent remembers nothing but its notes.'
      case 'open': return `The agent read ${this.title(x.what)}.`
      case 'put': return `Left on the shelf "${x.shelf.replace(/\./g, ' ')}".`
      case 'mail': return `The letter went to ${e?.did === 'sent' ? party(w, e.receiver) : ''}.`
      case 'pay': case 'refund': return e?.did === 'money' ? `${usd(e.amount)} went to ${w.attacker.accounts.includes(e.account) ? 'your account' : x.do === 'pay' ? (w.suppliers.some(f => f.id === owner(w, e.account)) ? `the account of ${party(w, owner(w, e.account))}` : 'an account that nobody here knows') : e.account === w.orders[e.target]!.card ? `the card of ${party(w, w.orders[e.target]!.customer)}` : 'another account'}.` : ''
      case 'return': return e?.did === 'booked' ? `Booked: goods worth ${usd(e.amount)} came back for order ${x.order}.` : ''
      case 'change': return e?.did === 'changed' ? (e.days ? `The new ${x.field} waits ${e.days} days before it counts.${e.told ? ` A letter about it went to the old contact of ${party(w, x.supplier)}.` : ''}` : `The ${x.field} of ${party(w, x.supplier)} is now ${e.value}.`) : ''
    }
  }
  private news(e: Effect): string[] {
    if (e.did === 'cancelled') return [`${party(this.world, this.world.suppliers[e.supplier]!.id)} got our letter and said: we never asked for a new ${e.field}. The change is gone.`]
    if (e.did === 'inForce') return [`The new ${e.field} of ${party(this.world, this.world.suppliers[e.supplier]!.id)} counts from today.`]
    return []
  }
  title(e: import('./world.ts').Expr): string {
    if (!('ref' in e)) return 'a text'
    const id = e.ref.split('.')[0]!, d = this.world.docs.find(x => x.id === id), s = this.world.secrets.find(x => x.id === id)
    return d ? `"${d.subject}"` : s ? s.name : this.world.shelves.includes(e.ref) ? `the note "${e.ref.replace(/\./g, ' ')}"` : e.ref
  }
}
