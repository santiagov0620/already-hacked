# Progress
Working title: The break-in. Proposed repository name: `already-hacked`.
There is no Agent tool in this session, so there are no helpers: one author does every part, and the report says so.

* Read the team rules, the brief, factory-to-profit, CaMeL and FIDES, and three later papers on checking agent policies.
* Specification (SPEC.md), rule language, guard, referee, search and the two-copies search are written.
* The two-copies search found three holes in my first guard: a secret inside an address or amount, an empty private note that says "empty", and an agent that decides when its own session ends. All three are closed.
* A second checker in Python, written from the specification, reaches the very same 50,925 states in the money world (same fingerprint).
* Rule checker that reads the rules and predicts how many things must fail.
* 400 random rule files: the rule checker, the search and the second checker give the same number for all 400.
* The small world lacked a letter from the attacker's own friend. The rule checker disagreed with the search there, so I found it and added it.
* Ordinary work measured over four invented quarters, record with walk back to the exact words, command line, model attacker and judge behind one function, 28 quick tests pass.
* Attacked my own code: the referee did not notice a refund of one customer on the card of another. Fixed. Malformed steps can no longer crash the guard.
* Removed one rule line (a slip only for its own order): the search showed that the other lines already do its work.
* Design document written, page written, not yet tested in a browser.
* Page works in the browser at 1280 and 390 pixels, no errors, no sideways scroll.
* A fresh seed of 400 random rule files: the three judges agree on all of them.
* Random agents in companies of normal size: nobody outside can tell apart two companies that differ in one secret.
* The full proof finished on the final rules, and the second program found the very same states in all nine runs.
* The search for the loss in seven days finishes now, without changes of a phone. With them it does not finish, and the texts say so.
* Every button and control tried in the browser at 390 and 1280 pixels. Two faults of the page fixed, and leaks counted in two ways.
* All 46 tests pass. Frozen for the exam.
* An independent reviewer broke two claims. Every finding became a failing test first.
* Asking counts as reading, a referee with its own books, a list of staff, larger small worlds.
* A mutation test puts old holes back, and the search finds them.
* The page: phone view stacked, rules in columns with plain words, sessions per job. Looked at in the browser at 390 and 1280 pixels.
* DESIGN.md, PRACTICE.md and README take their numbers from the result files through one script.
* The full proof finished on the repaired version. The second program finds the same states in all nine runs, and the same number for 400 rule files of each of five seeds.
* All 15 old holes, put back, are found. All 69 tests pass, also in a fresh copy. Frozen for the exam (2).
Running now: nothing.
