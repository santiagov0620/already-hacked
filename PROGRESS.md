# Progress
Working title: The break-in. Proposed repository name: `already-hacked`.
Now: writing the design. There is no Agent tool in this session, so there are no helpers: one author does every part, and the report says so.

* Read the team rules, the brief, factory-to-profit, CaMeL and FIDES, and three later papers on checking agent policies.
* Specification (SPEC.md), rule language, guard, referee, search and the two-copies search are written.
* The two-copies search found three holes in my first guard: a secret inside an address or amount, an empty private note that says "empty", and an agent that decides when its own session ends. All three are closed.
* A second checker in Python, written from the specification, reaches the very same 50,925 states in the money world (same fingerprint).
* Rule checker that reads the rules and predicts how many things must fail.
Running now: the full proof (cross out every line, count the failures the attacker needs).
