---
layout: default
title: "Chapter 8: Transactions"
description: "Cheat sheet for DDIA 2nd edition, Chapter 8: what ACID really means, multi-object transactions and retries, read committed, snapshot isolation and MVCC, lost updates, write skew and phantoms, serial execution, two-phase locking, serializable snapshot isolation, two-phase commit, XA, and exactly-once processing."
permalink: /transactions/
chapter: 8
nav_title: Transactions
---

# Chapter 8: Transactions

<p class="lead">A transaction groups several reads and writes into one unit that either commits as a whole or aborts as a whole, so the application can simply retry. This chapter takes the idea apart: what ACID really promises, the race conditions that weaker isolation levels let through, the three ways to get true serializability, and what it takes to commit atomically across several machines.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 8 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 7 of the 1st edition (2017), and now also contains **distributed transactions, two-phase commit and XA**, which were in the 1st edition's Chapter 9. **New or much expanded:** NewSQL, a sidebar on how far replication and disks really guarantee durability, **conditional writes**, stored procedures behind GraphQL, **database-internal distributed transactions**, and **exactly-once processing with a table of message IDs**.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a coffee chain's sales counter, shop keyholders, Asha's two accounts, table reservations) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. What a transaction is for
{: .era-1}

Things that go wrong: the database or its hardware fails mid-write; the application crashes halfway through a series of operations; the network cuts the app off from the database (or nodes from each other); clients overwrite each other; clients read half-updated data; race conditions cause odd bugs.

| Term | What it means |
|---|---|
| **Transaction** | Several reads and writes grouped into **one logical unit**: it either **commits** entirely or **aborts** (rolls back) entirely |
| **Why it helps** | No **partial failures** to reason about: if it aborted, it changed nothing, so the app can **safely retry** |
| **Safety guarantees** | The error and concurrency cases the database handles **so the app can ignore them** |
| **Not a law of nature** | Created to **simplify the programming model** for apps using a database; sometimes worth weakening or dropping for performance or availability |
{: .wrap-first}

**A short history:**

| Era | What happened |
|---|---|
| **1975, IBM System R** | The first SQL database set the style; MySQL, PostgreSQL, Oracle and SQL Server transactions are still uncannily similar |
| **Late 2000s, NoSQL** | New data models plus built-in replication and sharding; transactions were the **main casualty**, dropped or redefined as something much weaker |
| **The belief** | "Transactions don't scale": large systems must give them up |
| **NewSQL** | **CockroachDB, TiDB, Spanner, FoundationDB, YugabyteDB** proved that belief wrong: sharding plus consensus (Chapter 10) gives **ACID at scale** |
{: .wrap-first}

- Transactions prevent real damage: the technical cause of the UK **Post Office Horizon scandal** was probably a **lack of ACID transactions** in the accounting system.
- To decide whether you need them, you have to know exactly what they guarantee and what they cost: the rest of the chapter.
- The chapter opens with the **Spanner** team's view: rather than always coding around a lack of transactions, it's better to give programmers transactions and let them fix the performance problems of overusing them **when bottlenecks actually appear**.

### ACID, and BASE

| Term | What it means |
|---|---|
| **ACID** | **Atomicity, consistency, isolation, durability**, coined in **1983** by Theo Härder and Andreas Reuter to give fault tolerance precise names |
| **In practice** | Implementations differ, especially on isolation; "ACID compliant" has become **mostly a marketing term** |
| **BASE** | **Basically available, soft state, eventual consistency**: even vaguer; it really just means "not ACID" |
{: .wrap-first}

<div class="hook" markdown="1">
**A transaction turns many failure modes into one: abort, then retry.** ACID names its guarantees, but each database interprets them its own way.
</div>

## 2. ACID, letter by letter
{: .era-2}

| Letter | What it really means | Common misreading |
|---|---|---|
| **Atomicity** | If a fault (crash, network break, **full disk**, constraint violation) hits partway through several writes, the transaction is **aborted** and its writes are **discarded**. Better named **abortability**. | It is **not** about concurrency (that's isolation), unlike "atomic" in multithreaded programming |
| **Consistency** | Application-specific **invariants** (e.g. credits and debits always balance) hold before and after each transaction; they may be broken *during* it | It's mostly the **application's** job: the database only enforces invariants you **declare** (foreign keys, uniqueness, check constraints, sometimes triggers or materialised views) |
| **Isolation** | Concurrent transactions don't step on each other. Textbook version: **serializability**, the same result as running one at a time. | Many databases use **weaker** levels; **Oracle's "serializable" is really snapshot isolation** |
| **Durability** | Once committed, data **isn't forgotten** despite crashes: written to nonvolatile storage (with **fsync**, a write-ahead log, checksums to spot torn entries), or replicated to some number of nodes before reporting success | **Perfect durability doesn't exist**: lose every disk and backup at once and nothing can save you |
{: .wrap-first}

**"Consistency" has at least five meanings**, which is unfortunate:

| Context | Meaning |
|---|---|
| **Replica consistency** (Chapter 6) | Replicas agreeing; eventual consistency |
| **Consistent snapshot** | The whole database as of one moment, respecting happens-before: if it includes a write, it includes everything that happened before it |
| **Consistent hashing** (Chapter 7) | A sharding technique that moves few keys |
| **CAP theorem** (Chapter 10) | Linearizability |
| **ACID** | The database is in an application-defined "good state" |
{: .wrap-first}

**Isolation in one picture:** two tills each read the cups-sold counter and write back +1.

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c8d1-title c8d1-desc">
<title id="c8d1-title">A race condition: two concurrent increments lose one sale</title>
<desc id="c8d1-desc">Two tills, A and B, both record a sale by reading the cups_sold counter and writing back one more. Till A reads 120, then till B reads 120. Till A writes 121, then till B writes 121. The counter ends at 121 although two sales happened, so it should be 122. A side box lists the fixes covered in section 6: an atomic increment, an explicit lock with SELECT FOR UPDATE, the database detecting the lost update and aborting, or compare-and-set on a version number.</desc>
<defs><marker id="c8d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Two sales, one lost</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M150 100H690"/><path d="M150 170H690"/><path d="M150 240H690"/></g>
<text class="t-head" x="24" y="105">Till A</text>
<text class="t-head" x="24" y="175">Database</text>
<text class="t-head" x="24" y="245">Till B</text>
<path class="wire" d="M220 166V106" marker-end="url(#c8d1-arrow)"/>
<text class="t-sub" x="228" y="140">reads 120</text>
<path class="wire" d="M300 174V234" marker-end="url(#c8d1-arrow)"/>
<text class="t-sub" x="308" y="212">reads 120</text>
<path class="wire" d="M420 104V164" marker-end="url(#c8d1-arrow)"/>
<text class="t-sub" x="428" y="140">writes 121</text>
<path class="wire" d="M520 236V176" marker-end="url(#c8d1-arrow)"/>
<text class="t-sub" x="528" y="212">writes 121</text>
<circle cx="600" cy="170" r="6" style="fill:var(--era-2)"/>
<text class="t-sub" x="560" y="160" style="fill:var(--era-2);font-weight:700">121, should be 122</text>
<rect class="box-soft" x="720" y="60" width="256" height="200" rx="12"/>
<text class="t-head" x="740" y="90">Fixes (section 6)</text>
<text class="t-sub" x="740" y="118">Atomic: SET n = n + 1</text>
<text class="t-sub" x="740" y="144">Lock: SELECT … FOR UPDATE</text>
<text class="t-sub" x="740" y="170">Database detects it and aborts</text>
<text class="t-sub" x="740" y="190">(some snapshot isolation levels)</text>
<text class="t-sub" x="740" y="216">Compare-and-set on a</text>
<text class="t-sub" x="740" y="236">version column</text>
</svg>
</figure>

### Replication and durability

Durability used to mean an archive tape, then a disk, and now often **replication**. Neither is perfect:

| Risk | Detail |
|---|---|
| **Disk only** | The machine dies: data isn't lost, but it's **unreachable** until you fix it or move the disk. Replicas stay available. |
| **Memory only, replicated** | A **correlated fault** (power cut, a bug that crashes every node on one input) can kill all replicas at once, so writing to disk still matters |
| **Asynchronous replication** | Recent writes can be lost when the leader goes (Chapter 6) |
| **fsync and firmware** | SSDs can break their guarantees on sudden power loss, even with fsync; firmware has bugs (drives failing after exactly **32,768 hours**); **PostgreSQL used fsync wrongly for over 20 years** |
| **Engine and filesystem** | Subtle interactions corrupt files after a crash; filesystem errors can **spread to replicas** |
| **Silent corruption** | Can go unnoticed until replicas and recent backups are also bad, so you need **old backups** |
| **SSD bad blocks** | One study: **30–80%** of SSDs develop at least one bad block in four years. Hard drives have fewer bad sectors but **more complete failures**. |
| **Worn SSDs unpowered** | Can start losing data within **weeks to months**, depending on temperature |
{: .wrap-first}

No technique gives absolute guarantees: **combine disks, remote replicas and backups**, and treat theoretical guarantees with a grain of salt.

<div class="hook" markdown="1">
**A = abortable, C = your invariants (mostly your job), I = no stepping on toes, D = not forgotten (as far as hardware allows).**
</div>

## 3. Multi-object transactions and retries
{: .era-3}

**Atomicity** gives all-or-nothing; **isolation** means another transaction sees **all or none** of a transaction's writes. Both matter most when you modify **several objects** at once, e.g. an inbox plus a denormalised **unread counter**: without isolation a user can see the new message but a counter of 0 (a dirty read); without atomicity a crash between the two writes leaves them out of sync.

- **Relational databases** group statements by the client's **TCP connection**: everything between `BEGIN TRANSACTION` and `COMMIT`. If the connection drops, the transaction aborts.
- **Many nonrelational databases** have no such grouping. A **multi-put** may succeed for some keys and fail for others: an API for several objects isn't necessarily a transaction.

### Single-object writes

Writing one 20 kB JSON document raises the same questions: half sent when the network dies? Old and new spliced together after a power cut? Readers seeing it half-written? So storage engines almost always give **atomicity** (via a crash-recovery log) and **isolation** (via a per-object lock) **per object on one node**.

| Operation | What it does | Note |
|---|---|---|
| **Atomic increment** | Removes the read-modify-write cycle | Strictly, ACID would call it an *isolated* or *serializable* increment |
| **Conditional write** (compare-and-set, CAS) | Writes only if the value hasn't changed since you read it | Like CAS in shared-memory concurrency |
| **Single-object "transactions"** | Aerospike's strong consistency mode and Cassandra/ScyllaDB **lightweight transactions** give linearizable reads and conditional writes on **one** object | **Not transactions** in the usual sense: no guarantees across objects |
{: .wrap-first}

### When you need multi-object transactions

| Situation | Why several objects must change together |
|---|---|
| **References** | Foreign keys between rows, or edges between graph vertices, must stay valid |
| **Denormalised documents** | A document usually holds related fields together, but databases without joins encourage **denormalisation**, so one change updates several documents |
| **Secondary indexes** | Indexes are separate objects; without isolation a record can be in one index but not yet another |
{: .wrap-first}

You can live without them, but error handling gets much harder and concurrency bugs creep in (alternatives in Chapter 13).

### Handling errors and aborts

- **ACID philosophy:** rather than leave a transaction half-done, **abandon it entirely**.
- **Leaderless stores** (Chapter 6) are **best effort**: they do what they can and don't undo what's done, so the **application** must recover.
- **ORMs** such as Rails ActiveRecord and Django **don't retry** aborted transactions: an exception bubbles up and the user's input is lost, which wastes the whole point of rollback.

**Retrying isn't perfect:**

| Problem | Why |
|---|---|
| **It actually committed** | The OK was lost in the network, so the client retries and it **runs twice**, unless the app deduplicates |
| **Overload or contention** | Retrying makes it **worse**: limit retries, use **exponential backoff**, treat overload errors differently |
| **Permanent errors** | Only retry **transient** ones (deadlock, isolation violation, network blip, failover); a constraint violation will fail again |
| **Side effects outside the database** | An email sent inside the transaction is sent again on every retry; two-phase commit (section 9) can tie systems together |
| **Client crashes while retrying** | Whatever it was writing is lost |
{: .wrap-first}

A retry wrapper that follows those rules (a sketch; the exception names stand for your driver's):

```python
import random, time

TRANSIENT = (DeadlockDetected, SerializationFailure, ConnectionLost)   # worth another try

def run_transaction(work, attempts=5):
    for attempt in range(attempts):
        try:
            with db.transaction():          # commit on success, roll back on any exception
                return work()
        except TRANSIENT:
            time.sleep(random.uniform(0, min(2.0, 0.05 * 2 ** attempt)))   # exponential backoff
    raise RuntimeError("gave up: probably overloaded")

# Not caught: permanent errors such as a constraint violation, since a retry can't fix them.
# Still your problem: make work() idempotent (a lost OK means it may run twice),
# and never send emails or call other services from inside work().
```

<div class="hook" markdown="1">
**Several objects that must agree need a transaction; one object needs only per-object atomicity.** Retries are the payoff, but only for transient errors and idempotent work.
</div>

## 4. Read committed
{: .era-4}

**Concurrency bugs** only appear with unlucky timing, so they're hard to test for and hard to reason about. **Serializable** isolation would hide them all, but costs performance, so databases often use **weaker** levels.

- Weak isolation has caused real damage: money lost (even **bankrupting a Bitcoin exchange**), auditor investigations, corrupted customer data.
- "Just use an ACID database for financial data" misses the point: many popular relational databases **default to weak isolation** too.
- Races need **shared data with at least one writer**: transactions touching different data, or both **read-only**, can always run in parallel safely.
- **Attackers** can deliberately fire bursts of concurrent requests to exploit races, so prevent them **systematically**.
- (Much of banking runs on **text files over secure FTP**; there, audit trails and human fraud checks matter more than ACID.)

Databases offer **transaction isolation** to hide these issues. **Read committed** (read-committed isolation) is the most basic level. Two guarantees:

| Guarantee | Without it | Why it matters |
|---|---|---|
| **No dirty reads**: you only see **committed** data; a transaction's writes become visible **all at once** when it commits | You see half of another transaction's changes, or changes that are later **rolled back** (forcing **cascading aborts**) | Partly updated state confuses users and leads other transactions to bad decisions |
| **No dirty writes**: you only overwrite **committed** data (the second writer waits) | Two buyers of one car: the listing goes to one, the **invoice to the other** | Keeps multi-row updates from interleaving |
{: .wrap-first}

It does **not** stop two counter increments losing one (diagram above): the second write happens **after** the first commits, so it isn't dirty, just wrong (section 6).

| How it's implemented | Detail |
|---|---|
| **Dirty writes: row-level locks** | A writer takes the row's lock and holds it until commit or abort; others wait. Automatic at read committed and above. |
| **Dirty reads: read locks?** | Works, but one long write transaction makes **many readers wait**, hurting response times and operability. Still used by **IBM Db2** and **SQL Server** with `read_committed_snapshot=off`. |
| **Dirty reads: keep the old value** (usual) | The database keeps the **old committed value** alongside the uncommitted new one, and gives readers the old one until commit |
| **Popularity** | The **default** in Oracle, PostgreSQL, SQL Server and many others |
| **Read uncommitted** | Even weaker: stops dirty writes but **allows dirty reads**. Avoids keeping two versions; may reduce (not prevent) lost updates. |
{: .wrap-first}

<div class="hook" markdown="1">
**Read committed: never read or overwrite uncommitted data.** Writers lock rows; readers get the last committed version. Lost updates and read skew still slip through.
</div>

## 5. Snapshot isolation and MVCC
{: .era-5}

**Read skew** (a **nonrepeatable read**): seeing different parts of the database at different moments. ("Skew" here is a timing anomaly, not Chapter 7's unbalanced workload with hot spots.) It's allowed under read committed, since everything you saw *was* committed when you read it.

<figure class="diagram">
<svg viewBox="0 0 1000 510" role="img" aria-labelledby="c8d2-title c8d2-desc">
<title id="c8d2-title">Read skew, and how MVCC snapshot isolation prevents it</title>
<desc id="c8d2-desc">Top: Asha has two accounts of £500 each. Transaction 21, her balances page, reads account 1 and gets £500. Meanwhile transaction 22 moves £100 from account 2 to account 1 and commits. Transaction 21 then reads account 2. Under read committed it gets £400, so the page totals £900 and £100 seems to have vanished. Under snapshot isolation it gets £500, totalling the correct £1,000. Bottom: what MVCC stores. Account 1 has a £500 version inserted by transaction 5 and deleted by transaction 22, and a £600 version inserted by transaction 22. Account 2 has a £500 version inserted by transaction 5 and deleted by 22, and a £400 version inserted by 22. Transaction 21 started before 22, so it ignores 22's insertions and deletions and sees both £500 versions. Transaction 23, which started after 22 committed, sees £600 and £400.</desc>
<text class="t-title" x="24" y="32">Read skew, and the snapshot that prevents it</text>
<rect class="box-soft" x="24" y="52" width="952" height="182" rx="12"/>
<text class="t-cap" x="44" y="78">ASHA CHECKS HER TWO ACCOUNTS WHILE £100 MOVES BETWEEN THEM</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M250 112H956"/><path d="M250 182H956"/></g>
<text class="t-head" x="44" y="110">Txn 21</text>
<text class="t-sub" x="44" y="129">Asha's balances page</text>
<text class="t-head" x="44" y="180">Txn 22</text>
<text class="t-sub" x="44" y="199">transfer £100</text>
<circle cx="300" cy="112" r="6" style="fill:var(--era-5)"/>
<text class="t-sub" x="300" y="100" text-anchor="middle">reads account 1: £500</text>
<g style="fill:var(--era-5)"><circle cx="400" cy="182" r="6"/><circle cx="540" cy="182" r="6"/><circle cx="660" cy="182" r="6"/></g>
<g class="t-sub" text-anchor="middle"><text x="400" y="206">acct 2 → £400</text><text x="540" y="206">acct 1 → £600</text><text x="660" y="206" style="font-weight:700;fill:#1f2430">commit</text></g>
<circle cx="800" cy="112" r="6" style="fill:var(--era-5)"/>
<text class="t-sub" x="800" y="100" text-anchor="middle">reads account 2</text>
<text class="t-sub" x="800" y="140" text-anchor="middle" style="fill:var(--era-5);font-weight:700">Read committed: £400, total £900 ✗</text>
<text class="t-sub" x="800" y="160" text-anchor="middle" style="fill:#1f2430;font-weight:700">Snapshot isolation: £500, total £1,000 ✓</text>
<rect class="box-soft" x="24" y="250" width="952" height="242" rx="12"/>
<text class="t-cap" x="44" y="278">WHAT MVCC STORES (POSTGRESQL STYLE), AND WHO SEES WHICH VERSION</text>
<g class="t-cap" style="font-size:11px"><text x="44" y="310">ACCOUNT</text><text x="164" y="310">BALANCE</text><text x="284" y="310">INSERTED BY</text><text x="424" y="310">DELETED BY</text><text x="574" y="310">TXN 21 SEES IT?</text><text x="774" y="310">TXN 23 SEES IT?</text></g>
<path d="M44 320H956" style="stroke:#d5d9e0;stroke-width:1.5"/>
<g class="t-item">
<text x="44" y="346">1</text><text x="164" y="346">£500</text><text x="284" y="346">txn 5</text><text x="424" y="346">txn 22</text>
<text x="44" y="374">1</text><text x="164" y="374">£600</text><text x="284" y="374">txn 22</text><text x="424" y="374">—</text>
<text x="44" y="402">2</text><text x="164" y="402">£500</text><text x="284" y="402">txn 5</text><text x="424" y="402">txn 22</text>
<text x="44" y="430">2</text><text x="164" y="430">£400</text><text x="284" y="430">txn 22</text><text x="424" y="430">—</text>
</g>
<g class="t-item" style="font-weight:700">
<text x="574" y="346" style="fill:var(--era-5)">✓ yes</text><text x="774" y="346" style="fill:#8a93a3">✗ no</text>
<text x="574" y="374" style="fill:#8a93a3">✗ no</text><text x="774" y="374" style="fill:var(--era-5)">✓ yes</text>
<text x="574" y="402" style="fill:var(--era-5)">✓ yes</text><text x="774" y="402" style="fill:#8a93a3">✗ no</text>
<text x="574" y="430" style="fill:#8a93a3">✗ no</text><text x="774" y="430" style="fill:var(--era-5)">✓ yes</text>
</g>
<text class="t-sub" x="44" y="462">Txn 21 started before txn 22, so 22's insertions and deletions stay invisible to it, even after 22 commits.</text>
<text class="t-sub" x="44" y="482">Txn 23 started after 22 committed, so it sees the new versions. An update is a delete plus an insert.</text>
</svg>
</figure>

A few seconds of read skew on a balances page is harmless. It isn't for:

| Case | Why |
|---|---|
| **Backups** | Copying a large database takes hours while writes continue; a backup mixing old and new parts makes inconsistencies (vanished money) **permanent** on restore |
| **Analytical queries and integrity checks** | Scanning much of the database while it changes gives **nonsense** |
{: .wrap-first}

**Snapshot isolation:** each transaction reads from a **consistent snapshot**: everything committed when it **started**, nothing later. A boon for long read-only queries. Supported in variants by PostgreSQL, MySQL/InnoDB, Oracle, SQL Server and more; **Oracle, TiDB and Aurora DSQL** make it their **highest** level, and cloud warehouses like **BigQuery** use it for point-in-time analytics.

### Multiversion concurrency control (MVCC)

- Writes still take **write locks** (no dirty writes), but **reads take no locks**. The key principle: **readers never block writers, and writers never block readers.**
- The database keeps **several committed versions** of each row, because different transactions may need different moments: **multiversion concurrency control**.
- **PostgreSQL's way:** every transaction gets an always-increasing **transaction ID (txid)**; each row version has **`inserted_by`** and **`deleted_by`** txids. A delete just sets `deleted_by`; an **update = delete + insert**. A **garbage collection** process removes versions no transaction can see any more. (PostgreSQL txids are **32-bit** and wrap after about 4 billion; the **vacuum** process keeps that from harming data.)
- All versions live in the same **heap**, linked newest-to-oldest or the other way so queries can walk them.
- A **long-running** transaction can keep reading versions that others overwrote long ago. Never updating in place, only adding versions, is what makes a consistent snapshot cheap.

**Visibility rules** (how a reader sees a consistent snapshot):

| Writes made by… | Visible? |
|---|---|
| Transactions **in progress** when the reader started (even if they commit later) | **Ignored** |
| Transactions with a **later txid** (started after the reader) | **Ignored**, committed or not |
| **Aborted** transactions | **Ignored** (so aborted rows can be cleaned up later, not immediately) |
| Everything else | **Visible** |
{: .wrap-first}

Put simply, a row version is visible if its **inserter had committed** when the reader started, and it's **not deleted** or its **deleter hadn't committed** by then.

The rules in a few lines of Python, replaying the diagram above. This is a model of the rules, not how PostgreSQL stores them, and it was run to produce the output shown:

```python
def snapshot(reader, in_progress, aborted):
    """Return a test: did txid's work count as committed when `reader` started?"""
    def done_before(txid):
        return (txid is not None and txid < reader          # rule 2: later txids are ignored
                and txid not in in_progress                  # rule 1: in progress at our start
                and txid not in aborted)                     # rule 3: aborted work never counts
    return done_before

def visible(version, done_before):
    inserted_by, deleted_by = version
    return done_before(inserted_by) and not done_before(deleted_by)

versions = {                                   # (inserted_by, deleted_by)
    "acct 1 £500": (5, 22), "acct 1 £600": (22, None),
    "acct 2 £500": (5, 22), "acct 2 £400": (22, None),
}
readers = {
    "txn 21 (started before 22)":         snapshot(21, in_progress=set(), aborted=set()),
    "txn 23 (started while 22 running)":  snapshot(23, in_progress={22}, aborted=set()),
    "txn 23 (started after 22 committed)": snapshot(23, in_progress=set(), aborted=set()),
    "txn 23 (22 aborted)":                snapshot(23, in_progress=set(), aborted={22}),
}
for name, done_before in readers.items():
    seen = [v for v, ver in versions.items() if visible(ver, done_before)]
    print(f"{name:36} sees {', '.join(seen)}")
```

```text
txn 21 (started before 22)           sees acct 1 £500, acct 2 £500
txn 23 (started while 22 running)    sees acct 1 £500, acct 2 £500
txn 23 (started after 22 committed)  sees acct 1 £600, acct 2 £400
txn 23 (22 aborted)                  sees acct 1 £500, acct 2 £500
```

### Indexes and snapshot isolation

| Approach | How it works |
|---|---|
| **Index points at row versions** | Each entry points to one version (oldest or newest), which links to the next; queries walk versions to find a visible match. GC removes index entries along with dead versions. PostgreSQL skips index updates when versions fit on the same page; some databases store only **differences** between versions. |
| **Immutable (copy-on-write) B-trees** | CouchDB, Datomic, LMDB: a write copies changed pages and their parents up to a **new root**; unchanged pages are shared. **Each root is a consistent snapshot**, so no txid filtering is needed, but compaction and GC still are. |
{: .wrap-first}

### The naming mess

| Database | Its name for snapshot isolation (or not) |
|---|---|
| **PostgreSQL** | "Repeatable read" means snapshot isolation |
| **Oracle** | "Serializable" means snapshot isolation |
| **MySQL** | "Repeatable read" means MVCC **weaker** than snapshot isolation |
| **IBM Db2** | "Repeatable read" means **serializability** |
{: .wrap-first}

Why: the **SQL standard** is based on System R's 1975 definitions, before snapshot isolation existed. It defines **repeatable read**, which looks similar, so PostgreSQL uses that name to claim compliance. The standard's definitions are **ambiguous and imprecise**; the research definition of repeatable read isn't met by most implementations, so "**nobody really knows what repeatable read means**".

<div class="hook" markdown="1">
**Snapshot isolation: every transaction reads the database as of its start.** MVCC keeps old versions tagged with transaction IDs, so readers never block writers and vice versa.
</div>

<div class="interview" markdown="1">
If a design has a long report, backup or consistency check running against a live OLTP database, say "snapshot isolation (or a replica's snapshot) so it sees one point in time", and remember to say what isolation level your database actually defaults to, since names vary.
</div>

## 6. Preventing lost updates
{: .era-6}

**Lost update:** two transactions run a **read-modify-write cycle** concurrently, and the second write **clobbers** the first. Examples: incrementing a counter or balance; adding an element to a list inside a JSON document; two people editing a wiki page and each saving the whole page.

| Fix | How | Catch |
|---|---|---|
| **Atomic write operations** | Let the database do the read-modify-write; usually implemented with an **exclusive lock** while it runs, or by running all atomic ops on **one thread**. MongoDB has atomic partial-document updates; Redis atomic data-structure ops. | Not everything fits (free-form text edits need CRDT/OT-style merging, Chapter 6). **ORMs** make it easy to write unsafe read-modify-write code by accident. |
| **Explicit locking** | `SELECT … FOR UPDATE` locks the rows you're about to change; others wait | Easy to **forget a lock**; locking several objects risks **deadlock** (databases detect it and abort one; retry it) |
| **Automatic detection** | Let cycles run in parallel; the database **detects a lost update and aborts** one, which then retries. Efficient alongside snapshot isolation: **PostgreSQL repeatable read, Oracle serializable, SQL Server snapshot** do it; **MySQL/InnoDB repeatable read doesn't** (so by some definitions it isn't snapshot isolation). | You must **retry** aborts, but app code needs no special features, so it's less error-prone |
| **Conditional writes** (compare-and-set) | Update only if the value is still what you read; if not, it has no effect and you retry. Often uses a **version column**: **optimistic locking**. | Check whether it took effect. Under MVCC, many implementations let the `WHERE` clause of `UPDATE`/`DELETE` see other transactions' newer writes, an exception to the visibility rules; whether this is safe depends on the database. |
{: .wrap-first}

```sql
-- Atomic: safe in most relational databases
UPDATE stock SET cups_sold = cups_sold + 1 WHERE branch = 'leeds';

-- Explicit lock: needed when the logic can't be one SQL statement
BEGIN;
SELECT * FROM loyalty_cards WHERE card_id = 881 FOR UPDATE;   -- others wait here
-- ...application checks the reward rules...
UPDATE loyalty_cards SET stamps = 0, free_drinks = free_drinks + 1 WHERE card_id = 881;
COMMIT;

-- Compare-and-set with a version column (optimistic locking)
UPDATE menu_items SET description = 'Oat flat white', version = 4
 WHERE id = 7 AND version = 3;          -- 0 rows updated? Someone got there first: re-read and retry
```

### Lost updates under replication

- Locks and conditional writes assume **one up-to-date copy**. Multi-leader and leaderless databases accept concurrent writes on different nodes and replicate asynchronously, so **those techniques don't apply** (more in Chapter 10's linearizability).
- Instead they keep **siblings** and merge them (Chapter 6). Merging avoids lost updates if operations are **commutative** (any order, same result): incrementing a counter, adding to a set; that's the idea behind **CRDTs**. Conditional writes **can't** be made commutative.
- **LWW**, the default in many replicated databases, **loses updates** by design.

<div class="hook" markdown="1">
**Lost update = two read-modify-writes, one clobbered.** Prefer atomic operations; otherwise lock, let the database detect it, or compare-and-set. Replicated databases need commutative merges instead.
</div>

## 7. Write skew and phantoms
{: .era-7}

A shop must always have **at least one keyholder** rostered to open on Saturday. Asha and Ben are both rostered and both ask to drop the shift at the same moment:

<figure class="diagram">
<svg viewBox="0 0 1000 360" role="img" aria-labelledby="c8d3-title c8d3-desc">
<title id="c8d3-title">Write skew: both keyholders drop the same shift</title>
<desc id="c8d3-desc">Asha and Ben are the two keyholders rostered to open the shop on Saturday. Asha's transaction counts the keyholders on that shift and gets 2. Ben's transaction does the same and also gets 2. Asha takes herself off the shift and commits; Ben takes himself off and commits. The database ends with no keyholder on the shift, breaking the rule. Each transaction wrote a different row, so it is neither a dirty write nor a lost update, and snapshot isolation does not catch it. Run one after the other, the second would have seen one keyholder and refused.</desc>
<defs><marker id="c8d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Nobody left to open the shop</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M170 100H760"/><path d="M170 180H760"/><path d="M170 260H760"/></g>
<text class="t-head" x="24" y="98">Asha</text><text class="t-sub" x="24" y="117">her transaction</text>
<text class="t-head" x="24" y="185">Database</text>
<text class="t-head" x="24" y="258">Ben</text><text class="t-sub" x="24" y="277">his transaction</text>
<path class="wire" d="M230 176V106" marker-end="url(#c8d3-arrow)"/>
<text class="t-sub" x="238" y="140">keyholders on Sat: 2</text>
<path class="wire" d="M300 184V254" marker-end="url(#c8d3-arrow)"/>
<text class="t-sub" x="308" y="226">keyholders on Sat: 2</text>
<path class="wire" d="M470 104V174" marker-end="url(#c8d3-arrow)"/>
<text class="t-sub" x="478" y="140">Asha off shift · commit</text>
<path class="wire" d="M560 256V186" marker-end="url(#c8d3-arrow)"/>
<text class="t-sub" x="568" y="226">Ben off shift · commit</text>
<circle cx="680" cy="180" r="6" style="fill:var(--era-7)"/>
<text class="t-sub" x="680" y="166" text-anchor="middle" style="fill:var(--era-7);font-weight:700">0 keyholders ✗</text>
<rect class="box-soft" x="790" y="60" width="186" height="230" rx="12"/>
<text class="t-head" x="808" y="90" style="fill:var(--era-7)">Write skew</text>
<text class="t-sub" x="808" y="116">Same rows read,</text>
<text class="t-sub" x="808" y="136">different rows written.</text>
<text class="t-sub" x="808" y="164">Not a dirty write,</text>
<text class="t-sub" x="808" y="184">not a lost update.</text>
<text class="t-sub" x="808" y="212">Snapshot isolation</text>
<text class="t-sub" x="808" y="232">doesn't catch it;</text>
<text class="t-sub" x="808" y="252">serializable does.</text>
<text class="t-sub" x="24" y="330">Run one after the other, the second transaction would have seen 1 keyholder and refused.</text>
</svg>
</figure>

**Write skew:** two transactions **read the same objects**, then each updates **some** of them (possibly different ones), and together they break a rule that each checked. It's a **generalisation of lost updates**; when both update the same object you get a dirty write or lost update instead.

| Defence | Works for write skew? |
|---|---|
| **Atomic single-object operations** | No: several objects are involved |
| **Automatic lost-update detection** | No: PostgreSQL repeatable read, MySQL/InnoDB repeatable read, Oracle serializable and SQL Server snapshot **don't detect write skew** |
| **Constraints** | Only if the database supports multi-object constraints (most don't; triggers or materialised views sometimes can) |
| **Lock the rows you read** (`SELECT … FOR UPDATE`) | Yes, **if those rows exist**: the second-best option |
| **Serializable isolation** | Yes: the real fix |
{: .wrap-first}

```sql
BEGIN;
SELECT * FROM rota WHERE shift_id = 42 AND keyholder = true FOR UPDATE;   -- lock what the decision depends on
-- application: at least 2 rows? then it's safe to drop one
UPDATE rota SET keyholder = false WHERE shift_id = 42 AND name = 'Asha';
COMMIT;
```

### More write skew

| Scenario | The check | The fix that works |
|---|---|---|
| **Table reservations** | No overlapping booking for table 4, 12:00–13:00? Then insert one | Serializable isolation |
| **Multiplayer game** | Locking one piece stops two players moving it, but not **two pieces onto one square** | A uniqueness constraint if it fits, otherwise serializable |
| **Claiming a username** | Name free? Then create the account | A **uniqueness constraint**: the second insert aborts |
| **Double-spending** | Insert a tentative spend, check the sum is still positive | Serializable isolation |
{: .wrap-first}

```sql
-- Not safe under snapshot isolation: two of these can run concurrently and both insert
BEGIN;
SELECT COUNT(*) FROM reservations
 WHERE table_id = 4 AND ends_at > '2026-12-24 12:00' AND starts_at < '2026-12-24 13:00';
-- if 0:
INSERT INTO reservations (table_id, starts_at, ends_at, guest) VALUES (4, '2026-12-24 12:00', '2026-12-24 13:00', 'Asha');
COMMIT;
```

### Phantoms

The common pattern: (1) a `SELECT` checks a requirement by **searching for rows matching a condition**; (2) the app decides based on the result; (3) it writes, and that write **changes the result of step 1's search**. (The order can vary: write first, then check, then commit or abort.)

- In the keyholder case, the rows written were among the rows read, so **locking them works**.
- In the other four, the check looks for the **absence** of matching rows and the write **adds** one. If the search returns nothing, `SELECT FOR UPDATE` has **nothing to lock**.
- **Phantom:** a write in one transaction **changes the result of another transaction's search query**. Snapshot isolation stops phantoms in **read-only** queries, but in read-write transactions they cause tricky write skew. ORM-generated SQL is prone to it too.

**Materialising conflicts:** create a lock object that wouldn't otherwise exist, e.g. a `table_slots` table with one row per table per 15 minutes for the next six months. A booking first locks the matching slot rows (`SELECT FOR UPDATE`), then checks and inserts. The phantom becomes an ordinary **lock conflict on real rows**. But it's hard and error-prone, and leaks concurrency control into the data model: a **last resort**; prefer serializable isolation.

<div class="hook" markdown="1">
**Write skew: check, decide, write, but the check is stale by commit.** If the check looks for rows that don't exist yet (a phantom), there's nothing to lock, so use serializable isolation.
</div>

## 8. Serializability
{: .era-8}

The sad situation with weak isolation: levels are **hard to understand and inconsistently implemented**; you can't easily tell from the code whether it's safe at a given level; and there are **no good tools** to find races (static analysis exists in research only, and tests rarely hit the timing). Researchers' answer since the 1970s: **use serializable isolation**, the strongest level: the result equals running them **serially**, in **some serial order**, so if each transaction is correct alone, they're correct together. **All race conditions prevented.**

Three ways to implement it:

### Actual serial execution

Run **one transaction at a time on one thread**. Feasible only since the 2000s, because:

| What changed | Why it matters |
|---|---|
| **RAM got cheap** | The active dataset fits **in memory** (Chapter 4), so transactions don't wait for disk |
| **OLTP transactions are short** | Few reads and writes each; long analytical queries are read-only and can use a **snapshot** outside the serial loop |
{: .wrap-first}

Used by **VoltDB/H-Store, Redis, Datomic**. It can beat concurrent systems by avoiding lock overhead, but throughput is **one CPU core**.

**Stored procedures, not interactive transactions:**

- Early databases imagined a whole user flow (searching flights, choosing seats, paying) as one transaction, but **humans are slow**; databases can't hold huge numbers of idle transactions. So web apps commit **within one HTTP request**.
- Even so, the usual **interactive** style (query, think, query again) spends most of its time on **network round trips** between app and database. With one thread, throughput would be dreadful.
- So serial systems allow only **single-statement** transactions or **stored procedures**: the whole transaction is sent ahead of time and runs with no network or disk waits.

<figure class="diagram">
<svg viewBox="0 0 1000 310" role="img" aria-labelledby="c8d6-title c8d6-desc">
<title id="c8d6-title">Interactive transaction versus stored procedure</title>
<desc id="c8d6-desc">Left, an interactive transaction: the application sends a SELECT to count keyholders and waits for the result, decides, sends an UPDATE and waits, then sends COMMIT and waits. That is three network round trips, and with only one thread the database would sit idle between them. Right, a stored procedure: the application makes one call, drop_shift for Ben on shift 42. The database runs the whole transaction in memory with no network or disk waits and replies once.</desc>
<defs><marker id="c8d6-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Why serial execution needs stored procedures</text>
<rect class="box-soft" x="24" y="52" width="466" height="240" rx="12"/>
<rect class="box-soft" x="510" y="52" width="466" height="240" rx="12"/>
<text class="t-cap" x="44" y="80" style="fill:var(--era-8)">INTERACTIVE TRANSACTION</text>
<text class="t-cap" x="530" y="80" style="fill:var(--era-8)">STORED PROCEDURE</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M150 120H470"/><path d="M150 190H470"/><path d="M640 120H956"/><path d="M640 190H956"/></g>
<text class="t-head" x="44" y="125">App</text><text class="t-head" x="44" y="195">Database</text>
<text class="t-head" x="530" y="125">App</text><text class="t-head" x="530" y="195">Database</text>
<g class="wire">
<path d="M170 124L198 184" marker-end="url(#c8d6-arrow)"/><path d="M202 186L230 126" marker-end="url(#c8d6-arrow)"/>
<path d="M270 124L298 184" marker-end="url(#c8d6-arrow)"/><path d="M302 186L330 126" marker-end="url(#c8d6-arrow)"/>
<path d="M370 124L398 184" marker-end="url(#c8d6-arrow)"/><path d="M402 186L430 126" marker-end="url(#c8d6-arrow)"/>
<path d="M670 124L708 184" marker-end="url(#c8d6-arrow)"/><path d="M802 186L840 126" marker-end="url(#c8d6-arrow)"/>
</g>
<g class="t-sub" text-anchor="middle"><text x="200" y="214">SELECT</text><text x="300" y="214">UPDATE</text><text x="400" y="214">COMMIT</text>
<text x="250" y="108">decides</text></g>
<rect x="710" y="182" width="90" height="16" rx="4" style="fill:color-mix(in srgb, var(--era-8) 16%, #fff);stroke:var(--era-8);stroke-width:1.5"/>
<text class="t-sub" x="755" y="218" text-anchor="middle">runs the whole transaction</text>
<text class="t-sub" x="660" y="106">CALL drop_shift('Ben', 42)</text>
<text class="t-sub" x="850" y="106">done</text>
<text class="t-sub" x="44" y="250">Three network round trips. With one thread, the</text>
<text class="t-sub" x="44" y="270">database would sit idle while it waits for each.</text>
<text class="t-sub" x="530" y="250">One call: the transaction runs in memory, with</text>
<text class="t-sub" x="530" y="270">no network or disk waits in the middle.</text>
</svg>
</figure>

| Stored procedures' bad reputation | The modern answer |
|---|---|
| Vendor languages (Oracle **PL/SQL**, SQL Server **T-SQL**, PostgreSQL **PL/pgSQL**) look archaic and lack libraries (standard since 1999 as **SQL/PSM**) | General-purpose languages: **VoltDB** Java or Groovy, **Datomic** Java or Clojure, **Redis** Lua, **MongoDB** JavaScript |
| Code in the database is hard to debug, version, deploy, test and monitor | — |
| A bad procedure can hurt a database **shared** by many app servers | — |
| Running tenants' **untrusted code** inside the database is a security risk | — |
{: .wrap-first}

- **Still useful** when logic can't live elsewhere: e.g. an app exposing its database through a **GraphQL proxy** can put validation in a stored procedure instead of adding a validation service.
- **VoltDB replicates by re-running** each stored procedure on every replica, so procedures must be **deterministic** (special APIs for the current time): **state machine replication** (Chapter 10).

**Sharding serial execution:** give each **CPU core its own shard** and throughput scales **linearly**, if each transaction stays within **one shard**. Cross-shard transactions run the procedure **in lockstep** on every shard involved: **VoltDB reports about 1,000 cross-shard writes/second**, orders of magnitude slower and not improved by more machines. Key-value data shards easily; data with many secondary indexes needs a lot of cross-shard coordination. (Newer research is looking for ways to make multi-shard transactions scale better.)

| Serial execution works when… |
|---|
| Every transaction is **small and fast** (one slow one stalls everything) |
| The active dataset **fits in memory** (touching disk inside the single thread is very slow) |
| Write throughput fits **one core**, or transactions shard without cross-shard coordination |
| Cross-shard transactions are possible but **hard to scale** |
{: .wrap-first}

### Two-phase locking (2PL)

For about **30 years** the only widely used serializability algorithm. Also called **strong strict two-phase locking (SS2PL)**. **2PL is not 2PC**: 2PL gives serializable **isolation**; 2PC gives atomic **commit** across nodes (section 9).

- Many readers may share an object, but **writing needs exclusive access**: a writer waits for earlier **readers**, and a reader waits for an earlier **writer** (no reading the old version). So **writers block readers and readers block writers**, the opposite of snapshot isolation's mantra. In return: protection from **all** races, including lost updates and write skew.
- **Used by** the serializable level in **MySQL/InnoDB** and **SQL Server**, and the repeatable-read level in **Db2**.

| Rule | Detail |
|---|---|
| **The lock** | One lock per object, in **shared** or **exclusive** mode: a **multi-reader single-writer** lock |
| **Read** | Take the object's lock in **shared mode** (many may share it; wait if someone has it exclusively) |
| **Write** | Take it in **exclusive mode** (wait for any other holder) |
| **Read then write** | **Upgrade** shared to exclusive |
| **Hold until the end** | All locks are held until commit or abort. **Phase 1** (growing): acquire while running. **Phase 2** (shrinking): release all at the end. No new locks after releasing one. |
| **Deadlock** | A waits for B and B for A: the database detects it, **aborts one**, and the app retries |
{: .wrap-first}

**Performance is the big downside** (why it hasn't been the default since the 1970s): lock overhead, and mostly **lost concurrency**. A transaction reading a whole table (backup, analytics, integrity check) needs a **shared lock on the table**, waits for all writers, then blocks all writers until it finishes: the table is effectively **read-only for a long time**. Latencies become **unstable** and high percentiles **very slow** under contention; one slow transaction can stall everything (hence transaction timeouts and slow-query monitoring). Deadlocks are **much more frequent** than under lock-based read committed, and each one wastes the aborted transaction's work.

**Phantoms under 2PL:**

| Lock | How it works | Trade-off |
|---|---|---|
| **Predicate lock** | Locks all objects matching a **search condition**, including rows that **don't exist yet**. Readers take it in shared mode; any insert, update or delete whose old **or** new value matches waits. | Prevents all write skew, making 2PL serializable, but **checking many predicates is slow** |
| **Index-range lock** (**index-range locking**, also next-key locking) | Approximates the predicate by locking **more**: e.g. "table 4 at any time" via the `table_id` index entry, or "any table 12:00–13:00" via a time-index range. A conflicting write must touch that part of the index and hits the lock. | Less precise, much cheaper: what most 2PL databases use. **No suitable index?** Fall back to a shared lock on the **whole table** (safe, slow). |
{: .wrap-first}

### Serializable snapshot isolation (SSI)

Full serializability with only a **small penalty** over snapshot isolation. First described in **2008**. Used by **PostgreSQL's serializable level**, SQL Server's **In-Memory OLTP/Hekaton**, **HyPer**, **CockroachDB**, **FoundationDB** and the embedded engine **BadgerDB**.

| Approach | Philosophy | Example |
|---|---|---|
| **Pessimistic** | If anything might go wrong, **wait** until it's safe (like **mutual exclusion** in multithreaded code) | 2PL; serial execution is pessimism to the extreme (an exclusive lock on the whole database or shard, held briefly) |
| **Optimistic** | **Carry on**, and check at commit whether isolation was violated; if so, **abort** and retry | SSI. Bad under **high contention** (many aborts, and retries add load near capacity); better when there's spare capacity and contention is low. **Commutative** atomic operations (concurrent increments, if the counter isn't read in the same transaction) avoid conflicts altogether. |
{: .wrap-first}

SSI = snapshot isolation (all reads from a consistent snapshot) **plus** detection of serialisation conflicts. It targets **decisions based on an outdated premise**: a transaction read something ("two keyholders on shift"), acted on it, and by commit time the premise may be false. The database can't know how the app used a read, so it assumes any changed read may invalidate the transaction's writes. Two cases:

| Case | How SSI detects it |
|---|---|
| **Stale MVCC read** (an uncommitted write existed before the read) | Track when a read **ignored** another transaction's write under MVCC rules. At **commit**, if any ignored write has since committed, **abort**. It waits until commit because a read-only transaction needn't abort, and the other writer might still abort or still be uncommitted. |
| **Write after the read** | Like an index-range lock, but **non-blocking**: record which transactions read which index ranges (or tables). A writer checks for recent readers and **notifies** them: a **tripwire**, not a lock. The first to commit wins; a later committer whose premise was overwritten by a committed write **aborts**. Read-tracking data is kept only until the transaction and all concurrent ones finish. |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 400" role="img" aria-labelledby="c8d4-title c8d4-desc">
<title id="c8d4-title">The keyholder write skew under two-phase locking and under serializable snapshot isolation</title>
<desc id="c8d4-desc">Left, two-phase locking, which is pessimistic. Asha and Ben each read the rota, both taking shared locks on the keyholder rows. Asha asks for an exclusive lock on her row and is blocked by Ben's shared lock; Ben asks for one on his row and is blocked by Asha's. That is a deadlock, so the database aborts Ben. Asha's update goes through and commits. Ben retries, sees one keyholder and stays on. It is safe, but transactions wait on each other. Right, serializable snapshot isolation, which is optimistic. Both read from snapshots with no locks and no waiting; the database notes who read which rows as a tripwire, not a lock. Both update their own rows. Asha commits first, which is fine. When Ben tries to commit, data he read has been changed by a committed transaction, so he is aborted. Ben retries, sees one keyholder and stays on. Nobody waits; a conflict costs an abort and a retry.</desc>
<text class="t-title" x="24" y="32">Same race, two ways to make it serializable</text>
<rect class="box-soft" x="24" y="52" width="466" height="330" rx="12"/>
<rect class="box-soft" x="510" y="52" width="466" height="330" rx="12"/>
<text class="t-head" x="44" y="82" style="fill:var(--era-8)">Two-phase locking (pessimistic)</text>
<text class="t-head" x="530" y="82" style="fill:var(--era-8)">SSI (optimistic)</text>
<g class="t-sub" style="fill:#1f2430">
<text x="44" y="116">1. Asha and Ben each read the rota: both take</text>
<text x="62" y="136">shared locks on the keyholder rows.</text>
<text x="44" y="164">2. Asha asks for an exclusive lock on her row:</text>
<text x="62" y="184">blocked by Ben's shared lock.</text>
<text x="44" y="212">3. Ben asks for one on his row: blocked by Asha's.</text>
<text x="44" y="240" style="fill:var(--era-8);font-weight:700">4. Deadlock: the database aborts Ben.</text>
<text x="44" y="268">5. Asha's update goes through; she commits.</text>
<text x="44" y="296">6. Ben retries, sees 1 keyholder, and stays on.</text>
<text x="530" y="116">1. Both read from snapshots: no locks, no waiting.</text>
<text x="530" y="144">2. The database notes who read which rows</text>
<text x="548" y="164">(a tripwire, not a lock).</text>
<text x="530" y="192">3. Both update their own rows.</text>
<text x="530" y="220">4. Asha commits first: fine.</text>
<text x="530" y="248" style="fill:var(--era-8);font-weight:700">5. Ben tries to commit: data he read was changed</text>
<text x="548" y="268" style="fill:var(--era-8);font-weight:700">by a committed transaction, so he is aborted.</text>
<text x="530" y="296">6. Ben retries, sees 1 keyholder, and stays on.</text>
</g>
<path d="M44 320H470M530 320H956" style="stroke:#d5d9e0;stroke-width:1.5"/>
<text class="t-sub" x="44" y="352" style="font-weight:700;fill:#1f2430">Safe, but transactions wait on each other.</text>
<text class="t-sub" x="530" y="352" style="font-weight:700;fill:#1f2430">Nobody waits; a conflict costs an abort and retry.</text>
</svg>
</figure>

**SSI performance:**

- **Tracking granularity** is a trade-off: precise tracking means fewer needless aborts but more bookkeeping. PostgreSQL uses theory to prove some overwritten reads still serializable, cutting **unnecessary aborts**.
- **vs 2PL:** no waiting on locks; readers and writers don't block each other, so latency is **predictable**, and read-only queries take no locks.
- **vs serial execution:** not limited to one core. **FoundationDB** spreads conflict detection over many machines; transactions can span shards and stay serializable.
- **vs plain snapshot isolation:** some overhead. Opinions differ: some say it's not worth it, others that serializability is now fast enough to drop snapshot isolation.
- **Abort rate** dominates: **read-write transactions must be short** (long read-only ones are fine). Still less sensitive to slow transactions than 2PL or serial execution.

```sql
-- PostgreSQL: SERIALIZABLE uses SSI. Be ready to retry on a serialisation failure.
BEGIN ISOLATION LEVEL SERIALIZABLE;
SELECT COUNT(*) FROM rota WHERE shift_id = 42 AND keyholder = true;
UPDATE rota SET keyholder = false WHERE shift_id = 42 AND name = 'Ben';
COMMIT;   -- may fail with "could not serialize access": run the whole transaction again
```

<div class="hook" markdown="1">
**Serializable three ways: one thread (fast, tiny, in-memory transactions), 2PL (locks, waiting, deadlocks), SSI (snapshots plus conflict checks at commit).**
</div>

<div class="interview" markdown="1">
When a design has an invariant spanning rows (inventory can't go negative, no double-booking, unique handle), name the race (write skew) and the fix: a uniqueness constraint if it fits, `SELECT FOR UPDATE` on existing rows, or serializable isolation with retries. "We use Postgres" alone doesn't answer it, since its default is read committed.
</div>

## 9. Distributed transactions and two-phase commit
{: .era-9}

A **distributed transaction** involves several nodes: several **shards**, or a **global secondary index** on another node. Distributed **concurrency control** is broadly like single-node (serial execution on shards, distributed 2PL, distributed SSI checkers). The new challenge is **atomic commit**.

- With **single-leader replication** a transaction still runs on **one node**, the leader; followers just apply its log of committed writes. "Distributed" means **several nodes take part in the same transaction**.
- **On one node**, the storage engine makes commit atomic: write the transaction's data durably (e.g. WAL), then append a **commit record**. After a crash, the commit record decides. **Order matters: data first, then commit record**, so one disk controller decides the instant of commit.
- **On several nodes**, just sending "commit" to each fails: one node hits a **constraint violation**, a request is **lost** and times out, a node **crashes** before its commit record is written.
- Once committed on one node, it **can't be retracted**: others may already have read it (read committed or stronger). Needed: **all commit or all abort**, the **atomic commitment problem**.

### Two-phase commit (2PC)

A classic algorithm, used inside some databases and offered to applications as **XA transactions** (e.g. via the Java Transaction API) or **WS-AtomicTransaction** for SOAP. It adds a **coordinator** (transaction manager): often a library inside the application process (e.g. a Java EE container), or a separate service; examples **Narayana, JOTM, BTM, MSDTC**. The databases are **participants**.

<figure class="diagram">
<svg viewBox="0 0 1000 440" role="img" aria-labelledby="c8d5-title c8d5-desc">
<title id="c8d5-title">Two-phase commit, and where it can get stuck</title>
<desc id="c8d5-desc">Three lanes: coordinator, database 1 and database 2. Phase 1, prepare: the coordinator sends a prepare request to both databases, and each replies yes. Voting yes means a database has made sure it can commit under all circumstances and gives up the right to abort. Then comes the commit point: the coordinator writes its decision to its log on disk. Phase 2, commit: the coordinator sends commit to both databases, retrying forever if needed, and they commit. Below: if the coordinator crashes after the commit point but before telling database 1, database 1 is in doubt. It cannot commit or abort on its own, and keeps its locks until the coordinator recovers and reads its log.</desc>
<defs><marker id="c8d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Two-phase commit</text>
<path d="M230 70H450M230 70V78M450 70V78M530 70H760M530 70V78M760 70V78" style="stroke:var(--era-9);stroke-width:1.5;fill:none"/>
<text class="t-cap" x="340" y="62" text-anchor="middle" style="fill:var(--era-9)">PHASE 1 · PREPARE</text>
<text class="t-cap" x="645" y="62" text-anchor="middle" style="fill:var(--era-9)">PHASE 2 · COMMIT</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M180 110H960"/><path d="M180 200H960"/><path d="M180 290H960"/></g>
<text class="t-head" x="24" y="115">Coordinator</text>
<text class="t-head" x="24" y="205">Database 1</text>
<text class="t-head" x="24" y="295">Database 2</text>
<path class="wire" d="M240 114L296 194" marker-end="url(#c8d5-arrow)"/>
<path class="wire" d="M240 114L326 284" marker-end="url(#c8d5-arrow)"/>
<text class="t-sub" x="244" y="140" text-anchor="end">prepare</text>
<path class="wire" d="M306 196L366 116" marker-end="url(#c8d5-arrow)"/>
<path class="wire" d="M336 286L406 116" marker-end="url(#c8d5-arrow)"/>
<text class="t-sub" x="354" y="166">yes</text>
<text class="t-sub" x="386" y="236">yes</text>
<text class="t-sub" x="250" y="320" style="fill:var(--era-9);font-weight:700">voting yes = can definitely commit;</text>
<text class="t-sub" x="250" y="340" style="fill:var(--era-9);font-weight:700">gives up the right to abort</text>
<rect x="452" y="96" width="64" height="28" rx="6" style="fill:color-mix(in srgb, var(--era-9) 16%, #fff);stroke:var(--era-9);stroke-width:2"/>
<text class="t-sub" x="484" y="115" text-anchor="middle" style="fill:var(--era-9);font-weight:700">log</text>
<text class="t-sub" x="484" y="146" text-anchor="middle" style="fill:var(--era-9);font-weight:700">commit point</text>
<text class="t-sub" x="484" y="164" text-anchor="middle">decision on disk</text>
<path class="wire" d="M540 114L626 194" marker-end="url(#c8d5-arrow)"/>
<path class="wire" d="M540 114L676 284" marker-end="url(#c8d5-arrow)"/>
<text class="t-sub" x="600" y="146">commit</text>
<g style="fill:var(--era-9)"><circle cx="632" cy="200" r="6"/><circle cx="682" cy="290" r="6"/></g>
<text class="t-sub" x="646" y="224">commits</text>
<text class="t-sub" x="696" y="314">commits</text>
<text class="t-sub" x="780" y="140">retries forever until</text>
<text class="t-sub" x="780" y="160">every participant has it</text>
<rect class="box" x="24" y="364" width="952" height="64" rx="10"/>
<text class="t-head" x="44" y="390">If the coordinator crashes after the commit point, before telling database 1</text>
<text class="t-sub" x="44" y="414">Database 1 is in doubt: it can't commit or abort alone, and keeps its locks until the coordinator recovers and reads its log.</text>
</svg>
</figure>

**Why it works: a system of promises.**

1. The app gets a **globally unique transaction ID** from the coordinator.
2. It runs a normal single-node transaction on each participant, tagged with that ID. Any failure so far → anyone can abort.
3. Ready to commit, the coordinator sends **prepare** to every participant. Any failure or timeout → abort everywhere.
4. A participant answering **yes** has made sure it can **definitely commit**: data on disk (a crash, power cut or full disk is no excuse later), constraints and conflicts checked. It **surrenders the right to abort**, without committing yet.
5. With every reply in, the coordinator decides (commit only if **all** said yes) and **writes the decision to its log on disk**: the **commit point**.
6. It sends the decision to everyone and **retries forever** until each has it. A participant that crashed commits when it recovers; having voted yes, it can't refuse.

**Two points of no return:** a participant's **yes**, and the coordinator's **decision**. (A single node merges both into writing one commit record.) The book's analogy is a **wedding**: once you've said "I do", fainting before the pronouncement doesn't undo it; you ask the officiant afterwards.

### When the coordinator fails

- Before sending prepare: participants can safely abort.
- After a participant votes yes: it must **wait** for the decision. Its transaction is **in doubt** (uncertain). A timeout doesn't help: aborting might contradict a participant that already committed, and committing might contradict one that aborted. Participants could compare notes, but 2PC doesn't do that.
- The only way forward: the **coordinator recovers** and reads its log; anything without a commit record is aborted. So 2PC's commit point is really **a single-node atomic commit on the coordinator**.
- **Coordinator's disk lost?** An administrator must decide manually. Lose just the **tail** of its log, and it may abort transactions that were already committed, breaking atomicity.

| Term | What it means |
|---|---|
| **Blocking** atomic commit | 2PC can get **stuck** waiting for the coordinator |
| **Three-phase commit (3PC)** | A nonblocking alternative that assumes **bounded network delay and response times**; with real-world unbounded delays and pauses (Chapter 9) it **can't guarantee atomicity** |
| **Better in practice** | Replace the single coordinator with a **fault-tolerant consensus** protocol (Chapter 10) |
{: .wrap-first}

### Distributed transactions across different systems

Distributed transactions have a **mixed reputation**: important safety, but blamed for operational problems, poor performance and over-promising; **many cloud services don't offer them**. Much of 2PC's cost is **extra fsyncs** and **extra network round trips**.

| Kind | What it is | How well it works |
|---|---|---|
| **Database-internal** | All participants run the **same database software**: YugabyteDB, TiDB, FoundationDB, Spanner, VoltDB, Cassandra, MySQL Cluster's NDB | Often **quite well**: free to use any protocol and optimisation |
| **Heterogeneous** | Participants are **different technologies**: two vendors' databases, or a database plus a **message broker** | Much harder |
{: .wrap-first}

**Exactly-once message processing** via a heterogeneous transaction: acknowledge a message to the broker **if and only if** the database transaction that processed it commits. If either fails, both abort and the broker redelivers; effectively processed **exactly once** (**exactly-once semantics**). It only works if **every** affected system speaks the same atomic commit protocol; an email server that doesn't could send the email twice.

**X/Open XA** (**eXtended Architecture**, 1991): the standard for 2PC across technologies.

| Aspect | Detail |
|---|---|
| **Support** | Databases: PostgreSQL, MySQL, Db2, SQL Server, Oracle. Brokers: ActiveMQ, HornetQ, MSMQ, IBM MQ. |
| **What it is** | Not a network protocol: a **C API** to a transaction coordinator. In Java EE: the **Java Transaction API (JTA)**, supported by JDBC and JMS drivers. |
| **How it works** | XA-aware drivers tell the participant when an operation is part of a distributed transaction and expose **prepare/commit/abort callbacks**; the coordinator, usually a **library in the application process**, tracks participants and logs decisions on **local disk** |
| **App server dies** | The coordinator dies with it; prepared participants are **in doubt** until that server restarts and reads the log. The database **can't contact the coordinator** itself; everything goes via the client library. |
{: .wrap-first}

| Problem | Why it hurts |
|---|---|
| **Locks held while in doubt** | Row locks (and 2PL shared locks) stay held until the outcome is known: a 20-minute coordinator restart means 20 minutes of locks; a lost log means **forever**. Other transactions touching those rows block, so much of the app can go down. |
| **Orphaned in-doubt transactions** | The coordinator can't decide (log lost or corrupted by a bug); they hold locks **even across database restarts** (correct 2PC must), until an administrator inspects each participant and applies the outcome by hand, usually mid-outage |
| **Heuristic decisions** | An emergency escape: a participant decides alone. "Heuristic" is a euphemism for **probably breaking atomicity**: for catastrophes only. |
| **Single point of failure** | The coordinator, and its local log is now as critical as the databases. Even a replicated coordinator talks to participants only **through the application code**, which becomes the single point of failure (fixing that would mean replicated or restartable app code, a bit like durable execution; no tools do it). |
| **Lowest common denominator** | Can't detect **deadlocks across systems**, and doesn't work with **SSI** (no protocol to share conflicts) |
{: .wrap-first}

### Database-internal distributed transactions

A defining feature of **NewSQL** (CockroachDB, TiDB, Spanner, FoundationDB, YugabyteDB); **Kafka** has internal transactions too. Many use 2PC across shards without XA's problems, because they needn't interoperate:

| Fix | Effect |
|---|---|
| **Replicate the coordinator** with automatic failover | No single point of failure |
| **Coordinator and shards talk directly** | No application code in the middle |
| **Replicate the shards** | Fewer aborts caused by one shard's fault |
| **Pair atomic commit with distributed concurrency control** | Cross-shard **deadlock detection** and **consistent reads** |
{: .wrap-first}

Consensus algorithms (Chapter 10) replicate both the coordinator and the shards, failing over automatically. Across shards, **snapshot isolation** and **SSI** are both possible.

### Exactly-once without distributed transactions

You don't need atomic commit across broker and database. Using only a **database transaction** and a table of processed **message IDs**:

```python
# Sketch: db and broker stand for your database and message broker clients.
def handle(msg):
    with db.transaction():
        first_time = db.execute(
            "INSERT INTO processed_messages (msg_id) VALUES (%s) ON CONFLICT DO NOTHING",
            [msg.id]).rowcount == 1          # unique msg_id: a concurrent duplicate waits, then no-ops
        if first_time:
            record_order(db, msg.body)       # the real work, in the same transaction
    broker.ack(msg)                          # only after the commit (or if already processed)
    # Later, in a separate transaction, the msg_id row can be deleted.
```

| Crash point | What happens |
|---|---|
| **Before the commit** | Transaction aborts; the broker redelivers; processing runs again |
| **After commit, before ack** | Redelivered, but the message ID is found, so it's acknowledged and dropped |
| **After ack, before deleting the ID** | A harmless leftover row |
| **Retry while the first attempt is still running** | The **uniqueness constraint** stops two transactions inserting the same ID |
{: .wrap-first}

Recording the ID makes processing **idempotent**, so retries don't duplicate effects. Kafka Streams uses a similar idea (Chapter 12). Internal distributed transactions still help this pattern scale, e.g. message IDs on one shard and the data on others.

<div class="hook" markdown="1">
**2PC: participants promise (prepare), the coordinator decides (commit point), then nobody can back out.** Inside one database it works well; across different systems (XA) a crashed coordinator leaves locks stuck in doubt. For exactly-once, store message IDs instead.
</div>

<div class="interview" markdown="1">
When a flow spans a database and a queue (or two services), don't reach for XA. Say: idempotent consumers keyed by message ID, writes and the ID record in one local transaction, acknowledge after commit. If one database must span shards, name a NewSQL database whose internal 2PC runs on consensus.
</div>

## 10. Summary
{: .era-10}

Transactions are an **abstraction** that lets the app pretend certain concurrency problems and hardware and software faults don't exist: many errors become **one abort**, and the app retries. Apps with very simple access (one record at a time) can manage without them; for anything more complex they **massively reduce** the error cases to consider, e.g. denormalised data drifting out of sync.

| Isolation level | Dirty reads | Read skew | Phantom reads | Lost updates | Write skew |
|---|---|---|---|---|---|
| **Read uncommitted** | ✗ Possible | ✗ Possible | ✗ Possible | ✗ Possible | ✗ Possible |
| **Read committed** | ✓ Prevented | ✗ Possible | ✗ Possible | ✗ Possible | ✗ Possible |
| **Snapshot isolation** | ✓ Prevented | ✓ Prevented | ✓ Prevented | ? Depends | ✗ Possible |
| **Serializable** | ✓ Prevented | ✓ Prevented | ✓ Prevented | ✓ Prevented | ✓ Prevented |
{: .wrap-first}

| Anomaly | What it is | Prevented by |
|---|---|---|
| **Dirty read** | Reading another client's **uncommitted** writes | Read committed and stronger |
| **Dirty write** | Overwriting another client's **uncommitted** write | Almost every implementation (so not in the table above) |
| **Read skew** (some cases are **nonrepeatable reads**) | Seeing parts of the database at **different moments** | Snapshot isolation, usually via MVCC |
| **Phantom read** | Another client's write changes the result of your **search** | Snapshot isolation for simple cases; with write skew, special measures such as **index-range locks** |
| **Lost update** | Two read-modify-writes; one **clobbers** the other | Some snapshot isolation implementations automatically; otherwise a manual lock (`SELECT FOR UPDATE`) |
| **Write skew** | A decision based on a read whose **premise is no longer true** by the write | **Only serializable isolation** |
{: .wrap-first}

### Which fix for which race

Not from the book as a table: the chapter's advice gathered in one place.

| Situation | Reach for | Why |
|---|---|---|
| **Incrementing a counter or balance** | An atomic `UPDATE … SET n = n + 1` | No read-modify-write in app code at all |
| **Read-modify-write with app logic on one row** | `SELECT … FOR UPDATE`, or compare-and-set on a version column | The lock queues the cycles; compare-and-set detects a clash and retries |
| **Unique value** (username, seat number) | A **uniqueness constraint** | The second insert aborts, at any isolation level |
| **Rule across rows that exist** (keyholders on a shift) | `SELECT … FOR UPDATE` on the rows the decision reads, or serializable | Locks exactly what the premise depends on |
| **Check for absence** (no overlapping booking, no overspend) | **Serializable** (SSI, or 2PL with index-range locks); materialised conflicts as a last resort | A phantom: there's no row to lock |
| **Long report, backup or integrity check on live data** | **Snapshot isolation** | One point in time, without blocking writers |
| **Multi-leader or leaderless replicas** | **Commutative merges** (CRDTs); avoid LWW | There's no single copy to lock or compare |
| **Consume a message and write to a database exactly once** | A **message-ID table** in the same database transaction | Idempotent processing without XA |
| **One transaction across shards of one database** | A database with **internal distributed transactions** | 2PC on a replicated coordinator avoids XA's problems |
{: .wrap-first}

| Serializable implementation | Summary |
|---|---|
| **Actual serial execution** | Simple and effective if transactions are very fast (stored procedures) and throughput fits one core or shards cleanly |
| **Two-phase locking** | The standard for decades; many avoid it for its **poor performance** |
| **Serializable snapshot isolation** | Newer, **optimistic**: transactions don't block; checked at commit and aborted if not serializable |
{: .wrap-first}

- **Atomic commit across nodes:** 2PC works well when all nodes run the **same database**; across technologies (**XA**) it's fragile, sensitive to coordinator and application faults, and interacts poorly with concurrency control. **Idempotence** gives exactly-once semantics without it.
- The examples were relational, but transactions are valuable **whatever the data model**.

<div class="hook" markdown="1">
**Weak isolation trades races for speed; serializable removes races at a cost; 2PC makes many nodes commit as one, at the price of waiting on the coordinator.**
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| ACID atomicity vs multithreaded atomicity | All-or-nothing on faults (abortability) **vs** no other thread can see a half-done operation |
| Atomicity vs isolation | What happens on a fault mid-transaction **vs** what happens when transactions run concurrently |
| ACID consistency vs replica consistency | Application invariants hold **vs** replicas agree |
| ACID vs BASE | Specific (if loosely implemented) guarantees **vs** basically "not ACID" |
| Commit vs abort (rollback) | All writes take effect **vs** none do |
| Dirty read vs dirty write | Reading uncommitted data **vs** overwriting uncommitted data |
| Dirty write vs lost update | Overwriting a value whose transaction hasn't committed **vs** overwriting a committed value without seeing it |
| Lost update vs write skew | Two read-modify-writes on the **same** object **vs** reads of shared data, writes to **different** objects |
| Read skew vs write skew | Seeing an inconsistent mix of moments **vs** acting on a premise that has changed |
| Read skew vs hot-spot skew | A timing anomaly (this chapter) **vs** unbalanced load across shards (Chapter 7) |
| Phantom vs stale read | A write changes which rows **match a search** **vs** a row's value changed after you read it |
| Read committed vs snapshot isolation | Each read sees the latest committed data **vs** the whole transaction sees one snapshot from its start |
| Snapshot isolation vs repeatable read | A well-defined MVCC level **vs** an SQL-standard name meaning different things per database |
| Snapshot isolation vs serializable | Prevents read skew, maybe lost updates **vs** prevents everything, including write skew |
| MVCC vs copy-on-write B-tree | Row versions tagged with txids, filtered by visibility rules **vs** a new tree root per write, each root a snapshot |
| Atomic operation vs compare-and-set | The database does the read-modify-write **vs** write only if the value is unchanged, else retry |
| Explicit locking vs automatic lost-update detection | The app takes `FOR UPDATE` locks **vs** the database aborts a clobbering transaction |
| Predicate lock vs index-range lock | Locks exactly the rows matching a condition (slow to check) **vs** locks a broader index range (cheap, coarser) |
| Pessimistic vs optimistic concurrency control | Wait until safe (2PL) **vs** proceed and abort at commit if unsafe (SSI) |
| 2PL vs 2PC | Locking for serializable isolation **vs** a protocol for atomic commit across nodes |
| Interactive transaction vs stored procedure | Statements sent one at a time over the network **vs** the whole transaction sent ahead and run in the database |
| Database-internal vs heterogeneous distributed transactions | Same software everywhere, any protocol **vs** different systems via XA's lowest common denominator |
| In doubt vs aborted | Voted yes, waiting for the coordinator's decision **vs** definitely rolled back |
| 2PC vs 3PC | Blocking but works with real networks **vs** nonblocking only if delays are bounded |
| Exactly-once via XA vs via message IDs | Atomic commit across broker and database **vs** idempotent processing in one database transaction |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| What does a transaction let an application ignore? | Partial failures and certain concurrency issues: if it aborts, nothing changed, so it can retry. |
| What did NewSQL databases show? | That transactions scale: sharding plus consensus gives ACID at large volume and throughput. |
| Why might "abortability" be a better name than atomicity? | The defining feature is discarding all of a transaction's writes when a fault stops it partway. |
| Why is the C in ACID mostly the application's responsibility? | The database only enforces declared constraints; other invariants depend on the app writing correct transactions. |
| What does Oracle's "serializable" actually provide? | Snapshot isolation, which is weaker than serializability. |
| Give three reasons disks and replication still don't guarantee durability. | Any three of: correlated faults; async replication losing recent writes; broken fsync or firmware; engine/filesystem bugs; silent corruption; SSD bad blocks; worn SSDs losing data unpowered. |
| How do relational databases decide which statements belong to a transaction? | Everything between BEGIN and COMMIT on one client TCP connection. |
| Is a key-value multi-put a transaction? | Not necessarily: it may succeed for some keys and fail for others. |
| Name three situations needing multi-object transactions. | Foreign-key/graph references; denormalised data across documents; secondary indexes. |
| Name three pitfalls of retrying aborted transactions. | Any three of: it may have committed already; retries worsen overload; permanent errors won't go away; external side effects repeat; client crashes lose the write. |
| What two guarantees make read committed? | No dirty reads and no dirty writes. |
| Why don't most databases use read locks to stop dirty reads? | One long write would make many readers wait; instead readers get the old committed value. |
| What is read skew, and why is it dangerous for backups? | Seeing different parts of the database at different moments; a backup mixing them makes inconsistencies permanent. |
| What is the key performance principle of snapshot isolation? | Readers never block writers, and writers never block readers. |
| Which writes does an MVCC snapshot ignore? | Those by transactions in progress at its start, by later transactions, and by aborted ones. |
| How is an update stored in PostgreSQL's MVCC? | As a delete (setting deleted_by) plus an insert of a new version. |
| How do copy-on-write B-trees give snapshots? | Each write creates a new root; each root is a consistent snapshot. |
| Why is "repeatable read" confusing? | It means snapshot isolation in PostgreSQL, weaker MVCC in MySQL, and serializability in Db2. |
| Give four ways to prevent lost updates. | Atomic operations; explicit locks (SELECT FOR UPDATE); automatic detection and abort; compare-and-set. |
| Which popular level doesn't detect lost updates? | MySQL/InnoDB's repeatable read. |
| Why don't locks or compare-and-set work in multi-leader or leaderless databases? | There's no single up-to-date copy; they need commutative merges (CRDTs) instead. |
| What makes the keyholder case write skew rather than a lost update? | The two transactions write different rows after reading the same ones. |
| Why can't SELECT FOR UPDATE stop double-booking a table? | The check looks for rows that don't exist yet, so there's nothing to lock (a phantom). |
| What is materialising conflicts, and why is it a last resort? | Creating lock rows (e.g. table time slots) to lock; it's error-prone and leaks concurrency control into the data model. |
| What two changes made serial execution practical? | Cheap RAM (data in memory) and short OLTP transactions. |
| Why must serial execution use stored procedures? | Interactive transactions would leave the single thread idle waiting for network round trips. |
| Why does VoltDB need deterministic stored procedures? | It replicates by re-running each procedure on every replica. |
| What does "two-phase" mean in 2PL? | Locks are acquired while running (growing) and all released at the end (shrinking). |
| Why does 2PL perform badly? | Lost concurrency: readers and writers block each other, long reads freeze writes, and deadlocks are frequent. |
| What is an index-range lock? | A cheaper approximation of a predicate lock that locks a broader range of an index. |
| What two cases does SSI detect? | Reads that ignored a write that has since committed, and writes that affect earlier reads. |
| Why does SSI wait until commit to abort a stale read? | A read-only transaction needn't abort, and the other writer may still abort or be uncommitted. |
| When does optimistic concurrency control perform badly? | Under high contention, when many transactions abort and retries add load. |
| Why isn't sending "commit" to every node enough? | Some may fail (constraints, lost requests, crashes) while others commit, and commits can't be retracted. |
| What are 2PC's two points of no return? | A participant voting yes, and the coordinator writing its decision. |
| What does "in doubt" mean? | A participant voted yes but hasn't heard the decision, so it must wait holding its locks. |
| Why doesn't 3PC solve 2PC's blocking in practice? | It assumes bounded delays and response times, which real networks don't have. |
| What are heuristic decisions in XA? | A participant deciding alone to commit or abort; a euphemism for probably breaking atomicity. |
| Why do database-internal distributed transactions work better than XA? | Replicated coordinators, direct communication with shards, replicated shards, and integrated concurrency control. |
| How do you get exactly-once processing without XA? | Record each message ID in the same database transaction as the work, then acknowledge after commit. |
| When can two transactions never race? | When they touch different data, or when both are read-only. |
| In single-leader replication, where does a transaction run? | Only on the leader; followers apply its log of committed writes. |
| Why does one slow transaction hurt serial execution so much? | There's a single thread, so it stalls every other transaction. |
| What does 2PL do when no index fits a range lock? | Takes a shared lock on the whole table: safe but slow. |
| Why does a 20-minute coordinator restart hurt unrelated requests? | In-doubt participants keep their row locks, so anything touching those rows is blocked. |
| What argument opens the chapter, from the Spanner team? | Better to give programmers transactions and fix overuse bottlenecks when they arise than always code around their absence. |
| How does a uniqueness constraint protect the message-ID approach? | If a retry starts before the first attempt has aborted, only one can insert the ID. |
{: .wrap-first}

## Where Chapter 8 points next
{: .era-none}

| Idea from Chapter 8 | Chapter |
|---|---|
| Unbounded network delays and process pauses (why 3PC fails) | 9. The Trouble with Distributed Systems |
| Linearizability; consensus to replicate the 2PC coordinator; state machine replication; CAP's "consistency" | 10. Consistency and Consensus |
| Exactly-once semantics in stream processing; keeping different systems consistent without XA | 12. Stream Processing |
| Alternatives to multi-object transactions; scalable conflict handling | 13. A Philosophy of Streaming Systems |
{: .wrap-first}
