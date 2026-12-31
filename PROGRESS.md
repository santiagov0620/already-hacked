# Progress
Working title: The break-in. Proposed repository name: `already-hacked`.
Now: writing the design. There is no Agent tool in this session, so there are no helpers: one author does every part, and the report says so.

* Read the team rules, the brief, factory-to-profit, CaMeL and FIDES, and three later papers on checking agent policies.
* Specification (SPEC.md), rule language, guard, referee, search and the two-copies search are written.
* The two-copies search found three holes in my first guard: a secret inside an address or amount, an empty private note that says "empty", and an agent that decides when its own session ends. All three are closed.
* A second checker in Python, written from the specification, reaches the very same 50,925 states in the money world (same fingerprint).
* Rule checker that reads the rules and predicts how many things must fail.
Running now: the full proof (cross out every line, count the failures the attacker needs).
* 400 random rule files: the rule checker, the search and the second checker give the same number for all 400.
* The small world lacked a letter from the attacker's own friend. The rule checker disagreed with the search there, so I found it and added it.
* Ordinary work measured over four invented quarters, record with walk back to the exact words, command line, model attacker and judge behind one function, 28 quick tests pass.
Running now: the full proof in the background, and I am writing the page.
* Attacked my own code: the referee did not notice a refund of one customer on the card of another. Fixed. Malformed steps can no longer crash the guard.
* Removed one rule line (a slip only for its own order): the search showed that the other lines already do its work.
* Design document written, page written, not yet tested in a browser.
Running now: the full proof again after these changes.
