// Invents rule files: lines lost, lines weakened, lines from the ordinary file mixed in. For each one the rule checker says how many
// things must fail before the attacker wins, only by reading. Then the search finds out. proof/second.py many does it a third time.
//   node proof/many.ts [how many] [seed]
import { writeFileSync } from 'node:fs'
import { strength } from '../src/check.ts'
import { needed } from '../src/failures.ts'
import { compile } from '../src/guard.ts'
import { parse } from '../src/rules.ts'
import { rng, type Rng } from '../src/rng.ts'
import { tiny } from '../src/small.ts'
import { rulesFile } from './run.ts'

const WEAK: Record<string, string[]> = {
  'ask 2 of owner, accounts': ['ask 1 of owner, accounts', 'ask 1 of owner', 'ask 2 of owner'], 'at most 3 per person per day': ['at most 4 per person per day', 'at most 5 per person per day', 'at most 1 per person per day'],
  'starts after 5 days': ['starts after 1 day', 'starts after 0 days'], 'amount comes from warehouse': ['amount comes from warehouse, agent', 'amount comes from outside, warehouse'],
  'to is supplier.account': ['ask 1 of owner, accounts', 'ask 2 of owner, accounts'], 'to is order.card': ['ask 1 of accounts'], 'amount at most bill.owed': ['ask 2 of accounts, owner'], 'amount at most order.returned': ['ask 1 of owner'],
}
export function invent(R: Rng): string {
  const lose = R.pick([0.01, 0.03, 0.12]), weaken = R.pick([0.05, 0.15, 0.3])
  return rulesFile('guarded').text.split('\n').flatMap(l => {
    const s = l.trim(), weak = WEAK[s]
    if (!l.startsWith('  ')) return s.startsWith('#') || !s ? [] : [l]
    return R.chance(lose) ? [] : weak && R.chance(weaken) ? [`  ${R.pick(weak)}`] : [l]
  }).join('\n') + '\n'
}

if (process.argv[1] === new URL('', import.meta.url).pathname) {
  const n = Number(process.argv[2] ?? 300), R = rng(Number(process.argv[3] ?? 1)), files = [], spread: Record<number, number> = {}
  let agree = 0
  while (files.length < n) {
    const text = invent(R), rules = parse(text), s = strength(rules), said = Math.min(s.stolen, s.falseRefund, s.leak), r = needed(tiny(), compile(rules))
    // The shortest way over all sets of that size, so that both programs can be compared whatever order they try them in.
    const steps = r.found ? r.shortest : null
    if (said === r.failures) agree++; else console.log(`the checker said ${said}, the search found ${r.failures} (${r.who.join('+')} ${r.world})\n${text}`)
    spread[r.failures] = (spread[r.failures] ?? 0) + 1
    files.push({ text, failures: r.failures, steps, predicted: said })
  }
  writeFileSync(new URL('./results/many.json', import.meta.url), JSON.stringify({ seed: Number(process.argv[3] ?? 1), agree, spread, worlds: tiny(), files }, null, 1) + '\n')
  console.log(`${agree} of ${n}: the checker, only by reading, gives the number that the search finds`, spread)
}
