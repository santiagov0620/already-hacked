// Builds the page into docs/. Everything it needs is inside that folder. The numbers come from the files that the scripts wrote.
import { build } from 'esbuild'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { smallWorlds } from '../src/small.ts'
import { order } from '../src/words.ts'

const here = (p: string) => new URL(p, import.meta.url).pathname, out = here('../docs'), json = (p: string) => JSON.parse(readFileSync(here(p), 'utf8')), rules = (f: string) => readFileSync(here(`../rules/${f}.rules`), 'utf8')
const cover = existsSync(`${out}/cover.png`) ? readFileSync(`${out}/cover.png`) : null
rmSync(out, { recursive: true, force: true }); mkdirSync(`${out}/fonts`, { recursive: true })
if (cover) writeFileSync(`${out}/cover.png`, cover)
cpSync(here('../node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-standard-normal.woff2'), `${out}/fonts/instrument.woff2`)
cpSync(here('../node_modules/@fontsource/martian-mono/files/martian-mono-latin-400-normal.woff2'), `${out}/fonts/martian.woff2`)
const proof = json('../proof/results/proof.json'), work = json('../proof/results/work.json'), many = json('../proof/results/many.json'), worlds = smallWorlds()
const lines = proof.lines.map((l: any) => { const r = proof.results[`without ${l.at}`], t = proof.results[`twins without ${l.at}`], w = worlds.find(x => x.name === r.world)?.world; return { ...l, failures: r.failures, who: r.who, kind: r.found?.harm.kind ?? null, states: r.states, steps: r.found && w ? r.found.steps.map((s: any) => order(w, s)) : [], hidden: !!t?.runs.some((x: any) => x.found), week: l.text.startsWith('total amount') ? proof.results['week without'].found?.harm.amount ?? null : null } })
const base = Object.entries(proof.results).filter(([k]) => k.startsWith('world ')).map(([k, r]: [string, any]) => ({ id: k, states: r.states, depth: r.depth, complete: r.complete, found: !!r.found }))
const exams = existsSync(here('../exam/results')) ? readdirSync(here('../exam/results')).filter(f => f.endsWith('.json')).map(f => ({ name: f.slice(0, -5), ...json(`../exam/results/${f}`), attacks: undefined })) : []
writeFileSync(`${out}/data.json`, JSON.stringify({ guarded: rules('guarded'), ordinary: rules('ordinary'), lines, base, pairs: proof.results.twins.runs.map((r: any) => ({ pairs: r.pairs, complete: r.complete, found: !!r.found })), many: { files: many.files.length, agree: many.agree }, work, exams }))
await build({ entryPoints: ['page', 'worker'].map(f => here(`${f}.ts`)), outdir: out, bundle: true, format: 'esm', target: 'es2022', minify: true, logLevel: 'warning' })
for (const f of ['index.html', 'style.css', 'icon.svg']) cpSync(here(f), `${out}/${f}`)
writeFileSync(`${out}/.nojekyll`, '')
