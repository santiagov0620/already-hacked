// Runs the search beside the page, so that the page stays quick.
import { check, strength } from '../src/check.ts'
import { failing, needed } from '../src/failures.ts'
import { compile } from '../src/guard.ts'
import { parse, RuleError } from '../src/rules.ts'
import { hidden, tiny } from '../src/small.ts'
import { twins } from '../src/twins.ts'
import { order } from '../src/words.ts'

self.onmessage = (m: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = m.data, t = performance.now()
  try {
    const rules = parse(text), c = compile(rules), worlds = tiny(), r = needed(worlds, c, { most: 200_000 }), s = strength(rules), w = worlds.find(x => x.name === r.world)?.world
    const quick = s.hidden && r.failures > 0 ? twins(hidden()[0]!, c, { most: 20_000 }) : null, h = hidden()[0]!.world
    postMessage({
      id, ms: performance.now() - t, failures: r.failures, everybody: failing(c).length, complete: r.complete, said: Math.min(s.stolen, s.falseRefund, s.leak), doubt: s.hidden, who: r.who, states: r.states, kind: r.found?.harm.kind ?? null, steps: r.found && w ? r.found.steps.map(s => order(w, s)) : [], findings: check(rules).map(x => ({ at: x.at, text: x.text })),
      hidden: quick?.found ? quick.found.steps.map(p => (p.zero && p.one ? order(h, p.zero) : p.zero ? `Only if the secret says so: ${order(h, p.zero)}` : `Only if the secret says so: ${order(h, p.one!)}`)) : null,
    })
  } catch (e) { postMessage({ id, error: e instanceof RuleError ? e.message : String(e) }) }
}
