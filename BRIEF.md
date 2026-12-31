# The break-in
Ports: 8240 to 8259. Working title, propose a better repository name if you have one.

**One line:** Your AI agent has been hacked. It does whatever the attacker says. Can the attacker take the money?
**The visitor:** plays the attacker. The agent is completely under their control: they choose every tool call that it makes, in any order, with any content. They try to pay themselves, change a bank account, leak a customer list or give a refund to a friend. On one side the same company with ordinary protection (they can win there), on the other side the guarded one. Each blocked step shows the exact reason in plain words. Winning on the ordinary side should take less than a minute.

**Why companies want it:** agents get access to mail, payments and customer data, and instructions hidden in an email can steer them. Most defences ask another model if something looks bad. This one assumes that the model has already lost.

**The hard parts that must be real**
- A guard between agents and tools. Every value carries where it came from and who may see it; labels travel through every operation, including summaries and joins of several values, and also through agents that talk to each other and through memory that lasts from one day to the next. Actions with effects need the right origin, not a good explanation. Read CaMeL (arXiv 2503.18813) and Microsoft's work on information flow control for agents (FIDES), cite them, and say clearly what is theirs and what is yours.
- A small policy language for the company's rules (limits, two people, who may change a bank account, cooling time, totals per day), with a checker that finds holes and contradictions in the rules before they run.
- Proof by search: explore every sequence of attacker steps up to a depth in a small world (with symmetry reduction and state hashing) and show that no bad state can be reached; when a rule is weakened, it must find the shortest attack. A second checker, written apart, must agree.
- Attacks through legal steps: many small payments, a slow change of a supplier over weeks, using approvals of a tired person, a hidden message in how things are ordered. Say which of them it stops, which it only slows down and which it cannot stop.
- Cost: the honest work must still get done. Measure how much normal work the guard blocks or sends to a person.
- A tamper-evident record: from any action, walk back to the exact text that caused it.
**Claims to test:** no reachable theft in the small world up to the stated depth, and the exact limits of that sentence; attacks by a real model against both sides, later; normal work that gets through; every claim has a mutation test (remove one rule and the search must find an attack).
This is defensive work with an invented company. Attack content stays generic and works only against this toy company.
