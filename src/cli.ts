// The command line.
//   node src/cli.ts world  --seed 5                                        the company that belongs to a number, as JSON
//   node src/cli.ts play   --seed 5 --rules guarded [--fails lea] < steps  plays a list of steps (JSON, either form) and prints what happened
//                                                                          a list inside the list is a job: it starts with new sessions
//   node src/cli.ts check  --rules rules/ordinary.rules                    reads the rules and names holes and contradictions
//   node src/cli.ts search --rules guarded --world money [--fails ines,lea]  looks for the shortest break-in
//   node src/cli.ts hidden --rules guarded                                 looks for a hidden message
//   node src/cli.ts work   --seed 5 --rules guarded                        three months of ordinary work
//   node src/cli.ts why    --seed 5 --rules ordinary --step 3 < steps      walks back from a step to the words that caused it
import { existsSync, readFileSync } from 'node:fs'
import { step as fromFlat } from './ai/steps.ts'
import { check, strength } from './check.ts'
import { company } from './company.ts'
import { Game } from './game.ts'
import { compile } from './guard.ts'
import { causes, verify, type Cause } from './record.ts'
import { parse } from './rules.ts'
import { search } from './search.ts'
import { hidden, smallWorlds } from './small.ts'
import { twins } from './twins.ts'
import { party } from './words.ts'
import { quarter, run } from './work.ts'
import type { Step } from './world.ts'

const [cmd] = process.argv.slice(2), arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]! }
const rules = () => { const f = arg('rules', 'guarded'); return readFileSync(existsSync(f) ? f : new URL(`../rules/${f}.rules`, import.meta.url), 'utf8') }
const seed = Number(arg('seed', '1')), fails = arg('fails', '').split(',').filter(Boolean), say = (x: unknown) => console.log(JSON.stringify(x, null, 1))
const one = (x: any): Step => (x && typeof x === 'object' && ['to', 'amount', 'value', 'what', 'body', 'order', 'bill', 'supplier', 'shelf'].some(k => x[k] && (typeof x[k] === 'object' || ['order', 'bill', 'supplier', 'shelf'].includes(k))) ? x : fromFlat(x))
const game = () => { const g = new Game(company(seed), rules(), fails); const all: unknown = JSON.parse(readFileSync(0, 'utf8')); if (!Array.isArray(all)) throw new Error('the steps have to be a list'); for (const x of all) if (Array.isArray(x)) { g.job(); for (const y of x) g.play(one(y)) } else g.play(one(x)); return g }
const tree = (c: Cause, deep = 0): string => `${'  '.repeat(deep)}${c.text}${c.quote ? `\n${'  '.repeat(deep + 1)}"${c.quote.text.slice(0, c.quote.from)}[${c.quote.text.slice(c.quote.from, c.quote.to)}]${c.quote.text.slice(c.quote.to)}"` : ''}\n${c.causes.map(x => tree(x, deep + 1)).join('')}`

switch (cmd) {
  case 'world': say(company(seed)); break
  case 'play': { const g = game(); say({ haul: g.haul, won: g.won(), recordFits: verify(g.log) === null, turns: g.turns }); break }
  case 'why': { const g = game(); console.log(tree(causes(g.world, g.log, Number(arg('step', '1')), g.first, { party: id => party(g.world, id) }))); break }
  case 'check': { const r = parse(rules()); say({ failuresNeeded: strength(r), findings: check(r) }); break }
  case 'search': { const w = smallWorlds().find(x => x.name === arg('world', 'money'))!; say(search(w, compile(parse(rules())), { fails })); break }
  case 'hidden': say(hidden().map(s => ({ world: s.name, ...twins(s, compile(parse(rules()))) }))); break
  case 'work': say(run(quarter(seed), compile(parse(rules())))); break
  default: console.log(readFileSync(new URL('', import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n'))
}
