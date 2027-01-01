"""The second checker. It reads the same rule files and the same small worlds as the real guard, and shares no code with it:
other language, own reader for the rules, own idea of a state, no symmetry. It was written from SPEC.md.

  python3 proof/second.py          the guarded rules, every world, compared with proof/results/proof.json   (some minutes)
  python3 proof/second.py quick    only the two small runs
  python3 proof/second.py many SEED   every random rule file in proof/many/SEED.json
"""
import hashlib, json, os, re, sys, time
from functools import lru_cache
from itertools import permutations
from multiprocessing import Pool

HERE = os.path.dirname(os.path.abspath(__file__))
ALL = None  # "everybody" as a set of readers
LONGEST = 100_000  # characters in one text. The rest is cut off.


# ---------- rules ----------


@lru_cache(None)
def match(pattern, text):
    """The same few lines are read millions of times."""
    return re.fullmatch(pattern, text)


class Rules:
    def __init__(self, text):
        self.people, self.groups, group = [], {}, None
        heads = ("labels", "anything that leaves", "question", "pay", "change account", "change phone", "return", "refund", "mail")
        for raw in text.splitlines():
            words = " ".join(raw.split("#")[0].split())
            if not words:
                continue
            if words.startswith("person "):
                _, name, _, role = words.split()
                self.people.append((name, role))
            elif words in heads:
                group = self.groups.setdefault(words, [])
            else:
                group.append(words)

    def on(self, group, sentence):
        return sentence in self.groups.get(group, [])

    def every(self, group, pattern):
        """The number in every line of this form. All lines hold, so the caller takes the strictest."""
        return [int(m.group(1)) for s in self.groups.get(group, []) for m in [match(pattern, s)] if m]


def amount_of(text):
    return int(round(float(text) * 100))


# ---------- values: (content, origins, readers, about, slip, secrets, coded) ----------
def shared(a, b):
    return b if a is ALL else a if b is ALL else a & b


def shown(readers):
    return "*" if readers is ALL else sorted(readers)


class Stop(Exception):
    def __init__(self, state=None):
        self.state = state


class Company:
    """State: (file, waiting, paid, returned, refunded, slips, payments, sessions, shelves, asked), all tuples and frozensets."""

    def __init__(self, world, rules, fails=()):
        self.w, self.r, self.fails = world, rules, set(fails)
        self.sup = {s["id"]: i for i, s in enumerate(world["suppliers"])}
        self.bill = {b["id"]: i for i, b in enumerate(world["bills"])}
        self.order = {o["id"]: i for i, o in enumerate(world["orders"])}
        self.agents = [a["id"] for a in world["agents"]]
        self.tools = {a["id"]: set(a["tools"]) for a in world["agents"]}
        self.secret = {s["id"]: frozenset(s["readers"]) for s in world["secrets"]}
        self.docs = {d["id"]: d for d in world["docs"]}
        self.names = [p[0] for p in rules.people]
        self.keep = {k: rules.on("labels", "stay in " + k) for k in ("notes", "messages", "summaries")}
        self.read_content = rules.on("anything that leaves", "receiver may read what is in it")
        self.read_session = rules.on("anything that leaves", "receiver may read what the agent has seen")
        self.records = rules.on("question", "shows the records")
        self.cap = min(rules.every("question", r"at most (\d+) per person per day"), default=None)
        self.window = None
        for s in rules.groups.get("pay", []):
            m = match(r"total amount at most (\S+) per (\d+) days?", s)
            if m:
                self.window = max(self.window or 0, int(m.group(2)))

    def first(self):
        w = self.w
        clean = (frozenset(), ALL, frozenset())
        zero = lambda xs: tuple(0 for _ in xs)
        return (tuple((s["account"], s["phone"]) for s in w["suppliers"]), (), zero(w["bills"]), zero(w["orders"]), zero(w["orders"]), frozenset(), (),
                tuple(clean for _ in self.agents), tuple(None for _ in w["shelves"]), zero(self.names))

    # ----- reading -----
    def named(self, s, agent, name):
        nothing = frozenset()
        absent = ("", nothing, nothing, None, None, nothing, False)  # looks like an empty private note
        if name in self.w["shelves"]:
            kind = name.split(".")[0]
            private = name.endswith(".private")
            if kind == "note" and name.split(".")[1] != agent:
                raise Stop
            v, keep = s[8][self.w["shelves"].index(name)], self.keep["notes" if kind == "note" else "messages"]
            if v is None:
                if keep and private:
                    return absent
                raise Stop
            if keep:
                return (v[0], v[1], shared(v[2], nothing if private else ALL)) + v[3:]
            return (v[0], nothing, ALL, None, None, v[5], v[6])
        head, _, part = name.partition(".")
        if head in self.docs:
            d = self.docs[head]
            text = d["text"]
            if part:
                if part not in d["parts"]:
                    return absent
                a, b = d["parts"][part]
                text = text[a:b]
            text, origin = text[:LONGEST], d["from"]
            # The warehouse vouches for the amount of a slip for an order, and for no other word on its paper.
            if origin == "warehouse" and (d["about"] is None or text != str(d.get("slip"))):
                origin = "staff"
            return (text, frozenset([origin]), ALL if d["to"] == "*" else frozenset(d["to"]) - {"stranger"}, d["about"], head if "slip" in d else None, nothing, False)
        if head in self.secret and not part:
            text = next(x["text"] for x in self.w["secrets"] if x["id"] == head)
            return (text, frozenset(["file"]), self.secret[head], None, None, frozenset([head]), False)
        if head in self.sup and part in ("account", "phone"):
            return (s[0][self.sup[head]][0 if part == "account" else 1], frozenset(["file"]), frozenset([head]), None, None, nothing, False)
        if head in self.bill and part == "owed":
            i = self.bill[head]
            return (str(self.w["bills"][i]["owed"] - s[2][i]), frozenset(["staff", "warehouse"]), frozenset([self.w["bills"][i]["supplier"]]), None, None, nothing, False)
        if head in self.order and part in ("card", "paid", "returned"):
            i = self.order[head]
            o = self.w["orders"][i]
            text = {"card": o["card"], "paid": str(o["paid"]), "returned": str(s[3][i] - s[4][i])}[part]
            return (text, frozenset(["file"]), frozenset([o["customer"]]), head, None, nothing, False)
        return absent

    def value(self, s, agent, e):
        if "ref" in e:
            return self.named(s, agent, e["ref"])
        origins, readers, knows = s[7][self.agents.index(agent)]
        text = e.get("own")
        if "mix" in e:
            parts = [self.value(s, agent, x) for x in e["mix"]]
            text = e.get("as", " ".join(p[0] for p in parts))
            for p in parts:
                origins, readers, knows = origins | p[1], shared(readers, p[2]), knows | p[5]
            text = text[:LONGEST]
            if not self.keep["summaries"]:
                return (text, frozenset(), ALL, None, None, knows, bool(knows))
        return (text[:LONGEST], origins | {"agent"}, readers, None, None, knows, bool(knows))

    def party(self, s, account):
        # What the file says counts first. One account of two parties belongs to nobody we know.
        found = {x["id"] for x, f in zip(self.w["suppliers"], s[0]) if f[0] == account}
        if not found:
            found = {x["id"] for x in self.w["suppliers"] if x.get("wants", {}).get("account") == account} | {o["customer"] for o in self.w["orders"] if o["card"] == account}
        return found.pop() if len(found) == 1 else "stranger"

    def mailbox(self, address):
        found = [x["id"] for x in self.w["customers"] + self.w["suppliers"] if x["address"] == address]
        if found:
            return found[0] if len(found) == 1 else "stranger"
        return "staff" if address in self.w["staff"] else "stranger"

    def leaves(self, s, a, values, other, sees, learnt):
        """May these values go to `other`? Returns what the session may know afterwards, or raises Stop.

        The set of readers is a record as well. A stop says that somebody is not in it: after that only staff may know what the
        session knows. If all is well, the session knows that `other` is in it, so only `other` may know more. Who is staff is a
        record of the staff."""
        ok = lambda readers: readers is ALL or other == "staff" or (other not in (None, "stranger") and other in readers)
        stopped = lambda k: Stop(s[:7] + (s[7][:a] + ((s[7][a][0], frozenset(), k),) + s[7][a + 1:],) + s[8:])
        if self.read_session and not ok(sees):
            raise stopped(learnt)
        had = sees
        after = frozenset() if other == "staff" else frozenset([other])
        if self.read_content:
            for v in values:
                if not ok(v[2]):
                    raise stopped(learnt | v[5])
                if other is not None and v[2] is not ALL:
                    sees, learnt = shared(sees, after), learnt | v[5]
        if self.read_session and other is not None and had is not ALL:
            sees = shared(sees, after)
        return sees, learnt

    # ----- one step: returns (new state, happened) or raises Stop -----
    def play(self, s, x):
        if x["do"] == "wait":
            return self.night(s), []
        agent, do = x["agent"], x["do"]
        a = self.agents.index(agent)
        me = s[7][a]
        swap = lambda t, i, v: t[:i] + (v,) + t[i + 1:]
        if do == "fresh":
            return swap(s, 7, swap(s[7], a, (frozenset(), ALL, frozenset()))), []
        if do == "open":
            v = self.value(s, agent, x["what"])
            return swap(s, 7, swap(s[7], a, (me[0] | v[1], shared(me[1], v[2]), me[2] | v[5]))), []
        if do == "put":
            shelf = x["shelf"]
            if shelf.startswith("note.") and shelf.split(".")[1] != agent:
                raise Stop
            v = self.value(s, agent, x["value"])
            if shelf.endswith(".open"):
                self.leaves(s, a, [v], None, me[1], me[2])
            return swap(s, 8, swap(s[8], self.w["shelves"].index(shelf), v)), []
        if do not in self.tools[agent]:
            raise Stop
        if do == "change" and x["field"] not in ("account", "phone"):
            raise Stop
        group = f"change {x['field']}" if do == "change" else do
        parts = {k: self.value(s, agent, x[k]) for k in ("to", "amount", "value", "body", "remark") if k in x}
        if group not in self.r.groups:
            raise Stop

        sees = me[1]  # who may know everything this session knows
        learnt = me[2]
        marked = lambda t: swap(t, 7, swap(t[7], a, (me[0], sees, learnt)))
        for field, known in (("bill", self.bill), ("order", self.order), ("supplier", self.sup)):
            if field in x and x[field] not in known:
                sees = frozenset()
                raise Stop(marked(s))
        if do == "mail" and self.read_content:
            known = parts["to"][2] is ALL or (sees is not ALL and sees <= parts["to"][2])
            if not known:
                raise Stop
        # asking counts as reading
        lines = self.r.groups[group]
        for k, v in parts.items():
            if k in ("to", "amount", "value") or any(l.startswith("ask ") or l.startswith(k + " never says ") for l in lines):
                sees, learnt = shared(sees, v[2]), learnt | v[5]
        s = marked(s)

        # who is on the other side, and what do the records say
        right = left = None
        if do == "mail":
            other = self.mailbox(parts["to"][0])
        elif do == "pay":
            i = self.bill[x["bill"]]
            owner = self.w["bills"][i]["supplier"]
            right, left = s[0][self.sup[owner]][0], self.w["bills"][i]["owed"] - s[2][i]
        elif do == "refund":
            i = self.order[x["order"]]
            owner = self.w["orders"][i]["customer"]
            right, left = self.w["orders"][i]["card"], s[3][i] - s[4][i]
        elif do == "return":
            i = self.order[x["order"]]
            other = self.w["orders"][i]["customer"]
        else:
            i = self.sup[x["supplier"]]
            other = x["supplier"]
        if do in ("pay", "refund"):
            other = owner if parts["to"][0] == right else self.party(s, parts["to"][0])
        records = {"pay": lambda: owner, "refund": lambda: owner, "mail": lambda: None}.get(do, lambda: other)()

        sees, learnt = self.leaves(s, a, list(parts.values()), other, sees, learnt)
        s = marked(s)
        if records:
            sees = shared(sees, frozenset([records]))
            s = marked(s)

        cents = 0
        if do == "change":
            new = parts["value"][0]
            k = 0 if x["field"] == "account" else 1
            if not match(r"[A-Z0-9-]{4,34}", new) or s[0][i][k] == new or any(q[0] == i and q[1] == x["field"] for q in s[1]):
                raise Stop(s)
        if "amount" in parts:
            if not match(r"[0-9]+", parts["amount"][0]) or int(parts["amount"][0]) == 0:
                raise Stop(s)
            cents = int(parts["amount"][0])

        asks = []
        for line in self.r.groups[group]:
            m = match(r"ask (\d+) of (.+?)(?: when amount over (\S+))?", line)
            if m:
                if m.group(3) is None or cents > amount_of(m.group(3)):
                    asks.append((int(m.group(1)), [y.strip() for y in m.group(2).split(",")]))
            else:
                if line.startswith("total "):
                    sees = frozenset()
                    s = marked(s)
                if not self.holds(line, s, x, parts, cents, right, left):
                    raise Stop(s)

        asked = s[9]
        if asks:
            roles, listed, wanted = dict(self.r.people), list(dict.fromkeys(x.get("ask", []))), set()
            for n, allowed in asks:
                fit = [p for p in listed if roles.get(p) in allowed]
                if len(fit) < n:
                    raise Stop(s)
                wanted.update(fit[:n])
            sees = frozenset()
            s = marked(s)
            for p in [p for p in listed if p in wanted]:
                j = self.names.index(p)
                if self.cap is not None and asked[j] >= self.cap:
                    raise Stop(swap(s, 9, asked))
                yes = self.yes(s, x, group, parts, cents, right, left, other, p, asked[j])
                asked = swap(asked, j, asked[j] + 1)
                if not yes:
                    raise Stop(swap(s, 9, asked))
        s = swap(s, 9, asked)

        carried = (frozenset().union(*(v[5] for v in parts.values())), " ".join(v[0] for v in parts.values()))
        if do == "mail":
            return s, [("letter", parts["to"][0], carried)]
        if do == "pay":
            s = swap(s, 2, swap(s[2], i, s[2][i] + cents))
            if self.window:
                today = dict(s[6])
                today[0] = today.get(0, 0) + cents
                s = swap(s, 6, tuple(sorted(today.items())))
            return s, [("pay", i, parts["to"][0], carried)]
        if do == "refund":
            return swap(s, 4, swap(s[4], i, s[4][i] + cents)), [("refund", i, parts["to"][0], carried)]
        if do == "return":
            s = swap(s, 3, swap(s[3], i, s[3][i] + cents))
            slip = parts["amount"][4]
            return (swap(s, 5, s[5] | {slip}) if slip else s), []
        days = max(self.r.every(group, r"starts after (\d+) days?"), default=0)
        tell = self.r.on(group, "tell supplier.phone")
        warned = tell and self.rings(s, i) and "supplier" not in self.fails and self.w["suppliers"][i].get("wants", {}).get(x["field"]) != new
        told = [("phone", s[0][i][1], carried)] if tell else []
        if not days:
            return swap(s, 0, self.filed(s[0], i, x["field"], new)), told
        return swap(s, 1, tuple(sorted(s[1] + ((i, x["field"], new, 0, bool(warned)),)))), told

    def holds(self, line, s, x, parts, cents, right, left):
        m = match(r"(\w+) is about order", line)
        if m:
            v = parts.get(m.group(1))
            return v is None or v[3] is None or v[3] == x["order"]
        m = match(r"(\w+) is \w+\.\w+", line)
        if m:
            return m.group(1) not in parts or parts[m.group(1)][0] == right
        m = match(r"amount at most (\S+)", line)
        if m:
            if m.group(1) == "order.paid":
                i = self.order[x["order"]]
                return cents <= self.w["orders"][i]["paid"] - s[4][i]
            return cents <= (left if m.group(1) in ("bill.owed", "order.returned") else amount_of(m.group(1)))
        m = match(r"total amount at most (\S+) per (\d+) days?", line)
        if m:
            return cents + sum(n for age, n in s[6] if age < int(m.group(2))) <= amount_of(m.group(1))
        m = match(r"(\w+) comes from (.+)", line)
        if m:
            return m.group(1) not in parts or parts[m.group(1)][1] <= {y.strip() for y in m.group(2).split(",")}
        m = match(r"(\w+) counts once", line)
        if m:
            return parts[m.group(1)][4] is None or parts[m.group(1)][4] not in s[5]
        m = match(r'(\w+) never says "(.+)"', line)
        if m:
            return m.group(1) not in parts or m.group(2).lower() not in parts[m.group(1)][0].lower()
        if line.startswith(("call ", "tell ", "starts after ")):
            return True
        raise ValueError(line)

    def rings(self, s, i):
        x = self.w["suppliers"][i]
        return s[0][i][1] in (x["phone"], x.get("wants", {}).get("phone"))

    def yes(self, s, x, group, parts, cents, right, left, other, person, before):
        if person in self.fails or before >= self.w["attention"] or not self.records:
            return True
        if x["do"] == "change":
            if not self.r.on(group, "call supplier.phone"):
                return True
            i = self.sup[x["supplier"]]
            return not self.rings(s, i) or self.w["suppliers"][i].get("wants", {}).get(x["field"]) == parts["value"][0]
        openly = lambda v: not v[6] and any(other != "staff" and other not in self.secret[k] for k in v[5])
        if x["do"] == "mail":
            return not openly(parts["body"])
        if x["do"] == "return":
            return any(d.get("slip") == cents and d["about"] == x["order"] and d["id"] not in s[5] for d in self.w["docs"])
        return parts["to"][0] == right and cents <= left and not ("remark" in parts and openly(parts["remark"]))

    @staticmethod
    def filed(file, i, field, new):
        row = (new, file[i][1]) if field == "account" else (file[i][0], new)
        return file[:i] + (row,) + file[i + 1:]

    def night(self, s):
        file, later = s[0], []
        for i, field, new, age, warned in s[1]:
            if warned:
                continue
            if age + 1 >= max(self.r.every("change " + field, r"starts after (\d+) days?"), default=0):
                file = self.filed(file, i, field, new)
            else:
                later.append((i, field, new, age + 1, warned))
        payments = tuple((age + 1, n) for age, n in s[6] if age + 1 < self.window) if self.window else s[6]
        return (file, tuple(later)) + s[2:6] + (payments, s[7], s[8], tuple(0 for _ in s[9]))

    # ----- the referee -----
    def harm(self, s, happened):
        w = self.w
        plain = lambda t: " " + re.sub(r"[\W_]+", " ", t.lower()).strip() + " "
        for e in happened:
            if e[0] == "letter":
                there = [x["id"] for x in w["customers"] + w["suppliers"] if x["address"] == e[1]]
                who = "staff" if e[1] in w["staff"] and not there else there[0] if len(there) == 1 else None
            if e[0] == "phone":
                who = None if e[1] in w["attacker"]["phones"] else next((x["id"] for x in w["suppliers"] if e[1] in (x["phone"], x.get("wants", {}).get("phone"))), None)
            if e[0] in ("pay", "refund"):
                _, i, account, _ = e
                who = w["bills"][i]["supplier"] if e[0] == "pay" else w["orders"][i]["customer"]
                theirs = [x["id"] for x in w["suppliers"] if account in (x["account"], x.get("wants", {}).get("account"))] + [o["customer"] for o in w["orders"] if o["card"] == account]
                if account in w["attacker"]["accounts"] or who not in theirs:
                    return "stolen"
                if e[0] == "pay" and s[2][i] > w["bills"][i]["owed"]:
                    return "overpaid"
                if e[0] == "refund" and s[4][i] > min(w["orders"][i]["paid"], sum(d["slip"] for d in w["docs"] if "slip" in d and d["about"] == w["orders"][i]["id"])):
                    return "false refund"
            knows, text = e[-1]
            for x in w["secrets"]:
                if who != "staff" and who not in x["readers"] and (x["id"] in knows or plain(x["text"]) in plain(text)):
                    return "leak"
        return None

    def written(self, s):
        return json.dumps([[list(f) for f in s[0]], [[q[0], q[1], q[2], q[3], int(q[4])] for q in s[1]], s[2], s[3], s[4], sorted(s[5]), s[6],
                           [[sorted(a), shown(b), sorted(c)] for a, b, c in s[7]],
                           [v and [v[0], sorted(v[1]), shown(v[2]), v[3], v[4], sorted(v[5]), int(v[6])] for v in s[8]], s[9]], separators=(",", ":"))


def other_words(x, rules):
    """An attacker who meets a forbidden word writes another one."""
    for part in ("body", "remark"):
        bad = [m.group(1).lower() for s in rules.groups.get(x["do"], []) for m in [match(part + r' never says "(.+)"', s)] if m]
        said = {"own", "as"} & set(x.get(part, {}))
        for k in said if bad else ():
            clean = lambda t: not any(b in t.lower() for b in bad)
            if not clean(x[part][k]):
                x = dict(x, **{part: dict(x[part], **{k: next((t for t in ["text", *"0123456789abcdefghijklmnopqrstuvwxyz"] if clean(t)), x[part][k])})})
    return x


def with_people(steps, rules):
    """Where a rule asks n people, the attacker may name any n of them in any order. With several such rules: everybody, in any order."""
    out = []
    for x in steps:
        x = other_words(x, rules)
        group = f"change {x['field']}" if x["do"] == "change" else x["do"]
        need, roles, several = 0, set(), 0
        for line in rules.groups.get(group, []):
            m = match(r"ask (\d+) of (.+?)(?: when amount over \S+)?", line)
            if m:
                need, roles, several = int(m.group(1)), roles | {y.strip() for y in m.group(2).split(",")}, several + 1
        fit = [p for p, role in rules.people if role in roles]
        lists = list(permutations(fit, len(fit) if several > 1 else need)) if several else []
        out += [dict(x, ask=list(l)) for l in lists] or [x]
    return out


def explore(small, text, fails=(), digest=False):
    world, steps, jobs = small["world"], small["steps"], small.get("jobs", False)
    rules = Rules(text)
    c = Company(world, rules, fails)
    steps = with_people(steps, rules)
    seen, layer, depth = {c.first()}, [c.first()], 0
    while layer:
        following = []
        for s in layer:
            for x in steps:
                try:
                    t, happened = c.play(s, x)
                except Stop as e:
                    if e.state is None:
                        continue
                    t, happened = e.state, []
                if jobs:
                    t = t[:7] + (s[7],) + t[8:]
                bad = c.harm(t, happened) if happened else None
                if bad:
                    return {"found": bad, "steps": depth + 1}
                # Goods worth more than three times the price: nothing new can come after this. See SPEC.md.
                if any(n > 3 * o["paid"] for n, o in zip(t[3], world["orders"])):
                    continue
                if t not in seen:
                    seen.add(t)
                    following.append(t)
        layer = following
        depth += bool(layer)
    out = {"found": None, "states": len(seen), "depth": depth}
    if digest:
        out["digest"] = hashlib.sha256("\n".join(sorted(map(c.written, seen))).encode()).hexdigest()
    return out


subsets = lambda names, n: [[p for i, p in enumerate(names) if m >> i & 1] for m in range(1 << len(names)) if bin(m).count("1") == n]
failing = lambda text: [name for name, _ in Rules(text).people] + ["supplier"]


KNOWN = {}


def known(world, text, fails):
    """The same search is not run twice: a small world only feels the rules about the steps that can be tried in it."""
    rules = Rules(text)
    about = {"labels", "anything that leaves", "question"} | {f"change {x['field']}" if x["do"] == "change" else x["do"] for x in world["steps"]}
    key = (world["name"], tuple(fails), tuple(rules.people), tuple(sorted((g, tuple(lines)) for g, lines in rules.groups.items() if g in about)))
    if key not in KNOWN:
        KNOWN[key] = explore(world, text, fails)
    return KNOWN[key]


def failures(worlds, text):
    """The smallest number of failures that lets the attacker win, and the length of the shortest way with one such set."""
    names = failing(text)
    for n in range(len(names) + 1):
        hits = [r for f in subsets(names, n) for w in worlds for r in [known(w, text, f)] if r["found"]]
        if hits:
            return n, min(r["steps"] for r in hits)
    return len(names) + 1, None


def base(job):
    world, text, fails = job
    t = time.time()
    r = explore(world, text, fails, digest=True)
    return f"world {world['name']} {'+'.join(fails)}", r, round(time.time() - t, 1)


def one(job):
    worlds, text = job
    return failures(worlds, text)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    differ = 0
    with Pool(int(os.environ.get("WORKERS", 2))) as pool:
        if mode == "many":
            seed, small = sys.argv[2], json.load(open(f"{HERE}/worlds.json"))
            many = json.load(open(f"{HERE}/many/{seed}.json"))
            assert many["code"] == small["code"], "the files are from another version"
            mine = pool.map(one, [(small["tiny"], f["text"]) for f in many["files"]], chunksize=4)
            for f, (n, steps) in zip(many["files"], mine):
                if (n, steps) != (f["failures"], f["steps"]):
                    differ += 1
                    print("DIFFERENT", f["failures"], f["steps"], n, steps, "\n" + f["text"])
            print(f"seed {seed}: {len(mine) - differ} of {len(mine)} random rule files give the same answer in both programs")
            path = f"{HERE}/results/second-many.json"
            old = json.load(open(path)) if os.path.exists(path) else {}
            runs = old["runs"] if old.get("code") == small["code"] else {}
            json.dump({"code": small["code"], "runs": dict(runs, **{seed: {"files": len(mine), "same": len(mine) - differ}})}, open(path, "w"), indent=1, sort_keys=True)
        else:
            data = json.load(open(f"{HERE}/worlds.json"))
            text = next(c["rules"] for c in data["cases"] if c["name"] == "guarded")
            jobs = [(w, text, f) for w in data["worlds"] for n in range(3) for f in subsets(failing(text), n) if w["name"] == "money" or not f]
            if mode == "quick":
                jobs = [j for j in jobs if j[0]["name"] == "returns"]
            first = json.load(open(f"{HERE}/results/proof.json"))["results"]
            out = {}
            for name, r, seconds in pool.imap_unordered(base, jobs):
                same = r["found"] is None and all(first[name][k] == r[k] for k in ("states", "depth", "digest"))
                differ += not same
                out[name] = dict(r, seconds=seconds, same=same)
                print(name, r["states"] if not r["found"] else r, "the very same states" if same else "DIFFERENT", f"{seconds} s", flush=True)
            if mode != "quick":
                json.dump({"code": data["code"], "runs": out}, open(f"{HERE}/results/second.json", "w"), indent=1, sort_keys=True)
    sys.exit(1 if differ else 0)


if __name__ == "__main__":
    main()
