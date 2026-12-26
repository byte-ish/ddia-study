---
layout: default
title: "Chapter 10: Consistency and Consensus"
description: "Cheat sheet for DDIA 2nd edition, Chapter 10: linearizability and how it differs from serializability, where you need it, which replication methods give it, CAP and PACELC, ID generators, Lamport and hybrid logical clocks, linearizable ID generators, consensus and its equivalent forms (CAS, shared logs, fetch-and-add, atomic commitment), epochs and quorums, and coordination services like ZooKeeper and etcd."
permalink: /consistency-and-consensus/
chapter: 10
nav_title: Consistency and consensus
---

# Chapter 10: Consistency and Consensus

<p class="lead">Replication buys fault tolerance but creates copies that can disagree. This chapter pins down what "strong consistency" should mean (linearizability: behave as if there were one copy), shows why IDs and timestamps are part of the same problem, and arrives at consensus: the family of algorithms that lets a group of nodes act like one reliable node, even while messages are lost and nodes crash.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 10 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 9 of the 1st edition (2017). Distributed transactions and two-phase commit have moved to Chapter 8 (see the [Chapter 8 notes]({{ '/transactions/' | relative_url }})). **New or much expanded:** **ID generators and logical clocks** (including **hybrid logical clocks** and **linearizable ID generators** such as a timestamp oracle), **the many faces of consensus** (CAS, shared logs, **fetch-and-add** and atomic commitment, all equivalent), **unclean leader election**, Raft's **pre-vote** and leaderless **EPaxos**, and coordination services for configuration, work allocation and service discovery.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a train departure board, a poster print shop, a group chat between Asha, Ben and Chen, a private calendar) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- The book keeps to informal intuitions and skips formal proofs; so do these notes. Building real consensus systems needs much deeper theory than this.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. What linearizability means
{: .era-1}

Replicas can be stale, and replicas that accept writes can conflict. There are two philosophies for dealing with that:

| Philosophy | What it means | Trade-off |
|---|---|---|
| **Eventual consistency** | Replication is **visible** to the application; developers handle inconsistencies and conflicts. Typical of **multi-leader** and **leaderless** replication (Chapter 6) | Tolerates more faults, but hard for apps to deal with. **Inevitable** if users edit while offline (sync engines, local-first) |
| **Strong consistency** | The system behaves **as if it were a single node**; replication is hidden | Simpler for developers, but has a **performance cost**, and some faults that an eventually consistent system survives cause **outages** here. Often right when replicas sit in datacentres with fast, reliable links |
{: .wrap-first}

"Strong consistency" is vague, so the chapter makes it precise as **linearizability**, also called **atomic consistency**, **strong consistency**, **immediate consistency** or **external consistency**. The idea: make the system look as if there is **only one copy of the data, and every operation on it is atomic**.

- As soon as **one client's write completes**, every client's read must see it (or something newer), never a stale cache or replica. Linearizability is a **recency guarantee**.
- A departure board that breaks it: Asha refreshes and sees "18:05 to Leeds: platform 4" and tells Ben. Ben refreshes **after** hearing her, but his request hits a **lagging replica** that still shows "platform TBC". Had they refreshed at the same moment, a difference would be unsurprising; because Ben's read **started after** Asha's finished, he's entitled to a result at least as new as hers.

### The rules, precisely

In theory the object being read and written is a **register** (in practice one key, one row or one document). Each request is a bar from **when the client sent it** to **when it got the reply**; the database applied it at some unknown moment in between.

| Operation | What it means |
|---|---|
| ***read*(*x*) ⇒ *v*** | Read register *x*; the database returned value *v* |
| ***write*(*x*, *v*) ⇒ *r*** | Set *x* to *v*; the response *r* is OK or Error |
| ***cas*(*x*, *v*<sub>old</sub>, *v*<sub>new</sub>) ⇒ *r*** | Atomic **compare-and-set**: set *x* to *v*<sub>new</sub> only if it currently equals *v*<sub>old</sub>, otherwise leave it and return an error |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 410" role="img" aria-labelledby="c10d1-title c10d1-desc">
<title id="c10d1-title">What a linearizable register allows</title>
<desc id="c10d1-desc">A timeline with three clients. Writer C sets the 18:05 train's platform from TBC to 4; its request bar spans a long stretch of time, and a dashed line marks the single moment inside it when the value flips. Reader A reads three times. Its first read finishes before the write starts, so it must return TBC. Its second read overlaps the write and happens to return 4, which is allowed because it is concurrent. Its third read starts after the write finished, so it must return 4. Reader B starts a read after A's second read has finished; because A has already seen 4, B must also see 4, even though the write has not finished yet. If B returned TBC, the system would not be linearizable.</desc>
<defs><marker id="c10d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">One copy, one atomic flip</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M130 95H970M130 165H970M130 235H970"/></g>
<g class="t-head"><text x="24" y="100">Writer C</text><text x="24" y="170">Reader A</text><text x="24" y="240">Reader B</text></g>
<rect x="260" y="80" width="480" height="30" rx="6" style="fill:color-mix(in srgb, var(--era-1) 16%, #fff);stroke:var(--era-1);stroke-width:1.5"/>
<text class="t-item" x="500" y="100" text-anchor="middle">write(platform, 4) ⇒ OK</text>
<path d="M360 64V262" style="stroke:var(--era-1);stroke-width:1.5;stroke-dasharray:5 4"/>
<text class="t-sub" x="366" y="62" style="fill:var(--era-1);font-weight:700">the value flips here</text>
<g class="box"><rect x="140" y="150" width="110" height="30" rx="6"/><rect x="330" y="150" width="120" height="30" rx="6"/><rect x="800" y="150" width="120" height="30" rx="6"/><rect x="480" y="220" width="130" height="30" rx="6"/></g>
<g class="t-item" text-anchor="middle"><text x="195" y="170">read ⇒ TBC</text><text x="390" y="170">read ⇒ 4</text><text x="860" y="170">read ⇒ 4</text><text x="545" y="240">read ⇒ 4</text></g>
<g class="t-head" style="fill:var(--era-1)" text-anchor="middle"><text x="195" y="140">1</text><text x="390" y="140">2</text><text x="860" y="140">3</text><text x="545" y="210">4</text></g>
<path class="wire" d="M452 172C470 180 466 222 476 230" marker-end="url(#c10d1-arrow)" style="stroke-dasharray:4 3"/>
<text class="t-sub" x="624" y="240" style="fill:var(--era-2);font-weight:700">⇒ TBC here would be ✗</text>
<path class="wire" d="M140 290H960" marker-end="url(#c10d1-arrow)"/>
<text class="t-sub" x="964" y="294" text-anchor="end" dy="-8">time</text>
<g class="t-sub">
<text x="24" y="326"><tspan style="font-weight:700;fill:var(--era-1)">1</tspan>  Ends before the write starts: must return the old value, TBC.</text>
<text x="24" y="350"><tspan style="font-weight:700;fill:var(--era-1)">2</tspan>  Overlaps the write (concurrent): may return old or new. It got the new one.</text>
<text x="24" y="374"><tspan style="font-weight:700;fill:var(--era-1)">3</tspan>  Starts after the write finished: must return the new value, 4.</text>
<text x="24" y="398"><tspan style="font-weight:700;fill:var(--era-1)">4</tspan>  Starts after read 2 finished, so it can't go back to TBC, even though the write hasn't replied yet.</text>
</g>
</svg>
</figure>

- **Before / after / concurrent:** a read that finishes before a write starts sees the old value; one that starts after the write finishes sees the new one; one that **overlaps** may see either.
- **No flip-flopping:** that alone would let readers see old, new, old, new while a write is in progress. So linearizability adds: there's **one moment** inside the write when the value atomically flips, and **once any read has returned the new value, every later read must too** (on any client), even if the write hasn't replied yet.
- **Drawing it:** mark the moment each operation takes effect and join the marks in order. The joined line must **always move forward in time**, and the sequence must be a valid register history (each read returns the most recent write).
- **What's still allowed:** the database may apply concurrent requests in a different order from the one they were sent (a delayed read can see two later writes), and a reader may see a new value **before the writer gets its OK** (the reply was slow). There is **no transaction isolation**: another client can change the value between your two reads; a **CAS** detects that.
- **Testing it:** possible, though computationally expensive: record every request and response time and check whether they can be arranged into a valid sequential order.

A brute-force version of that check for the departure board, run to produce the output shown:

```python
from itertools import permutations

# Each operation: (client, kind, value, start, end). Times are when the client sent the
# request and got the reply; the database applied it at some unknown moment in between.
def linearizable(history, initial=0):
    """Brute force: is there an order that respects real time and is a valid register?"""
    for order in permutations(history):
        # real time: if a ended before b started, a must come first
        if any(a[4] < b[3] and order.index(a) > order.index(b)
               for a in history for b in history):
            continue
        value, ok = initial, True
        for client, kind, v, start, end in order:
            if kind == "write":
                value = v
            elif v != value:          # a read must return the latest write
                ok = False
                break
        if ok:
            return " -> ".join(f"{c}:{k}({v})" for c, k, v, *_ in order)
    return None

writes = [("C", "write", "Platform 4", 1, 6)]
good = writes + [("A", "read", "Platform 4", 2, 3), ("B", "read", "Platform 4", 4, 5)]
bad  = writes + [("A", "read", "Platform 4", 2, 3), ("B", "read", "TBC", 4, 5)]
for name, h in [("good", good), ("bad", bad)]:
    print(name, "->", linearizable(h, initial="TBC") or "NOT linearizable")
```

```text
good -> C:write(Platform 4) -> A:read(Platform 4) -> B:read(Platform 4)
bad -> NOT linearizable
```

Linearizability is the **strongest consistency model in common use**. Weaker models exist just as weaker isolation levels do; Chapter 6's **read-after-write consistency**, **monotonic reads** and **consistent prefix reads** are examples, and linearizability includes all of them and more.

<div class="hook" markdown="1">
**Linearizable = one copy, atomic operations: once anyone has seen the new value, nobody may see the old one.**
</div>

## 2. Linearizability vs serializability
{: .era-2}

Both sound like "can be put in a sequential order", but they're different guarantees:

| | **Serializability** | **Linearizability** |
|---|---|---|
| **What it is** | An **isolation level** for transactions | A **recency guarantee** on reads and writes of a register |
| **Scope** | **Multiple objects** per transaction | An **individual object**; no grouping into transactions, so it doesn't prevent **write skew** |
| **Order** | As if transactions ran in **some** serial order, which may differ from the order they actually ran | If one operation **finishes before another starts**, the later one sees a state at least as new |
| **Stale reads** | **Allowed** | Not allowed |
{: .wrap-first}

- **Strict serializability** (or **strong one-copy serializability**, **strong-1SR**): both at once. **Single-node databases** are typically linearizable.
- **Distributed databases vary:** **CockroachDB** (optimistic, like SSI) gives serializability with some recency guarantees on reads, but **not** strict serializability, which would need expensive coordination between transactions. **Spanner** and **FoundationDB** do offer strict serializability.
- The consistency model and the isolation level can be chosen **largely independently**: a weaker isolation level with linearizability, or a weaker consistency model with serializability.
- **Sequential consistency** is yet another model; the book doesn't cover it.

<div class="hook" markdown="1">
**Serializability is about transactions over many objects in some order; linearizability is about one object being up to date in real-time order.** Both together: strict serializability.
</div>

## 3. Where you need linearizability
{: .era-3}

A sports score or a platform number a few seconds stale does little harm. But some things only work if they're linearizable:

| Use | Why it needs linearizability |
|---|---|
| **Locking and leader election** | Single-leader replication needs exactly **one** leader (no split brain). Electing one with a lease means two nodes must never both acquire it. **ZooKeeper** and **etcd** do this with consensus; **Apache Curator** adds higher-level recipes on top of ZooKeeper |
| **Fine-grained locks** | **Oracle Real Application Clusters (RAC)** takes a lock **per disk page** with nodes sharing one disk system; the locks are on every transaction's critical path, so RAC usually gets a **dedicated cluster interconnect** network |
| **Uniqueness constraints** | A username, an email address, a file path: two people registering the same name at once must see one success and one error. It's like taking a lock on the name, or a **CAS** setting the name to your user ID if it's not taken |
| **One shared up-to-date value** | A balance that must never go negative, stock you mustn't oversell, a seat two people mustn't both book: all need **one value every node agrees on** |
| **Cross-channel timing dependencies** | Two communication paths between the same parties can race; see below |
{: .wrap-first}

- **ZooKeeper's reads** may be stale: its **writes** are linearizable, but a read might not be served by the current leader. **etcd v3** gives linearizable reads by default.
- Constraints can sometimes be **loose**: an overbooked flight moves passengers and pays compensation (more in "Timeliness and Integrity", Chapter 13). But a **hard uniqueness constraint** like a relational database's needs linearizability. **Foreign-key** and **attribute** constraints don't.

### Cross-channel timing dependencies

Asha's voice was a **second channel** that revealed Ben's stale read; without it Ben would have refreshed later and never noticed. Computer systems have second channels too:

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c10d7-title c10d7-desc">
<title id="c10d7-title">Two channels race: file storage and a message queue</title>
<desc id="c10d7-desc">A print shop's upload service saves a customer's new poster file to file storage, step 1, and then puts a print job on a message queue, step 2. File storage is replicated, and replication to its other replicas is still in progress. The printer worker takes the job from the queue, step 3, and fetches the file, step 4, from a replica that has not caught up yet. It gets the old version of the poster or no file at all. If the storage were linearizable, step 4 would always see the file written in step 1. The queue was simply faster than storage replication.</desc>
<defs><marker id="c10d7-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Two channels, one race</text>
<g class="box"><rect x="24" y="120" width="190" height="80" rx="10"/><rect x="786" y="120" width="190" height="80" rx="10"/><rect x="380" y="60" width="240" height="96" rx="10"/><rect x="380" y="200" width="240" height="56" rx="10"/></g>
<g class="t-head"><text x="40" y="152">Upload service</text><text x="802" y="152">Printer worker</text><text x="396" y="86">File storage</text><text x="396" y="234">Message queue</text></g>
<g class="t-sub"><text x="40" y="176">saves poster v2</text><text x="802" y="176">prints the job</text><text x="396" y="108">replica 1: v2 ✓</text><text x="396" y="128">replica 2: v1, still catching up</text><text x="396" y="148" style="fill:var(--era-3);font-weight:600">replication in progress…</text></g>
<g class="wire"><path d="M216 140L376 104" marker-end="url(#c10d7-arrow)"/><path d="M216 180L376 226" marker-end="url(#c10d7-arrow)"/><path d="M624 226L782 180" marker-end="url(#c10d7-arrow)"/><path d="M782 140L624 124" marker-end="url(#c10d7-arrow)"/></g>
<g class="t-sub"><text x="230" y="92">1 · write file</text><text x="230" y="250">2 · enqueue "print job 812"</text><text x="640" y="250">3 · take job</text><text x="640" y="104">4 · fetch file</text></g>
<text class="t-sub" x="24" y="292">The queue is faster than storage replication, so step 4 hits replica 2 and gets the old poster, or nothing.</text>
<text class="t-sub" x="24" y="314">Linearizable storage closes the race. So would passing a version the worker waits for, like read-your-writes, at some extra complexity.</text>
</svg>
</figure>

- The upload service doesn't put the whole file on the queue because most **message brokers are built for small messages**; it stores the file, then enqueues a pointer to it.
- If the worker reads an old version, the original and the printed (or transcoded, resized…) copy are **permanently inconsistent**.
- Same race on phones: a **push notification** arrives quickly, the app fetches the data it's about, and the fetch hits a **lagging replica**.
- Linearizability isn't the only fix, just the simplest to reason about. If **you control the second channel** (a queue, unlike Asha's voice), techniques like **reading your own writes** (Chapter 6) also work, at the cost of extra complexity.

<div class="hook" markdown="1">
**Locks, leaders, unique names and "one true value" need linearizability; so does any design where a second channel can overtake replication.**
</div>

<div class="interview" markdown="1">
"Save the file, then send a message about it" is a classic race. In a design, either read from a linearizable store (or the primary), include a version or ETag in the message and have the consumer wait until it can read that version, or put the data itself in the message if it's small.
</div>

## 4. Which replication methods are linearizable?
{: .era-4}

The simplest linearizable system is **one copy of the data**, but then it isn't fault-tolerant. So which of Chapter 6's replication methods can be made linearizable?

| Method | Linearizable? | Why |
|---|---|---|
| **Single-leader** | **Potentially** | Yes, if every read and write goes to the leader and you know **for sure** who the leader is. A **delusional leader** that still serves requests breaks it, and **asynchronous replication** can lose committed writes on failover (breaking durability too). Sharding with one leader per shard is fine (it's a single-object guarantee); **cross-shard transactions** are another matter |
| **Consensus algorithms** | **Likely** | Essentially single-leader replication with safe automatic election and failover that prevents split brain: **ZooKeeper** uses **Zab**, **etcd** uses **Raft**. But reads served by a node that doesn't check it's still the leader can be stale |
| **Multi-leader** | **No** | Several nodes accept writes concurrently and replicate asynchronously, producing conflicts that need resolving |
| **Leaderless (Dynamo-style)** | **Probably not** | **LWW** with time-of-day clocks (**Cassandra**, **ScyllaDB**) is almost certainly non-linearizable because of clock skew. Even strict quorums can race, as below |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="c10d2-title c10d2-desc">
<title id="c10d2-title">A strict quorum that still isn't linearizable</title>
<desc id="c10d2-desc">Three replicas hold x equals 0. A writer sends x equals 1 to all three replicas, with n equals 3 and w equals 3. The write reaches replica 1 quickly but is delayed on its way to replicas 2 and 3. Meanwhile reader A reads from replicas 1 and 2, a quorum of two, gets 1 and 0, and returns the newer value, 1. After A has finished, reader B reads from replicas 2 and 3, also a quorum of two, gets 0 and 0, and returns 0. B started after A finished but saw an older value, so the execution is not linearizable even though w plus r is greater than n.</desc>
<defs><marker id="c10d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker>
<marker id="c10d2-arrow-w" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--era-4)"/></marker></defs>
<text class="t-title" x="24" y="32">w + r &gt; n, and still not linearizable</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M130 80H970M130 150H970M130 200H970M130 250H970M130 320H970M130 370H970"/></g>
<g class="t-head"><text x="24" y="85">Writer</text><text x="24" y="155">Replica 1</text><text x="24" y="205">Replica 2</text><text x="24" y="255">Replica 3</text><text x="24" y="325">Reader A</text><text x="24" y="375">Reader B</text></g>
<g style="fill:none;stroke:var(--era-4);stroke-width:2"><path d="M160 80L240 148" marker-end="url(#c10d2-arrow-w)"/><path d="M160 80L700 198" marker-end="url(#c10d2-arrow-w)"/><path d="M160 80L760 248" marker-end="url(#c10d2-arrow-w)"/></g>
<text class="t-sub" x="168" y="66" style="fill:var(--era-4);font-weight:700">write x = 1 to all three (n = 3, w = 3)</text>
<g class="t-sub" style="fill:var(--era-4);font-weight:700"><text x="248" y="142">x = 1</text><text x="708" y="192">x = 1 (late)</text><text x="768" y="242">x = 1 (late)</text></g>
<g class="wire"><path d="M270 320L298 154" marker-end="url(#c10d2-arrow)"/><path d="M270 320L318 204" marker-end="url(#c10d2-arrow)"/><path d="M470 370L498 204" marker-end="url(#c10d2-arrow)"/><path d="M470 370L518 254" marker-end="url(#c10d2-arrow)"/></g>
<rect x="250" y="306" width="150" height="28" rx="6" class="box"/>
<rect x="450" y="356" width="150" height="28" rx="6" class="box"/>
<g class="t-item"><text x="262" y="325">reads 1 and 0 ⇒ 1</text><text x="462" y="375">reads 0 and 0 ⇒ 0</text></g>
<rect x="404" y="312" width="186" height="20" style="fill:#fff"/><text class="t-sub" x="410" y="326">A finished before B began…</text>
<rect x="604" y="362" width="212" height="20" style="fill:#fff"/><text class="t-sub" x="610" y="376" style="fill:var(--era-2);font-weight:700">…yet B sees the older value ✗</text>
<g class="t-sub" style="font-weight:700"><text x="282" y="176">gets 1</text><text x="326" y="226">gets 0</text><text x="440" y="226">gets 0</text><text x="526" y="276">gets 0</text></g>
<text class="t-sub" x="24" y="408">Variable network delay lets two quorums disagree. Fix: synchronous read repair, and writers read a quorum first to get a higher timestamp.</text>
</svg>
</figure>

- **Making quorums linearizable** costs performance: a reader must do **read repair synchronously** before returning, and a writer must first **read a quorum** to learn the latest timestamp and write a **greater** one. **Riak** skips synchronous read repair for speed; **Cassandra** waits for it on quorum reads but loses linearizability through **time-of-day timestamps**.
- Even then, only linearizable **reads and writes** work this way. A linearizable **CAS** can't be built from quorums: it **needs consensus**.
- **Safest assumption:** a Dynamo-style leaderless system is **not** linearizable, even with quorum reads and writes.

<div class="hook" markdown="1">
**Single-leader: maybe. Consensus: likely. Multi-leader: no. Leaderless with quorums: assume not.**
</div>

## 5. The cost: CAP and latency
{: .era-5}

Picture a database replicated across two regions, and the link between them breaks while each region's own network is fine: a **network partition**.

<figure class="diagram">
<svg viewBox="0 0 1000 320" role="img" aria-labelledby="c10d3-title c10d3-desc">
<title id="c10d3-title">A partition between regions forces a choice</title>
<desc id="c10d3-desc">Two panels, each with a London region and a Mumbai region whose connecting link is cut. Left panel, single-leader replication with the leader in London: London users carry on as normal, but Mumbai users can reach only a follower, so they cannot write or make linearizable reads; they can only read possibly stale data. This is consistent but unavailable in Mumbai. Right panel, multi-leader replication with a leader in each region: both regions keep accepting writes and queue them up to exchange when the link heals, so both stay available, but the data is not linearizable and conflicts may need resolving.</desc>
<text class="t-title" x="24" y="32">The link between regions breaks</text>
<rect class="box-soft" x="24" y="52" width="465" height="236" rx="12"/>
<rect class="box-soft" x="511" y="52" width="465" height="236" rx="12"/>
<text class="t-head" x="40" y="80">Single-leader: consistent, not available</text>
<text class="t-head" x="527" y="80">Multi-leader: available, not consistent</text>
<g class="box"><rect x="44" y="100" width="170" height="90" rx="10"/><rect x="299" y="100" width="170" height="90" rx="10"/><rect x="531" y="100" width="170" height="90" rx="10"/><rect x="786" y="100" width="170" height="90" rx="10"/></g>
<g class="t-head"><text x="60" y="128">London</text><text x="315" y="128">Mumbai</text><text x="547" y="128">London</text><text x="802" y="128">Mumbai</text></g>
<g class="t-sub"><text x="60" y="152">leader</text><text x="60" y="172">reads + writes ✓</text><text x="315" y="152">follower</text><text x="315" y="172" style="fill:var(--era-2);font-weight:700">writes ✗</text><text x="547" y="152">leader</text><text x="547" y="172">reads + writes ✓</text><text x="802" y="152">leader</text><text x="802" y="172">reads + writes ✓</text></g>
<g style="stroke:#a3aab6;stroke-width:1.5;stroke-dasharray:5 4"><path d="M216 145H297"/><path d="M703 145H784"/></g>
<g style="font-size:22px;font-weight:700;fill:var(--era-5)" text-anchor="middle"><text x="256" y="153">✂</text><text x="743" y="153">✂</text></g>
<g class="t-sub">
<text x="44" y="220">Mumbai users can't write or read linearizably;</text>
<text x="44" y="240">they get stale follower reads or errors until</text>
<text x="44" y="260">the link heals. Users who can reach London are fine.</text>
<text x="531" y="220">Each region keeps accepting writes and queues</text>
<text x="531" y="240">them for the other side; when the link heals</text>
<text x="531" y="260">they're exchanged, and conflicts may need resolving.</text>
</g>
<text class="t-sub" x="24" y="310">Any linearizable database faces this choice, however it's built, and inside one region too: wait or fail (CP), or carry on without linearizability (AP).</text>
</svg>
</figure>

### The CAP theorem

| Choice | What happens when replicas are cut off |
|---|---|
| **CP** (**consistent under network partitions**) | If the app **requires** linearizability, disconnected replicas must **wait or return errors**: they're **unavailable** |
| **AP** (**available under network partitions**) | If it **doesn't**, each replica can process requests independently (e.g. multi-leader) and stay **available**, but behaviour isn't linearizable |
{: .wrap-first}

- Named by **Eric Brewer in 2000**, though designers of distributed databases knew the trade-off from the **1970s**. It started as a rule of thumb **without precise definitions**, to start a discussion.
- **Its real contribution was cultural:** when many distributed databases offered linearizability on clusters with **shared storage**, CAP pushed engineers towards **shared-nothing** designs better suited to large web services, and helped trigger the **NoSQL** movement in the mid-2000s.
- **As formally defined, it's very narrow:** one consistency model (**linearizability**) and one fault (**network partitions**, under **8%** of incidents in data from Google). Nothing about network delays, dead nodes or other trade-offs, so it has **little practical value** for designing systems. It's been superseded by more precise impossibility results and is mostly of **historical interest**.
- **PACELC** generalises it: if **P**artitioned, choose **A** or **C**; **E**lse (no partition), choose **L**ow latency or **C**onsistency. It inherits CAP's counter-intuitive definitions of consistency and availability.

### Why "pick two of three" is misleading

| Problem | Detail |
|---|---|
| **You don't choose partitions** | They're a fault that happens whether you like it or not. The only way to have none is no network, i.e. **one replica**, and then you aren't highly available either. Better phrasing: **either consistent or available when partitioned** |
| **When the network works** | You can have **both** consistency and availability; only during a fault must you choose. A more reliable network needs to choose **less often**, but eventually it must |
| **Narrow definitions** | "Consistency" means only linearizability. CAP's formal "availability" **doesn't match the usual meaning**: many highly available systems don't meet it |
| **Neither CP nor AP** | Some systems sensibly offer **neither** linearizability nor CAP-style availability |
{: .wrap-first}

### Linearizability and network delays

- **Few systems are linearizable in practice.** Even **RAM on a multi-core CPU** isn't: a thread on one core may not see another core's recent write unless a **memory barrier** (**fence**) is used, because each core has its own **cache and store buffer** that write back to main memory asynchronously. That trade is for **performance**, not fault tolerance: nobody expects a core to keep working cut off from the rest of the computer, so CAP is no justification.
- **Most distributed databases that skip linearizability do it for performance too.** Linearizable systems have **higher latency all the time**, not just during faults.
- **There's no faster algorithm:** **Attiya and Welch** proved that linearizable reads and writes take time **at least proportional to the uncertainty of network delay**. With highly variable delays (most networks), that's slow. Weaker models can be much faster; Chapter 13 shows ways to avoid linearizability **without losing correctness**.

<div class="hook" markdown="1">
**Partitions aren't optional, so CAP is really "consistent or available when partitioned"; and linearizability is slow even when nothing is broken.**
</div>

<div class="interview" markdown="1">
Don't label a design "AP" or "CP" and stop. Say what each component does during a partition (which side keeps serving, which returns errors, what's stale), and also what it costs when the network is healthy: PACELC's latency vs consistency. Interviewers like hearing that partitions are a small share of real incidents and that the latency cost is paid all the time.
</div>

## 6. ID generators and logical clocks
{: .era-6}

Records need unique IDs as primary keys. On one node an **autoincrementing integer** is ideal: it fits in **64 bits** (32 if you're sure of fewer than about 4 billion records, which is risky), and **ID order is creation order**. In a group chat, Asha's question gets ID 1 and Ben's answer gets a higher ID, so sorting by ID makes sense.

- A single-node ID generator is **linearizable**: each request is an atomic **fetch-and-add** (increment the counter, return the old value). If Asha's post completes before Ben's starts, Ben's ID is higher. Concurrent posts can get IDs in **either** order, as long as they're unique.
- Easy in memory (the CPU's atomic increment); a bit harder to make **persistent** so a restart doesn't reissue IDs. The real problems: it's a **single point of failure**, it's **slow from another region** (a round trip across the planet per ID), and it can become a **bottleneck** at high write throughput.

| Distributed scheme | How it works | Weakness |
|---|---|---|
| **Sharded ID assignment** | Several nodes, e.g. one hands out evens, one odds; generally, reserve some bits for a **shard number** | Still compact, but **ordering lost**: was 16 before 17? Different nodes, one may be ahead |
| **Preallocated blocks** | Nodes claim blocks (1–1,000, 1,001–2,000) from a central generator and hand them out locally, asking for more before they run out | A later message can get a **lower** ID from another node's block |
| **Random UUIDs** (**universally unique identifiers**, also **globally unique identifiers** or GUIDs) | **Version 4** UUIDs are random numbers so long that collisions are vanishingly unlikely; generated anywhere with **no communication** | **128 bits**, and the order is random: comparing two tells you nothing about which is newer |
| **Wall-clock timestamp made unique** | Timestamp in the **most significant bits**, plus a shard number and per-shard sequence, or random bits. Used by **UUID v7**, **X's Snowflake**, **ULIDs**, **Hazelcast's Flake ID generator**, **MongoDB ObjectIDs** | Only **approximately** ordered: a fast clock on an earlier write or a slow clock on a later one inverts them, and clock jumps can misorder even one node's IDs. **Unlikely to be linearizable** |
{: .wrap-first}

All are unique (with overwhelming probability) but order much more weakly than one counter. **GPS or atomic clocks** reduce the misordering; better still would be IDs that are unique **and** correctly ordered without special hardware.

### Logical clocks

Time-of-day and monotonic clocks are **physical clocks**: hardware that measures elapsed seconds. A **logical clock** is an **algorithm that counts events**: its timestamps don't tell you the time, but you **can** compare two to see which came first. Requirements:

| Requirement | What it means |
|---|---|
| **Compact and unique** | A few bytes; no two events share a timestamp |
| **Totally ordered** | Any two timestamps can be compared |
| **Consistent with causality** | If A **happened before** B (Chapter 6's happens-before relation), A's timestamp is lower |
{: .wrap-first}

A single-node counter meets all three; the distributed schemes above fail the causality one.

### Lamport timestamps

The **Lamport clock** (Leslie Lamport, **1978**, one of the most-cited papers in distributed systems) is a simple logical clock that **is** consistent with causality, so it works as a distributed ID generator. A timestamp is a pair **(counter, node ID)**:

<figure class="diagram">
<svg viewBox="0 0 1000 340" role="img" aria-labelledby="c10d4-title c10d4-desc">
<title id="c10d4-title">Lamport timestamps in a group chat</title>
<desc id="c10d4-desc">Three lanes for Asha, Ben and Chen, each with a counter starting at 0. Asha posts a question stamped 1, asha. At the same time Chen, who has not seen Asha's message, posts news stamped 1, chen. Both messages reach Ben, whose counter moves up to 1, the highest counter he has seen. Ben then answers Asha, incrementing his counter to 2 and stamping the answer 2, ben, which reaches Asha and Chen. Comparing counters first and node IDs second gives the total order 1 asha, then 1 chen, then 2 ben. The answer sorts after the question it replies to, which is consistent with causality. Asha's and Chen's posts were concurrent, and the tiebreak on node ID orders them arbitrarily.</desc>
<defs><marker id="c10d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Count events, carry the count, take the max</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M110 90H970M110 170H970M110 250H970"/></g>
<g class="t-head"><text x="24" y="95">Asha</text><text x="24" y="175">Ben</text><text x="24" y="255">Chen</text></g>
<g style="fill:var(--era-6)"><circle cx="200" cy="90" r="7"/><circle cx="200" cy="250" r="7"/><circle cx="620" cy="170" r="7"/></g>
<g style="fill:#a3aab6"><circle cx="380" cy="170" r="5"/><circle cx="460" cy="170" r="5"/><circle cx="760" cy="90" r="5"/><circle cx="760" cy="250" r="5"/></g>
<g class="wire"><path d="M206 95L374 166" marker-end="url(#c10d4-arrow)"/><path d="M206 245L454 174" marker-end="url(#c10d4-arrow)"/><path d="M626 165L754 95" marker-end="url(#c10d4-arrow)"/><path d="M626 175L754 245" marker-end="url(#c10d4-arrow)"/></g>
<g class="t-item"><text x="150" y="74">question (1, asha)</text><text x="150" y="282">news (1, chen)</text><text x="612" y="204" text-anchor="end">ticks to 2: answer (2, ben)</text></g>
<g class="t-sub"><text x="388" y="158">max → 1</text><text x="468" y="158">stays 1</text><text x="776" y="80">sees 2: counter → 2</text><text x="776" y="276">sees 2: counter → 2</text></g>
<text class="t-head" x="24" y="316">Order: (1, asha) &lt; (1, chen) &lt; (2, ben)</text>
<text class="t-sub" x="380" y="316">counter first, then node ID; the answer sorts after the question ✓</text>
</svg>
</figure>

- **Rules:** to generate a timestamp, **increment** your counter and use it. On **seeing** another node's timestamp with a bigger counter, **raise** yours to match.
- **Compare** counters first, then node IDs (any unique ID, e.g. a random UUID, compared as strings) to break ties.
- **Total order, but not linearizable:** Lamport timestamps don't make anything up to date; they only guarantee that if A happened before B, A's ID is lower.

The same rules in Python, run to produce the output shown:

```python
class LamportClock:
    def __init__(self, node_id):
        self.counter, self.node_id = 0, node_id

    def tick(self):                       # generating a timestamp for a new event
        self.counter += 1
        return (self.counter, self.node_id)

    def seen(self, timestamp):            # on receiving someone else's timestamp
        self.counter = max(self.counter, timestamp[0])

asha, ben, chen = LamportClock("asha"), LamportClock("ben"), LamportClock("chen")
q  = asha.tick()                          # Asha asks a question
n  = chen.tick()                          # Chen posts at the same time, unaware of Asha
ben.seen(q); ben.seen(n)                  # Ben's app receives both
a  = ben.tick()                           # Ben answers Asha
print(sorted([("question", q), ("news", n), ("answer", a)], key=lambda m: m[1]))
```

```text
[('question', (1, 'asha')), ('news', (1, 'chen')), ('answer', (2, 'ben'))]
```

### Hybrid logical clocks

Lamport timestamps have **no link to physical time** (you can't find "all messages posted on 3 March" without storing the time separately), and two nodes that **never communicate** can drift to wildly different counters for events at the same moment.

A **hybrid logical clock (HLC)** combines both: it counts **seconds or microseconds** like a physical clock, but when a node sees a **greater** timestamp from another node it **moves its own value forward** to match, like a Lamport clock. A node with a fast clock therefore pulls the others forward when they communicate.

- Every generated timestamp also **increments**, so the HLC moves forward **monotonically** even if the physical clock jumps back (an NTP adjustment). It may run slightly **ahead** of physical time; the algorithm keeps that gap as small as possible.
- Treat it **almost like a time-of-day timestamp** whose order is consistent with **happens-before**. It needs only **roughly synchronised** clocks, no special hardware. **CockroachDB** uses HLCs.

A simplified sketch (a real HLC keeps a separate logical counter beside the physical time), run to produce the output shown:

```python
class HybridClock:
    """Simplified hybrid logical clock: physical milliseconds, nudged forward like a Lamport clock."""
    def __init__(self, physical):
        self.physical, self.last = physical, 0      # physical(): this node's wall clock in ms

    def now(self):
        self.last = max(self.last + 1, self.physical())
        return self.last

    def seen(self, timestamp):
        self.last = max(self.last, timestamp)

fast = HybridClock(lambda: 1_000_050)               # this node's clock is 50 ms fast
slow = HybridClock(lambda: 1_000_000)
t1 = fast.now()
slow.seen(t1)                                       # the message carries t1 to the slow node
t2 = slow.now()                                     # a reply: causally after t1
print(t1, t2, "reply ordered after message:", t2 > t1)
```

```text
1000050 1000051 reply ordered after message: True
```

With plain wall clocks the reply would have been stamped 1000000, **before** the message it answers.

### Lamport/hybrid clocks vs vector clocks

| | Lamport or hybrid logical clock | Vector clock |
|---|---|---|
| **Timestamp size** | Small: one counter (plus node ID) | **One integer per node**, potentially large |
| **Order** | **Total**: concurrent events get an arbitrary order | **Partial**: can tell that two writes were **concurrent** (A higher for one node, B higher for another) |
| **Good for** | Causally consistent IDs, e.g. **MVCC transaction IDs** for snapshot isolation (transactions see writes with lower IDs) | Detecting concurrent writes (Chapter 6) |
{: .wrap-first}

From two Lamport timestamps you generally **can't** tell whether events were concurrent (equal counters do imply it, but different counters prove nothing).

<div class="hook" markdown="1">
**Physical clocks measure time; logical clocks count events.** Lamport: (counter, node), take the max you've seen. HLC: the same trick on top of wall-clock time.
</div>

<div class="interview" markdown="1">
When a design needs IDs, name the trade-off: Snowflake-style or UUID v7 IDs are unique, compact-ish and roughly time-ordered without coordination, but not causally or linearizably ordered across machines. If "later must sort later" matters across services, mention a hybrid logical clock or a central sequencer, and the cost of each.
</div>

## 7. Linearizable ID generators
{: .era-7}

Lamport and hybrid clocks only promise that a node's new timestamp beats **every timestamp it has seen**; nothing about ones it hasn't. Linearizability is stronger: if request A **completed before** request B **began**, B's ID is higher **even if A and B never communicated**. Where that gap bites:

1. On her laptop, Asha switches her shared calendar from **public to private**. Then, on her phone, she adds a **hospital appointment**.
2. Calendar settings and events live in **different databases** (or shards), each stamping writes with a Lamport or hybrid clock. The events database never read the settings database, so its counter may be behind: the appointment gets a **lower timestamp** than the privacy change.
3. A stranger views Asha's calendar using an **MVCC snapshot** whose timestamp falls **between** the two. In that snapshot the calendar is still public **and** the appointment exists: the stranger sees it.

Possible fixes: the events database could have **read the settings first** (easy to forget); her device could track her latest write timestamp (hard across **two devices**). The simplest: a **linearizable ID generator**, so the appointment's ID is guaranteed higher than the settings change.

### Implementing one

| Approach | How it works | Trade-off |
|---|---|---|
| **A single node** | Atomically increment and return a counter, **persist** it (no reissued IDs after a crash), and **replicate** it with single-leader replication. TiDB/TiKV call this a **timestamp oracle**, after Google's **Percolator** | **Batching** helps: persist and replicate a record covering a block of IDs, hand them out in order, persist the next block before running out. A crash or failover **skips** some IDs but never duplicates or reorders them. **Can't easily shard** it or spread it **across regions**, so in a global database every ID request goes to **one region**. Its job is simple, so one node handles high throughput |
| **Spanner-style clocks** | A physical clock returns an **uncertainty interval**; **wait out the interval** before returning (Chapter 9's commit wait) | Linearizable IDs **without communication**, even across regions with no cross-region requests. Needs hardware and software for **tight clock sync** and correct uncertainty bounds |
{: .wrap-first}

### Enforcing constraints with logical clocks: not quite

Could a logical clock or linearizable ID generator implement locks and unique usernames? Give each competing request a timestamp and let the **lowest win**. With a linearizable clock, **future** requests always get higher timestamps, so that part works.

But how does a node know **its own** timestamp is the lowest? It must hear from **every other node** that might have generated one. If any node has failed or is unreachable, the system **grinds to a halt**. Not fault-tolerant. For fault-tolerant locks, leases and constraints you need something stronger: **consensus**.

<div class="hook" markdown="1">
**Causal clocks only order what a node has seen; linearizable IDs order everything in real time, via one replicated counter or Spanner-style clock waits.** Neither decides a winner if a node is silent: that takes consensus.
</div>

## 8. Consensus and its many faces
{: .era-8}

Things that are easy on one node but hard with fault tolerance: failing over a single leader **without split brain**, keeping an atomic counter going when its node **crashes**, making a **CAS** fault-tolerant. All are the same fundamental problem: **consensus**, getting several nodes to **agree on a single value**. It's notoriously hard to get right, and many systems have got it wrong.

| Algorithm | Note |
|---|---|
| **Viewstamped Replication (VR)**, **Paxos**, **Raft**, **Zab** | The best known. Similar but **not the same**. All assume a **non-Byzantine** model: messages may be delayed or dropped, nodes crash, restart and get disconnected, but nodes follow the protocol honestly |
| **Byzantine fault-tolerant consensus** | Commonly tolerates **fewer than one-third** faulty nodes; used in **blockchains**. Beyond the book's scope |
{: .wrap-first}

### The FLP result

**FLP** (Fischer, Lynch and Paterson) proves that **no algorithm can always reach consensus** if a node may crash. Yet consensus works in practice, because:

- FLP says consensus can't be guaranteed to **always terminate**, not that it never succeeds.
- It assumes a **deterministic** algorithm in the **asynchronous** model, with **no clocks or timeouts**. Allow **timeouts** to suspect crashed nodes (even if sometimes wrong), or even just **random numbers**, and consensus becomes solvable.

### Single-value consensus

One or more nodes **propose** values; the algorithm **decides** one. Uses: electing a leader, granting a lock or lease, picking who gets the last seat or a contested username. To decide many values (every seat in a theatre), run **one instance per value**.

| Property | Statement | Safety or liveness? |
|---|---|---|
| **Uniform agreement** | No two nodes decide differently | Safety |
| **Integrity** | Once a node has decided, it can't change its mind | Safety |
| **Validity** | If a node decides *v*, some node proposed *v* (rules out "always decide null") | Safety |
| **Termination** | Every node that doesn't crash **eventually** decides | Liveness |
{: .wrap-first}

- Without fault tolerance, the first three are easy: hardcode one node as **dictator**. If it fails, no more decisions, like single-leader replication **without failover**. Termination is what formalises **fault tolerance**: decide even if some nodes fail, including ones that **never come back** (the book's example: a datacentre buried under 30 feet of mud by a landslide).
- **A majority must be working** for termination; that majority forms a **quorum**. If all nodes crash, nothing can be decided.
- **Safety holds regardless:** most algorithms keep agreement, integrity and validity even if a majority fails or the network is badly broken. A big outage can **stop** the system, but can't make it decide **inconsistently**.

### All these problems are the same problem

<figure class="diagram">
<svg viewBox="0 0 1000 400" role="img" aria-labelledby="c10d5-title c10d5-desc">
<title id="c10d5-title">The many faces of consensus</title>
<desc id="c10d5-desc">A central box labelled consensus, deciding one value that every node agrees on, connected with two-way arrows to four problems that are all equivalent to it. Single-value consensus and compare-and-set, used for locks, leases and uniqueness constraints. A shared log, also called total order broadcast, used for state machine replication, leader-based replication and event sourcing. Atomic commitment, used for multi-shard or multi-database transactions where all commit or all abort. And fetch-and-add, used for ID generators, which is weaker: it solves consensus only between two nodes, giving it a consensus number of 2, while the others have a consensus number of infinity. Solve any one fault-tolerantly and you can build the others.</desc>
<defs><marker id="c10d5-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Solve one, solve them all</text>
<rect x="380" y="160" width="240" height="84" rx="12" style="fill:color-mix(in srgb, var(--era-8) 14%, #fff);stroke:var(--era-8);stroke-width:2"/>
<text class="t-head" x="500" y="194" text-anchor="middle" style="fill:var(--era-8)">Consensus</text>
<text class="t-sub" x="500" y="218" text-anchor="middle">nodes agree on one value</text>
<g class="box"><rect x="24" y="60" width="300" height="104" rx="10"/><rect x="676" y="60" width="300" height="104" rx="10"/><rect x="24" y="240" width="300" height="104" rx="10"/><rect x="676" y="240" width="300" height="104" rx="10"/></g>
<g class="t-head"><text x="40" y="88">Compare-and-set</text><text x="692" y="88">Shared log</text><text x="40" y="268">Atomic commitment</text><text x="692" y="268">Fetch-and-add</text></g>
<g class="t-sub">
<text x="40" y="112">single-value consensus: the first</text><text x="40" y="132">CAS from null wins. Locks, leases,</text><text x="40" y="152">unique usernames, the last seat</text>
<text x="692" y="112">total order broadcast: the first</text><text x="692" y="132">entry wins. State machine replication,</text><text x="692" y="152">leader-based replication, event sourcing</text>
<text x="40" y="292">all participants commit or all abort,</text><text x="40" y="312">and abort if any voted no. Multi-shard</text><text x="40" y="332">and multi-database transactions</text>
<text x="692" y="292">atomic increment: ID generators.</text><text x="692" y="312" style="fill:var(--era-8);font-weight:700">Weaker: consensus number 2</text><text x="692" y="332">(the others: ∞)</text>
</g>
<g class="wire"><path d="M328 130L376 172" marker-start="url(#c10d5-a)" marker-end="url(#c10d5-a)"/><path d="M672 130L624 172" marker-start="url(#c10d5-a)" marker-end="url(#c10d5-a)"/><path d="M328 274L376 232" marker-start="url(#c10d5-a)" marker-end="url(#c10d5-a)"/><path d="M672 274L624 232" marker-start="url(#c10d5-a)" marker-end="url(#c10d5-a)"/></g>
<text class="t-sub" x="24" y="380">A fault-tolerant solution to any of these can be turned into a solution to the others (fetch-and-add only for two nodes).</text>
</svg>
</figure>

| Equivalence | Consensus → it | It → consensus |
|---|---|---|
| **CAS** | Nodes wanting a CAS with the same expected value propose their new values; set the object to the decided value; the losers' CAS returns an error. Different expected values use separate consensus runs | Start the object at null; every proposer does CAS(null → its value); **whatever the object ends up holding** is decided. Object-store **conditional writes** are CAS in a distributed setting |
| **Shared log** | One consensus instance **per log slot**: propose your value for an undecided slot; when a slot and all earlier ones are decided, append them; if your value lost, retry in a later slot | Everyone asks to append their proposal; the value in the **first log entry** is decided, and all nodes read the same first entry |
| **Fetch-and-add** | Via CAS: read the counter, CAS it to value + 1, retry on failure (slower under contention, but equivalent) | Initialise to 0; the node that reads **0 wins**. But the others only know they **lost**, not who won; if the winner crashes before telling them, they're stuck, and can't fall back since the winner may return. Works for **two nodes** (exchange proposals first; reading 0 decides yours, 1 decides the other's): **consensus number 2** |
| **Atomic commitment** | Every node sends its vote to every other; a node that got **commit from everyone** (itself included) proposes "commit", one that saw an abort or a **timeout** proposes "abort"; all follow the decision. Mixed proposals only arise when everyone voted commit but something timed out, and then either outcome is fine as long as all agree | Each proposer starts a transaction on a quorum, doing a **single-node CAS** at each node to set a register if unset; vote commit if the CAS succeeded, abort otherwise. If the transaction commits, its value is decided; if not, retry |
{: .wrap-first}

**A shared log** is an **append-only log** that many nodes can ask to append to (single-leader replication is one: clients ask the leader, which appends to the replication log). It has two operations, request an append and read entries, and these properties:

| Property | What it means |
|---|---|
| **Eventual append** | If a node requests an append and doesn't crash, it eventually **reads** that value in an entry |
| **Reliable delivery** | No entries are lost: if one node reads an entry, every node that doesn't crash eventually does |
| **Append-only** | Read entries are **immutable**; new ones go only after them; rereading gives the same entries in the same order, even after a crash |
| **Agreement** | If two nodes both read entry *e*, they read **exactly the same sequence** before it |
| **Validity** | Every entry's value was requested by some node |
{: .wrap-first}

It's implemented by **total order broadcast** (**atomic broadcast**, **total order multicast**): "broadcast" a value to add it; when the protocol "delivers" it, it becomes a log entry. **Single-leader replication without failover** fails the liveness requirement: it stops delivering if the leader crashes.

**Atomic commitment** differs from consensus in one way: consensus may decide **any** proposed value, but atomic commitment **must abort if any participant voted to abort**. Its properties:

| Property | What it means |
|---|---|
| **Uniform agreement** | No node commits while another aborts |
| **Integrity** | Once committed (or aborted), a node can't switch |
| **Validity** | A commit needs **every** node's commit vote; any abort vote means all abort |
| **Nontriviality** | If everyone votes commit and **nothing times out**, all commit (so "always abort" isn't allowed; a timeout is) |
| **Termination** | Every node that doesn't crash eventually commits or aborts |
{: .wrap-first}

Chapter 8's **two-phase commit** solves atomic commitment, but its coordinator is a **single point of failure**.

<div class="hook" markdown="1">
**Consensus: propose, decide once, never change your mind, and keep deciding while a majority lives.** CAS, shared logs and atomic commit are all the same problem; fetch-and-add is the weak cousin (two nodes only).
</div>

## 9. Consensus in practice
{: .era-9}

Which form do real systems offer? Mostly **shared logs**. **Raft**, **Viewstamped Replication** and **Zab** provide them directly. **Paxos** decides a single value, but most Paxos systems use **Multi-Paxos**, which provides a log.

### Using shared logs

| Use | How |
|---|---|
| **State machine replication** | Each entry is a write; every replica applies the same writes in the same order with **deterministic** logic, so all reach the same state. The principle behind **event sourcing** (Chapter 3), and useful for **stream processing** (Chapter 12) |
| **Serializable transactions** | Each entry is a deterministic transaction run as a **stored procedure**; every node runs them in the same order (Chapter 8's actual serial execution) |
| **Single-value consensus or CAS** | Decide the value that appears **first** |
| **Many decisions** | Put the seat number in each entry; the **first entry for each seat** wins it |
| **Fetch-and-add and fencing tokens** | Put the amount to add in each entry; the counter is the sum so far. A simple **counter over entries** makes fencing tokens: ZooKeeper's is the **zxid** |
{: .wrap-first}

Sharded, strongly consistent databases often keep **a log per shard**: more scalable, but weaker guarantees **across** shards (consistent snapshots, foreign keys). Cross-shard serializable transactions need extra coordination.

### From single-leader replication to consensus

A log is easy with **one leader** appending, and consensus is easy with a **dictator**; the hard part is **failover**. Traditional databases left it to a **human**, which means real downtime and fails termination. Consensus needs **automatic** leader choice. (Not every algorithm has a leader, but the common ones do.)

The circularity: to avoid split brain all nodes must agree who leads, which is consensus; but consensus seems to need a leader. The way out: algorithms **don't** promise one leader at a time, only **one leader per epoch**: each election gets an **epoch number**, and within an epoch the leader is unique.

| Name for the epoch | Algorithm |
|---|---|
| **Ballot number** | Paxos |
| **View number** | Viewstamped Replication |
| **Term number** | Raft |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 390" role="img" aria-labelledby="c10d6-title c10d6-desc">
<title id="c10d6-title">Two quorum votes, and why they must overlap</title>
<desc id="c10d6-desc">Five nodes, N1 to N5. Top row, the election: N3 has not heard from the leader of epoch 7, N1, within its timeout, so it starts an election for epoch 8, and N3, N4 and N5 vote for it, a majority. Bottom row, a proposal: the old leader N1, which was only paused, wakes up and asks a quorum, N1, N2 and N3, to accept a new log entry in epoch 7. N3 was in both quorums, knows about epoch 8, and votes no, so the old leader learns it has been replaced and cannot append. Any two majorities of five nodes share at least one node, so a proposal vote always reaches someone who saw the latest election. The higher epoch wins.</desc>
<text class="t-title" x="24" y="32">Elect a leader, then vote on each entry</text>
<rect class="box-soft" x="24" y="52" width="952" height="130" rx="12"/>
<rect class="box-soft" x="24" y="198" width="952" height="130" rx="12"/>
<text class="t-head" x="40" y="80">Round 1 · election for epoch 8</text>
<text class="t-head" x="40" y="226">Round 2 · old leader N1 proposes an entry in epoch 7</text>
<g class="t-sub"><text x="40" y="102">N3 times out waiting for N1 and starts a new, higher epoch</text><text x="40" y="248">N1 was only paused; it asks a quorum to accept its entry</text></g>
<g style="stroke-width:2">
<circle cx="560" cy="130" r="26" style="fill:#fff;stroke:var(--line)"/><circle cx="640" cy="130" r="26" style="fill:#fff;stroke:var(--line)"/>
<circle cx="720" cy="130" r="26" style="fill:color-mix(in srgb, var(--era-9) 18%, #fff);stroke:var(--era-9)"/><circle cx="800" cy="130" r="26" style="fill:color-mix(in srgb, var(--era-9) 18%, #fff);stroke:var(--era-9)"/><circle cx="880" cy="130" r="26" style="fill:color-mix(in srgb, var(--era-9) 18%, #fff);stroke:var(--era-9)"/>
<circle cx="560" cy="276" r="26" style="fill:color-mix(in srgb, var(--era-6) 14%, #fff);stroke:var(--era-6)"/><circle cx="640" cy="276" r="26" style="fill:color-mix(in srgb, var(--era-6) 14%, #fff);stroke:var(--era-6)"/>
<circle cx="720" cy="276" r="26" style="fill:color-mix(in srgb, var(--era-9) 18%, #fff);stroke:var(--era-9);stroke-width:3"/><circle cx="800" cy="276" r="26" style="fill:#fff;stroke:var(--line)"/><circle cx="880" cy="276" r="26" style="fill:#fff;stroke:var(--line)"/>
</g>
<g class="t-item" text-anchor="middle"><text x="560" y="135">N1</text><text x="640" y="135">N2</text><text x="720" y="135">N3</text><text x="800" y="135">N4</text><text x="880" y="135">N5</text><text x="560" y="281">N1</text><text x="640" y="281">N2</text><text x="720" y="281">N3</text><text x="800" y="281">N4</text><text x="880" y="281">N5</text></g>
<g class="t-sub" text-anchor="middle"><text x="560" y="174">paused</text><text x="800" y="174" style="fill:var(--era-9);font-weight:700">yes · yes · yes</text><text x="600" y="320">yes · yes</text><text x="720" y="320" style="fill:var(--era-2);font-weight:700">no: epoch 8 exists</text></g>
<text class="t-sub" x="24" y="356">Any two majorities of five share a node (here N3), so the proposal vote always reaches someone who saw the latest election.</text>
<text class="t-sub" x="24" y="378">N1 learns it's been replaced and can't append. Where leaders from two epochs conflict, the higher epoch wins.</text>
</svg>
</figure>

1. A node that hasn't heard from the leader within a **timeout** may start an **election** with a **new, higher epoch**. If two leaders conflict (the old one wasn't dead after all), the **higher epoch prevails**.
2. Before appending an entry, the leader must check no higher-epoch leader exists, by collecting votes from a **quorum** (usually, though not always, a majority). A node votes yes only if it knows of **no higher epoch**.
3. **Two rounds of voting:** one elects the leader, one approves each proposal. The quorums **must overlap**: some node that approves a proposal took part in the latest successful election. If the proposal vote reveals no higher epoch, the leader can safely append.

**Not two-phase commit:** in consensus **any node** can start an election and only a **quorum** must respond; in 2PC only the **coordinator** asks for votes and it needs a yes from **every** participant.

### Subtleties of consensus

- **Common shape** (Raft, Multi-Paxos, VR, Zab): a quorum elects a leader, then a quorum vote for **every** entry. Each new entry is **synchronously replicated to a quorum** before the client is told it succeeded, so it survives the leader failing.
- **The new leader must honour the old leader's entries:** **Raft** only lets a node become leader if its log is at least as up to date as a **majority**'s; **Paxos** lets any node lead but makes it **bring its log up to date** before appending its own entries.
- **Entries proposed but not yet voted on** when the old leader failed need careful handling too (see the chapter's references).
- **Linearizable reads** must also go through a **quorum vote**, to confirm the would-be leader really is up to date. **etcd** does this.
- **Reconfiguration:** standard algorithms assume a **fixed set** of voting nodes; extensions allow adding and removing nodes, useful for **adding regions** or **migrating** (add the new nodes, then remove the old).

### Consistency vs availability in leader election

To keep the shared-log guarantees, a new leader must be **up to date with every confirmed entry** before serving writes or linearizable reads; a stale leader could overwrite entries, breaking **append-only**.

- Some systems **weaken** this to recover faster, or at all: **Kafka** offers **unclean leader election**, letting any replica lead even if it's behind. With **asynchronous replication** no follower is guaranteed up to date anyway.
- That can improve performance and availability, but you're **on thin ice**: the theory of consensus **no longer applies**, and Chapter 9's faults can easily cause **data loss or corruption**.

### Pros and cons of consensus

| Pros | Cons |
|---|---|
| **"Single-leader replication done right"**: automatic failover, **no lost committed data**, **no split brain**, despite all of Chapter 9's problems | Needs a **strict majority**: **3 nodes tolerate 1 failure, 5 tolerate 2** |
| Any automatic failover **not** built on a proven consensus algorithm is **likely unsafe** | Every operation talks to a quorum, so **adding nodes doesn't add throughput**; each extra node makes it **slower** |
| A proven algorithm doesn't make the whole system correct (bugs lurk elsewhere), but it's a **good start** | In a partition only the **majority side** progresses; the rest are blocked |
| Backed by a rich body of theory since the **1980s** | Relies on **timeouts**: too long and recovery is slow; too short and needless elections can mean more time **choosing leaders than working**, especially across regions |
|  | Sensitive to some network problems: with **one consistently flaky link**, **Raft** can bounce leadership between two nodes or keep forcing the leader to resign. Raft added a **pre-vote** phase; **Paxos** has similar leader issues; leaderless **Egalitarian Paxos (EPaxos)** and its descendants are more robust to slow nodes and links |
{: .wrap-first}

<div class="hook" markdown="1">
**Consensus = one leader per epoch, a quorum to elect it and a quorum for every entry, and the quorums overlap.** The price: a majority must be up and every operation pays a quorum round trip.
</div>

<div class="interview" markdown="1">
Size consensus groups in odd numbers: 3 nodes survive 1 failure, 5 survive 2, and more nodes make it slower, not faster. Keep the group small and use it for metadata (who leads which shard), not the data path. If someone suggests "automatic failover with a heartbeat script", ask how it prevents split brain.
</div>

## 10. Coordination services
{: .era-10}

**ZooKeeper**, **etcd** and **Consul** look like key-value stores but aren't for high write volumes or general data. They **coordinate the nodes of another system**: **Kubernetes** relies on **etcd**; **Spark** and **Flink** in high-availability mode rely on **ZooKeeper**. They hold **small amounts of data that fit in memory** (still written to disk for durability), replicated by fault-tolerant consensus, and are modelled on Google's **Chubby** lock service.

| Feature | What it does | Needs consensus? |
|---|---|---|
| **Locks and leases** | Built on atomic, fault-tolerant **CAS**: of several nodes grabbing a lease, exactly one wins | Yes |
| **Support for fencing** | Each log entry gets a monotonically increasing ID usable as a **fencing token**: **zxid** and **cversion** in ZooKeeper, the **revision number** in etcd | Yes |
| **Failure detection** | Clients keep a long-lived **session** with **heartbeats**; leases survive brief disconnects or a server failure, but with no heartbeat for longer than the lease timeout the client is declared dead and its leases released. ZooKeeper calls these **ephemeral nodes** | No |
| **Change notifications** | Clients **watch** keys and get told when they change: another client joined (it wrote a key) or failed (its session expired and its ephemeral nodes vanished). Saves polling | No |
{: .wrap-first}

### What they're used for

| Use | How | Caveat |
|---|---|---|
| **Configuration** | Timeouts, thread pool sizes and so on as key-value pairs; processes load them at startup and **subscribe** to changes, then apply them live or restart | Doesn't need consensus; convenient if you already run the service, but **polling a file or URL** works too |
| **Allocating work to nodes** | Choosing a **leader or primary** (single-leader databases, **job schedulers**, other stateful systems); assigning **shards to nodes** and rebalancing as nodes join, leave or fail. Built from atomic operations, ephemeral nodes and notifications | Not easy, even with libraries like **Apache Curator**, but far better than writing consensus from scratch |
| **Service discovery** | Services **register** their endpoints at startup in a **service registry**; failure detection and notifications track instances as VMs come and go. Natural if you already use it for leader election, since it knows who should get requests | Often **overkill**: discovery rarely needs linearizability, and must be **fast and highly available**. **Cache** it instead: refresh with a **TTL**, bypass the cache and retry on failure. **DNS** uses layers of caching |
{: .wrap-first}

- **Outsourcing consensus:** the service runs on a **fixed, small** set of nodes (**three or five**) however large the system it serves. Running consensus across **thousands** of shards' nodes would be terribly inefficient.
- **Slow-changing data only:** "the node at 10.0.4.17 leads shard 12" changes over **minutes or hours**. For data changing thousands of times a second use a normal database, or a tool like **Apache BookKeeper** to replicate a service's fast-changing internal state.
- **ZooKeeper observers:** replicas that receive the log and keep a copy but **don't vote**. Their reads may be **stale** (not linearizable), but they stay **available during network problems** and add **read throughput**, which suits service discovery.

### Summary

| Idea | What to remember |
|---|---|
| **Linearizability** | Behaves like one copy with atomic operations, like a variable in a single-threaded program: easy to understand, but **slow**, especially with large network delays. Many "strongly consistent" replication schemes aren't |
| **ID generators** | A single-node counter is linearizable but not fault-tolerant; distributed schemes don't order IDs by real event order |
| **Logical clocks** | Lamport and hybrid clocks give **causal** order, not linearizability |
| **Consensus** | Nodes agree on **one sequence of operations**, so a group behaves like one node processing them in order, even with delayed messages and failed nodes |
| **Equivalent problems** | Linearizable **CAS**, **locks and leases**, **uniqueness constraints**, **shared logs** (total order broadcast), **atomic commit**, and **fetch-and-add** (two nodes only): each one **decides** something |
| **Single leader** | All the decision power lives in the leader, which is why it can do all of the above; if it fails, nothing progresses until a human fails over. Raft and Paxos are single-leader replication with **built-in automatic election and failover** |
| **The cost** | Every write and linearizable read is confirmed by a **quorum**: expensive across regions, but unavoidable for strong consistency **with** fault tolerance |
| **Coordination services** | ZooKeeper and etcd give locks, leases, failure detection and notifications. If you need something reducible to consensus and fault-tolerant, use one: no guarantee you'll get it right, but it'll probably help |
| **Not always the right tool** | When strong consistency isn't needed, **leaderless or multi-leader** replication gives better availability and performance, and logical clocks help there |
{: .wrap-first}

<div class="hook" markdown="1">
**Don't build consensus yourself: borrow it from ZooKeeper or etcd for the small, slow-changing facts (who leads, who holds the lease), and keep the bulk data elsewhere.**
</div>

<div class="interview" markdown="1">
A typical answer for "how do workers agree who owns which shard?": a coordination service (etcd or ZooKeeper) holds the assignments; workers hold leases via sessions and heartbeats, watch for changes, and pass the fencing token (etcd revision, ZooKeeper zxid) with every write. For plain service discovery, say you'd cache it or use DNS rather than hit the consensus cluster on every request.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Eventual vs strong consistency | Replication visible, the app resolves conflicts **vs** behaves like one node, at a performance and availability cost |
| Linearizability vs serializability | One object kept up to date in real-time order **vs** multi-object transactions in some serial order (stale reads allowed) |
| Strict serializability vs serializability | Serializable **and** linearizable **vs** serializable only |
| Concurrent vs sequential operations | Overlapping in time, so either order is allowed **vs** one finished before the other started, so the order is fixed |
| Linearizability vs read-after-write consistency | Everyone sees the latest write **vs** only the writer is guaranteed to see its own |
| Register vs log | A single value read and written **vs** an ordered, append-only sequence of entries |
| CP vs AP | Unavailable during a partition to stay linearizable **vs** stays available but not linearizable |
| CAP vs PACELC | A choice only during partitions **vs** also latency vs consistency when there's no partition |
| Network partition vs sharding partition | Part of the network cut off **vs** splitting data across nodes |
| Physical vs logical clock | Hardware measuring elapsed time **vs** an algorithm counting events |
| Lamport clock vs vector clock | One counter, total order, can't spot concurrency **vs** a counter per node, partial order, detects concurrency |
| Lamport clock vs hybrid logical clock | Counter unrelated to real time **vs** wall-clock time nudged forward like a Lamport counter |
| Causal ordering vs linearizable ordering | Later than everything **this node has seen** **vs** later than everything that **finished before**, seen or not |
| UUID v4 vs UUID v7 | Random, unordered **vs** timestamp first, roughly time-ordered |
| Timestamp oracle vs Spanner's commit wait | One replicated node hands out IDs **vs** wait out the clock's uncertainty interval, no communication |
| Consensus vs atomic commitment | Decide **any** proposed value **vs** must abort if **any** participant votes no |
| Consensus vs two-phase commit | Any node can start an election, a **quorum** suffices **vs** only the coordinator asks, and **all** must vote yes |
| CAS vs fetch-and-add | Consensus number **∞** **vs** **2** |
| Total order broadcast vs shared log | The protocol (broadcast and deliver) **vs** the abstraction it implements (append and read) |
| Paxos vs Multi-Paxos | Decides one value **vs** a sequence: a shared log |
| Epoch vs fencing token | Numbers leader terms inside the consensus algorithm **vs** numbers lease grants so storage can reject stale writers; same idea |
| Clean vs unclean leader election | The new leader must be up to date **vs** any replica can lead, risking lost data |
| Coordination service vs database | Small, slow-changing, in-memory metadata with notifications **vs** bulk data and high write rates |
| ZooKeeper follower vs observer | Votes in consensus **vs** receives the log but doesn't vote: stale reads, more throughput, stays available |
| FLP vs CAP | Consensus can't always terminate in a timeout-free async model **vs** linearizable systems can't stay available during partitions |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| What are the two philosophies for dealing with replica inconsistency? | Eventual consistency (the app deals with it) and strong consistency (the system behaves like a single node). |
| When is eventual consistency unavoidable? | When users can make changes while offline. |
| What's the basic idea of linearizability? | The system looks as if there's only one copy of the data and every operation on it is atomic. |
| Give two other names for linearizability. | Any two of: atomic consistency, strong consistency, immediate consistency, external consistency. |
| What may a read that overlaps a write return? | Either the old or the new value. |
| What extra rule stops values flip-flopping during a write? | Once any read has returned the new value, all later reads (on any client) must return it too. |
| Why is it fine for a read to see a value before its writer gets an OK? | The writer's reply was just delayed in the network. |
| How can you test whether a system was linearizable? | Record every request and response time and check they can be arranged into a valid sequential order (expensive). |
| What is a register? | The theory's name for one object being read and written: a key, a row or a document. |
| Does linearizability prevent write skew? | No: it covers single objects, not multi-object transactions. |
| Does serializability prevent stale reads? | No; linearizability does. |
| What is strict serializability? | Serializability plus linearizability (also strong-1SR). |
| Which offer strict serializability: CockroachDB, Spanner or FoundationDB? | Spanner and FoundationDB; CockroachDB gives serializability with only some recency guarantees. |
| Name three things that need linearizability. | Any three of: locks and leader election, uniqueness constraints, a balance or stock level that mustn't go wrong, seat booking, cross-channel timing dependencies. |
| Are ZooKeeper's reads linearizable? | Not necessarily: writes are, but reads may be served by a stale node. etcd v3 reads are linearizable by default. |
| Which constraints don't need linearizability? | Foreign-key and attribute constraints. |
| What's a cross-channel timing dependency? | Two paths between the same parties, such as storage and a queue, where one can overtake the other's replication. |
| Why not send the whole file through the message queue? | Most brokers are designed for small messages. |
| Is single-leader replication linearizable? | Potentially, if all reads and writes go to the leader and you're certain who the leader is. |
| Why isn't multi-leader replication linearizable? | Several nodes accept writes concurrently and replicate asynchronously, producing conflicts. |
| Why can strict quorums still be non-linearizable? | Variable delay: a later reader can hit a quorum the write hasn't reached yet, after an earlier reader saw the new value. |
| How can Dynamo-style quorums be made linearizable? | Synchronous read repair before returning, and writers read a quorum for the latest timestamp first. |
| Why doesn't Cassandra get linearizability even with read repair? | It uses time-of-day clocks for timestamps. |
| Can quorums give a linearizable CAS? | No: CAS needs consensus. |
| What does CAP actually say? | A linearizable system must become unavailable on replicas cut off by a network partition; a non-linearizable one can stay available. |
| Why is "pick two of three" misleading? | Partitions aren't optional; the real choice is consistent or available when partitioned. |
| What was CAP's main positive effect? | A culture shift towards shared-nothing designs, helping trigger NoSQL. |
| What share of Google's incidents were network partitions? | Under 8%. |
| What does PACELC add? | Even without a partition, you choose between latency and consistency. |
| Why isn't multi-core RAM linearizable? | Each core has its own cache and store buffer, updated asynchronously, for performance (unless a memory barrier is used). |
| What did Attiya and Welch prove? | Linearizable reads and writes take time at least proportional to network delay uncertainty. |
| What's linearizable about a single-node autoincrement? | Each ID is an atomic fetch-and-add, so a request that starts after another finishes gets a higher ID. |
| Three problems with a single-node ID generator? | Single point of failure, slow from other regions, a throughput bottleneck. |
| Why don't Snowflake-style IDs give true order? | They lead with wall-clock timestamps, and clock skew or jumps can invert the order. |
| What three things must a logical clock provide? | Compact unique timestamps, a total order, and consistency with causality. |
| How does a Lamport clock work? | Increment the counter for each new timestamp; on seeing a bigger counter, raise yours to match; break ties by node ID. |
| Are Lamport timestamps linearizable? | No: they're consistent with causality but say nothing about events a node hasn't seen. |
| Two limits of Lamport timestamps? | No relation to physical time, and nodes that never talk drift far apart. |
| What does a hybrid logical clock add? | Timestamps close to physical time that still respect happens-before and never go backwards. |
| Who uses hybrid logical clocks? | CockroachDB, for example. |
| What can vector clocks tell you that Lamport clocks can't? | Whether two events were concurrent. |
| How can a non-linearizable ID generator leak a private item? | A later write in one database gets a lower timestamp than an earlier setting change in another, and an MVCC snapshot falls between them. |
| What is a timestamp oracle? | A single replicated node handing out linearizable IDs (TiDB/TiKV, after Percolator), often in persisted batches. |
| What does batching cost a timestamp oracle? | Some IDs are skipped after a crash or failover, but none are duplicated or reordered. |
| How does Spanner get linearizable timestamps without a central node? | It waits out the clock's uncertainty interval before returning. |
| Why can't logical clocks alone implement a lock? | A node must hear from every other node to know its timestamp is lowest, so one failure halts it. |
| Name the four best-known consensus algorithms. | Viewstamped Replication, Paxos, Raft and Zab. |
| What does the FLP result say? | No deterministic algorithm can always reach consensus in the asynchronous model if a node may crash. |
| Why does consensus still work in practice? | Timeouts (even imperfect) or randomness escape FLP's assumptions. |
| What are the four properties of consensus? | Uniform agreement, integrity, validity, termination. |
| Which consensus property is liveness? | Termination; the other three are safety. |
| What does termination need? | A majority of nodes working. |
| What happens to a consensus system if a majority fails? | It stops deciding, but it doesn't decide inconsistently. |
| How do you get consensus from CAS? | Start at null; everyone CASes from null to their value; whatever is stored is decided. |
| How do you get a shared log from consensus? | One consensus instance per log slot; append decided slots in order; losers retry in later slots. |
| What are the five shared-log properties? | Eventual append, reliable delivery, append-only, agreement, validity. |
| Why does fetch-and-add have consensus number 2? | The node reading 0 wins, but others can't learn who won if it crashes; with exactly two nodes they can exchange proposals first. |
| How does atomic commitment differ from consensus? | It must abort if any participant votes to abort; consensus can decide any proposed value. |
| What does nontriviality require? | If all vote commit and nothing times out, all must commit. |
| What form of consensus do most systems provide? | A shared log: Raft, VR, Zab, and Multi-Paxos. |
| What is state machine replication? | Every replica applies the same deterministic writes in the same log order and ends in the same state. |
| How do algorithms avoid needing consensus to elect a leader? | They guarantee one leader per epoch, not one leader at a time. |
| What is the epoch called in Paxos, VR and Raft? | Ballot number, view number, term number. |
| Why must the election and proposal quorums overlap? | So the proposal vote reaches a node that knows about any newer election. |
| How do consensus votes differ from 2PC? | Any node can start an election and a quorum suffices; 2PC needs the coordinator and every participant's yes. |
| How does Raft make sure a new leader keeps committed entries? | Only a node whose log is at least as up to date as a majority's can become leader. |
| How do linearizable reads work in etcd? | They go through a quorum, to confirm the leader is still current. |
| What is unclean leader election? | Kafka's option to let a lagging replica become leader: faster recovery, but consensus guarantees no longer hold. |
| What is reconfiguration? | Changing the set of voting nodes, e.g. to add a region or migrate. |
| Why don't more nodes make consensus faster? | Every operation needs a quorum, so each extra node adds work. |
| What Raft weakness did pre-vote address? | One consistently unreliable link making leadership bounce or the leader keep resigning. |
| What do coordination services provide? | Locks and leases, fencing support, failure detection and change notifications. |
| Which of those need consensus? | Locks/leases and fencing; failure detection and notifications don't. |
| What is a ZooKeeper ephemeral node? | Data tied to a client session that disappears when the session times out. |
| Why run a coordination service on only 3 or 5 nodes? | Consensus over thousands of nodes would be terribly inefficient; a small fixed group serves any size of system. |
| Why is consensus overkill for service discovery? | It rarely needs linearizability but must be fast and available; caches with TTLs (like DNS) work better. |
| What is a ZooKeeper observer? | A non-voting replica: possibly stale reads, but more throughput and availability. |
| What should you use for fast-changing service state instead? | A conventional database, or a tool like Apache BookKeeper. |
{: .wrap-first}

## Where Chapter 10 points next
{: .era-none}

| Idea from Chapter 10 | Chapter |
|---|---|
| Message queues and brokers; shared logs for stream processing | 12. Stream Processing |
| Avoiding linearizability without losing correctness; loosely interpreted constraints, timeliness and integrity | 13. A Philosophy of Streaming Systems |
| Two-phase commit and atomic commitment (look back) | 8. Transactions |
| Leases, fencing tokens, clocks and system models (look back) | 9. The Trouble with Distributed Systems |
{: .wrap-first}
