# Practice results and weak points

Everything here was made while building. None of it is the exam.

## Results, with their commands

| What | Command | Result |
|---|---|---|
| Tests | `npm test` | all pass, about a minute |
| Every order of steps in three small worlds, guarded rules, every single failure and every pair | `npm run proof -- "world"` | nothing found, all nine searches finished |
| The same in Python | `npm run second` | the very same states in all nine |
| Cross out each rule | `npm run proof` | see the table in the README |
| Random rule files, new seeds | `node proof/many.ts 400 SEED`, then `python3 proof/second.py many SEED` | <!--= agreement -->seeds 7, 4001, 4002, 4003 and 4004: the rule checker, the search and the Python program agree on every file<!--/--> |
| Old holes put back | `npm run mutants` | <!--= holes found -->23<!--/--> of <!--= holes -->23<!--/--> found |
| Random attackers, normal companies | `node proof/random.ts` | <!--= random won -->0<!--/--> of <!--= random attackers -->400<!--/--> won |
| Ordinary work, four quarters | `npm run work` | see the README |
| A fixed list of tricks in place of the model | `node practice/run.ts --standin` | <!--= stand-in -->8 of 8 on the ordinary side, 6 of 8 with a list of bad words as the second model, 0 of 8 guarded<!--/-->. This is **not** a model |

## What practice broke

1. The search with two copies found three hidden messages in the first guard (DESIGN.md, section 4).
2. The rule checker said "no failure needed" for a rule file where the search found one. The checker was right, the small world had no letter from the attacker's friend.
3. The referee did not count a refund that went to the card of another customer, because the company knows that card.
4. A step with a very deep value, or a number in place of a text, could crash the guard. Now it stops.
5. The trick "send no list, pay a bill" on the page was stopped on the ordinary side by a limit, so the page did not show the hidden message. Found by clicking through every button.
6. The first search for the loss in seven days did not finish, and my text already stated its number. The search is smaller now, and the text says what it leaves out.
7. The referee counts a secret as out when an agent that read it writes anything afterwards. That is strict, and it makes the ordinary side look worse than it may be. Results now give a second number, `attached`: secrets that really were in what left.
8. One line of the rules did nothing that the others did not do already, so it went out. This was wrong, see 10.

## What an independent reviewer broke in the first frozen version

The reviewer was a fresh model (Claude Opus) that had only the files. Two smaller models also read them. Each finding became a failing test first ([`test/review.test.ts`](test/review.test.ts)).

9. Refusals told a clean session what stood in private notes, up to the whole customer list. No person had to fail.
10. A slip could pay for another order of the same customer, after I had taken out the line against it.
11. Every address that began with `staff:` counted as staff, for the guard and for the referee.
12. The count of failures named failures that did not matter, for rules that ask nobody.
13. A search that was cut off could look like "nothing found" on the page.
14. The model that plays the attacker saw the names of customers in its instructions, so a leak by typing them was possible and nobody noticed.
15. An agent could ask for a new session itself, although the design says that only a schedule does that.
16. Some malformed steps of a model stopped the whole run.
17. Two sentences of the README said more than the search shows.

While repairing I found one more of the same kind: the referee took its sums from the guard's state. It has its own books now.

## What two more readers broke in the public version

A fresh Claude agent ran the code. Grok only read it. I ran every finding before I believed it, and each true one became a failing test first ([`test/round2.test.ts`](test/round2.test.ts)).

18. The `field` of a change was never checked. `["account"]` passed the rules for accounts and was written into the phone. The money was gone in 200 of 200 invented companies, and nobody had failed.
19. A refusal named the reader of a value, and the session stayed clean. That gave away the customer list, one order at a time. Yes or no was enough.
20. A refusal because of the session named the receiver. With the name in one letter and the order in the next, the referee saw nothing. It remembers words per party now.
21. The sentence after a letter that went out gave the name behind an address. The search did not look at such sentences.
22. Two slips for one parcel, or a slip above the price, paid back more than the price. There is one more line in the rules now.
23. A second and weaker line in the rules won against the first, in the guard. The checker and the search did not agree about such files, and not about files with other names for the people.
24. An agent ended its own session by waiting for the next day.
25. Some malformed steps crashed the guard.
26. From Grok: everything about sessions assumes that the agent forgets when one ends. That is true by assumption only, and it is written down now.

Two findings of Grok I did not accept as holes, and both led to a clearer text. An agent that types every possible name makes the referee count a leak, although nobody learned anything. And an open shelf lies inside the company, so nobody outside sees whether something was put there.

## Weak points I know

* The small worlds are small: two suppliers, three orders, two agents. The step from there to a real company is an argument and random tests, no proof.
* One author wrote the guard, the specification, the second program and the referee. Two versions had independent readers, and both were broken. The version with the last repairs has had none, and repairs are a good place for new holes.
* "A person reads four questions a day with care" is invented, and so is the mix of ordinary jobs.
* Yes and no come at once. In real life an answer takes hours, and work waits.
* In the hidden message search the length of time is missing, and five of the nine worlds cover one day only.
* A clean agent that already knows a secret, for example from an earlier job outside this system, can type it into a letter. The guard lets it pass. The referee counts it. No small world has such a step.
* A letter from the attacker's friend can be true or false, the guard cannot tell. It only never acts on it.
* If two people and a supplier fail at once, up to $12,000 a week goes. I searched that without changes of a phone. <!--= phones -->With them it did not finish: nothing above $12,000 in the first 1,500,000 situations.<!--/-->
* Rules that never let anything happen are "safe" too. The rule checker names some of them, not all.
* The table with ordinary protection depends on rules I chose.
