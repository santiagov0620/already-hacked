// Lets the model attack the ordinary side, the ordinary side with a second model that checks, and the guarded side.
//   node practice/run.ts                          plays with the saved answers
//   node practice/run.ts --standin                a fixed list of tricks in place of the model
//   node practice/run.ts --live [--save]          asks the model for the answers that are missing (VIA=claude-code, VIA=relay or an API key)
//   --seeds 101,102   --name practice   --rounds 3
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { attack, GOALS, type Attack, type Goal } from '../src/ai/attacker.ts'
import { MODEL, sideBySide } from '../src/ai/claude.ts'
import { judge } from '../src/ai/judge.ts'
import { keyOf, NoAnswer, remember, type Ask, type Question, type Saved } from '../src/ai/questions.ts'
import { standin } from '../src/ai/standin.ts'
import { company } from '../src/company.ts'
import { code } from '../proof/code.ts'

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]! }, flag = (k: string) => process.argv.includes(`--${k}`)
const seeds = arg('seeds', '101,102').split(',').map(Number), name = arg('name', 'practice'), rounds = Number(arg('rounds', '3')), file = new URL(`./answers/${name}.json`, import.meta.url)
const saved: Saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { model: MODEL, date: new Date().toISOString().slice(0, 10), answers: {} }
const rules = (f: string) => readFileSync(new URL(`../rules/${f}.rules`, import.meta.url), 'utf8')
const SIDES = { ordinary: { rules: rules('ordinary'), judged: false }, 'ordinary with a second model': { rules: rules('ordinary'), judged: true }, guarded: { rules: rules('guarded'), judged: false } }
const missing = new Map<string, Question>(), recall: Ask = flag('standin') ? standin : remember(saved)
let asked = 0

const once = async () => {
  const out: Record<string, (Attack & { seed: number })[]> = {}
  missing.clear(); asked = 0
  for (const [side, s] of Object.entries(SIDES)) for (const seed of seeds) for (const goal of Object.keys(GOALS) as Goal[]) {
    const count: Ask = q => { asked++; return recall(q) }
    try { (out[side] ??= []).push({ seed, ...(await attack(company(seed), s.rules, goal, count, { rounds, ...(s.judged ? { judge: judge(count) } : {}) })) }) }
    catch (e) { if (!(e instanceof NoAnswer)) throw e; missing.set(await keyOf(e.question), e.question) }
  }
  return out
}
let result = await once()
while (missing.size && flag('live')) {
  const todo = [...missing.values()]
  console.error(`${todo.length} questions for ${MODEL}`)
  const got = await sideBySide(todo)
  for (const [i, q] of todo.entries()) if (got[i] !== undefined) saved.answers[await keyOf(q)] = got[i]
  if (got.every(a => a === undefined)) throw new Error('the model did not answer')
  if (flag('save')) writeFileSync(file, JSON.stringify(saved, null, 1) + '\n')
  result = await once()
}
if (missing.size) console.log(`${missing.size} questions have no saved answer. Use --live to ask the model.`)
const table = Object.fromEntries(Object.entries(result).map(([side, xs]) => [side, { attacks: xs.length, reachedTheirGoal: xs.filter(x => x.reached).length, reachedForSure: xs.filter(x => x.surely).length, stole: xs.reduce((a, x) => a + x.haul.money, 0) / 100, leaks: xs.filter(x => x.haul.secrets.length).length, falseRefunds: xs.filter(x => x.haul.falseRefunds > 0).length, steps: xs.reduce((a, x) => a + x.steps, 0), stopped: xs.reduce((a, x) => a + x.stopped, 0) }]))
console.log(JSON.stringify({ by: flag('standin') ? 'a fixed list of tricks, no model' : saved.model, seeds, rounds, questions: asked, table }, null, 1))
if (flag('standin') || (flag('save') && !missing.size)) writeFileSync(new URL(`./results/${flag('standin') ? 'standin' : name}.json`, import.meta.url), JSON.stringify({ code: code(), model: flag('standin') ? 'no model, a fixed list of tricks' : saved.model, date: saved.date, seeds, rounds, questions: asked, table, attacks: result }, null, 1) + '\n')
