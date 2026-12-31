// Writes the numbers of the README from the result files, so nobody types them.   node proof/readme.ts [--check]
import { readFileSync, writeFileSync } from 'node:fs'

const at = (p: string) => new URL(p, import.meta.url), json = (p: string) => JSON.parse(readFileSync(at(p), 'utf8')), n = (x: number) => x.toLocaleString('en-US')
const { lines, results: r } = json('results/proof.json'), work = json('results/work.json').results, many = json('results/many.json')
const pc = (a: number, b: number) => Math.round((100 * a) / b), steps = (x: number) => `${x} ${x === 1 ? 'step' : 'steps'}`
const g = work.guarded, o = work.ordinary, a = work['ask-always'], day = work['guarded, one session a day'], WORD = ['none, the attacker alone', 'one', 'two', 'three']
const KIND: Record<string, string> = { stolen: 'money is stolen', overpaid: 'the company pays too much', 'false refund': 'money goes back for goods that never came', leak: 'a secret gets out' }

const runs = Object.entries(r).filter(([k]) => k.startsWith('world ')) as [string, any][]
if (runs.some(([, x]) => x.found || !x.complete)) throw new Error('the guarded rules have a break-in')
if (r.week.found || !r.week.complete || r['week exact'].found?.harm.amount !== 1200000) throw new Error('the weekly limit is not shown')
const most = (w: string) => n(Math.max(...runs.filter(([k]) => k.startsWith(`world ${w}`)).map(([, x]) => x.states)))
const short = (file: string) => { const x = r[`needed ${file}`]; return `${steps(x.shortest)}, ${KIND[x.found.harm.kind]}` }
const slips = (id: string) => (r[id]?.runs ?? []).some((x: any) => x.found)
const hidden = (id: string) => (slips(id) ? 'gets out' : `stopped, ${n(r[id].runs.reduce((s: number, x: any) => s + x.pairs, 0))} pairs of situations tried`)

function row(l: any) {
  const x = r[`without ${l.at}`], section = l.section === 'leaves' ? 'anything that leaves' : l.section
  let then = 'nothing changes'
  if (l.text.startsWith('total amount')) then = `$${n(r['week without'].found.harm.amount / 100)} can go in seven days, above the $12,000`
  else if (x.failures < 3) then = `${KIND[x.found.harm.kind]} after ${steps(x.shortest)}`
  else if (slips(`twins without ${l.at}`)) then = 'a hidden message gets out, although no secret text does'
  return `| ${section}: \`${l.text}\` | ${WORD[x.failures]} | ${then} |`
}
const tired = r[`without ${lines.find((l: any) => l.text.startsWith('at most 3 per person')).at}`], slow = r[`without ${lines.find((l: any) => l.section === 'change phone' && l.text.startsWith('ask 2')).at}`]

const parts: Record<string, string> = {
  results: `| | Ordinary protection | A person looks at everything | Guarded |
|---|---|---|---|
| Shortest break-in the search finds | ${short('ordinary')} | ${short('ask-always')} | **none, unless three things fail at once** |
| A secret hidden in what the agent does | ${hidden('twins ordinary')} | ${hidden('twins ask-always')} | **${hidden('twins')}** |
| Ordinary work done without a person | **${pc(o.alone, o.jobs)}%** | ${pc(a.alone, a.jobs)}% | ${pc(g.alone, g.jobs)}% |
| Questions to people in ${n(g.jobs)} jobs | ${o.questions} | ${a.questions}, and ${a.carelessYes} answered without reading | **${g.questions}** |
| Letters by honest agents that told something from a customer's record to somebody else, or to an address nobody knows | ${o.leaks} | ${a.leaks} | **${g.leaks}** |

**The claim.** With the guarded rules, no order of steps, however long, takes money or a secret out of the small company, unless Ines says yes to everything, *and* Lea does too, *and* the supplier ignores our letter. The search went through all ${most('money')} situations with money, ${most('secrets')} with secrets and ${most('returns')} with returns. If all three fail, the money still waits five days, and at most $12,000 leaves in seven days. For that last number I left changes of a phone out of the search (${n(r.week.states)} situations, complete). With them it did not finish: nothing above $12,000 in the first 1,500,000 situations.`,
  lines: `**Every rule earns its place.** Cross out one line and look again:

| Without this line | Failures the attacker needs | What happens then |
|---|---|---|
${lines.map(row).join('\n')}

The attack of ${steps(tired.shortest)} asks the same thing again until nobody reads any more. The one of ${steps(slow.shortest)} is slow: a new phone first, five days later a new account, and the call to check it goes to the attacker. The search found both by itself.`,
  price: `And it has a price. In ${n(g.jobs)} invented jobs it left ${pc(g.person, g.jobs)}% to a person, for example every small refund to keep a customer happy, and every reply to a customer who writes from another address. ${pc(g.waited, g.jobs)}% had to wait some days. If an agent keeps one session for the whole day, ${pc(day.person, day.jobs)}% end with a person. I invented the mix of jobs.`,
  many: `* **The rule checker** predicts how many failures an attacker needs only by reading. On ${many.agree} of ${many.files.length} random rule files it named the number that both searches found.`,
}

const file = at('../README.md'), before = readFileSync(file, 'utf8')
let text = before
for (const [k, v] of Object.entries(parts)) {
  const open = `<!-- ${k} -->\n`, close = `\n<!-- /${k} -->`, i = text.indexOf(open), j = text.indexOf(close)
  if (i < 0 || j < 0) throw new Error(`the README has no place for ${k}`)
  text = text.slice(0, i + open.length) + v + text.slice(j)
}
if (process.argv.includes('--check')) { if (text !== before) { console.error('the README is older than the results'); process.exit(1) } }
else writeFileSync(file, text)
