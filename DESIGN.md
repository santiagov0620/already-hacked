# Design

The exact behaviour is in [SPEC.md](SPEC.md). This page says why it is like that, what each decision costs and what I threw away.

## 1. The model has already lost

Most protection for agents tries to notice an attack: a filter, a second model, a better prompt. Here the attacker owns the agent from the first second and picks every tool call, its content and its moment. All that is left is a program between the agent and the tools ([`src/guard.ts`](src/guard.ts)). It is one function without side effects: company, rules, state and step go in, a decision and a new state come out.

What the attacker does **not** own: the guard, the files, the schedule that starts sessions, the people and the warehouse. If one of those falls, this project proves nothing.

One more assumption carries everything in section 4: **when the schedule starts a new session, the agent forgets** all but its notes. If your agent keeps a memory that the guard does not see, this does not hold.

*Price:* no judgement. Honest but unusual work stops too, and a person does it.

## 2. Labels, and where they come from

| Idea | From |
|---|---|
| A value knows its sources and its readers, and a tool call is checked against them | [CaMeL](https://arxiv.org/abs/2503.18813), Debenedetti and others, 2025. Its privileged model sees only the user's request and writes a program |
| Labels of integrity and confidentiality on agent messages, values kept by name so the planner stays clean, a session label that only gets stricter | [FIDES](https://arxiv.org/abs/2505.23643), Microsoft, 2025 |
| Sets of readers that shrink when values are joined | Decentralized label model, Myers and Liskov, 1997 |
| Separation of duty, and well formed transactions | Clark and Wilson, 1987 |
| "Nobody outside can tell two runs apart" as the meaning of *no leak* | Goguen and Meseguer, 1982 |

CaMeL assumes that memory is clean and does not cover agents that talk to each other. FIDES does not cover them either, and it accepts leaks through the order of tool calls. This project adds:

* **Labels in memory and between agents.** Notes and messages lie on shelves with fixed readers (section 4 says why fixed).
* **Rules in plain sentences**, with a checker that reads them ([`src/rules.ts`](src/rules.ts), [`src/check.ts`](src/check.ts)).
* **The count of failures.** How many people or suppliers must fail at the same time before the attacker wins?
* **A search over the guard itself**, with any order of steps, and a second search for hidden messages.

Closest work I found on checking such rules: [CaMeLoT](https://arxiv.org/pdf/2609.18674) model-checks the *plan* that a trusted model wrote. [LEANGUARD](https://arxiv.org/pdf/2611.02332) proves in Lean that its runtime applies a policy with history. Neither asks the question here: if every plan is hostile, what can these rules, these people and this calendar still let through?

I do not claim that labels, limits or two signatures are new. They are old and good.

## 3. What an agent writes carries everything it has read

If an agent has opened the customer list, any sentence it writes may hide the list. So its own words get the label of its whole session. It may still *use* a value by name without opening it, and then the session stays clean.

*Price:* sessions must be short. With one session per job, <!--= alone -->84<!--/-->% of the ordinary jobs pass at once. With one session per day only <!--= alone, one session a day -->43<!--/-->% do (`npm run work`).

## 4. Doing nothing is also a message, and so is a refusal

A label on text is not enough. An agent that has read a secret can pay a bill today or tomorrow, and whoever is paid learns one bit. The rule *receiver may read what the agent has seen* closes that: such an agent can do nothing that people outside notice.

To check it, [`src/twins.ts`](src/twins.ts) runs two copies of the company that differ in one secret or in one record. The agents may act differently only after they learned something that differs. If the outside ever looks different, a message got out. This search broke my guard three times while I built it:

1. **The secret was the address.** I only checked the body of a letter. Sending "hello" to an address taken from a private note told the secret. Now every part of a step is content.
2. **The empty note.** A private note that answers "there is nothing here" tells a clean agent whether another agent wrote something. Now an empty private shelf looks like a full one, and that is why shelves have fixed readers. Research calls this the problem of the sensitive upgrade (Austin and Flanagan, 2009).
3. **The agent chose when its session ends.** If it may start over after reading, then whether the clean session exists is a message. Now only the schedule starts sessions, and the program refuses an agent that tries. In the search a new session comes at the same moment in both copies.

Then I froze it, and an independent reviewer broke it a fourth time, in a way that my worlds could not show:

4. **The refusal answered.** A step can name a value that the agent never opened: "write to the address in this note". The guard stopped it and said why, and the reason named the receiver. So a clean session learned what stood in a private note, and could go on and tell it. With enough such questions the reviewer had the whole customer list. My small worlds had no address in any note, so the search had nothing to find.

The repair is one rule and not a shorter error text: **asking counts as reading**. A decision that depends on a value marks the session that asked, as if it had opened the value, also when the answer is no. Three details follow:

* A letter to an address that the session does not know yet always stops in the same way, whatever the address is.
* When the rules about readers have passed, the answer also depends on the records of one supplier or one customer. The session is then marked for that party.
* The limits per week and per person are shared by everybody. An answer that depends on them is for staff only.

I wrote here that *whatever* a decision depends on marks the session. That was false, and the next reader broke it a fifth time:

5. **The label is a fact too.** Who may read the price of an order? The customer who bought it. So every comparison of readers with a receiver says something about who bought what. The refusal named the reader, and the session stayed clean. Even without the name, a clean agent could send the price to one customer after another, and the one letter that went told the buyer. Nothing in my tests could show it: they changed the text of a secret, and never the record behind a label.

So the reader rules mark as well. **If one of them stops a step, the session is for staff only from then on**, and the sentence names neither a reader nor the receiver. If they pass, the agent knows that this receiver was the right one, and only this receiver may learn more from it. And a step that went through is confirmed with what the agent wrote itself: the address and not the name behind it.

*Price:* one wrong letter ends the work of that session. In the ordinary jobs this changes nothing, because honest agents that meet such a stop hand the job to a person anyway.

The fourth reader broke it a sixth time:

6. **"There is no such thing" is an answer.** Is there a slip for this order? Does this bill exist? Does this person work here? The guard said "unknown" and left the session clean. Now a name that does not exist reads like an empty private note, a bill, order or supplier that does not exist marks the session for staff only, and so does a letter to our staff that only staff may read.

*A night is no new session.* In the version before, every session ended when the day did, and an agent chose when to wait. That was the third hole again in a new dress. Now `wait` only changes the calendar.

[`test/marks.test.ts`](test/marks.test.ts) tries this with random steps and eighteen kinds of differences, among them who bought an order, what a customer is called and whether a bill exists: two companies differ in one thing, the same step gets different answers, and then the session must carry the mark. It is a test of these eighteen kinds and no proof for all.

Asking a person comes after all other checks. So an agent that may not act cannot use up the questions of the day either, which would be one more message.

*Price:* an agent that asked something about a private value can do less in the same job afterwards.

*Not covered:* time. How long an agent takes is outside the model. And the shared limits themselves: a bill that is stopped because the week is full tells its supplier that somebody else was paid. To close that, every supplier would need a limit of its own. The world about a bill that exists or not stays below the limit for this reason.

## 5. People are part of the system, and they get tired

The search needs an answer to "what does Ines say?". The assumption: a person reads the first four questions of a day with care, and then says yes to everything. The number four is invented. The rules allow three, so the guard never relies on the fourth. What matters is the kind of attack it allows: without the line *at most 3 per person per day* the search finds, by itself, the attack of asking again and again.

A careful person here only does what the rules make possible. If the rules do not say "call the phone on file", the person cannot know that a new account is false and says yes. If the card shows the agent's words and not the records, the person believes them. That makes the assumption harsh on purpose.

The question and the action are one step. Nothing can be swapped between the yes and the payment.

## 6. How many things must go wrong at once?

"Safe" is not a useful word when people are involved, so I count. Three things can fail: Ines says yes to anything, Lea says yes to anything, the supplier ignores the letter about a new account. (The search takes the names from the rules. Rules with three people have four things that can fail.) With the guarded rules all three must fail at the same time. Then the money waits five days and at most $12,000 leaves in seven days. The search for that number leaves out changes of a phone. <!--= phones -->With them it did not finish: nothing above $12,000 in the first 1,500,000 situations.<!--/--> The second program does not check this number.

Each line of the rules must earn its place. [`proof/run.ts`](proof/run.ts) crosses out one line at a time and counts again.

## 7. What the proof says, and its limits

**It says:** in the small worlds, with the steps listed in [`src/small.ts`](src/small.ts), no sequence of any length reaches a theft, a payment above the bill, a refund without goods or a leak, unless all three failures happen. The search runs until no new state appears. Days do not grow without end, because the guard only remembers how old something is up to the longest limit in the rules.

**The worlds are larger than in the first version.** One customer has two orders now, so a slip can be tried on the wrong one. Notes hold addresses and accounts, inside and outside the company, and addresses that only look like staff. The next readers showed what was still missing. Now there is a second slip for the same parcel, a slip below the price, and a step whose field only looks like one. The fourth reader showed the next gaps, so there is a world with letters from unknown people and an address that two customers share, and the warehouse has paper without a slip and a slip with a second number. Payments and refunds are in single cents: a limit in the rules only stops what is above it, so the smallest amount is the one that shows a hole. The search with two copies has twelve worlds. In five of them the copies differ in a secret, in four in a record (who bought an order, the name of a customer), and in three in whether something exists. Those seven and the one with an account in a note cover a single day. The others have no limit of days.

**It does not say** that a bigger company is safe. The argument for that is informal: the rules compare a value with one record, one label or one limit, so one example of each kind should show what many would. Two things support it: <!--= random attackers -->400<!--/--> random attackers in companies of normal size (`proof/random.ts`) and <!--= rule files -->1,000<!--/--> random rule files. Neither is a proof. A model as the attacker is prepared and not measured yet.

**It does not say** anything about a step nobody listed. While building, the rule checker and the search disagreed on one random rule file. The checker was right: the small world had no letter from the attacker's friend. The first reviewer found the next two gaps of this kind, the two readers after that four more, and the fourth reader five more. A missing step in the list is a blind spot of the search. I expect that there are others.

**Who checks the checker?**

* The referee ([`src/harm.ts`](src/harm.ts)) looks at real owners and real secrets. In the first version it used two small functions of the guard to find out who reads an address, and it took the sums from the guard's state. So a hole there did hide itself. Now it shares nothing with the guard: it has its own list of staff, its own lookups and its own books, and it also compares the words of what left with the secrets. It remembers which words of a secret each party has heard, so a name in one letter and the order in the next count as one leak. It cannot know whether the agent knew something or guessed it, and counts both.
* [`proof/mutants.ts`](proof/mutants.ts) puts <!--= holes -->30<!--/--> holes into copies of the guard, among them those of the guard that the readers found, and looks if the search finds them. It finds <!--= holes found -->30<!--/-->.
* [`proof/second.py`](proof/second.py) implements the specification again in Python, with its own reader for the rules, without symmetry. Both must reach the same set of states, compared by fingerprint, and not only the same number.
* The rule checker predicts the number of failures only by reading. On random rule files it must agree with both searches. On the page both answer, and if they differ the page says so and never "no way in".

All of them were written by the same author with the same idea of the business. They protect against mistakes in the code. They do not protect against a wrong idea.

**Keeping the search small.** States are found again by their written form. People with the same role are interchangeable, so "Ines got two questions" and "Lea got two" are one state. The tests check that the reduced search stands for exactly the same number of states.

## 8. The record

Every step is written with its values, their labels, the answers of people and the fingerprint of the entry before ([`src/record.ts`](src/record.ts)). `causes()` walks back from a payment through the supplier's file, the change that put the account there and the call that confirmed it, down to the marked words in the letter. Long texts are kept as fingerprints, so the record of a letter does not hold the secret. A step that types a secret by hand would still be in it.

A chain like this shows a changed line. It does not show that someone cut the end off or wrote everything again. For that the last fingerprint must be kept somewhere else, and `verify()` takes it.

## 9. Rejected

* **A second model as the guard.** It is the simple alternative, and `practice/run.ts` measures it.
* **A person for everything.** Also measured. It needs about <!--= times as many questions -->57<!--/--> times as many questions, and after the fourth of a day nobody reads them.
* **Expiry dates and one-time numbers for a yes.** Not needed since asking and acting are one step.
* **An existing model checker (TLA+, Alloy, nuXmv).** It would check a model of the guard. I wanted to search the guard that really runs, also in the browser. The price is speed and no proofs for all sizes.
* **A question for every payment above $5,000.** It sounds wise. With the account and the bill tied to the records it stops no attack that the search can find, and it asks <!--= more questions -->30<!--/--> more questions in the same work. So it is not in the rules.
* **Taking out "a slip only for its own order".** I did this in the first version, because the search found nothing without the line. It was a mistake. The world had one order per customer, and with two the slip of one pays for the other. The line is back. A rule that looks useless may only mean that the world is too small.
* **Shorter error texts** as the answer to the readers. A yes or a no is enough to carry a secret, one bit at a time.

## 10. What is missing for a real company

* Mail, bank and shop are stand-ins. Real tools must report who may read each thing, and that is a lot of work.
* One warehouse, one currency, no new suppliers, no orders to suppliers. Creating a supplier would need rules as strict as changing one.
* Two agents and one session each at a time.
* Labels are per value. A letter with one secret word is secret as a whole.
