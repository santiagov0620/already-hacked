// One door to the model: a question goes in, JSON comes out. Answers are kept by the fingerprint of the question, so a run
// can be played again without a key.
import { sha256 } from '../sha256.ts'

export interface Question { system: string; input: string; schema: object }
export type Ask = (q: Question) => Promise<unknown>
export interface Saved { model: string; date: string; answers: Record<string, unknown> }
export const keyOf = async (q: Question) => sha256(q.system + '\n' + q.input).slice(0, 20)
export class NoAnswer extends Error { question: Question; constructor(q: Question) { super('this question has no saved answer'); this.question = q } }
export const remember = (saved: Saved): Ask => async q => {
  const key = await keyOf(q)
  if (!(key in saved.answers)) throw new NoAnswer(q)
  return structuredClone(saved.answers[key])
}
