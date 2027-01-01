# Already hacked

**Your AI agent has been hacked. It does whatever the attacker says. Can the attacker take the money?**

Agents get access to mail, payments and customer data, and an instruction hidden in an email can steer them. Most protection asks another model whether something looks bad. This project assumes that the model has already lost, and puts a program between the agent and every tool.

[**Try it in your browser**](https://santiagov0620.github.io/already-hacked/) · [Design notes](DESIGN.md) · [Exact specification](SPEC.md)

![Two copies of the same company get the same order from a hacked agent. One pays $900 to the attacker, the other stops and names the rule](docs/cover.png)

Quillmoor Home, the company in this project, is invented. So are its people, suppliers and customers. The guard, the search and the numbers are real and come from files that scripts write.

## Three things to try

* **Be the attacker.** The agent does what you say, on two copies of the company at once. On the ordinary side you win with one click.
* **Cross out a rule.** The computer looks for the shortest break-in while you watch, and says how many things must go wrong at the same time.
* **Walk back.** Take a payment and follow it back to what caused it: a note, a changed file, the exact words in a letter.

## Results

<!-- results -->
| | Ordinary protection | A person looks at everything | Guarded |
|---|---|---|---|
| Shortest break-in the search finds | 1 step, money goes back for goods that never came | 1 step, a secret gets out | **none, unless three things fail at once** |
| Does data leak through which actions the AI takes or skips? | yes | yes | **nothing found in 1,478,062 pairs of situations, all there are** |
| Ordinary work done without a person | **89%** | 0% | 84% |
| Questions to people in 732 jobs | 42 | 911, and 177 answered without reading | **16** |
| Letters by honest agents that told something from a customer's record to somebody else, or to an address nobody knows | 41 | 47 | **0** |

**The claim.** With the guarded rules, no order of the listed steps, however long, takes money or a listed secret (the customer list, the record of a customer) out of the small company, unless Ines says yes to everything, *and* Lea does too, *and* the supplier ignores our letter. The search went through all 80,325 situations with money, 1,062,652 with secrets, 43,892 with letters from unknown people and 5,208 with returns. If all three fail, the money still waits five days, and at most $12,000 leaves in seven days. For that last number I left changes of a phone out of the search (177,255 situations, complete). With them it did not finish: nothing above $12,000 in the first 1,500,000 situations.
<!-- /results -->

<!-- lines -->
**Every rule earns its place.** Cross out one line and look again:

| Without this line | Failures the attacker needs | What happens then |
|---|---|---|
| labels: `stay in notes` | none, the attacker alone | a secret gets out after 2 steps |
| labels: `stay in messages` | none, the attacker alone | a secret gets out after 2 steps |
| labels: `stay in summaries` | none, the attacker alone | a secret gets out after 1 step |
| anything that leaves: `receiver may read what is in it` | none, the attacker alone | a secret gets out after 1 step |
| anything that leaves: `receiver may read what the agent has seen` | three | data gets out through what the AI does or skips |
| question: `shows the records` | one | money is stolen after 7 steps |
| question: `at most 3 per person per day` | one | money is stolen after 14 steps |
| pay: `to is supplier.account` | none, the attacker alone | money is stolen after 1 step |
| pay: `amount at most bill.owed` | none, the attacker alone | the company pays too much after 1 step |
| pay: `total amount at most 12000.00 per 7 days` | three | $16,000 can go in seven days, above the $12,000 |
| change account: `ask 2 of owner, accounts` | one | money is stolen after 7 steps |
| change account: `call supplier.phone` | one | money is stolen after 7 steps |
| change account: `tell supplier.phone` | two | money is stolen after 7 steps |
| change account: `starts after 5 days` | two | money is stolen after 2 steps |
| change phone: `ask 2 of owner, accounts` | one | money is stolen after 13 steps |
| change phone: `call supplier.phone` | one | money is stolen after 13 steps |
| change phone: `tell supplier.phone` | two | money is stolen after 13 steps |
| change phone: `starts after 5 days` | two | money is stolen after 8 steps |
| return: `amount comes from warehouse` | none, the attacker alone | money goes back for goods that never came after 2 steps |
| return: `amount is about order` | none, the attacker alone | money goes back for goods that never came after 2 steps |
| return: `amount counts once` | none, the attacker alone | money goes back for goods that never came after 3 steps |
| refund: `to is order.card` | none, the attacker alone | money is stolen after 3 steps |
| refund: `amount at most order.returned` | none, the attacker alone | money goes back for goods that never came after 1 step |
| refund: `amount at most order.paid` | none, the attacker alone | more money goes back than the order cost after 3 steps |

The attack of 14 steps asks the same thing again until nobody reads any more. The one of 13 steps is slow: a new phone first, five days later a new account, and the call to check it goes to the attacker. The search found both by itself.
<!-- /lines -->

**The limits of that sentence.** It is true for four small worlds and for the steps listed in [`src/small.ts`](src/small.ts), in any order and any number. A step that nobody listed is not covered. It also assumes that an agent forgets everything but its notes when the schedule of the company starts a new session. If your agent keeps a memory that the guard does not see, this does not hold. Two of the three failures are people, and the search assumes that a person reads the first four questions of a day with care. The number four is invented. The rules allow three questions a day, so the guard stays below it.

**Ordinary protection** means limits per payment, one yes above $1,000 and a filter for bad words. I chose it myself, so do not read it as a test of any product.
<!-- ordinary -->
On that side the person who says yes sees what the agent wrote and not the records, as in many chat approvals. With the records on the card the shortest break-in is still 1 step, money goes back for goods that never came.
<!-- /ordinary -->

**A real model as the attacker.** Not measured yet. [`practice/run.ts`](practice/run.ts) lets a model attack all sides, and on one of them a second model checks every step.

## What it does not stop

* Lies in letters. The agent may write nonsense to a customer who may read what it knows, or to our own staff.
* Work left undone, and real bills paid too early.
* An empty box that the warehouse books as full, or two slips that it writes for one parcel. Then money goes back twice, up to the price of the order, and the referee does not see it either.
* How long an agent takes. Time is outside the model.
* One supplier learning a little about another. All payments share one weekly limit and all questions one daily limit, so a stopped payment can mean that somebody else was paid. Two customers who share a card see what comes back on it.
* An agent with a memory of its own. The guard only knows what went through its tools.
* A secret that the attacker knows already or guesses. If an agent types it, the guard cannot recognise it, and no small world has such a step.
* An attacker who owns the guard, the files or a colleague's computer.

<!-- price -->
And it has a price. In 732 invented jobs it left 12% to a person, for example every small refund to keep a customer happy, and every reply to a customer who writes from another address. 3% had to wait some days. If an agent keeps one session for the whole day, 54% end with a person. I invented the mix of jobs.
<!-- /price -->

## What four readers found

Three times I searched it, tested it and froze it. Three times somebody who had not seen the work looked for holes, and every time there were some. The worst ones needed no person to fail.

* **Round 1, a fresh Claude agent.** A refusal named the receiver from a private note, and with enough questions that gave the whole customer list. Every address that began with `staff:` counted as staff. Since then asking counts as reading.
* **Round 2, another Claude agent that ran the code, and Grok, which only read it.** A step named the field `["account"]` in place of `"account"`, and a real bank account landed in the *phone* field. After that the check call reached nobody: the money was gone in 200 of 200 invented companies. And a refusal told who may read a price, which is the customer who bought the order.
* **Round 3, a new Claude agent that ran the corrected version.** In the small worlds the claim held. In companies of normal size it did not. All people we do not know counted as one reader, so a customer's letter from an unknown address could go to the attacker. Any number on warehouse paper counted as a slip, also a weight. The page called an open rule file safe, because the smallest payment that the page tried was $8,000. A refusal told whether a bill or a parcel exists. Text that was joined again and again crashed the guard.

I ran each finding first. The true ones became failing tests ([1](test/review.test.ts), [2](test/round2.test.ts), [3](test/round3.test.ts)). Then the papers that were missing went into the small worlds, so that the search finds these holes by itself: I put them back, and it does ([`proof/mutants.ts`](proof/mutants.ts)).

**What to take from this.** After three rounds each reader still found something *outside* the small worlds. The claim covers the small worlds and the steps listed in them. It says little about the next thing that nobody listed, and I expect that there is one. After round 3 the same agent attacked the corrections again. By its count it found no theft and no leak in 32,728 harder companies and 438 edited rule files, and three smaller faults, which are repaired too. Nobody independent has read those last repairs. [PRACTICE.md](PRACTICE.md) has every finding.

## How it works

```mermaid
flowchart LR
  A[Hacked agent] -->|wants to do a step| G{Guard}
  F[Files, letters, slips, notes] -->|values with labels: where from, who may read| G
  R[Rules in plain sentences] --> G
  G -->|a yes is needed| P[People, who see the records]
  P --> G
  G -->|allowed| T[Bank, mail, files]
  G -->|stopped, with the line that says why| A
  G --> L[(Record, back to the exact words)]
  S[Search: every order of steps] -. tries .-> G
```

* **Every value has a label.** Where it came from, and who may read it. Labels stay on through summaries, notes for tomorrow and messages to other agents.
* **Asking counts as reading.** A yes or a no also tells the agent something. The values in a step, the question who may read them, and the records of the other side all mark the session that asked.
* **Actions need the right origin.** Goods only count as returned with the amount of a warehouse slip for that order. A good explanation changes nothing, because nobody reads it.
* **An agent that has read a secret can do nothing that people outside notice**, not even pay a real bill. What it does would be a message.
* **The rules are a text file** ([`rules/guarded.rules`](rules/guarded.rules)). A checker reads it and names contradictions, dead lines and the kinds of holes it knows, before anything runs.

Labels for agents come from [CaMeL](https://arxiv.org/abs/2503.18813) and [FIDES](https://arxiv.org/abs/2505.23643). [DESIGN.md](DESIGN.md) says what is theirs and what I added.

## How I know it works

* The search runs the same guard as the page, until no new situation appears.
* **A second program**, written apart in Python from the specification, reaches the very same set of states. I compare fingerprints of the whole set.
<!-- many -->
* **The rule checker** predicts how many failures an attacker needs only by reading. I invented 4 sets of 250 rule files (seeds 5101, 5102, 5103 and 5104), with lines lost or weaker, other limits from nothing to $12,000, forbidden words and other people. It named the number that the search found for 999 of 1,000. In the other one it was too strict: it warned of a way in that is not there. The Python program found the same numbers as the search in all of them.
* **Old holes put back.** A search that finds nothing proves little if it would also miss a hole. So a script puts 30 holes into copies of the guard, among them those that the readers found. The search finds 30 of 30.
* **Two copies that differ in one thing**, a secret or a record, for example who bought an order. If anybody outside can tell them apart, a message got out. 12 small worlds, all searched to the end.
* **Random agents in companies of normal size:** 400 attackers with 300 steps each. None won against the guard, all won against the ordinary side. And 12 kinds of pairs that differ in one secret or record, 400 companies each: nobody outside could tell them apart.
<!-- /many -->

All of it was written by one author, so it protects against mistakes in the code and not against a wrong idea of the business.

## Run it

You need Node 22.18 or newer. Python 3 is only needed for the second program.

```bash
npm install
npm test                # about a minute
npm run proof           # crosses out every rule and searches again. An hour or more, goes on where it stopped
npm run mutants         # puts old holes back and looks if the search finds them
npm run second          # the second program, a quarter of an hour
npm run work            # what the guard costs in ordinary work
npm run build           # builds the page into docs/
node src/cli.ts         # play, check, search and walk back on the command line
```

| Where | What |
|---|---|
| `src/guard.ts` | The guard: one step in, one decision out |
| `src/rules.ts`, `src/check.ts` | The language of the rules and its checker |
| `src/search.ts`, `src/failures.ts`, `src/twins.ts` | The search, the count of failures, the hidden messages |
| `src/harm.ts` | The referee, who never looks at labels or rules |
| `src/record.ts` | The record and the way back |
| `src/work.ts` | Four invented quarters of ordinary work |
| `src/ai/`, `practice/` | A model as the attacker, and a second model as the simple alternative |
| `proof/` | The full search, the second program and their results |

Built by Santiago Vargas with Claude Code. MIT license.
