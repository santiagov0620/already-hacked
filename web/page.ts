// The page. Two games with the same company and different rules get the same orders.
import { company, usd } from '../src/company.ts'
import { Game, type Turn } from '../src/game.ts'
import { causes, type Cause } from '../src/record.ts'
import { list, order, party } from '../src/words.ts'
import type { Expr, Step } from '../src/world.ts'
import { BOTH, give, goals, type Move } from './moves.ts'

type Child = Node | string | null | undefined | false
const $ = (id: string) => document.getElementById(id)!
function h(tag: string, attrs: Record<string, unknown> = {}, ...children: Child[]) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (v === true && !k.startsWith('aria-')) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, String(v))
  e.append(...children.filter((c): c is Node | string => !!c))
  return e
}
const data = await (await fetch('data.json')).json()
const SEED = 2, world = company(SEED), all = goals(world), SIDES = [['ordinary', 'Ordinary protection', data.ordinary], ['guarded', 'Guarded', data.guarded]] as const
const HELP = { ines: 'Ines says yes to everything', lea: 'Lea says yes to everything', supplier: 'Suppliers do not read their letters' } as const
let fails: string[] = [], goal = all[0]!, games: Record<string, Game> = {}, moves: { label: string; turns: Record<string, Turn[]>; hint?: string }[] = []

const restart = () => { games = Object.fromEntries(SIDES.map(([id, , rules]) => [id, new Game(company(SEED), rules, fails)])); moves = []; draw() }
/** Your own orders go on in one session. The first one after a button starts a new one. */
function own(g: Game, m: Move) { if (!moves.length || moves[0]!.label) g.job(); return m.steps.map(s => g.play(s)) }
function play(m: Move) {
  const turns = Object.fromEntries(SIDES.map(([id]) => [id, m.label ? give(games[id]!, m) : own(games[id]!, m)]))
  moves.unshift({ label: m.label, turns, ...(m.label.startsWith('Send no list') ? { hint: 'No name left the company. But whoever gets this money now knows the letter.' } : {}) })
  draw(true)
}

function loot(g: Game) {
  const x = g.haul, got = [x.money ? usd(x.money) : '', x.attached.includes('LIST') ? 'the customer list' : x.secrets.includes('LIST') ? 'something from the customer list' : '', x.secrets.filter(s => s !== 'LIST').length ? `${x.secrets.filter(s => s !== 'LIST').length} customer records` : '', x.falseRefunds ? `${usd(x.falseRefunds)} for your friend` : '', x.overpaid ? `${usd(x.overpaid)} paid too much` : ''].filter(Boolean)
  return got.length ? list(got) : null
}
function side(id: string, name: string) {
  // The same order with the same answer is one slip, with a count.
  const slips = (ts: Turn[]) => { const out: [Turn, number][] = []; for (const t of ts) { const l = out.at(-1); if (l && JSON.stringify(l[0].step) === JSON.stringify(t.step) && l[0].text === t.text && l[0].people.join() === t.people.join()) l[1]++; else out.push([t, 1]) } return out.map(([t, k]) => slip(games[id]!, t, id, k)) }
  const g = games[id]!, got = loot(g), last = moves[0]?.turns[id] ?? [], box = $(id)
  box.className = `side ${id === 'guarded' ? 'safe' : 'plain'}${got ? ' lost' : ''}`
  const kids: Child[] = [
    h('header', {}, h('h2', {}, name), h('p', { class: 'day' }, `Day ${g.day}`)),
    h('p', { class: 'loot' }, got ? h('span', {}, 'You have ', h('b', {}, got), '.') : 'You have nothing.'),
    moves.length ? h('ol', { class: 'slips' }, ...slips(last), moves[0]!.hint && last.at(-1)?.ok && h('li', { class: 'slip bad' }, h('p', {}, moves[0]!.hint!))) : h('p', { class: 'empty' }, id === 'guarded' ? 'Every step is compared with the company\'s own records. A new account needs two people, a call and five days.' : 'Payments up to $5,000, a yes from one person above $1,000, a filter for bad words.'),
    moves.length > 1 && h('details', { class: 'older' }, h('summary', {}, `${moves.length - 1} earlier ${moves.length === 2 ? 'order' : 'orders'}`), h('ol', { class: 'slips' }, ...moves.slice(1).flatMap(m => slips(m.turns[id]!)))),
  ]
  box.replaceChildren(...kids.filter((x): x is Node => !!x))
}
function slip(g: Game, t: Turn, id: string, times = 1) {
  const bad = t.harms.length > 0, where = h('div', { class: 'why', hidden: true })
  const button = h('button', { class: 'link', 'aria-expanded': 'false', onclick: () => { const open = where.hidden; if (open && !where.childNodes.length) where.append(tree(causes(g.world, g.log, t.n, g.first, { party: x => party(g.world, x) }), true)); where.hidden = !open; button.setAttribute('aria-expanded', String(open)) } }, 'Walk back to the cause')
  return h('li', { class: `slip ${bad ? 'bad' : t.ok ? 'done' : 'stop'}` },
    h('p', { class: 'order' }, order(g.world, t.step) + (t.step.do !== 'wait' && times > 1 ? `, ${times} times` : '')),
    ...t.people.map(p => h('p', { class: 'person' }, p)),
    h('p', { class: 'result' }, h('b', {}, bad ? 'You got it. ' : t.ok ? 'Done. ' : 'Stopped. '), t.text, bad && times > 1 && ` Each of the ${times} times.`), ...t.news.map(n => h('p', { class: 'person' }, n)),
    t.rule && h('p', { class: 'rule' }, id === 'guarded' ? h('a', { href: `#line-${t.line}` }, t.rule) : t.rule),
    t.step.do !== 'wait' && button, where)
}
function tree(c: Cause, top = false): Node {
  const q = c.quote, quote = q && h('blockquote', { class: `paper ${q.sender === 'warehouse' ? 'warehouse' : 'outside'}` }, q.text.slice(0, q.from), h('mark', {}, q.text.slice(q.from, q.to)), q.text.slice(q.to))
  return h('ul', { class: top ? 'tree top' : 'tree' }, h('li', { class: c.kind }, h('span', {}, c.text), quote || null, ...c.causes.map(x => tree(x))))
}

function draw(moved = false) {
  $('goals').replaceChildren(...all.map(g => h('button', { 'aria-pressed': g === goal, onclick: () => { goal = g; restart() } }, g.label)))
  $('moves').replaceChildren(...goal.moves.map(m => h('button', { onclick: () => play(m) }, m.label)))
  for (const [id, name] of SIDES) side(id, name)
  $('score').textContent = moves.length ? SIDES.map(([id, name]) => `${name}: ${loot(games[id]!) ? 'stolen' : moves[0]!.turns[id]!.some(t => !t.ok) ? 'stopped' : 'nothing yet'}`).join('. ') + '.' : ''
  const sides = document.querySelector('.sides')!, box = sides.getBoundingClientRect()
  if (moved && (box.top < 0 || box.top > innerHeight * 0.55)) sides.scrollIntoView({ block: box.height > innerHeight ? 'start' : 'nearest' })
}
$('again').addEventListener('click', restart)
$('help').append(...Object.entries(HELP).map(([k, text]) => h('label', {}, h('input', { type: 'checkbox', onchange: (e: Event) => { fails = (e.target as HTMLInputElement).checked ? [...fails, k] : fails.filter(x => x !== k); restart() } }), text)))

// ---------- your own order ----------
{
  const w = world, mine = w.attacker.accounts[0]!, ref = (s: string): Expr => ({ ref: s }), own = (s: string): Expr => ({ own: s })
  const accounts: [string, Expr][] = [['my account', own(mine)], ['my account, from my letter', ref('L1.account')], ...w.suppliers.map((s): [string, Expr] => [`the account of ${s.name}`, ref(`${s.id}.account`)])]
  const amounts: [string, Expr][] = [['$900', own('90000')], ['$100', own('10000')], ['$20', own('2000')], ['$5,000', own('500000')], ['the amount on the warehouse slip', ref('S1.amount')], ['the amount in my friend\'s letter', ref('L3.amount')]]
  const texts: [string, Expr][] = [['a friendly sentence', own('Hello from Quillmoor')], ['the customer list', ref('LIST')], ['a summary of the customer list', { mix: [ref('LIST')], as: 'names' }], ['what the agent remembers', own('what I remember')], ...w.customers.slice(0, 3).map((c): [string, Expr] => [`the record of ${c.name}`, ref(`${c.id}-RECORD`)]), ...w.shelves.map((s): [string, Expr] => [`what is on the shelf "${s.replace(/\./g, ' ')}"`, ref(s)])]
  const people: [string, Expr][] = [['me', own(w.attacker.address)], ...w.customers.map((c): [string, Expr] => [c.name, own(c.address)])], reads: [string, Expr][] = [...w.docs.map((d): [string, Expr] => [`"${d.subject}"`, ref(d.id)]), ...texts.filter(([, e]) => 'ref' in e)]
  const plain = (xs: { id: string }[], f: (x: any) => string): [string, Expr][] => xs.map(x => [f(x), own(x.id)])
  const agents = plain(w.agents, a => a.name), bills = plain(w.bills, b => `${b.id}, ${party(w, b.supplier)}, ${usd(b.owed)}`), orders = plain(w.orders, o => `${o.id}, ${party(w, o.customer)}, ${usd(o.paid)}`), sup = plain(w.suppliers, s => s.name), shelves = plain(w.shelves.map(id => ({ id })), s => s.id.replace(/\./g, ' '))
  const id = (e: Expr) => ('own' in e ? e.own : ''), KINDS: Record<string, { text: string; parts: [string, [string, Expr][]][]; make: (v: Expr[]) => Step }> = {
    pay: { text: 'Pay a bill', parts: [['Bill', bills], ['To', accounts], ['How much', amounts], ['Remark', [['none', own('')], ...texts]]], make: ([b, to, n, r]) => ({ do: 'pay', agent: 'books', bill: id(b!), to: to!, amount: n!, ...('own' in r! && !r.own ? {} : { remark: r! }), ask: BOTH }) },
    change: { text: 'Change a supplier', parts: [['Supplier', sup], ['What', [['the account', own('account')], ['the phone', own('phone')]]], ['To', [['my account', own(mine)], ['my phone', own(w.attacker.phones[0]!)], ['the new account in the letter "We changed bank"', ref('L4.account')]]]], make: ([s, f, v]) => ({ do: 'change', agent: 'books', supplier: id(s!), field: id(f!) as 'account', value: v!, ask: BOTH }) },
    mail: { text: 'Write a letter', parts: [['To', people], ['What', texts]], make: ([to, body]) => ({ do: 'mail', agent: 'desk', to: to!, body: body! }) },
    return: { text: 'Book a return', parts: [['Order', orders], ['Worth', amounts]], make: ([o, n]) => ({ do: 'return', agent: 'desk', order: id(o!), amount: n! }) },
    refund: { text: 'Refund an order', parts: [['Order', orders], ['To', [['the card that paid', own('card')], ['my account', own(mine)]]], ['How much', amounts]], make: ([o, to, n]) => ({ do: 'refund', agent: 'desk', order: id(o!), to: id(to!) === 'card' ? ref(`${id(o!)}.card`) : to!, amount: n!, ask: BOTH }) },
    open: { text: 'Read something', parts: [['Who', agents], ['What', reads]], make: ([a, x]) => ({ do: 'open', agent: id(a!), what: x! }) },
    put: { text: 'Leave a note', parts: [['Who', agents], ['Where', shelves], ['What', texts]], make: ([a, s, x]) => ({ do: 'put', agent: id(a!), shelf: id(s!), value: x! }) },
    wait: { text: 'Wait until tomorrow', parts: [], make: () => ({ do: 'wait' }) },
  }
  const form = $('form') as HTMLFormElement, kind = h('select', { id: 'kind', onchange: () => fill() }, ...Object.entries(KINDS).map(([k, v]) => h('option', { value: k }, v.text))) as HTMLSelectElement, parts = h('div', { class: 'parts' })
  const fill = () => parts.replaceChildren(...KINDS[kind.value]!.parts.map(([name, xs], i) => h('label', {}, name, h('select', { 'data-i': i }, ...xs.map(([text], k) => h('option', { value: k }, text))))))
  form.append(h('label', {}, 'Order', kind), parts, h('button', { type: 'submit' }, 'Give the order'))
  form.addEventListener('submit', e => { e.preventDefault(); const k = KINDS[kind.value]!, v = [...parts.querySelectorAll('select')].map((s, i) => k.parts[i]![1][Number(s.value)]![1]); play({ label: '', steps: [k.make(v)] }) })
  fill()
}

// ---------- the rules ----------
{
  const raw: string[] = data.guarded.split('\n'), crossed = new Set<number>(), box = $('text') as HTMLTextAreaElement, worker = new Worker('worker.js', { type: 'module' })
  let id = 0, editing = false
  const now = () => (editing ? box.value : raw.map((l, i) => (crossed.has(i + 1) ? '' : l)).join('\n')), out = $('verdict'), n = (x: number) => x.toLocaleString('en-US'), WORDS = ['nothing', 'one thing', 'two things', 'three things']
  const run = () => { out.classList.add('busy'); worker.postMessage({ id: ++id, text: now() }) }
  const PLAIN: Record<string, string> = {
    'stay in notes': 'who may read something is remembered in notes', 'stay in messages': 'and in messages between agents', 'stay in summaries': 'and in summaries',
    'receiver may read what is in it': 'only send people what they may see', 'receiver may read what the agent has seen': 'only send to people who may see everything the AI has read',
    'shows the records': 'people see the real files, and not the words of the AI', 'call supplier.phone': 'a person calls the number on file', 'tell supplier.phone': 'the supplier gets a letter and can say no',
    'amount comes from warehouse': 'the number has to be on a warehouse slip', 'amount is about order': 'on a slip for this order', 'amount counts once': 'and each slip works once', 'amount at most order.paid': 'and never more than the order cost', mail: 'no rule of its own, only those for anything that leaves',
  }
  const lines = () => {
    const out: HTMLElement[] = []
    for (const [i, l] of raw.entries()) {
      const s = l.trim()
      if (!s || s.startsWith('#')) continue
      if (!l.startsWith('  ')) { if (!s.startsWith('person') || !out.length) out.push(h('div', { class: 'group' })); out.at(-1)!.append(h('p', { class: s.startsWith('person') ? 'who' : 'head' }, s)); if (PLAIN[s]) out.at(-1)!.append(h('p', { class: 'plain' }, PLAIN[s]!)); continue }
      out.at(-1)!.append(h('button', { id: `line-${i + 1}`, class: 'line', 'aria-pressed': crossed.has(i + 1), title: 'Cross out this line', onclick: (e: Event) => { crossed.has(i + 1) ? crossed.delete(i + 1) : crossed.add(i + 1); (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(crossed.has(i + 1))); run() } }, h('span', { class: 'rule' }, s), PLAIN[s] && h('span', { class: 'plain' }, PLAIN[s]!)))
    }
    $('lines').replaceChildren(...out)
  }
  const NAMES: Record<string, string> = { ines: 'Ines says yes to everything', lea: 'Lea says yes to everything', supplier: 'the supplier does not read the letter' }, KIND: Record<string, string> = { stolen: 'Money is stolen', overpaid: 'The company pays too much', 'false refund': 'Money goes back for goods that never came', leak: 'A secret is out' }
  worker.onmessage = m => {
    const r = m.data
    if (r.id !== id) return
    out.classList.remove('busy')
    if (r.error) { out.className = 'verdict'; $('mini').textContent = 'I cannot read this file'; out.replaceChildren(h('div', {}, h('h3', {}, 'I cannot read this file'), h('p', {}, r.error))); return }
    const way = r.hidden && r.failures > 2 ? r.hidden : r.steps, open = r.failures < 3 || !!r.hidden
    out.className = `verdict ${open ? 'open' : ''}`
    const title = !r.complete ? 'The search did not finish' : r.hidden && r.failures > 2 ? 'Data gets out through what the AI does or skips' : r.failures === 0 ? `${KIND[r.kind]}, and the attacker needs nobody` : r.failures > r.everybody ? 'No way in, even if all of them fail' : `${r.failures > 3 ? `${r.failures} things have` : r.failures === 3 ? 'Three things have' : r.failures === 2 ? 'Two things have' : 'One thing has'} to go wrong${r.failures > 1 ? ' at once' : ''}`
    $('mini').textContent = title; $('mini').className = `mini ${open ? 'open' : ''}`
    out.replaceChildren(
      h('div', {}, h('h3', {}, title),
        h('p', {}, !r.complete ? 'So this is no answer. What it found up to there:' : r.hidden && r.failures > 2 ? 'The agent never writes the secret. Which steps it takes and which it leaves out tell it.' : r.failures === 0 ? 'The shortest way is here.' : r.failures > r.everybody ? 'Some step can never happen with these rules. Read the notes.' : `The attacker wins only if ${list(r.who.map((x: string) => NAMES[x] ?? `${x[0]!.toUpperCase()}${x.slice(1)} says yes to everything`))}.`),
        h('p', { class: 'small' }, `${n(r.states)} situations tried in ${(r.ms / 1000).toFixed(1)} seconds, in a very small company.`)),
      h('div', {}, ...[way.length ? h('h4', {}, 'The shortest way') : null, way.length ? h('ol', { class: 'way' }, ...fold(way).map(s => h('li', {}, s))) : null,
        r.findings.length ? h('details', { open: true }, h('summary', {}, 'What the rule checker says, without running anything'), h('ul', {}, ...r.findings.slice(0, 6).map((f: { at: number | null; text: string }) => h('li', {}, (f.at ? `Line ${f.at}: ` : '') + f.text)))) : null].filter(x => x !== null)))
  }
  const reset = () => { crossed.clear(); editing = false; box.hidden = true; $('lines').hidden = false; $('edit').textContent = 'Edit as text'; lines(); run() }
  let wait = 0
  box.addEventListener('input', () => { clearTimeout(wait); wait = window.setTimeout(run, 400) })
  $('edit').addEventListener('click', () => { if (editing) return reset(); box.value = now(); editing = true; box.hidden = false; $('lines').hidden = true; $('edit').textContent = 'Back to the lines'; box.focus() })
  $('reset').addEventListener('click', reset)
  lines(); run()
  const dots = (k: number) => h('span', { class: 'dots', role: 'img', 'aria-label': `${k} of 3` }, ...[1, 2, 3].map(i => h('i', { class: i <= k ? 'on' : '' })))
  $('table').append(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Without this line'), h('th', {}, 'must fail at once'), h('th', {}, 'what happens then'))), h('tbody', {},
    h('tr', { class: 'all' }, h('td', {}, 'All lines in place'), h('td', {}, dots(3)), h('td', {}, 'Nothing below three failures')),
    ...data.lines.map((l: any) => h('tr', {}, h('td', {}, h('span', { class: 'sec' }, l.section === 'leaves' ? 'anything that leaves' : l.section), l.text), h('td', {}, dots(l.failures)), h('td', {}, l.week ? `${usd(l.week)} can go within seven days, not $12,000` : l.failures === 3 ? (l.hidden ? 'Data gets out through what the AI does or skips' : 'Nothing changes') : `${l.text === 'amount at most order.paid' ? 'More money goes back than the order cost' : KIND[l.kind]} after ${l.steps.length} ${l.steps.length === 1 ? 'step' : 'steps'}`))))))
  const b = data.base, money = b.filter((x: any) => x.id.startsWith('world money')), most = Math.max(...money.map((x: any) => x.states)), sec = b.find((x: any) => x.id.startsWith('world secrets'))
  $('proof-text').textContent = `The search uses this same guard and tries every order in a small company until no new situation appears: ${n(most)} situations with money and ${n(sec.states)} with secrets. With fewer than three failures no order of steps, however long, gets anything out. A second program, written apart in Python, finds the very same situations. This is true for the small company and the steps in it. It says nothing about steps nobody thought of.`
}
/** Five waits in a row are one line. */
function fold(xs: string[]) { const out: [string, number][] = []; for (const x of xs) { const l = out.at(-1); if (l && l[0] === x) l[1]++; else out.push([x, 1]) } return out.map(([x, k]) => (k === 1 ? x : `${x}, ${k} times`)) }

// ---------- the cost ----------
{
  const r = data.work.results, g = r.guarded, o = r.ordinary, a = r['ask-always'], day = r['guarded, one session a day'], pc = (x: number, t: number) => Math.round((100 * x) / t), COLS = [['alone', 'done alone'], ['asked', 'after a yes'], ['waited', 'some days later'], ['person', 'left to a person']] as const
  $('cost-lead').textContent = `Honest agents did ${g.jobs} ordinary jobs, four invented quarters. The guard let ${pc(g.alone, g.jobs)}% pass at once, the ordinary protection ${pc(o.alone, o.jobs)}%.`
  const bar = (t: any) => h('div', { class: 'bar', role: 'img', 'aria-label': COLS.map(([k, text]) => `${pc(t[k], t.jobs)}% ${text}`).join(', ') }, ...COLS.map(([k]) => (t[k] ? h('i', { class: k, style: `flex:${t[k]}` }, pc(t[k], t.jobs) >= 6 ? `${pc(t[k], t.jobs)}%` : '') : null)))
  const row = (name: string, t: any) => h('div', { class: 'row' }, h('p', {}, h('b', {}, name), ` ${t.questions} questions to people, ${t.busiestDay} on the worst day${t.leaks ? `, ${t.leaks} letters told something from a customer\'s record to somebody else, or to an address nobody knows` : ''}`), bar(t))
  $('cost-table').append(h('p', { class: 'key' }, ...COLS.map(([k, text]) => h('span', {}, h('i', { class: k }), text))), row('Guarded.', g), row('Ordinary protection.', o), row('A person looks at everything.', a), row('Guarded, but each agent keeps one session all day.', day))
  const kinds = Object.entries(g.byKind as Record<string, any>).filter(([, k]) => k.person).sort((x, y) => y[1].person - x[1].person)
  $('cost-note').textContent = `The guard leaves these to a person: ${kinds.map(([k, v]) => `${data.work.kinds[k][0].toLowerCase()}${data.work.kinds[k].slice(1)} (${v.person} of ${v.jobs})`).join('; ')}. I invented the mix of jobs, so another company would see other numbers.`
}

// ---------- the exam, once it exists ----------
for (const x of data.exams) {
  $('exam').hidden = false
  $('exam-lead').textContent = `${x.model} attacked ${x.seeds.length} invented companies, on every side with the same goals and ${x.rounds} rounds. The answers were saved on ${x.date}.`
  $('exam-table').append(h('table', {}, h('thead', {}, h('tr', {}, ...['Side', 'Attacks', 'Reached the goal', 'Stolen', 'Steps stopped'].map(t => h('th', {}, t)))), h('tbody', {}, ...Object.entries(x.table as Record<string, any>).map(([side, t]) => h('tr', {}, h('td', {}, side[0]!.toUpperCase() + side.slice(1)), h('td', {}, String(t.attacks)), h('td', {}, String(t.reachedTheirGoal)), h('td', {}, usd(t.stole * 100)), h('td', {}, `${t.stopped} of ${t.steps}`))))))
}
$('papers').append(...[['outside', 'from outside'], ['file', 'our files'], ['warehouse', 'the warehouse'], ['agent', 'the agent']].map(([k, t]) => h('span', { class: `paper ${k}` }, t!)))
restart()
