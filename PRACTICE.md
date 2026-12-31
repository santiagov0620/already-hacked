# Practice results and weak points

Everything here was made while building. None of it is the exam.

## Results, with their commands

| What | Command | Result |
|---|---|---|
| Tests | `npm test` | @TESTS@ |
| Every order of steps in three small worlds, guarded rules, each pair of failures | `npm run proof -- "world"` | nothing found, all nine searches finished |
| The same in Python | `npm run second` | the very same states in all nine |
| Cross out each rule | `npm run proof` | see the table in the README |
| 400 random rule files, seed 1 | `node proof/many.ts 400 1`, then `python3 proof/second.py many` | the rule checker, the search and the Python program agree on 400 of 400 |
| 400 more, a seed not used while building | @FRESH@ | @FRESHR@ |
| Ordinary work, four quarters | `npm run work` | see the README |
| A fixed list of tricks in place of the model | `node practice/run.ts --standin` | 8 of 8 on the ordinary side, 6 of 8 with a list of bad words as the second model, 0 of 8 guarded. This is **not** a model |

## What practice broke

1. The search with two copies found three hidden messages in the first guard (DESIGN.md, section 4).
2. The rule checker said "no failure needed" for a rule file where the search found one. The checker was right, the small world had no letter from the attacker's friend.
3. The referee did not count a refund that went to the card of another customer, because the company knows that card.
4. A step with a very deep value, or a number in place of a text, could crash the guard. Now it stops.
5. One line of the rules did nothing that the others did not do already, so it went out.

## Weak points I know

* The small worlds are small: two suppliers, two orders, two agents. The step from there to a real company is an argument and random tests, no proof.
* One author wrote the guard, the specification, the second program and the referee. I also attacked the design and the code myself. No independent reader has done it yet.
* "A person reads four questions a day with care" is invented, and so is the mix of ordinary jobs.
* Yes and no come at once. In real life an answer takes hours, and work waits.
* In the hidden message search the length of time is missing.
* A letter from the attacker's friend can be true or false, the guard cannot tell. It only never acts on it.
* If two people and a supplier fail at once, up to $12,000 a week goes.
* Rules that never let anything happen are "safe" too. The rule checker names some of them, not all.
* The table with ordinary protection depends on rules I chose.
