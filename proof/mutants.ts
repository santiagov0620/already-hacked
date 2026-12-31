// Puts holes back into a copy of the guard, one at a time, and asks the search to find them. A search that finds nothing is only
// worth something if it does find the holes that were there.
//   node proof/mutants.ts          writes proof/results/mutants.json
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Compiled } from '../src/guard.ts'
import { combos } from '../src/failures.ts'
import { code } from './code.ts'

const at = (p: string) => new URL(p, import.meta.url)
type Change = [file: string, from: string, to: string]
const NO_MARK: Change = ['src/guard.ts', 'const reads = (to: Readers, knows: readonly string[] = []) => {', 'const reads = (to: Readers, knows: readonly string[] = []) => { return;']
const NO_COVER: Change = ['src/guard.ts', "if (c.content && !covers(me.to, to.to)) halt('address', { line: c.content })", '']
export const MUTANTS: { name: string; first?: boolean; look: string; changes: Change[] }[] = [
  { name: 'the answer about an address in a private note tells what is written there', first: true, look: 'hidden, an address in a note', changes: [NO_MARK, NO_COVER] },
  { name: 'a refusal names the receiver from a private note, and nobody marks the session', first: true, look: 'hidden, an account in a note', changes: [NO_MARK, ['src/guard.ts', '(to.length ? { receiver } : {})', '({ receiver })'], ['src/words.ts', "case 'content': return who ?", "case 'content': return who || true ?"]] },
  { name: 'an answer does not mark the session that asked', first: true, look: 'hidden, the record of one customer', changes: [NO_MARK] },
  { name: 'every address that starts with staff: is staff', first: true, look: 'secrets', changes: [['src/guard.ts', 'w.staff.includes(address)', "address.startsWith('staff:')"]] },
  { name: 'a slip pays for another order of the same customer', first: true, look: 'returns', changes: [['rules/guarded.rules', '  amount is about order\n', '']] },
  { name: 'an agent ends its own session', first: true, look: 'hidden, money and mail, own sessions', changes: [] },
  { name: 'an empty private note says that it is empty', look: 'hidden, money and mail', changes: [['src/guard.ts', "if (!v) return keeps && name.endsWith('.private') ? plain('', [], []) : halt('empty')", "if (!v) return halt('empty')"]] },
  { name: 'only the letter is checked, the address is not', look: 'hidden, an address in a note', changes: [NO_MARK, NO_COVER, ['src/guard.ts', 'for (const v of content) if (!readable(v.to))', 'for (const v of content.slice(-1)) if (!readable(v.to))']] },
  { name: 'what an agent writes does not carry what it has read', look: 'secrets', changes: [['src/guard.ts', "plain(e.own, union(me.from, ['agent']), me.to,", "plain(e.own, union(me.from, ['agent']), '*',"], ["src/guard.ts", "if (c.session && !readable(mine.to))", 'if (false)']] },
  { name: 'a summary forgets who may read its parts', look: 'secrets', changes: [['src/guard.ts', 'common(a, p.to), me.to)', 'a, me.to)']] },
  { name: 'a slip is not marked as used', look: 'returns', changes: [['src/guard.ts', 'slips: slip ? (union(s.slips, [slip]) as string[]) : s.slips', 'slips: s.slips']] },
  { name: 'a bill does not remember what was paid', look: 'money', changes: [['src/guard.ts', 'paid: add(s.paid, i), payments', 'payments']] },
  { name: 'an order does not remember what was refunded', look: 'returns', changes: [['src/guard.ts', 'return { ...s, refunded: add(s.refunded, i) }', 'return s']] },
  { name: 'the answer of a supplier to the letter is lost', look: 'money', changes: [['src/guard.ts', 'if (q.warned)', 'if (false)']] },
  { name: 'one person is asked twice in place of two', look: 'money', changes: [['src/guard.ts', 'for (const id of list.slice(0, need))', 'for (const id of list.slice(0, 1))']] },
]

export async function hunt(m: (typeof MUTANTS)[number], n: number) {
  const dir = join(tmpdir(), 'already-hacked-mutants', String(n)); mkdirSync(dir, { recursive: true })
  for (const d of ['src', 'rules']) cpSync(at(`../${d}`), join(dir, d), { recursive: true })
  cpSync(at('../package.json'), join(dir, 'package.json'))
  for (const [file, from, to] of m.changes) { const p = join(dir, file), text = readFileSync(p, 'utf8'); if (!text.includes(from)) throw new Error(`${m.name}: the guard has no "${from}"`); writeFileSync(p, text.replace(from, to)) }
  const load = (f: string) => import(join(dir, 'src', f)), { compile } = await load('guard.ts'), { parse } = await load('rules.ts'), small = await load('small.ts'), { search } = await load('search.ts'), { twins } = await load('twins.ts')
  const c: Compiled = compile(parse(readFileSync(join(dir, 'rules/guarded.rules'), 'utf8'))), t = performance.now(), done = (steps: number | null, what: string | null, fails: string[] = []) => ({ name: m.name, first: !!m.first, look: m.look, found: steps !== null, steps, what, fails, seconds: Math.round((performance.now() - t) / 100) / 10 })
  if (m.look.startsWith('hidden')) {
    const own = m.look.endsWith(', own sessions'), r = twins(small.hidden().find((s: { name: string }) => s.name === m.look.replace(', own sessions', '')), c, { agentEndsSession: own })
    return done(r.found?.steps.length ?? null, r.found && 'a hidden message')
  }
  for (const k of [0, 1, 2]) for (const fails of m.look === 'money' ? combos(k) : k ? [] : [[]]) { const r = search_(fails); if (r.found) return done(r.found.steps.length, r.found.harm.kind, fails) }
  return done(null, null)
  function search_(fails: string[]) { return search(small.smallWorlds().find((s: { name: string }) => s.name === m.look), c, { fails }) }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = []
  for (const [n, m] of MUTANTS.entries()) { const r = await hunt(m, n); out.push(r); console.log(`${r.found ? `found in ${r.steps} steps` : 'NOT FOUND'}, ${r.seconds} s: ${r.name}`) }
  writeFileSync(at('results/mutants.json'), JSON.stringify({ code: code(), found: out.filter(x => x.found).length, all: out.length, mutants: out }, null, 1) + '\n')
  if (out.some(x => !x.found)) process.exit(1)
}
