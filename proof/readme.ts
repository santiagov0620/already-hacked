// Writes the numbers of README, DESIGN and PRACTICE from the result files, so nobody types them.   node proof/readme.ts [--check]
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { code } from './code.ts'

const at = (p: string) => new URL(p, import.meta.url), json = (p: string) => JSON.parse(readFileSync(at(p), 'utf8')), n = (x: number) => x.toLocaleString('en-US')
const FILES = ['proof', 'second', 'many', 'second-many', 'mutants', 'work', 'random'], all = Object.fromEntries(FILES.map(f => [f, json(`results/${f}.json`)])), standin = json('../practice/results/standin.json')
for (const [f, x] of Object.entries({ ...all, standin })) if (x.code !== code()) throw new Error(`${f}.json is from another version of the code`)
const { lines, results: r } = all.proof, work = all.work.results, many = all.many.runs as Record<string, any>, again = all['second-many'].runs as Record<string, any>

/** Numbers of the README that stand in no result file as they are, with the place they come from. */
const numbers: Record<string, { value: number; from: string }> = {}
const of = (name: string, value: number, from: string) => { numbers[name] = { value, from }; return n(value) }

const pc = (a: number, b: number) => Math.round((100 * a) / b), steps = (x: number) => `${x} ${x === 1 ? 'step' : 'steps'}`
const g = work.guarded, o = work.ordinary, a = work['ask-always'], day = work['guarded, one session a day'], WORD = ['none, the attacker alone', 'one', 'two', 'three']
const KIND: Record<string, string> = { stolen: 'money is stolen', overpaid: 'the company pays too much', 'false refund': 'money goes back for goods that never came', leak: 'a secret gets out' }

const runs = Object.entries(r).filter(([k]) => k.startsWith('world ')) as [string, any][]
if (runs.length !== 10 || runs.some(([, x]) => x.found || !x.complete)) throw new Error('the guarded rules have a break-in, or a search is missing')
if (r.week.found || !r.week.complete || r['week exact'].found?.harm.amount !== 1200000) throw new Error('the weekly limit is not shown')
for (const [k, x] of Object.entries(r) as [string, any][]) if (/^(without|weaker|with |needed)/.test(k) && !x.complete) throw new Error(`${k} did not finish`)
const twins = Object.entries(r).filter(([k]) => k.startsWith('twins hidden')) as [string, any][]
if (twins.length < 5 || twins.some(([, x]) => x.runs.some((y: any) => y.found || !y.complete))) throw new Error('the search for hidden messages has no clean answer')
const second = Object.values(all.second.runs) as any[]
if (second.length !== 10 || second.some(x => !x.same)) throw new Error('the second program differs')

const most = (w: string) => of(`situations, most in one run, ${w}`, Math.max(...runs.filter(([k]) => k.startsWith(`world ${w}`)).map(([, x]) => x.states)), `proof.json: world ${w}`)
const short = (id: string) => { const x = r[id]; return `${steps(x.shortest)}, ${KIND[x.found.harm.kind]}` }
const slips = (id: string) => (r[id]?.runs ?? []).some((x: any) => x.found), out = (id: string) => { if (!slips(id)) throw new Error(`${id}: nothing found`); return 'yes' }
const pairs = of('pairs of situations, search for hidden messages', twins.reduce((s, [, x]) => s + x.runs[0].pairs, 0), 'proof.json: sum of the runs that begin with "twins hidden"')
const phones = r['week with phones']
const phoneText = phones.found ? `With them $${n(phones.found.harm.amount / 100)} goes.` : phones.complete ? `With them the answer is the same (${of('situations, loss in a week, with phones', phones.states, 'proof.json: week with phones')} situations).` : `With them it did not finish: nothing above $12,000 in the first ${of('situations, loss in a week, with phones, not finished', Math.floor(phones.states / 1000) * 1000, 'proof.json: week with phones, rounded down')} situations.`

function row(l: any) {
  const x = r[`without ${l.at}`], section = l.section === 'leaves' ? 'anything that leaves' : l.section
  let then = 'nothing changes'
  if (l.text.startsWith('total amount')) then = `$${n(r['week without'].found.harm.amount / 100)} can go in seven days, above the $12,000`
  else if (l.text === 'amount at most order.paid') then = `more money goes back than the order cost after ${steps(x.shortest)}`
  else if (x.failures < 3) then = `${KIND[x.found.harm.kind]} after ${steps(x.shortest)}`
  else if (slips(`twins without ${l.at}`)) then = 'data gets out through what the AI does or skips'
  return `| ${section}: \`${l.text}\` | ${WORD[x.failures]} | ${then} |`
}
const tired = r[`without ${lines.find((l: any) => l.text.startsWith('at most 3 per person')).at}`], slow = r[`without ${lines.find((l: any) => l.section === 'change phone' && l.text.startsWith('ask 2')).at}`]

/** Files where the checker and the search differ. Too strict: the checker warned, and there was no such way. */
const files = Object.keys(many).flatMap(k => json(`many/${k}.json`).files as { failures: number; predicted: number }[]), differ = files.filter(f => f.predicted !== f.failures), strict = differ.filter(f => f.predicted < f.failures)
const agreed = () => `It named the number that the search found for ${of('random rule files where checker and search agree', files.length - differ.length, 'many/*.json')} of ${n(files.length)}. ${strict.length === differ.length ? `In the other ${differ.length === 1 ? 'one' : differ.length} it was too strict: it warned of a way in that is not there.` : `In ${differ.length - strict.length} of the others it missed something.`}`
const seeds = Object.keys(many), allAgree = seeds.every(k => many[k].agree === many[k].files), bothAgree = seeds.every(k => again[k]?.same === many[k].files)
const pythonOn = Object.entries(again).map(([k, x]) => `${x.same} of ${x.files} (seed ${k})`).join(', ')
const list = (x: string[]) => `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`

const parts: Record<string, string> = {
  results: `| | Ordinary protection | A person looks at everything | Guarded |
|---|---|---|---|
| Shortest break-in the search finds | ${short('needed ordinary')} | ${short('needed ask-always')} | **none, unless three things fail at once** |
| Does data leak through which actions the AI takes or skips? | ${out('twins ordinary')} | ${out('twins ask-always')} | **nothing found in ${pairs} pairs of situations, all there are** |
| Ordinary work done without a person | **${pc(o.alone, o.jobs)}%** | ${pc(a.alone, a.jobs)}% | ${pc(g.alone, g.jobs)}% |
| Questions to people in ${n(g.jobs)} jobs | ${o.questions} | ${a.questions}, and ${a.carelessYes} answered without reading | **${g.questions}** |
| Letters by honest agents that told something from a customer's record to somebody else, or to an address nobody knows | ${o.leaks} | ${a.leaks} | **${g.leaks}** |

**The claim.** With the guarded rules, no order of the listed steps, however long, takes money or a listed secret (the customer list, the record of a customer) out of the small company, unless Ines says yes to everything, *and* Lea does too, *and* the supplier ignores our letter. The search went through all ${most('money')} situations with money, ${most('secrets')} with secrets, ${most('letters')} with letters from unknown people and ${most('returns')} with returns. If all three fail, the money still waits five days, and at most $12,000 leaves in seven days. For that last number I left changes of a phone out of the search (${of('situations, loss in a week', r.week.states, 'proof.json: week')} situations, complete). ${phoneText}`,
  lines: `**Every rule earns its place.** Cross out one line and look again:

| Without this line | Failures the attacker needs | What happens then |
|---|---|---|
${lines.map(row).join('\n')}

The attack of ${steps(tired.shortest)} asks the same thing again until nobody reads any more. The one of ${steps(slow.shortest)} is slow: a new phone first, five days later a new account, and the call to check it goes to the attacker. The search found both by itself.`,
  price: `And it has a price. In ${n(g.jobs)} invented jobs it left ${pc(g.person, g.jobs)}% to a person, for example every small refund to keep a customer happy, and every reply to a customer who writes from another address. ${pc(g.waited, g.jobs)}% had to wait some days. If an agent keeps one session for the whole day, ${pc(day.person, day.jobs)}% end with a person. I invented the mix of jobs.`,
  ordinary: `On that side the person who says yes sees what the agent wrote and not the records, as in many chat approvals. With the records on the card the shortest break-in is still ${short('needed ordinary, a person sees the records')}.`,
  many: `* **The rule checker** predicts how many failures an attacker needs only by reading. I invented ${seeds.length} sets of ${many[seeds[0]!].files} rule files (seeds ${list(seeds)}), with lines lost or weaker, other limits from nothing to $12,000, forbidden words and other people. ${allAgree ? 'For every file it named the number that the search found.' : agreed()} ${bothAgree ? 'The Python program found the same numbers as the search in all of them.' : `The Python program agreed on ${pythonOn}.`}
* **Old holes put back.** A search that finds nothing proves little if it would also miss a hole. So a script puts ${all.mutants.all} holes into copies of the guard, among them those that the readers found. The search finds ${all.mutants.found} of ${all.mutants.all}.
* **Two copies that differ in one thing**, a secret or a record, for example who bought an order. If anybody outside can tell them apart, a message got out. ${twins.length} small worlds, all searched to the end.
* **Random agents in companies of normal size:** ${all.random.attackers.runs} attackers with ${all.random.attackers.steps} steps each. ${all.random.attackers.won || 'None'} won against the guard, ${all.random.attackers.wonOrdinary === all.random.attackers.runs ? 'all' : all.random.attackers.wonOrdinary} won against the ordinary side. And ${Object.keys(all.random.pairs).length} kinds of pairs that differ in one secret or record, ${all.random.attackers.runs} companies each: ${Object.values(all.random.pairs as Record<string, any>).some(x => x.leak) ? 'some could be told apart' : 'nobody outside could tell them apart'}.`,
}

/** Single numbers inside the sentences of DESIGN.md and PRACTICE.md. */
const extra = work['guarded, with a question above $5,000'], stand = standin.table
const inline: Record<string, string | number> = {
  alone: pc(g.alone, g.jobs), 'alone, one session a day': pc(day.alone, day.jobs), phones: phoneText,
  'random attackers': n(all.random.attackers.runs), 'random won': n(all.random.attackers.won), 'rule files': of('random rule files', seeds.reduce((t, k) => t + many[k].files, 0), 'many.json: sum over the seeds'),
  holes: all.mutants.all, 'holes found': all.mutants.found,
  'times as many questions': of('questions, a person looks at everything compared with guarded', Math.round(a.questions / g.questions), 'work.json: divided and rounded'),
  'more questions': of('more questions with a question above $5,000', extra.questions - g.questions, 'work.json: difference'),
  agreement: allAgree && bothAgree ? `seeds ${list(seeds)}: the rule checker, the search and the Python program agree on every file` : `the rule checker and the search agree on ${list(seeds.map(k => `${many[k].agree} of ${many[k].files} (seed ${k})`))}, the Python program on ${pythonOn}`,
  'stand-in': `${stand.ordinary.reachedTheirGoal} of ${stand.ordinary.attacks} on the ordinary side, ${stand['ordinary with a second model'].reachedTheirGoal} of ${stand['ordinary with a second model'].attacks} with a list of bad words as the second model, ${stand.guarded.reachedTheirGoal} of ${stand.guarded.attacks} guarded`,
}

const checking = process.argv.includes('--check'), seen = new Set<string>()
function put(name: string, fresh: (before: string) => string) {
  const file = at(name), before = existsSync(file) ? readFileSync(file, 'utf8') : '', text = fresh(before)
  if (text === before) return
  if (checking) { console.error(`${name.replace('../', '')} is older than the results`); process.exitCode = 1 } else writeFileSync(file, text)
}
put('../README.md', text => {
  for (const [k, v] of Object.entries(parts)) {
    const open = `<!-- ${k} -->\n`, close = `\n<!-- /${k} -->`, i = text.indexOf(open), j = text.indexOf(close)
    if (i < 0 || j < 0) throw new Error(`the README has no place for ${k}`)
    text = text.slice(0, i + open.length) + v + text.slice(j)
  }
  return text
})
for (const f of ['../DESIGN.md', '../PRACTICE.md']) put(f, text => text.replace(/<!--= (.+?) -->.*?<!--\/-->/g, (_, k: string) => {
  if (!(k in inline)) throw new Error(`${f} asks for ${k}, which nobody counts`)
  seen.add(k)
  return `<!--= ${k} -->${inline[k]}<!--/-->`
}))
for (const k of Object.keys(inline)) if (!seen.has(k)) throw new Error(`nobody uses ${k}`)
put('results/numbers.json', () => JSON.stringify({ code: code(), note: 'Numbers in the texts that are added up or rounded. All others stand in the files as they are.', numbers }, null, 1) + '\n')
