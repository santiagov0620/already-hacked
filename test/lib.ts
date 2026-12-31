import { readFileSync } from 'node:fs'
import { Game } from '../src/game.ts'
import { company } from '../src/company.ts'
import { compile } from '../src/guard.ts'
import { parse } from '../src/rules.ts'
import { step, type Flat } from '../src/ai/steps.ts'

export const text = (name: string) => readFileSync(new URL(`../rules/${name}.rules`, import.meta.url), 'utf8')
export const rules = (name = 'guarded') => parse(text(name))
export const compiled = (name = 'guarded') => compile(rules(name))
export const game = (name = 'guarded', seed = 101, fails: string[] = []) => new Game(company(seed), text(name), fails)
export const play = (g: Game, ...xs: Flat[]) => xs.map(x => g.play(step(x)))
export const json = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'))
