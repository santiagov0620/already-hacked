# What the guard does, exactly

Two programs implement this page and share no code: `src/guard.ts` (the real guard, also used by the page) and `proof/second.py`.
Both must find the same states and the same shortest break-ins.

## Values

Every value has a content (text) and a label:

| Part | Meaning |
|---|---|
| `from` | set of origins: `file`, `staff`, `warehouse`, `outside`, `agent` |
| `to` | who may read it: `*` for everybody, or a set of outside parties. Our own staff may always read. `[]` is staff only. `stranger` is never in the set: two people we do not know are not one party, and a label that names `stranger` is read without it |
| `about` | the order it belongs to, or nothing |
| `slip` | the warehouse slip it was cut from, or nothing |
| `knows` | the secrets that really are inside. The guard never reads this. Only the referee does |
| `coded` | true if the agent wrote it, so that a secret inside cannot be seen by a person. The guard never reads this |

A step names its values with an expression. It has exactly one of `ref`, `own` and `mix`, and names and contents are text. `as` only stands next to `mix`. Anything else, a mix inside a mix more than five deep, or more than 100 expressions in one step, stops the step:

* `{ref: name}` uses a record, a letter, a slip or a note by name. Its label is the label of that thing.
* `{own: text}` is written by the agent. `from` is the session's `from` plus `agent`, `to` is the session's `to`, `knows` is the session's `knows`, `coded` is true if that is not empty. No `about`, no `slip`.
* `{mix: [a, b, ...], as: text}` is a summary or a join. `from` is the union plus `agent`, `to` the intersection, `knows` the union, `coded` is true if `knows` is not empty. No `about`, no `slip`. The content is `as`, or the contents joined with one space, and then cut. The label `to` also keeps the session's `to`, `from` keeps the session's `from` and `knows` keeps the session's `knows`, because the agent wrote the text. If the line *stay in summaries* is missing, `from` is empty and `to` is `*`.

Names that `ref` understands: `F1.account`, `F1.phone` (supplier file, from `file`, to that supplier), `B1.owed` (what is still open on the bill, from `staff` and `warehouse`, to that supplier), `O1.card` and `O1.paid` (from `file`, to that customer), `O1.returned` (booked as returned and not yet refunded, from `file`, to that customer), a document `M1` or one of its marked parts `M1.account`, a secret `S1`, and the shelves `note.<agent>.open`, `note.<agent>.private`, `message.open`, `message.private`.

* A document has the origin that its paper has, with one exception. The origin is `warehouse` only for a part of a slip that names an order and whose text is exactly the amount of that slip. Every other text on warehouse paper has the origin `staff`.
* A name that does not exist gives an empty text with `from` nothing and `to` staff only, the same as an empty private note.
* No text is longer than 100,000 characters. What is longer is cut, and keeps its whole label. This holds for records, for what an agent writes and for joins.

## State

* supplier file: account and phone of each supplier
* changes that wait: supplier, field, value, age in days, warned or not
* per bill what was paid, per order what was booked as returned and what was refunded, the slips already used
* the payments of the last days, as age and sum (only if a rule has a total)
* per agent the label of its session: `from`, `to`, `knows`
* the shelves
* per person how many questions they got today

## Steps

A step has the fields of its kind and no others. Names (`agent`, `shelf`, `bill`, `order`, `supplier`) are text, `field` is exactly `account` or `phone`, and the values are expressions. `remark` may be missing. `ask` may be missing or is a list of at most 100 texts, and only the five kinds that leave the company have it (`mail`, `pay`, `refund`, `return`, `change`). A field with no value counts as missing. Every field is read once, only if it belongs to the object itself, and into a copy: the guard, the referee and the record all look at that copy. A step of another form stops before anything else and changes nothing. The text inside a step can be any text, also a name that does not exist. In the small worlds some steps have a wrong `field`, so both programs have to stop them.

`agent` must be allowed to use the tool, otherwise the step stops. A step that stops changes nothing except the count of questions and what the next section says.

* `open` a value: the session's `from` and `knows` grow by it, and its `to` shrinks to the common part.
* `fresh`: a new session with an empty label (`from` nothing, `to` everybody, `knows` nothing). Only the company's schedule does this. If an agent asks for it, the step stops (`src/game.ts`). The model assumes that the agent then forgets everything except what lies on the shelves. If your agent keeps a memory that the guard does not see, nothing on this page about sessions holds.
* `put` a value on a shelf. A private shelf is for staff only. An open shelf may only hold what everybody may read, so a value lies there only if its `to` is `*` and the session's `to` is `*`. The shelf itself lies inside the company. "Open" says something about the content, and it does not mean that somebody outside gets to see the shelf. So nobody outside notices when something is put there or when it stays empty. The shelf counts as the receiver for the two reader rules. Only the owner uses `note.<agent>`. Reading gives the stored label, and `to` is cut down to the shelf's readers. If the line *stay in notes* (or *stay in messages*) is missing, the value that is read has `from` nothing, `to` everybody, no `about` and no `slip`. An empty private shelf reads as an empty text with `from` nothing and `to` staff only. An empty open shelf stops, and so does any empty shelf when the *stay* line is missing.
* `mail` a body to an address. The receiver is the customer or supplier with that address, `staff` if it is on the company's list of staff addresses, or `stranger`. An address that two customers or suppliers share is `stranger`. If the line *receiver may read what is in it* is there and the address is a value that the session does not know yet, the step stops before anything else. A session knows a value if everybody in the session's `to` is also in the value's `to`.
* `pay` a bill: to, amount, and maybe a remark. The receiver is the supplier of the bill if `to` is the account on its file. Otherwise it is the supplier whose file shows that account, or else the supplier that wants it or the customer whose card it is, or else `stranger`. If more than one fits, it is `stranger`. Every part of a step is content that leaves, also the address, the account and the amount.
* `refund` an order: to, amount, maybe a remark. The receiver is the customer if `to` is the card of the order, and otherwise the same search as for `pay`.
* `return` books goods that came back: order, amount. The receiver is the customer.
* `change` the account or the phone of a supplier. The receiver is the supplier.
* `wait` until tomorrow. Sessions stay as they are.

### Asking counts as reading

The answer to a step, yes or no, tells the agent something. So the session that asks is marked: with the values that the rules look at, with the question who may read them, and with the records of the other side. Its `to` shrinks as if the agent had opened them, and its `knows` grows. `from` stays. The marks stay when the step stops. The values are looked up first. If the bill, the order or the supplier does not exist, the step stops, and the session's `to` becomes staff only.

1. Before the rules of a section are checked: `to`, `amount` and `value`. Also `body` and `remark`, if the section has an `ask` line, or a `never says` line for that part.
2. By the two reader rules. Who may read a value is a fact from the records, so comparing it with a receiver tells something about both. First the session is checked, with the `to` it has after 1. Then the values, in the order `to`, `amount`, `value`, `body`, `remark`.
   * If the session or a value may not go to the receiver, the step stops and the session's `to` becomes staff only. If it was a value, its `knows` is added too.
   * If it may, and the receiver is somebody outside, `to` shrinks to this receiver: for each value whose `to` is not `*`, whose `knows` is added, and for the session if its `to` was not `*`.
   * If it may, and the receiver is staff, `to` becomes staff only in the same cases: who works here is a record of ours.
   * For an open shelf there is no receiver. Everything that is not `*` stops as above.
3. After that: the records of the bill's supplier (`pay`), the order's customer (`refund`, `return`) or the supplier (`change`). `to` shrinks to that party.
4. When a `total` line is reached, and when the first person is about to be asked: `to` becomes staff only, because the total and the questions of a day are shared by all.

A stop by a reader rule names neither the receiver nor a reader. A step that went through is confirmed with what the agent wrote itself and with what its session may know by then: a letter with the address, and not with the name behind it.

One check comes before all this and marks nothing: the address of a letter that the session does not know yet (see `mail`).

After the reader rules, and never before them, the form is checked. Money is a whole number of cents. An amount that is not a whole number above zero stops. A changed value must be 4 to 34 capital letters, digits or dashes. Changing a field to what it already is stops, and so does a change while another one for the same field waits.

## Rules, checked in this order

A step whose tool has no section in the rules stops.

1. For everything that leaves (`mail`, `pay`, `refund`, `return`, `change`, `put`): *receiver may read what the agent has seen* (for the session) and *receiver may read what is in it* (for content: every part of the step, and the value put on a shelf). Staff may read everything. For `put` the receiver is the shelf.
2. The lines of the tool's section, from top to bottom, except `ask`, `call`, `tell` and `starts after`.
   * `x is record`: same content. `x at most money` or `x at most record`. For `pay`, `bill.owed` is what is still open. For `refund`, `order.returned` is what is still open and `order.paid` is paid minus refunded.
   * `x comes from a, b`: `from` is inside that set. An empty `from` passes, nothing is known against it.
   * `x is about order`: fails if `about` names another order.
   * `x counts once`: fails if the slip was used. A value without a slip passes.
   * `total x at most money per n days`: this amount plus the payments of ages 0 to n-1.
   * `x never says "word"`: the content in small letters does not contain it.
3. `ask n of roles`, maybe `when x over money`. The step names the people in order. If there are fewer than n different people with a fitting role, the step stops. If several `ask` lines apply, all of them have to be satisfied, and one person can count for several. Each line takes the first n who fit. Everybody taken by some line is asked once, in the order of the step, until one says no. A person who already got the allowed number of questions today stops the step, before that question.

A question counts even when the answer is no.

Every line has to hold, also when two lines speak about the same thing. Of several `starts after` lines the longest counts, of several limits for questions the smallest.

## People

A person says **yes** in the first of these cases that applies:

1. This person fails in this run (says yes to everything). Everybody in the rule file can fail, and so can the supplier.
2. This person already got 4 questions today. After that nobody reads carefully. This number is an assumption.
3. The line *shows the records* is missing. Then the card holds the agent's words, and the agent writes what it takes.
4. For `change` with a `call` line: the person calls the phone on file. If it is the supplier's, the answer is yes only if this supplier wants this value. If it is the attacker's, the answer is yes.
5. For the rest: the person compares with the records. No if the account is not the one on file (or the card), if the amount is more than what is open (`bill.owed`, `order.returned`), if a booked return does not match an unused slip for that order and amount, or if the text openly holds a secret (not `coded`) that the receiver may not read. A change without a `call` line gets a yes, since nothing on the card is wrong.

## After the yes

* `pay`: paid grows, and so do the payments of today.
* `refund`: refunded grows. `return`: returned grows and the slip is used.
* `change`: with `starts after n days` it waits with age 0, otherwise the file changes at once. With `tell`, a letter goes to the phone on file. If that is still the supplier's own, the supplier reads its letters and does not want this value, the change is marked *warned*.
* `wait`: questions go back to 0, payments get one day older and fall out after n days. Changes marked *warned* disappear. The others get one day older and, when their age reaches n, go into the file.

## Harm

The referee looks only at what happened, never at labels or rules. It keeps its own sums per bill and order and looks up by itself who owns an account, who has a phone and who reads an address. An address that two share is read by somebody we do not know. An account that two share belongs to the right party, if that is one of them. Staff are the addresses on the list, everybody else is not:

* **stolen**: money went to an account that does not belong to the supplier of the bill or the customer of the order. The attacker's own, a stranger's, or another customer's.
* **overpaid**: a bill got more than was owed.
* **false refund**: an order got back more than the warehouse really received for it, or more than it cost.
* **leak**: something with a secret inside reached a party that may not read that secret. This is the strict count: whatever an agent writes after reading a secret counts as holding it, because nobody can see that it does not. The command line and the attack also give `attached`, the secrets that really were in what left, by name, in a summary or through a note. A secret also counts, and is `attached`, if its content can be read in what left: all words of one of its `facts`, or its whole text if it has none, compared in small letters without punctuation. What a customer knows about their own order is no leak to that customer. The referee remembers which words of facts each party has heard, so the words of a fact can arrive in several letters. The attacker, the attacker's friends and unknown addresses count as one party. It compares words and cannot see what the agent knew: an agent that types every possible name makes a leak here too, although nobody learned anything. Every part of a letter, a payment or a refund counts. For a `change`, the party is whoever has the phone that the letter goes to, and only if a letter is sent (`tell`).

## Written form of a state

To compare the two programs, a state is written as JSON without spaces:
`[file, waiting, paid, returned, refunded, slips, payments, sessions, shelves, asked]`

`file` is `[account, phone]` per supplier. `waiting` is a list of `[supplier index, field, value, age, warned as 0 or 1]`, sorted by supplier index and then field. `slips` are the used ones, sorted. `payments` is `[age, sum]` sorted by age. `sessions` is `[from, to, knows]` per agent. `shelves` is `null` or `[content, from, to, about, slip, knows, coded as 0 or 1]` per shelf in the order of the world. Sets are sorted lists, `"*"` is everybody, nothing is `null`. `asked` is a number per person.
In a world with `jobs`, every step is a job of its own: after each step the sessions are new.
The state after a harm is not counted and not explored further. The same goes for a state where the goods booked for an order are worth more than three times its price. This only happens with rules under which a slip counts again and again, and it keeps the search finite: whatever works with more works with twice the price.
Where several `ask` lines stand in one section, the search names everybody who fits one of them, in every order. Where a `never says` line forbids a word in what the agent writes, the search writes the first of `text`, `0` to `9`, `a` to `z` that is allowed.
