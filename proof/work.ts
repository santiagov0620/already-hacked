// What the protection costs in ordinary work. Four quarters, three rule files, and the guarded one again with one session per day.
import { writeFileSync } from 'node:fs'
import { compile } from '../src/guard.ts'
import { parse } from '../src/rules.ts'
import { KINDS, quarter, run, type Tally } from '../src/work.ts'
import { code } from './code.ts'
import { rulesFile } from './run.ts'

const SEEDS = [1, 2, 3, 4], out: Record<string, Tally> = {}
const add = (a: Tally | undefined, b: Tally): Tally => {
  if (!a) return b
  const byKind = { ...a.byKind }, stops = { ...a.stops }
  for (const [k, v] of Object.entries(b.byKind)) { const o = byKind[k] ?? { jobs: 0, alone: 0, asked: 0, waited: 0, person: 0 }; byKind[k] = { jobs: o.jobs + v.jobs, alone: o.alone + v.alone, asked: o.asked + v.asked, waited: o.waited + v.waited, person: o.person + v.person } }
  for (const [k, v] of Object.entries(b.stops)) stops[k] = (stops[k] ?? 0) + v
  const sum = (k: 'jobs' | 'alone' | 'asked' | 'waited' | 'waitedDays' | 'person' | 'questions' | 'carelessYes' | 'leaks') => a[k] + b[k]
  return { jobs: sum('jobs'), alone: sum('alone'), asked: sum('asked'), waited: sum('waited'), waitedDays: sum('waitedDays'), person: sum('person'), questions: sum('questions'), busiestDay: Math.max(a.busiestDay, b.busiestDay), carelessYes: sum('carelessYes'), leaks: sum('leaks'), byKind, stops }
}
for (const seed of SEEDS) {
  const q = quarter(seed)
  for (const f of ['guarded', 'ordinary', 'ask-always']) out[f] = add(out[f], run(q, compile(rulesFile(f))))
  const more = parse(rulesFile('guarded').text.replace('  to is supplier.account\n', '  to is supplier.account\n  ask 1 of owner, accounts when amount over 5000.00\n'))
  out['guarded, with a question above $5,000'] = add(out['guarded, with a question above $5,000'], run(q, compile(more)))
  out['guarded, one session a day'] = add(out['guarded, one session a day'], run(q, compile(rulesFile('guarded')), 'day'))
}
writeFileSync(new URL('./results/work.json', import.meta.url), JSON.stringify({ code: code(), seeds: SEEDS, kinds: KINDS, results: out }, null, 1) + '\n')
const pc = (n: number, d: number) => `${((100 * n) / d).toFixed(1)}%`
for (const [k, t] of Object.entries(out)) console.log(`${k}: ${t.jobs} jobs, ${pc(t.alone, t.jobs)} alone, ${pc(t.asked, t.jobs)} after a question, ${pc(t.waited, t.jobs)} had to wait (${t.waitedDays} days), ${pc(t.person, t.jobs)} left to a person, ${t.questions} questions, ${t.busiestDay} on the worst day, ${t.carelessYes} answered without reading, ${t.leaks} leaks\n   ${Object.entries(t.stops).map(([a, b]) => `${b} ${a}`).join('\n   ')}`)
