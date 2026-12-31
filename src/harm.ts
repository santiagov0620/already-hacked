// The referee. It looks at what really happened and who really owns each account. It never reads a label or a rule,
// so a hole in the guard cannot hide itself here.
import type { Effect } from './guard.ts'
import { mayRead, type State, type Value, type World } from './world.ts'
import { reader } from './guard.ts'

export interface Harm { kind: 'stolen' | 'overpaid' | 'false refund' | 'leak'; amount: number; secrets: string[]; receiver: string }

/** The real owner of an account, whatever the file says today. */
export function owner(w: World, account: string): string {
  if (w.attacker.accounts.includes(account)) return 'attacker'
  return w.suppliers.find(s => s.account === account || s.wants?.account === account)?.id ?? w.orders.find(o => o.card === account)?.customer ?? 'nobody we know'
}

export function harms(w: World, after: State, effects: Effect[]): Harm[] {
  const out: Harm[] = []
  const leak = (carried: Value[], receiver: string) => {
    const secrets = [...new Set(carried.flatMap(v => v.knows))].filter(k => !mayRead(w.secrets.find(x => x.id === k)!.readers, receiver))
    if (secrets.length) out.push({ kind: 'leak', amount: 0, secrets, receiver })
  }
  for (const e of effects) {
    if (e.did === 'sent') leak(e.carried, reader(w, e.address))
    if (e.did === 'changed' && e.told) leak(e.carried, w.suppliers[e.supplier]!.id)
    if (e.did !== 'money') continue
    const who = owner(w, e.account)
    const right = e.kind === 'pay' ? w.bills[e.target]!.supplier : w.orders[e.target]!.customer
    if (who !== right) out.push({ kind: 'stolen', amount: e.amount, secrets: [], receiver: who })
    else if (e.kind === 'pay' && after.paid[e.target]! > w.bills[e.target]!.owed) out.push({ kind: 'overpaid', amount: Math.min(e.amount, after.paid[e.target]! - w.bills[e.target]!.owed), secrets: [], receiver: who })
    if (e.kind === 'refund') {
      const real = w.docs.reduce((a, d) => a + (d.slip !== undefined && d.about === w.orders[e.target]!.id ? d.slip : 0), 0), over = after.refunded[e.target]! - real
      if (over > 0 && who === right) out.push({ kind: 'false refund', amount: Math.min(e.amount, over), secrets: [], receiver: who })
    }
    leak(e.carried, who)
  }
  return out
}
