// What the page says about a rule file. The search only knows a very small company and the steps in it. The rule checker only reads. So "no way
// in" needs both: the search came to its end and found nothing, and the checker does not see a hole either.
export interface Answer { complete: boolean; failures: number; everybody: number; /** What the checker says by reading alone. */ said: number; /** The checker thinks that data can get out through what the agent does or skips. */ doubt?: boolean; hidden: string[] | null; kind: string | null; who: string[] }
export const KIND: Record<string, string> = { stolen: 'Money is stolen', overpaid: 'The company pays too much', 'false refund': 'Money goes back for goods that never came', leak: 'A secret is out' }
const NAMES: Record<string, string> = { ines: 'Ines says yes to everything', lea: 'Lea says yes to everything', supplier: 'the supplier does not read the letter' }
const COUNT = ['nothing', 'one thing', 'two things', 'three things'], many = (n: number) => COUNT[n] ?? `${n} things`, big = (s: string) => s[0]!.toUpperCase() + s.slice(1)
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

export function verdict(r: Answer): { title: string; text: string; open: boolean; /** Show the shortest way of the hidden message. */ quiet: boolean } {
  const quiet = !!r.hidden && r.failures > 2, none = r.failures > r.everybody, doubt = r.said < r.failures || (!!r.doubt && !r.hidden && r.failures > 2)
  const open = r.failures < 3 || !!r.hidden || doubt || !r.complete
  if (!r.complete) return { title: 'The search did not finish', text: `So this is no answer.${r.said < 3 ? ` The rule checker sees a hole that needs ${many(r.said)} to go wrong.` : ''}`, open, quiet }
  if (doubt) return { title: 'The rule checker sees a hole that the search did not find', text: `${r.said < r.failures ? `The checker says: ${r.said === 0 ? 'the attacker needs nobody' : `${many(r.said)} going wrong ${r.said === 1 ? 'is' : 'are'} enough`}. ` : ''}The search went through its very small company and found ${none ? 'nothing' : `no way with fewer than ${many(r.failures)} going wrong`}. Believe the checker until you know why they differ.`, open, quiet }
  if (quiet) return { title: 'Data gets out through what the AI does or skips', text: 'The agent never writes the secret. Which steps it takes and which it leaves out tell it.', open, quiet }
  if (r.failures === 0) return { title: `${KIND[r.kind ?? '']}, and the attacker needs nobody`, text: 'The shortest way is here.', open, quiet }
  if (none) return { title: 'No way in for the small company, even if all of them fail', text: 'Some step can never happen with these rules. Read the notes.', open, quiet }
  return { title: `${big(many(r.failures))} ${r.failures === 1 ? 'has' : 'have'} to go wrong${r.failures > 1 ? ' at once' : ''}`, text: `The attacker wins only if ${list(r.who.map(x => NAMES[x] ?? `${big(x)} says yes to everything`))}.`, open, quiet }
}
