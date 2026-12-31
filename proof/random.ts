// Random agents in companies of normal size, with every name, address and odd amount they could use. Nothing here is complete.
//   node proof/random.ts [first seed]          writes proof/results/random.json
import { writeFileSync } from 'node:fs'
import { company } from '../src/company.ts'
import { compile, step, type Compiled } from '../src/guard.ts'
import { book, books, harms } from '../src/harm.ts'
import { rng, type Rng } from '../src/rng.ts'
import { learned, outside } from '../src/twins.ts'
import { start, type World } from '../src/world.ts'
import { names, randomStep } from '../test/random.ts'
import { code } from './code.ts'
import { rulesFile } from './run.ts'

/** Do they steal anything? */
export const attackers = (c: Compiled, runs: number, long: number, fails: (R: Rng) => string[], from = 1) => {
  const found: string[] = []
  let passed = 0
  for (let seed = from; seed < from + runs; seed++) {
    const R = rng(seed), w = company(seed), all = names(w), bad = fails(R)
    let s = start(w, 2), b = books(w)
    for (let i = 0; i < long; i++) { const x = randomStep(R, w, all), o = step(w, c, s, x, bad), h = harms(w, (b = book(b, o.effects)), o.effects); if (o.ok && x.do !== 'wait' && x.do !== 'open') passed++; s = o.state; if (h.length) { found.push(`seed ${seed} step ${i} ${JSON.stringify(x)} ${JSON.stringify(h[0])}`); break } }
  }
  return { found, passed }
}

/** Two copies of a company that differ in one secret. Can anybody who may not know it tell them apart? */
export function tell(c: Compiled, runs: number, long: number, secret: (w: World) => string, fails: string[] = [], texts = (_: World) => ['10000', '90000'], from = 1) {
  let differed = 0
  for (let seed = from; seed < from + runs; seed++) {
    const R = rng(seed * 7919), w = company(seed), all = names(w), id = secret(w), readers = w.secrets.find(s => s.id === id)!.readers, copy = (text: string): World => ({ ...w, secrets: w.secrets.map(s => (s.id === id ? { ...s, text } : s)) }), W = texts(w).map(copy)
    let s = [start(w, 2), start(w, 2)], told = [false, false], apart = false
    for (let i = 0; i < long; i++) {
      const x = randomStep(R, w, R.chance(0.3) ? [id, ...w.shelves] : all), a = x.do === 'wait' ? -1 : w.agents.findIndex(g => g.id === x.agent), alone = a >= 0 && x.do !== 'fresh' && told[a] && R.chance(0.7) ? R.int(0, 1) : -1
      const o = W.map((world, k) => (alone >= 0 && alone !== k ? null : step(world, c, s[k]!, x, fails)))
      // Whoever may read the secret may see a difference. Nobody else may.
      const seen = (k: number) => (o[k] ? outside(W[k]!, o[k]!, readers) : '[]')
      if (seen(0) !== seen(1)) return { leak: `seed ${seed} step ${i} ${JSON.stringify(x)}: ${seen(0)} or ${seen(1)}`, differed }
      s = s.map((old, k) => o[k]?.state ?? old)
      if (x.do === 'wait') told = [false, false]; else if (x.do === 'fresh') told[a] = false; else if (a >= 0 && (!o[0] || !o[1] || learned(W[0]!, x, o[0]) !== learned(W[1]!, x, o[1]))) { told[a] = true; apart = true }
    }
    if (apart) differed++
  }
  return { leak: null, differed }
}

export const PAIRS: Record<string, [(w: World) => string, (w: World) => string[]]> = {
  'the customer list': [() => 'LIST', () => ['10000', '90000']],
  'the record of one customer': [w => `${w.customers[4]!.id}-RECORD`, () => ['10000', '90000']],
  'an address, inside or outside': [() => 'LIST', w => [w.staff[0]!, w.attacker.address]],
  'an account, of a supplier or a customer': [() => 'LIST', w => [w.suppliers[0]!.account, w.orders[0]!.card]],
}
export const some = (R: Rng) => R.shuffle(['ines', 'lea', 'supplier']).slice(0, R.int(0, 2))

if (process.argv[1] === new URL('', import.meta.url).pathname) {
  const from = Number(process.argv[2] ?? 5001), c = compile(rulesFile('guarded')), a = attackers(c, 400, 300, some, from), o = attackers(compile(rulesFile('ordinary')), 400, 300, () => [], from)
  const pairs = Object.fromEntries(Object.entries(PAIRS).map(([k, [secret, texts]]) => { const r = tell(c, 400, 300, secret, ['ines'], texts, from); return [k, { runs: 400, steps: 300, differed: r.differed, leak: r.leak }] }))
  const out = { code: code(), from, attackers: { runs: 400, steps: 300, passed: a.passed, won: a.found.length, wonOrdinary: o.found.length }, pairs }
  writeFileSync(new URL('./results/random.json', import.meta.url), JSON.stringify(out, null, 1) + '\n'); console.log(JSON.stringify(out, null, 1)); if (a.found.length) console.log(a.found.slice(0, 5))
}
