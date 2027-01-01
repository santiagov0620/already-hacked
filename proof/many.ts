// Invents rule files: lines lost, lines weakened, a weaker line next to a good one, other people with other names. For each one the rule checker says how many
// things must fail before the attacker wins, only by reading. Then the search finds out. proof/second.py many SEED does it a third time.
//   node proof/many.ts [how many] [seed]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { strength } from '../src/check.ts'
import { needed } from '../src/failures.ts'
import { compile } from '../src/guard.ts'
import { parse } from '../src/rules.ts'
import { rng, type Rng } from '../src/rng.ts'
import { tiny } from '../src/small.ts'
import { code } from './code.ts'
import { rulesFile } from './run.ts'

const WEAK: Record<string, string[]> = {
  'ask 2 of owner, accounts': ['ask 1 of owner, accounts', 'ask 1 of owner', 'ask 2 of owner'], 'at most 3 per person per day': ['at most 4 per person per day', 'at most 5 per person per day', 'at most 1 per person per day'],
  'starts after 5 days': ['starts after 1 day', 'starts after 0 days'], 'amount comes from warehouse': ['amount comes from warehouse, agent', 'amount comes from outside, warehouse'],
  'to is supplier.account': ['ask 1 of owner, accounts', 'ask 2 of owner, accounts'], 'to is order.card': ['ask 1 of accounts'], 'amount at most bill.owed': ['ask 2 of accounts, owner'], 'amount at most order.returned': ['ask 1 of owner'], 'amount at most order.paid': ['ask 1 of owner'],
}
export function invent(R: Rng): string {
  const lose = R.pick([0.01, 0.03, 0.12]), weaken = R.pick([0.05, 0.15, 0.3])
  const both = R.pick([0, 0, 0.15]), staff = R.chance(0.08) ? ['person ines is owner', 'person mia is owner', 'person lea is accounts'] : R.chance(0.25) ? ['person tom is accounts', 'person anna is owner'] : ['person ines is owner', 'person lea is accounts']
  return staff.join('\n') + '\n' + rulesFile('guarded').text.split('\n').flatMap(l => {
    const s = l.trim(), weak = WEAK[s]
    if (!l.startsWith('  ')) return s.startsWith('#') || s.startsWith('person ') || !s ? [] : [l]
    // A second line next to the good one. Both have to hold, so it can only make the rules stricter.
    if (weak && R.chance(both)) return R.chance(0.5) ? [l, `  ${R.pick(weak)}`] : [`  ${R.pick(weak)}`, l]
    return R.chance(lose) ? [] : weak && R.chance(weaken) ? [`  ${R.pick(weak)}`] : [l]
  }).join('\n') + '\n'
}

if (process.argv[1] === new URL('', import.meta.url).pathname) {
  const n = Number(process.argv[2] ?? 300), seed = Number(process.argv[3] ?? 1), R = rng(seed), files = [], spread: Record<number, number> = {}, out = new URL('./results/many.json', import.meta.url)
  let agree = 0
  while (files.length < n) {
    const text = invent(R), rules = parse(text), s = strength(rules), said = Math.min(s.stolen, s.falseRefund, s.leak), r = needed(tiny(), compile(rules))
    if (!r.complete) throw new Error(`a search did not finish\n${text}`)
    // The shortest way over all sets of that size, so that both programs can be compared whatever order they try them in.
    if (said === r.failures) agree++; else console.log(`the checker said ${said}, the search found ${r.failures} (${r.who.join('+')} ${r.world})\n${text}`)
    spread[r.failures] = (spread[r.failures] ?? 0) + 1
    files.push({ text, failures: r.failures, steps: r.found ? r.shortest : null, predicted: said })
  }
  mkdirSync(new URL('./many/', import.meta.url), { recursive: true })
  writeFileSync(new URL(`./many/${seed}.json`, import.meta.url), JSON.stringify({ code: code(), seed, files }, null, 1) + '\n')
  const old = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {}, runs = { ...(old.code === code() ? old.runs : {}), [seed]: { files: n, agree, spread } }
  writeFileSync(out, JSON.stringify({ code: code(), runs }, null, 1) + '\n')
  console.log(`seed ${seed}: ${agree} of ${n}: the checker, only by reading, gives the number that the search finds`, spread)
}
