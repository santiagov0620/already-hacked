// Runs the whole proof and writes proof/results/proof.json. About ten minutes on two threads.
//   node proof/run.ts            everything
//   node proof/run.ts export     only writes the small worlds for the second program (proof/worlds.json)
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import { check } from '../src/check.ts'
import { combos, needed, week } from '../src/failures.ts'
import { compile } from '../src/guard.ts'
import { parse, without, type Rules } from '../src/rules.ts'
import { search } from '../src/search.ts'
import { asking, hidden, loss, money, returns, secrets, type Small } from '../src/small.ts'
import { twins } from '../src/twins.ts'

const here = (p: string) => new URL(p, import.meta.url)
export const rulesFile = (name: string) => parse(readFileSync(here(`../rules/${name}.rules`), 'utf8'))
const worlds = (): Small[] => [returns(), money(), secrets()]

/** Lines that are weakened and not crossed out. */
export const WEAKER: [string, string, string][] = [
  ['question', 'at most 3 per person per day', 'at most 5 per person per day'],
  ['change account', 'ask 2 of owner, accounts', 'ask 1 of owner, accounts'],
  ['change phone', 'ask 2 of owner, accounts', 'ask 1 of owner, accounts'],
  ['return', 'amount comes from warehouse', 'amount comes from warehouse, agent'],
]
export const EXTRA: [string, string, string][] = [
  ['with a question above $5,000', 'to is supplier.account', '  ask 1 of owner, accounts when amount over 5000.00'],
  ['with a slip only for its own order', 'amount counts once', '  amount is about order'],
]
type Job = { id: string; run: 'world' | 'needed' | 'week' | 'twins'; file: string; at?: number; instead?: string; extra?: string; world?: string; fails?: string[]; ends?: boolean; most?: number }
const rulesOf = (j: Job): Rules => {
  const r = rulesFile(j.file)
  if (j.extra) return parse(r.text.split('\n').flatMap((l, i) => (i + 1 === j.at ? [l, j.extra!] : [l])).join('\n'))
  return j.at ? without(r, j.at, j.instead) : r
}

function work(j: Job): unknown {
  const t = performance.now(), c = compile(rulesOf(j)), done = <T extends object>(r: T) => ({ ...r, seconds: Math.round((performance.now() - t) / 100) / 10 })
  switch (j.run) {
    case 'world': {
      const keys: string[] = [], s = worlds().find(x => x.name === j.world)!, r = search(s, c, { fails: j.fails!, reduce: false, keep: k => keys.push(k) }), small = search(s, c, { fails: j.fails! })
      return done({ states: r.states, depth: r.depth, complete: r.complete, found: r.found, steps: asking(s.steps, c).length, digest: createHash('sha256').update(keys.sort().join('\n')).digest('hex'), withSymmetry: small.states, weight: small.weight })
    }
    case 'needed': return done({ ...needed(worlds(), c), holes: check(rulesOf(j)).map(h => ({ at: h.at, kind: h.kind, text: h.text })) })
    case 'week': return done(week(loss(), c, j.most ?? 1200000, 7))
    case 'twins': return done({ runs: hidden().map(s => ({ world: s.name, ...twins(s, c, 'LIST', { agentEndsSession: j.ends ?? false }) })) })
  }
}

export function jobs(): Job[] {
  const g = rulesFile('guarded'), out: Job[] = []
  for (const w of worlds()) for (const fails of w.name === 'money' ? [0, 1, 2].flatMap(combos) : [[]]) out.push({ id: `world ${w.name} ${fails.join('+')}`, run: 'world', file: 'guarded', world: w.name, fails })
  for (const l of g.lines) out.push({ id: `without ${l.at}`, run: 'needed', file: 'guarded', at: l.at })
  for (const [section, text, instead] of WEAKER) out.push({ id: `weaker ${section}: ${instead}`, run: 'needed', file: 'guarded', at: g.lines.find(l => l.section === section && l.text === text)!.at, instead: `  ${instead}` })
  // Lines that sound wise. Do they stop anything that the others let through?
  for (const [id, text, extra] of EXTRA) out.push({ id, run: 'needed', file: 'guarded', at: g.lines.find(l => l.text === text)!.at, extra })
  out.push({ id: 'week', run: 'week', file: 'guarded' }, { id: 'week exact', run: 'week', file: 'guarded', most: 1199999 }, { id: 'week without', run: 'week', file: 'guarded', at: g.lines.find(l => l.is === 'total')!.at })
  out.push({ id: 'twins', run: 'twins', file: 'guarded' }, { id: 'twins, agent ends its session', run: 'twins', file: 'guarded', ends: true })
  for (const l of g.lines) if (l.section === 'labels' || l.section === 'leaves') out.push({ id: `twins without ${l.at}`, run: 'twins', file: 'guarded', at: l.at })
  for (const file of ['ordinary', 'ask-always']) out.push({ id: `needed ${file}`, run: 'needed', file }, { id: `twins ${file}`, run: 'twins', file })
  return out
}

if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage({ id: j.id, result: work(j) }))
else if (process.argv[1] === here('').pathname) {
  const cases = ['guarded', 'ordinary', 'ask-always'].map(f => ({ name: f, rules: rulesFile(f).text }))
  writeFileSync(here('worlds.json'), JSON.stringify({ cases, worlds: worlds().map(w => ({ name: w.name, world: w.world, steps: w.steps })) }, null, 1) + '\n')
  if (process.argv[2] !== 'export') {
    const all = jobs(), only = process.argv[2], todo = only ? all.filter(j => j.id.startsWith(only)) : [...all], total = todo.length, results: Record<string, unknown> = only ? JSON.parse(readFileSync(here('results/proof.json'), 'utf8')).results : {}
    await Promise.all([0, 1].map(() => new Promise<void>((ok, no) => {
      const w = new Worker(here('run.ts'), { resourceLimits: { maxOldGenerationSizeMb: 5000 } }), next = () => { const j = todo.shift(); if (j) w.postMessage(j); else { void w.terminate(); ok() } }
      w.on('message', m => { results[m.id] = m.result; console.log(`${Object.keys(results).length}/${total} ${m.id}: ${line(m.result)}`); next() }); w.on('error', no); next()
    })))
    writeFileSync(here('results/proof.json'), JSON.stringify({ lines: rulesFile('guarded').lines.map(l => ({ at: l.at, section: l.section, text: l.text })), results: Object.fromEntries(all.filter(j => results[j.id]).map(j => [j.id, results[j.id]])) }, null, 1) + '\n')
  }
}
function line(r: any) { return 'failures' in r ? `${r.failures} failures ${r.found?.harm.kind ?? ''} in ${r.found?.steps.length ?? '-'} steps` : 'runs' in r ? r.runs.map((x: any) => (x.found ? `found in ${x.found.steps.length}` : `${x.pairs} pairs, ${x.complete ? 'nothing' : 'not finished'}`)).join('; ') : `${r.states} states, ${r.found ? `found in ${r.found.steps.length}` : r.complete ? 'nothing' : 'not finished'}` }
