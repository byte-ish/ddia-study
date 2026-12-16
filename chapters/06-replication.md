---
layout: default
title: "Chapter 6: Replication"
description: "Cheat sheet for DDIA 2nd edition, Chapter 6: single-leader replication, synchronous vs asynchronous followers, failover, replication logs, replication lag and its guarantees, multi-leader replication and sync engines, conflict resolution with LWW, CRDTs and OT, leaderless quorums, and version vectors."
permalink: /replication/
chapter: 6
nav_title: Replication
---

# Chapter 6: Replication

<p class="lead">Replication means keeping a copy of the same data on several machines. Copying data that never changes is trivial; all the difficulty is in handling changes. This chapter covers the three ways almost every distributed database does it (single-leader, multi-leader and leaderless), what goes wrong when copies lag behind, and how to resolve writes that conflict.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 6 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 5 of the 1st edition (2017). **New or much expanded:** databases backed by object storage, regions and availability zones, **sync engines and local-first software**, CRDTs and operational transformation (with a worked example), a comparison of single-leader and leaderless **performance** (request hedging, gray failures), and NewSQL as an answer to replication lag. Trigger-based replication is gone.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (opening hours, a shared team order, the word "art") are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Why replicate, and why backups still matter
{: .era-1}

This chapter assumes each machine can hold the **whole dataset**; splitting data that's too big for one machine is sharding, or partitioning (Chapter 7). Each machine holding a copy is a **replica**.

| Reason to replicate | What it buys |
|---|---|
| **Keep data close to users** | Lower latency |
| **Keep working when parts fail** | Higher availability and durability |
| **Spread read queries over more machines** | Higher read throughput |
{: .wrap-first}

The three families of algorithms, each covered below:

| Approach | Who accepts writes |
|---|---|
| **Single-leader** | One node (the leader) per shard |
| **Multi-leader** | Any of several leaders, which replicate to each other |
| **Leaderless** | Any replica; the client (or a coordinator) writes to several at once |
{: .wrap-first}

The principles date from the **1970s** and haven't changed much, because networks have the same basic limits. Yet ideas like **eventual consistency** still cause confusion; section 5 makes them precise.

### Backups and replication

| Question | Answer |
|---|---|
| **With replicas, do you still need backups?** | **Yes.** Replicas copy each write to other nodes quickly, so an accidental delete is replicated too. Backups keep **old snapshots** so you can go back in time. |
| **How do they help each other?** | A backup can seed a **new follower** (section 2); **archived replication logs** can be part of a backup. |
| **What about built-in snapshots?** | Some databases keep immutable snapshots of past states, but on the **same storage** as live data. For big datasets it's cheaper to keep old data in an **object store** tuned for rare access. |
{: .wrap-first}

<div class="hook" markdown="1">
**Replication protects against losing machines; backups protect against losing data.** A replicated `DELETE` is still a delete.
</div>

## 2. Single-leader replication
{: .era-2}

Also called **leader-based**, **primary-backup** or **active/passive** replication:

| Role | What it does |
|---|---|
| **Leader** (primary, source) | Accepts **all writes**. Writes each change to its own storage first. |
| **Followers** (read replicas, secondaries, hot standbys) | Receive the leader's **replication log** (change stream) and apply every write **in the same order** |
| **Reads** | Can go to the leader or any follower; followers are **read-only** to clients |
{: .wrap-first}

- In a **sharded** database each shard has its own single leader, and different shards' leaders can live on different nodes.
- Used everywhere: PostgreSQL, MySQL, Oracle Data Guard, SQL Server Always On, MongoDB, DynamoDB, Kafka, DRBD block devices, some network filesystems, and consensus algorithms like **Raft** (CockroachDB, TiDB, etcd, RabbitMQ quorum queues), which also elect a new leader automatically (Chapter 10).
- Older documents say *master–slave replication*; the term means the same but is widely considered offensive and should be avoided.

### Synchronous vs asynchronous

<figure class="diagram">
<svg viewBox="0 0 1000 500" role="img" aria-labelledby="c6d1-title c6d1-desc">
<title id="c6d1-title">One write, one synchronous follower and one asynchronous follower</title>
<desc id="c6d1-desc">A timeline with four lanes: client, leader, follower 1 and follower 2. The client sends a write setting an avatar image to the leader, which applies it. The leader forwards the change to follower 1, which applies it and confirms; only then does the leader tell the client OK. The leader also forwards the change to follower 2, but does not wait for it; follower 2 applies the write much later, and the gap is the replication lag, which has no upper bound. Below, two boxes compare the options. Synchronous follower: guaranteed current copy if the leader dies, but if it is down or slow the leader must block writes. Asynchronous follower: the leader keeps accepting writes even if it lags, but if the leader dies, writes not yet sent are lost. The usual set-up is one synchronous follower and the rest asynchronous, called semi-synchronous.</desc>
<defs><marker id="c6d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">One write, two kinds of follower</text>
<g style="stroke:#d5d9e0;stroke-width:1.5">
<path d="M176 90H970"/><path d="M176 160H970"/><path d="M176 230H970"/><path d="M176 300H970"/>
</g>
<text class="t-head" x="24" y="88">Client</text>
<text class="t-head" x="24" y="158">Leader</text>
<text class="t-head" x="24" y="228">Follower 1</text>
<text class="t-sub" x="24" y="248">synchronous</text>
<text class="t-head" x="24" y="298">Follower 2</text>
<text class="t-sub" x="24" y="318">asynchronous</text>
<text class="t-sub" x="190" y="76">write: avatar = a7.png</text>
<path class="wire" d="M200 90L248 156" marker-end="url(#c6d1-arrow)"/>
<circle cx="252" cy="160" r="6" style="fill:var(--era-2)"/>
<path class="wire" d="M256 164L306 226" marker-end="url(#c6d1-arrow)"/>
<circle cx="310" cy="230" r="6" style="fill:var(--era-2)"/>
<path class="wire" d="M314 226L364 164" marker-end="url(#c6d1-arrow)"/>
<text class="t-sub" x="346" y="214">ok</text>
<path class="wire" d="M372 156L422 94" marker-end="url(#c6d1-arrow)"/>
<text class="t-sub" x="436" y="76" style="fill:var(--era-2);font-weight:700">OK to the client, only after follower 1 confirms</text>
<path class="wire" d="M258 166L716 296" style="stroke-dasharray:6 5" marker-end="url(#c6d1-arrow)"/>
<circle cx="722" cy="300" r="6" style="fill:var(--era-2)"/>
<text class="t-sub" x="736" y="296">follower 2 applies it,</text>
<text class="t-sub" x="736" y="316">nobody was waiting</text>
<path d="M252 340H722M252 332V348M722 332V348" style="stroke:var(--era-2);stroke-width:1.5;fill:none"/>
<text class="t-sub" x="487" y="366" text-anchor="middle">replication lag: usually under a second, but no upper bound</text>
<rect class="box" x="24" y="388" width="466" height="84" rx="8"/>
<text class="t-head" x="44" y="414">Synchronous (follower 1)</text>
<text class="t-sub" x="44" y="438">+ An up-to-date copy is guaranteed if the leader dies</text>
<text class="t-sub" x="44" y="458">− If it is down or slow, the leader must block every write</text>
<rect class="box" x="510" y="388" width="466" height="84" rx="8"/>
<text class="t-head" x="530" y="414">Asynchronous (follower 2)</text>
<text class="t-sub" x="530" y="438">+ The leader keeps accepting writes, however far it lags</text>
<text class="t-sub" x="530" y="458">− If the leader dies, writes not yet sent are lost</text>
<text class="t-sub" x="24" y="492">Common middle ground: one synchronous follower, the rest asynchronous (semi-synchronous).</text>
</svg>
</figure>

| Set-up | What it means |
|---|---|
| **Synchronous** | The leader waits for the follower's confirmation before reporting success **and** before other clients can see the write |
| **Asynchronous** (nonblocking) | The leader sends the change and doesn't wait. Usually followers apply it within a second, but recovery, heavy load or network trouble can put them **minutes** behind. |
| **All followers synchronous?** | Impractical: **any one outage halts all writes** |
| **Semi-synchronous** (semisynchronous) | One follower synchronous, the rest asynchronous; if the synchronous one becomes slow or unavailable, an asynchronous one is promoted to synchronous. Guarantees the data is on **at least two nodes**. |
| **Majority synchronous** | E.g. 3 of 5 replicas (leader included) updated synchronously: a **quorum** (section 8). Common in eventually consistent systems and in systems with consensus-based leader election (Chapter 10). |
| **Fully asynchronous** | A confirmed write is **not guaranteed durable**: if the leader dies unrecoverably, unreplicated writes are gone. Still widely used, especially with many or far-flung followers, because the leader never waits. |
{: .wrap-first}

### Setting up a new follower

Copying the data files isn't enough: writes keep arriving, so a plain copy would see different parts of the database at different moments. Locking the database for the copy would sacrifice availability. Instead:

1. Take a **consistent snapshot** of the leader without locking everything (most databases can, as backups need it; MySQL may need a tool such as **Percona XtraBackup**).
2. Copy the snapshot to the new node.
3. The follower asks the leader for **every change since the snapshot**. That needs the snapshot tied to an exact **position in the replication log**: PostgreSQL's **log sequence number**, MySQL's **binlog coordinates** or **global transaction identifiers (GTIDs)**.
4. Once it has worked through the backlog, it has **caught up** and streams changes live.

Archiving snapshots plus the replication log to an object store doubles as **backups and disaster recovery**, and lets steps 1–2 become a download: **WAL-G** does this for PostgreSQL, MySQL and SQL Server, **Litestream** for SQLite.

### Databases backed by object storage

Object stores (Amazon S3, Google Cloud Storage, Azure Blob Storage) increasingly serve **live queries**, not just archives.

| Benefits | Trade-offs |
|---|---|
| **Cheap**: rarely queried data on slow storage, the working set in memory, SSD or NVMe | **Much higher latency** than local disks or block devices like Amazon EBS |
| **Built-in replication** across zones or regions with very high durability, and no inter-zone network fees | **Per-API-call fees**, so systems batch reads and writes, adding more latency |
| **Conditional writes** (essentially **compare-and-set**, CAS) to build transactions and leader election | **Immutable objects**: a random write inside a big object is very expensive |
| **Easy data integration** when databases share one store in open formats like Parquet and Iceberg | **No standard filesystem interface**; **FUSE** (filesystem in userspace) mounts help, but often lack POSIX features like nonsequential writes and symlinks |
{: .wrap-first}

Ways of coping:

| Design | How it works |
|---|---|
| **Tiered storage** | Cold data on object storage; new or hot data on SSD, NVMe or in memory |
| **Separate WAL store** | Object storage as the main tier, but the WAL on something low-latency (Amazon EBS, **Neon's Safekeepers**) |
| **Zero-disk architecture (ZDA)** | **All** data persists to object storage; disks and memory are only caches, so nodes have **no persistent state**. Examples: WarpStream, Confluent Freight, Buf's Bufstream, Redpanda Serverless (all Kafka-compatible), most cloud data warehouses, Turbopuffer (vector search), SlateDB (an LSM engine) |
{: .wrap-first}

<div class="hook" markdown="1">
**One leader takes every write and streams changes to followers in order.** Synchronous followers make writes safe but fragile; asynchronous ones make them fast but possibly lost.
</div>

## 3. Node outages: catch-up and failover
{: .era-3}

The goal: keep the whole system running through individual failures, including **planned** ones like rebooting for a kernel security patch.

### Follower failure: catch-up recovery

- Each follower keeps a log of the changes it has received. After a crash or network break it knows its **last processed transaction**, asks the leader for everything since, and **catches up**.
- **Hard part: load.** With high write throughput or a long outage, catching up loads both the follower and the leader.
- **The leader's dilemma:** it can discard its log once all followers confirm, but if one is gone for long it must choose: **keep the log** (risk filling the leader's disk) or **delete it** (the follower must then be restored from a backup).

### Leader failure: failover

**Failover:** promote a follower to leader, point clients' writes at it, and make the other followers consume from it. It can be manual or automatic. Automatic failover usually goes:

| Step | Detail |
|---|---|
| **1. Decide the leader has failed** | No foolproof way, so usually a **timeout**: nodes exchange messages, and one silent for, say, **30 seconds** is presumed dead. (Planned maintenance can hand over safely instead.) |
| **2. Choose a new leader** | By **election** among a majority of remaining replicas, or appointed by a **controller node**. Best candidate: the replica with the **most up-to-date** changes. Agreeing is a **consensus** problem (Chapter 10). |
| **3. Reconfigure** | Clients send writes to the new leader (request routing, Chapter 7). If the old leader returns believing it's still in charge, it must be made to **step down** and follow. |
{: .wrap-first}

What can go wrong:

| Problem | What happens |
|---|---|
| **Lost writes** | With asynchronous replication the new leader may lack the old leader's last writes. Usually they're **discarded**, so "committed" writes weren't durable after all. |
| **Discarded writes break other systems** | GitHub once promoted an **out-of-date MySQL follower**. Its auto-increment counter lagged, so it **reused primary keys** that were also used in **Redis**, and some private data was shown to the wrong users. |
| **Split brain** | Two nodes both believe they're leader. If both accept writes with no conflict resolution, data is lost or corrupted. Shutting one down automatically (**fencing**, Chapter 9) can backfire, shutting down **both**, or acting too late. |
| **Choosing the timeout** | Too long: slow recovery. Too short: **unnecessary failovers** from a load spike or delayed packets, which make an already struggling system **worse**. |
{: .wrap-first}

- Because of these, some operations teams **fail over manually** even when automatic failover is available.
- **The most important rule:** pick an **up-to-date** follower: the synchronous one, or with asynchronous replication the one with the **highest log sequence number**. Losing a fraction of a second of writes may be tolerable; promoting one **days behind** could be catastrophic.
- Node failures, unreliable networks, and the trade-offs between consistency, durability, availability and latency are the core problems of distributed systems (Chapters 9 and 10).

<div class="hook" markdown="1">
**Follower down: replay the log from where it stopped. Leader down: pick the most up-to-date follower and fence the old leader.** Every failover step has a way to lose data.
</div>

<div class="interview" markdown="1">
When a design has a single-leader database, say how failover works and what it costs: detection timeout (seconds of unavailable writes), the data-loss window under asynchronous replication, and fencing against split brain. Interviewers often probe "what happens if the primary dies mid-write?"
</div>

## 4. How the replication log is implemented
{: .era-4}

| Method | How it works | Weakness |
|---|---|---|
| **Statement-based** | The leader ships every write **statement** (`INSERT`, `UPDATE`, `DELETE`); followers execute the SQL as if a client sent it | **Nondeterminism**: `NOW()`, random functions; statements depending on existing data or auto-increment must run in **exactly the same order**; triggers and stored procedures may have different side effects |
| **Write-ahead log (WAL) shipping** | The leader sends its **WAL** (Chapter 4), the exact log it already writes for crash recovery; followers build byte-identical files. Used by PostgreSQL and Oracle. | Describes **which bytes changed in which disk blocks**, so it's coupled to the storage engine. Leader and followers usually can't run **different versions**, so upgrades need downtime. |
| **Logical (row-based)** | A separate log of row-level changes, decoupled from storage internals | Few: some databases keep it **as well as** the WAL (MySQL's binlog), but it's the most flexible |
{: .wrap-first}

Statement-based breaks on anything not repeatable, for example:

```sql
-- Re-run on each follower, these give each replica a different answer:
UPDATE orders SET placed_at = NOW() WHERE id = 42;            -- each replica's own clock
UPDATE orders SET prize = true WHERE id = (SELECT id FROM orders ORDER BY RANDOM() LIMIT 1);
```

- **Fix:** the leader replaces nondeterministic calls with fixed values when logging. Running deterministic statements in a fixed order is the idea behind **event sourcing** (Chapter 3), and is called **state machine replication** (Chapter 10).
- **Who uses it:** MySQL before 5.1; MySQL today **switches to row-based** if a statement is nondeterministic; **VoltDB** makes it safe by requiring **deterministic transactions**. Determinism is hard to guarantee, so most databases use other methods.

**Logical log records** (one per changed row; a transaction's records are followed by a commit record):

| Change | Log record contains |
|---|---|
| **Insert** | The new values of **all columns** |
| **Delete** | Enough to identify the row: usually the **primary key**, otherwise all old column values |
| **Update** | Enough to identify the row, plus the new values of all (or just the changed) columns |
{: .wrap-first}

```text
{"op": "update", "table": "orders", "key": {"id": 42}, "set": {"status": "paid"}}
{"op": "insert", "table": "receipts", "row": {"id": 9001, "order_id": 42, "total": 4.40}}
{"op": "commit", "tx": 7310}
```

- MySQL keeps a separate logical log, the **binlog**, alongside its WAL; PostgreSQL **decodes its physical WAL** into row insert/update/delete events.
- **Why logical wins:** it can stay **backward compatible**, so leader and followers can run different versions, making **near-zero-downtime upgrades** possible: upgrade the followers, then fail over to one of them.
- External systems can **parse** it easily: feeding a data warehouse, custom indexes or caches. That's **change data capture** (Chapter 12).

<div class="hook" markdown="1">
**Statements are short but nondeterministic; the WAL is exact but tied to the disk format; a logical row log is portable.** Portability buys zero-downtime upgrades and change data capture.
</div>

## 5. Problems with replication lag
{: .era-5}

**Read scaling** (a read-scaling architecture): most web workloads are mostly reads, so add followers and spread reads across them. This only works with **asynchronous** replication (synchronous to many followers would make any one failure block writes). The cost: a follower may be **behind**, so the same query can return different results on the leader and a follower.

| Term | What it means |
|---|---|
| **Eventual consistency** | Stop writing, wait, and the followers **eventually** catch up and agree. Coined by Douglas Terry and others, popularised by Werner Vogels, and the battle cry of NoSQL. Asynchronously replicated **relational** databases behave the same way. |
| **Replication lag** | The delay between a write on the leader and its arrival on a follower. Normally a fraction of a second; near capacity or with network trouble, **seconds or minutes**. "Eventually" has **no limit**. |
{: .wrap-first}

Three anomalies that real lag causes, and the guarantee that rules each one out:

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="c6d2-title c6d2-desc">
<title id="c6d2-title">Three replication-lag anomalies and the guarantees that prevent them</title>
<desc id="c6d2-desc">Three panels. Panel 1, read your own writes: Asha sets her shop's hours to 8 to 6 and the leader says OK; she reloads the page, the read goes to a lagging follower that still has 9 to 5, and her edit looks lost. Guarantee: she always sees her own writes. How: read her own data from the leader, or from a replica that has her last write. Panel 2, monotonic reads: Ben refreshes and a fresh follower shows Asha's new review; he refreshes again, a stale follower answers, and the review is gone, so time seems to go backwards. Guarantee: no older data after newer data. How: pin each user to one replica, for example by a hash of the user ID. Panel 3, consistent prefix reads: a question, "Open on Sunday?", is written to shard 1, which replicates slowly; the answer, "Yes, 9 to 4", is written to shard 2, which replicates fast and is seen first, so the answer appears before the question. Guarantee: writes are seen in the order they were made. How: put causally related writes on one shard, or track causal dependencies.</desc>
<defs><marker id="c6d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Three ways lag fools a user</text>
<rect class="box-soft" x="24" y="52" width="308" height="348" rx="12"/>
<rect class="box-soft" x="346" y="52" width="308" height="348" rx="12"/>
<rect class="box-soft" x="668" y="52" width="308" height="348" rx="12"/>
<text class="t-cap" x="44" y="80">1 · READ YOUR OWN WRITES</text>
<text class="t-cap" x="366" y="80">2 · MONOTONIC READS</text>
<text class="t-cap" x="688" y="80">3 · CONSISTENT PREFIX READS</text>
<rect class="box" x="44" y="96" width="268" height="56" rx="8"/>
<text class="t-item" x="60" y="120">Asha sets hours to 8–6</text>
<text class="t-sub" x="60" y="141">leader: OK</text>
<rect class="box" x="366" y="96" width="268" height="56" rx="8"/>
<text class="t-item" x="382" y="120">Ben refreshes</text>
<text class="t-sub" x="382" y="141">fresh follower: Asha's review shown</text>
<rect class="box" x="688" y="96" width="268" height="56" rx="8"/>
<text class="t-item" x="704" y="120">Q: "Open on Sunday?"</text>
<text class="t-sub" x="704" y="141">shard 1: slow to replicate</text>
<path class="wire" d="M178 152V172" marker-end="url(#c6d2-arrow)"/>
<path class="wire" d="M500 152V172" marker-end="url(#c6d2-arrow)"/>
<path class="wire" d="M822 152V172" marker-end="url(#c6d2-arrow)"/>
<g style="fill:color-mix(in srgb, var(--era-5) 10%, #fff);stroke:var(--era-5);stroke-width:1.5">
<rect x="44" y="174" width="268" height="56" rx="8"/>
<rect x="366" y="174" width="268" height="56" rx="8"/>
<rect x="688" y="174" width="268" height="56" rx="8"/>
</g>
<text class="t-item" x="60" y="198">She reloads the page</text>
<text class="t-sub" x="60" y="219">lagging follower: hours 9–5</text>
<text class="t-item" x="382" y="198">Ben refreshes again</text>
<text class="t-sub" x="382" y="219">stale follower: review gone</text>
<text class="t-item" x="704" y="198">A: "Yes, 9 to 4."</text>
<text class="t-sub" x="704" y="219">shard 2: fast, so seen first</text>
<g style="fill:var(--era-5);font-weight:700">
<text class="t-sub" x="44" y="256">Her edit looks lost.</text>
<text class="t-sub" x="366" y="256">Time seems to go backwards.</text>
<text class="t-sub" x="688" y="256">Answer seen before question.</text>
</g>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M44 272H312"/><path d="M366 272H634"/><path d="M688 272H956"/></g>
<text class="t-cap" x="44" y="294">GUARANTEE</text>
<text class="t-sub" x="44" y="314">She always sees her own writes.</text>
<text class="t-cap" x="44" y="342">HOW</text>
<text class="t-sub" x="44" y="362">Read her own data from the leader,</text>
<text class="t-sub" x="44" y="382">or a replica that has her last write.</text>
<text class="t-cap" x="366" y="294">GUARANTEE</text>
<text class="t-sub" x="366" y="314">No older data after newer data.</text>
<text class="t-cap" x="366" y="342">HOW</text>
<text class="t-sub" x="366" y="362">Pin each user to one replica,</text>
<text class="t-sub" x="366" y="382">e.g. by a hash of the user ID.</text>
<text class="t-cap" x="688" y="294">GUARANTEE</text>
<text class="t-sub" x="688" y="314">Writes seen in the order made.</text>
<text class="t-cap" x="688" y="342">HOW</text>
<text class="t-sub" x="688" y="362">Related writes on one shard,</text>
<text class="t-sub" x="688" y="382">or track causal dependencies.</text>
</svg>
</figure>

### Reading your own writes

**Read-after-write consistency** (read-your-writes consistency): a user who reloads always sees **their own** updates. It promises nothing about other users' updates. Ways to provide it with a leader:

| Technique | Detail |
|---|---|
| **Read what the user may have changed from the leader** | Needs a way to know without querying, e.g. a profile is editable only by its owner: read **your own profile from the leader**, others' from followers |
| **Time window** | If most things are editable, the first rule sends everything to the leader. Instead: read from the leader for, say, **one minute after the user's last update**, or avoid followers more than a minute behind |
| **Remember the last write's timestamp** | The client keeps it; the serving replica must be at least that up to date, or another replica answers, or the query **waits**. Can be a **logical timestamp** (e.g. log sequence number) or a clock time (then clock sync matters, Chapter 9). |
| **Multi-region** | Anything that must be served by the leader has to be **routed to the leader's region** |
{: .wrap-first}

**Cross-device read-after-write consistency** (enter something on a laptop, check it on a phone) adds two problems: the **last-update timestamp must be centralised**, because one device doesn't know what the other wrote; and the devices' networks (home broadband vs mobile data) may route to **different regions**, so you may first need to send all of a user's devices to the same region.

### Regions and availability zones

| Term | What it means |
|---|---|
| **Region** | One or more datacentres in **one geographic location** |
| **Availability zone** (zone) | One datacentre in a region, in its own building with its own **power and cooling** |
| **Multi-zone** | Zones are linked by very fast networks, so nodes can spread across them almost as if in one zone. Survives a **zone** outage, but not a **regional** one. |
| **Multi-region** | Survives a regional outage, at the cost of **higher latency, lower throughput and bigger network bills** |
{: .wrap-first}

### Monotonic reads and consistent prefix reads

| Guarantee | What it means | How |
|---|---|---|
| **Monotonic reads** | A user making several reads in a row never sees **older** data after **newer** data, i.e. never sees things moving backward in time. Weaker than strong consistency, stronger than eventual consistency. | Each user always reads from the **same replica**, chosen e.g. by a hash of the user ID (rerouted if that replica fails) |
| **Consistent prefix reads** | If writes happen in some order, anyone reading them sees them **in that order**. Mainly a problem in **sharded** databases, where shards replicate independently with **no global order**. | Write **causally related** data to the **same shard** (not always efficient), or use algorithms that **track causal dependencies** (section 9) |
{: .wrap-first}

### Solutions for replication lag

- Ask: what if the lag grew to **minutes or hours**? If that hurts users, design for a stronger guarantee. **Pretending asynchronous replication is synchronous** stores up trouble.
- Doing it in application code (e.g. routing some reads to the leader) is **complex and easy to get wrong**.
- **Simplest for developers:** a database with **strong consistency** (linearizability, Chapter 10) and **ACID transactions** (Chapter 8), so you can mostly treat it as one node.
- In the early 2010s NoSQL said scale required eventual consistency; since then **NewSQL** databases offer strong consistency and transactions **plus** fault tolerance and scale. (It's about scalable transactions more than SQL.)
- Weaker models still have a place: better **resilience to network interruptions** and **lower overhead**. The rest of the chapter covers them.

<div class="hook" markdown="1">
**Lag breaks three promises: see your own writes, never go back in time, see causes before effects.** Fix them in the database if you can; in the application only if you must.
</div>

<div class="interview" markdown="1">
"A user updates their profile and the page still shows the old one" is a classic prompt. Name the guarantee (read-after-write), then pick a technique: owner reads from the leader, a short post-write window, or a log-position token the replica must reach. Mention cross-device if the product has apps.
</div>

## 6. Multi-leader replication and sync engines
{: .era-6}

**Multi-leader** (active/active, bidirectional): several nodes accept writes, and each leader is also a follower of the others.

- **Synchronous** multi-leader is effectively single-leader (if A must wait for B, B might as well be the leader), so the book covers only **asynchronous** multi-leader, where any leader keeps writing even when cut off from the others.
- It rarely makes sense **within one region**; the benefits seldom outweigh the complexity.

### Geographically distributed operation

**Geo-distributed** (geo-replicated): replicas in several regions. Multi-leader puts a leader in **each region**, with ordinary leader–follower replication inside each region (followers perhaps in another zone).

| Concern | Single-leader | Multi-leader |
|---|---|---|
| **Performance** | Every write crosses the internet to the leader's region | Writes are handled **locally**, replicated in the background; the delay between regions is hidden from users |
| **Regional outage** | Fail over to a follower in another region | Each region carries on alone; replication catches up when the region returns |
| **Network problems** | Very sensitive: links between regions are less reliable, and every remote write waits on them | A temporary break doesn't stop any region writing |
| **Consistency** | Can offer **strong** guarantees, e.g. serialisable transactions (Chapter 8) | **Much weaker.** Can't guarantee an account never goes negative or a username is unique: writes fine on their own leader can break the rule together. A **fundamental limit**, so use single-leader if you need such constraints. |
{: .wrap-first}

- Supported by MySQL, Oracle, SQL Server and YugabyteDB; as add-ons in **Redis Enterprise**, **EDB Postgres Distributed** and **pglogical**.
- Often **retrofitted**, so it interacts badly with auto-increment keys, triggers and integrity constraints. Widely considered **dangerous territory** to avoid if possible.

### Replication topologies

A **replication topology** is the set of paths writes take between nodes. With two leaders there's only one option; with more:

<figure class="diagram">
<svg viewBox="0 0 1000 530" role="img" aria-labelledby="c6d3-title c6d3-desc">
<title id="c6d3-title">Multi-leader topologies, and how writes can overtake each other</title>
<desc id="c6d3-desc">Top: three topologies of four leaders. Circular: each leader passes writes to the next in a ring; one failed node breaks the ring. Star: a root node in the middle exchanges writes with every leaf; the root is a single point of failure. All-to-all: every leader sends to every other; there is no single point of failure, but messages can overtake each other. Bottom: a timeline with leaders 1, 2 and 3. A client inserts order 42 on leader 1. The insert reaches leader 3 quickly, and a second client then updates order 42 to paid on leader 3. That update reaches leader 2 quickly, before leader 2 has the row, so leader 2 receives an update for a row it does not have. The original insert travels over a slow link and arrives at leader 2 too late.</desc>
<defs><marker id="c6d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Who sends writes to whom</text>
<rect class="box-soft" x="24" y="52" width="308" height="222" rx="12"/>
<rect class="box-soft" x="346" y="52" width="308" height="222" rx="12"/>
<rect class="box-soft" x="668" y="52" width="308" height="222" rx="12"/>
<text class="t-cap" x="44" y="80">CIRCULAR</text>
<text class="t-cap" x="366" y="80">STAR</text>
<text class="t-cap" x="688" y="80">ALL-TO-ALL</text>
<path class="wire" d="M139 116H217" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M240 138V192" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M219 214H141" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M118 192V138" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M484 150L441 128" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M518 150L561 128" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M484 178L441 200" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M518 178L561 200" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M785 116H861" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M785 214H861" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M764 139V191" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M882 139V191" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M782 132L864 198" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<path class="wire" d="M864 132L782 198" marker-start="url(#c6d3-arrow)" marker-end="url(#c6d3-arrow)"/>
<g class="box">
<circle cx="118" cy="116" r="20"/><circle cx="240" cy="116" r="20"/><circle cx="240" cy="214" r="20"/><circle cx="118" cy="214" r="20"/>
<circle cx="422" cy="118" r="20"/><circle cx="580" cy="118" r="20"/><circle cx="422" cy="210" r="20"/><circle cx="580" cy="210" r="20"/>
<circle cx="764" cy="116" r="20"/><circle cx="882" cy="116" r="20"/><circle cx="882" cy="214" r="20"/><circle cx="764" cy="214" r="20"/>
</g>
<circle cx="501" cy="164" r="22" style="fill:color-mix(in srgb, var(--era-6) 12%, #fff);stroke:var(--era-6);stroke-width:1.5"/>
<g class="t-sub" text-anchor="middle" style="fill:#1f2430;font-weight:700">
<text x="118" y="121">L1</text><text x="240" y="121">L2</text><text x="240" y="219">L3</text><text x="118" y="219">L4</text>
<text x="422" y="123">L1</text><text x="580" y="123">L2</text><text x="422" y="215">L3</text><text x="580" y="215">L4</text>
<text x="501" y="169">root</text>
<text x="764" y="121">L1</text><text x="882" y="121">L2</text><text x="882" y="219">L3</text><text x="764" y="219">L4</text>
</g>
<text class="t-sub" x="44" y="254">One failed node breaks the ring.</text>
<text class="t-sub" x="366" y="254">The root is a single point of failure.</text>
<text class="t-sub" x="688" y="254">No single point, but writes overtake.</text>
<rect class="box-soft" x="24" y="290" width="952" height="220" rx="12"/>
<text class="t-cap" x="44" y="318">ALL-TO-ALL GONE WRONG: AN UPDATE OVERTAKES ITS INSERT</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M150 356H950"/><path d="M150 410H950"/><path d="M150 464H950"/></g>
<text class="t-head" x="44" y="361">Leader 1</text>
<text class="t-head" x="44" y="415">Leader 2</text>
<text class="t-head" x="44" y="469">Leader 3</text>
<circle cx="200" cy="356" r="6" style="fill:var(--era-6)"/>
<text class="t-sub" x="190" y="344">INSERT order 42</text>
<path class="wire" d="M204 360L326 458" marker-end="url(#c6d3-arrow)"/>
<circle cx="380" cy="464" r="6" style="fill:var(--era-6)"/>
<text class="t-sub" x="364" y="492">UPDATE order 42: paid</text>
<path class="wire" d="M384 460L466 414" marker-end="url(#c6d3-arrow)"/>
<circle cx="470" cy="410" r="6" style="fill:var(--era-6)"/>
<text class="t-sub" x="484" y="434" style="fill:var(--era-6);font-weight:700">update for a row leader 2 doesn't have</text>
<path class="wire" d="M206 357L754 409" style="stroke-dasharray:6 5" marker-end="url(#c6d3-arrow)"/>
<circle cx="760" cy="410" r="6" style="fill:var(--era-6)"/>
<text class="t-sub" x="774" y="398">insert arrives too late</text>
<text class="t-sub" x="774" y="434">(slow link)</text>
</svg>
</figure>

| Topology | How writes travel | Weakness |
|---|---|---|
| **All-to-all** | Every leader sends to every other (the most general) | Some links are faster, so writes can **overtake** others and arrive out of causal order |
| **Circular topology** | Each node receives from one node and forwards (plus its own writes) to one other | **One failed node** stops the flow; rerouting is usually manual |
| **Star** (generalises to a tree) | A designated **root** forwards writes to all the others | The root is a single point of failure |
{: .wrap-first}

- In circular and star topologies writes pass through several nodes, so to prevent **infinite loops** each node has a unique ID and every write is **tagged with the IDs of the nodes it has passed through**; a node ignores changes carrying its own ID.
- A **star network topology** has nothing to do with a **star schema** (Chapter 4).
- **Overtaking** is a causality problem, like consistent prefix reads. **Timestamps aren't enough**, because clocks aren't synchronised well enough (Chapter 9). **Version vectors** (section 9) can order such events, but many multi-leader systems don't use good ordering techniques, so **read the documentation and test** the guarantees you rely on.

### Sync engines and local-first software

An app that must work **offline** is multi-leader replication taken to the extreme. Think of a calendar on a phone and a laptop: each device has a **local replica that accepts writes**, and they **sync** when online. Each device is a "region", the network between them is extremely unreliable, and lag can be **hours or days**.

| Term | What it means |
|---|---|
| **Real-time collaboration** | Google Docs and Sheets, Figma, Linear: your input shows **immediately** without a server round trip, and others' edits appear quickly. Every open browser tab is a replica, so it's multi-leader even without offline editing. |
| **Sync engine** | A library that captures local changes, sends them (now if online, later if offline), receives and **merges** collaborators' changes, and updates the UI. An old idea; the term is recent. |
| **Offline-first** | An app that lets users keep editing while offline (perhaps built with a sync engine) |
| **Local-first software** | Collaborative, offline-first, **and** keeps working even if its developer **shuts down all their online services**: use a sync engine with an **open standard sync protocol** that several providers offer. **Git** is local-first (though not real-time): sync via GitHub, GitLab or any host. |
| **Netcode** | The games-industry equivalent: respond to local actions at once, reconcile other players' actions later. Too game-specific to carry over. |
{: .wrap-first}

| Sync engine pros | Sync engine cons |
|---|---|
| **Fast UI**: data is local; some apps aim to respond within one frame, about **16 ms** at 60 Hz | Works best when **everything the user might need** is downloaded in advance and stored |
| **Offline for free**: being offline is just a very long network delay; no separate offline mode | Unsuitable when users can reach **huge** amounts of data: your own files are fine, a shop's entire catalogue is not |
| **Simpler frontend code**: reads and writes hit local data and **almost never fail**, so code is more **declarative** than handling every failed service call | |
| **Live updates**: pairs well with **reactive programming** to show others' edits | |
{: .wrap-first}

- **History:** pioneered by **Lotus Notes** in the 1980s; app-specific sync (calendars) is old.
- **General-purpose engines:** proprietary backends (**Google Firestore**, **Realm**, **Ditto**) or open source ones suited to local-first (**PouchDB/CouchDB**, **Automerge**, **Yjs**).

<div class="hook" markdown="1">
**Multi-leader: a leader per region, or per device.** It buys local writes and outage tolerance, and costs you conflicts, weak constraints and out-of-order delivery.
</div>

## 7. Dealing with conflicting writes
{: .era-7}

The biggest problem with multi-leader replication, on servers and on devices alike: **concurrent writes on different leaders conflict**. For example, two people rename the same page at the same moment, each on their own leader; the conflict is only noticed when the changes replicate. It can't happen with a single leader.

**Concurrent** here means neither write **knew about** the other when it was made. They needn't be simultaneous: two offline edits hours apart are still concurrent. (How to detect this: section 9.)

| Strategy | How it works | Catch |
|---|---|---|
| **Conflict avoidance** | Send all writes for a record through **the same leader**, e.g. each user has a **home region**; per user it's effectively single-leader. Or give two leaders **odd and even** IDs so they never collide (more ID schemes in Chapter 10). | Impossible for offline sync clients; **breaks down** whenever a record's leader changes (a region fails, a user moves) |
| **Last write wins (LWW)** | Tag each write with a timestamp; keep the **greatest**, discard the rest. Tie: compare values (e.g. alphabetically). | **Silent data loss** (below) |
| **Manual resolution** | Keep all concurrent values as **siblings**; return them all on the next read; the app or user merges them and writes the result back. Used by **CouchDB**. | Awkward API, work for users, surprising merges (below) |
| **Automatic resolution** | An algorithm merges concurrent writes so all replicas **converge** | Can't enforce every rule |
{: .wrap-first}

### Last write wins

- "Last" is misleading: for concurrent writes, which is most recent is **undefined**, so timestamp order is essentially **random**.
- Its real meaning: **one concurrent write is picked at random to survive; the others are silently discarded**, even though their leaders reported success. Replicas converge, at the cost of **data loss**.
- **Fine** if you only ever insert records with **unique keys** and never update them. Otherwise decide whether lost updates are acceptable.
- With real-time clocks (e.g. Unix time), a node whose clock runs **ahead** wins unfairly: your later write can be ignored because its timestamp is lower. A **logical clock** (Chapter 10) fixes that.

### Manual resolution and its problems

Familiar from Git merge conflicts, but a database can't halt replication until a human acts, so it stores **siblings** and returns them all.

| Problem | Example |
|---|---|
| **The API changes** | A page title that was a string becomes a **set of strings**, usually with one element |
| **Asking users is hard** | Developers must build a conflict UI; users may not understand what's being asked. Merging automatically is often better. |
| **Naive automatic merges surprise people** | Amazon's shopping cart merged siblings by **set union**, so an item **removed** in one sibling but present in another **came back**: delete one item on each of two devices and both reappear |
| **Resolutions conflict too** | Two nodes resolving the same conflict at once can disagree, e.g. merging titles B and C as "B/C" on one node and "C/B" on another, then "B/C/C/B" |
{: .wrap-first}

### Automatic resolution, CRDTs and OT

**Strong eventual consistency:** eventual consistency **plus convergence**: any replicas that have processed the same set of writes are in the **same state**, whatever order the writes arrived in. LWW is the simplest such algorithm; smarter ones try to keep **every** update's intent:

| Data type | How concurrent edits merge |
|---|---|
| **Text** | Track characters inserted and deleted; keep all of them; order same-position inserts **deterministically** |
| **Collections** (ordered to-do lists, unordered carts) | Track insertions **and deletions**, so deleted items stay deleted (no cart resurrection) |
| **Counters** (e.g. likes) | Count each sibling's increments and decrements and add them correctly: no double counting, no lost updates |
| **Key-value maps** | Merge each key's value with one of the above; different keys are independent |
{: .wrap-first}

**Limits:** some rules can't survive a merge. If a list may hold at most five items and users concurrently push it past five, the only option is to **drop** some. Still, automatic merging is enough for many apps, and **inevitable** for offline-first or local-first ones.

Two algorithm families do it: **operational transformation (OT)** and **conflict-free replicated datatypes (CRDTs)**. Both handle all the data types above; they differ in design and performance, and hybrids exist.

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="c6d4-title c6d4-desc">
<title id="c6d4-title">Merging two concurrent edits of the word art, with OT and with a CRDT</title>
<desc id="c6d4-desc">Both replicas start with the text "art". At the same time, replica A inserts p before the a, giving "part", and replica B inserts y after the t, giving "arty". Left panel, operational transformation: operations use positions, so A sends "p at 0" and B sends "y at 3". At replica A, applying "y at 3" to "part" as-is would give "paryt", which is wrong, so the operation is transformed past A's earlier insert to "y at 4", giving "party". Right panel, CRDT: every character has a fixed unique ID: a is 1A, r is 2A, t is 3A, and the new characters are p with ID 4A and y with ID 4B. Operations name the character they follow: p follows the start, y follows 3A. Applying them by ID gives "party" on every replica with no transformation.</desc>
<defs><marker id="c6d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Two edits, one result: party</text>
<rect class="box-soft" x="24" y="56" width="200" height="150" rx="12"/>
<text class="t-cap" x="44" y="84">BOTH START WITH</text>
<text x="124" y="150" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:34px;font-weight:700">art</text>
<rect class="box" x="270" y="56" width="706" height="66" rx="8"/>
<text class="t-cap" x="290" y="80">REPLICA A</text>
<text class="t-item" x="290" y="106">inserts p before the a  →  <tspan style="font-family:ui-monospace,Menlo,monospace;font-weight:700">part</tspan></text>
<rect class="box" x="270" y="140" width="706" height="66" rx="8"/>
<text class="t-cap" x="290" y="164">REPLICA B, AT THE SAME TIME</text>
<text class="t-item" x="290" y="190">inserts y after the t  →  <tspan style="font-family:ui-monospace,Menlo,monospace;font-weight:700">arty</tspan></text>
<path class="wire" d="M224 120L266 92" marker-end="url(#c6d4-arrow)"/>
<path class="wire" d="M224 144L266 170" marker-end="url(#c6d4-arrow)"/>
<rect class="box-soft" x="24" y="226" width="466" height="176" rx="12"/>
<text class="t-head" x="44" y="256" style="fill:var(--era-7)">Operational transformation (OT)</text>
<text class="t-sub" x="44" y="282">Ops use positions: A sends "p at 0", B sends "y at 3".</text>
<text class="t-sub" x="44" y="304">At A, "y at 3" applied as-is to part gives paryt. ✗</text>
<text class="t-sub" x="44" y="326">So it is transformed past A's earlier insert: "y at 4".</text>
<text class="t-item" x="44" y="364" style="font-weight:700">part + y at 4  →  party ✓</text>
<rect class="box-soft" x="510" y="226" width="466" height="176" rx="12"/>
<text class="t-head" x="530" y="256" style="fill:var(--era-7)">CRDT</text>
<text class="t-sub" x="530" y="282">Each character has a fixed ID; ops say what they follow.</text>
<g class="box">
<rect x="530" y="296" width="54" height="48" rx="6" style="fill:color-mix(in srgb, var(--era-7) 12%, #fff);stroke:var(--era-7)"/>
<rect x="588" y="296" width="54" height="48" rx="6"/>
<rect x="646" y="296" width="54" height="48" rx="6"/>
<rect x="704" y="296" width="54" height="48" rx="6"/>
<rect x="762" y="296" width="54" height="48" rx="6" style="fill:color-mix(in srgb, var(--era-7) 12%, #fff);stroke:var(--era-7)"/>
</g>
<g text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:18px;font-weight:700">
<text x="557" y="320">p</text><text x="615" y="320">a</text><text x="673" y="320">r</text><text x="731" y="320">t</text><text x="789" y="320">y</text>
</g>
<g class="t-sub" text-anchor="middle" style="font-size:12px">
<text x="557" y="337">4A</text><text x="615" y="337">1A</text><text x="673" y="337">2A</text><text x="731" y="337">3A</text><text x="789" y="337">4B</text>
</g>
<text class="t-sub" x="832" y="314">p: after start</text>
<text class="t-sub" x="832" y="334">y: after 3A</text>
<text class="t-item" x="530" y="378" style="font-weight:700">Placed by ID on every replica  →  party ✓</text>
</svg>
</figure>

| Family | How it works | Where used |
|---|---|---|
| **OT** | Records each insert or delete by **index**; when applying a concurrent operation, **transforms** its index to allow for operations already applied | Real-time collaborative text, e.g. **Google Docs**; **ShareDB** (JSON) |
| **CRDT** | Gives each character (or list element) a **unique, immutable ID**; operations say which ID they follow (or *nil* for the start); same-position inserts are ordered by ID, so replicas converge **without transformation** | Databases: **Redis Enterprise**, **Riak**, **Azure Cosmos DB**; JSON sync engines **Automerge** and **Yjs** |
{: .wrap-first}

### Types of conflict

- **Obvious:** two writes set the same field of the same record to different values.
- **Subtle:** a **meeting-room booking** app inserts a new record per booking and must never let two groups book the same room at the same time. Even checking availability first, two bookings made close together can both see the room free and both insert. No quick fix: more in Chapter 8, and scalable detection and resolution in Chapter 13.

<div class="hook" markdown="1">
**Avoid conflicts if you can; LWW quietly throws writes away; siblings push the merge onto the app; CRDTs and OT merge automatically so every replica converges.**
</div>

## 8. Leaderless replication
{: .era-8}

No leader: **any replica accepts writes**. Among the earliest replicated systems, then largely forgotten until Amazon's in-house **Dynamo** (2007) made it fashionable again. **Riak**, **Cassandra** and **ScyllaDB** follow it, hence **Dynamo-style**.

- **Not DynamoDB:** Amazon's later cloud database has a completely different design: single-leader replication using **Multi-Paxos** consensus. The original Dynamo was described in a paper but never released.
- The client sends writes to several replicas itself, or a **coordinator node** does it for the client, but unlike a leader the coordinator **doesn't impose an order** on writes. That changes a lot.

### Writing when a node is down

- **No failover.** With 3 replicas and 1 down, the client sends the write to **all three in parallel**; two accept, and two OKs are enough. The missing replica is ignored.
- When it comes back it has **stale** values, so reads also go to **several replicas in parallel**. Every value carries a **version number** (or timestamp), and the client uses the **newest**, even if only one replica returned it.

How a returning replica **catches up**:

| Mechanism | How it works |
|---|---|
| **Read repair** | A client reading from several replicas spots a stale one and **writes the newer value back**. Works well for values that are **read often**. |
| **Hinted handoff** | Another replica stores writes for the missing one as **hints**; when it returns, they're handed over and deleted. Covers values **never read**. |
| **Anti-entropy** | A background anti-entropy process compares replicas and copies missing data. **No particular order** (unlike a replication log), and possibly a long delay. |
{: .wrap-first}

### Quorums for reading and writing

With **n** replicas, every write must be confirmed by **w** nodes, and every read must query at least **r** nodes. If **w + r > n**, the set you wrote to and the set you read from **must overlap**, so at least one node you read has the latest value. These are **quorum reads and writes**: think of w and r as the minimum votes for a valid write or read.

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c6d5-title c6d5-desc">
<title id="c6d5-title">A quorum with five replicas, w = 3 and r = 3</title>
<desc id="c6d5-desc">Five replicas, R1 to R5. A write of version 7 is sent to all five; R1, R2 and R3 acknowledge it, which meets w = 3, while R4 and R5 miss it because they are down or slow, so they still hold version 6. A later read waits for replies from R3, R4 and R5, which meets r = 3. R3 is in both sets, so the read sees version 7 alongside version 6 from the others, and the highest version wins. Read repair then writes version 7 back to R4 and R5. Side notes: n = 5, w = 3, r = 3 and 3 + 3 is greater than 5, so every read set overlaps every write set. Writes survive n minus w = 2 down nodes; reads survive n minus r = 2 down nodes.</desc>
<defs><marker id="c6d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Overlapping quorums: n = 5, w = 3, r = 3</text>
<rect class="box-soft" x="24" y="120" width="210" height="150" rx="12"/>
<text class="t-head" x="44" y="152">n = 5, w = 3, r = 3</text>
<text class="t-sub" x="44" y="178">3 + 3 > 5, so every</text>
<text class="t-sub" x="44" y="198">read set overlaps</text>
<text class="t-sub" x="44" y="218">every write set.</text>
<text class="t-sub" x="44" y="248">Usual: w = r = majority</text>
<path d="M260 108H540M260 108V120M540 108V120" style="stroke:var(--era-8);stroke-width:2;fill:none"/>
<text class="t-sub" x="400" y="98" text-anchor="middle" style="fill:var(--era-8);font-weight:700">write v7: OK from w = 3</text>
<text class="t-sub" x="650" y="112" text-anchor="middle">missed the write (down or slow)</text>
<g class="box">
<rect x="260" y="128" width="80" height="62" rx="8"/><rect x="360" y="128" width="80" height="62" rx="8"/>
<rect x="560" y="128" width="80" height="62" rx="8"/><rect x="660" y="128" width="80" height="62" rx="8"/>
</g>
<rect x="460" y="128" width="80" height="62" rx="8" style="fill:color-mix(in srgb, var(--era-8) 14%, #fff);stroke:var(--era-8);stroke-width:2"/>
<g class="t-head" text-anchor="middle">
<text x="300" y="154">R1</text><text x="400" y="154">R2</text><text x="500" y="154">R3</text><text x="600" y="154">R4</text><text x="700" y="154">R5</text>
</g>
<g class="t-sub" text-anchor="middle">
<text x="300" y="176" style="fill:var(--era-8);font-weight:700">v7</text><text x="400" y="176" style="fill:var(--era-8);font-weight:700">v7</text><text x="500" y="176" style="fill:var(--era-8);font-weight:700">v7</text><text x="600" y="176">v6</text><text x="700" y="176">v6</text>
</g>
<path d="M460 210H740M460 210V198M740 210V198" style="stroke:var(--era-8);stroke-width:2;fill:none"/>
<text class="t-sub" x="600" y="232" text-anchor="middle" style="fill:var(--era-8);font-weight:700">read: replies from r = 3</text>
<text class="t-sub" x="260" y="268">The read gets v7 from R3, v6 from R4 and R5: highest version wins.</text>
<text class="t-sub" x="260" y="290">Read repair: the reader writes v7 back to R4 and R5.</text>
<rect class="box-soft" x="766" y="120" width="210" height="150" rx="12"/>
<text class="t-head" x="786" y="152">Tolerates</text>
<text class="t-sub" x="786" y="178">Writes: n − w = 2</text>
<text class="t-sub" x="786" y="198">nodes down</text>
<text class="t-sub" x="786" y="226">Reads: n − r = 2</text>
<text class="t-sub" x="786" y="246">nodes down</text>
</svg>
</figure>

| Setting | Effect |
|---|---|
| **Typical** | n odd (3 or 5), **w = r = (n + 1) / 2** rounded up, i.e. a majority, which tolerates up to n / 2 (rounded down) failures |
| **n = 3, w = 2, r = 2** | Tolerates **one** unavailable node |
| **n = 5, w = 3, r = 3** | Tolerates **two** unavailable nodes |
| **w = n, r = 1** | Fast reads for read-heavy loads, but **one failed node blocks all writes** |
| **w < n** / **r < n** | Writes / reads still work with a node unavailable |
| **w + r ≤ n** | Still sent to all n, but fewer replies needed: **lower latency, higher availability, more stale reads** |
{: .wrap-first}

- Requests always go to **all n replicas in parallel**; w and r only say **how many replies to wait for**. Too few replies → an **error**, whatever the reason (crash, full disk, network break).
- The cluster may have **more than n nodes**; each value lives on n of them, which allows **sharding** (Chapter 7).
- Quorums **needn't be majorities**; they just need the read and write sets to overlap in at least one node.

### Limits of quorum consistency

Even with **w + r > n**, a read can return stale data:

| Edge case | Why |
|---|---|
| **Restored from a stale replica** | A node holding the new value fails and is rebuilt from an old one, so fewer than w nodes hold it |
| **Rebalancing** | While data moves between nodes (Chapter 7), nodes may disagree about which n hold a value, so quorums stop overlapping |
| **Read concurrent with a write** | It may or may not see the new value; one read can see it and a **later** read not (Chapter 10) |
| **Partly failed write** | Succeeded on fewer than w nodes and reported failed, but **not rolled back**, so later reads may or may not return it |
| **Clock-based "newest"** | Cassandra and ScyllaDB use real-time timestamps, so a node with a **fast clock** can make writes vanish silently (LWW again, Chapter 9) |
| **Concurrent writes** | Processed in different orders on different replicas: a **conflict** (section 9) |
{: .wrap-first}

So treat w and r as **adjusting the probability** of stale reads, not as absolute guarantees. Dynamo-style databases are built for workloads that can tolerate eventual consistency.

### Monitoring staleness

- **Leader-based:** easy. Writes are applied in the same order everywhere, so **lag = leader's log position − follower's log position**.
- **Leaderless:** no fixed order, so harder. The **number of stored hints** is one health signal, but hard to interpret. Still, "eventual" should be **measured**.

### Single-leader vs leaderless performance

| | Single-leader (reading from the leader) | Leaderless |
|---|---|---|
| **Read throughput** | Limited by the leader (unless you read stale followers) | Spread across replicas |
| **When a node fails** | Wait for detection and **failover**; users notice, and a long failover means downtime | **No failover**; the client uses other replies |
| **When a node is slow** | A slow leader slows every user | **Request hedging**: use whichever replicas answer first, cutting **tail latency** |
| **Gray failures** (degraded, not dead) | Must decide whether it's bad enough to fail over, which can itself disrupt | The question **never arises**: normal and failure cases are handled the same way |
| **Costs** | Failover and its risks (section 3) | Detecting missing replicas and **hinted handoff** add load just when the system is strained; bigger quorums raise the odds of hitting a slow node (in practice rarely beyond 4 of 7 or 5 of 9); a big network break can make a quorum impossible |
{: .wrap-first}

- **Sloppy quorum** (Riak, Dynamo) or **consistency level ANY** (Cassandra, ScyllaDB): if a quorum can't be reached, let **any reachable node** accept the write, even one that isn't normally a home for that key. Later reads may not see it, but it can beat failing the write.
- **Multi-leader** is even more resilient (only one nearby leader needed) but reads can be **arbitrarily stale**. Quorums are a compromise: good fault tolerance and a **high chance** of fresh reads.

### Multi-region leaderless

| System | How it works |
|---|---|
| **Cassandra, ScyllaDB** | The client writes to a **coordinator node** in its own region, which forwards to every replica there and to **one** replica in each other region, which fans out locally (so each cross-region hop happens once). **Consistency levels** choose a quorum across all regions, a quorum in each region, or a **local quorum** only (fast but more often stale). |
| **Riak** | Clients talk only to nodes **in their region**, and n counts replicas in one region. Clusters replicate across regions **asynchronously**, much like multi-leader. |
{: .wrap-first}

<div class="hook" markdown="1">
**Write to w, read from r, and make w + r > n so the sets overlap.** Read repair, hints and anti-entropy fill the gaps; edge cases mean it's a probability, not a promise.
</div>

<div class="interview" markdown="1">
For a Cassandra-style store, state n, w and r out loud and do the maths: "n = 3, QUORUM writes and reads, so we survive one node down and still read our writes." Then add the caveats: LWW on clock timestamps, and hinted handoff load after an outage.
</div>

## 9. Detecting concurrent writes
{: .era-9}

Leaderless databases, like multi-leader ones, let concurrent writes hit the same key, and conflicts may surface during the write or later (read repair, hinted handoff, anti-entropy). Because of network delays and partial failures, **replicas see writes in different orders**. If each simply overwrote on arrival, two replicas could end with different final values **forever**. To converge, use a resolution method from section 7: **LWW** (Cassandra, ScyllaDB), manual resolution, or **CRDTs** (Riak).

LWW is easy, but a timestamp can't tell you whether two writes **actually conflicted** or simply came one after the other. For that you need **happens-before**.

### Happens-before and concurrency

| Term | What it means |
|---|---|
| **A happens before B** | B **knows about**, depends on or builds on A. Then B is **causally dependent** on A, e.g. an update to a row that the insert created. |
| **Concurrent** | **Neither happens before the other**: each was made unaware of the other. Physical time is irrelevant; a slow or broken network can make writes hours apart concurrent. |
| **The three cases** | A before B (B overwrites), B before A (A overwrites), or concurrent (**a conflict to resolve**) |
{: .wrap-first}

The analogy with **relativity**: events too far apart for light to travel between them can't affect each other. In computers it's stricter: two writes can be concurrent even if light **could** have connected them, because the network didn't.

### Capturing happens-before: version numbers

Start with **one replica**. The algorithm:

1. The server keeps a **version number per key**, increments it on every write, and stores it with the value.
2. A read returns **all siblings** (values not yet overwritten) plus the latest version. **A client must read before writing.**
3. A write must include the **version from its prior read** and must **merge all the siblings** it received (e.g. with a CRDT, or by asking the user). The write's response also returns all siblings, so writes can be chained.
4. The server **overwrites every value with that version or lower** (they were merged into the new value) but **keeps higher-version values**, which are concurrent with this write.

The server never looks inside the values, so they can be any data structure. A write with **no version** is concurrent with everything: it overwrites nothing and just becomes another sibling.

```python
class Key:
    """One key on one replica: tracks which values are concurrent."""
    def __init__(self):
        self.version = 0
        self.siblings = {}                     # version -> value not yet overwritten

    def read(self):
        return self.version, list(self.siblings.values())

    def write(self, value, based_on=0):        # based_on: version from the client's last read
        self.version += 1
        # Anything at or below based_on was seen by the client and merged into `value`
        self.siblings = {v: x for v, x in self.siblings.items() if v > based_on}
        self.siblings[self.version] = value
        return self.read()
```

Two people add to the Leeds team's shared order at the same time (run through the code above):

| Step | Write sent (based on) | Siblings kept afterwards |
|---|---|---|
| 1. Client 1 adds tea | `[tea]` (none) | v1 `[tea]` |
| 2. Client 2 adds toast, unaware of tea | `[toast]` (none) | v1 `[tea]`, v2 `[toast]` |
| 3. Client 1 adds jam | `[tea, jam]` (v1) | v2 `[toast]`, v3 `[tea, jam]` |
| 4. Client 2 merges what it saw, adds scone | `[toast, tea, scone]` (v2) | v3 `[tea, jam]`, v4 `[toast, tea, scone]` |
| 5. Client 1 merges what it saw, adds honey | `[tea, jam, toast, honey]` (v3) | v4 `[toast, tea, scone]`, v5 `[tea, jam, toast, honey]` |
{: .wrap-first}

Neither client is ever fully up to date, because the other is always writing concurrently, yet **old versions do get overwritten and nothing is lost**: merging the final two siblings gives tea, toast, jam, scone and honey. (Merging by plain union has the cart problem from section 7 if items are ever **removed**; CRDTs track deletions.)

### Version vectors

- With **several replicas** accepting writes, one number per key isn't enough: keep a version number **per replica and per key**. Each replica increments its own when it processes a write and tracks the numbers it has seen from the others.
- The whole collection is a **version vector**. The most interesting variant is the **dotted version vector**, used in **Riak 2.0**.
- As with the single number, replicas send it to clients on reads and clients send it back on writes (Riak encodes it as a string called the **causal context**). It lets the database tell **overwrites from concurrent writes**.
- It also makes it safe to **read from one replica and write to another**: siblings may appear, but nothing is lost if they're merged correctly.
How to compare two version vectors (an illustration, not from the book): one value **supersedes** another if every entry is at least as high; if each has an entry the other lacks, they're **concurrent**. With replicas A and B:

| First value's vector | Second value's vector | Verdict |
|---|---|---|
| A:1, B:0 | A:1, B:1 | The second has seen everything the first has, plus a write on B: **it overwrites the first** |
| A:2, B:0 | A:1, B:1 | Each includes a write the other hasn't seen: **concurrent**, keep both as siblings |
| A:2, B:0 and A:1, B:1 (both read, merged, written on A) | A:3, B:1 | The merged write is at least as high everywhere: **it overwrites both siblings** |
{: .wrap-first}

- **Version vector vs vector clock:** often used as synonyms, but subtly different. For **comparing the state of replicas**, the version vector is the right structure.

<div class="hook" markdown="1">
**Concurrent means "unaware of each other", not "at the same time".** Version numbers (one replica) and version vectors (many) tell overwrites from conflicts, so siblings are kept rather than lost.
</div>

## 10. Summary
{: .era-10}

| Purpose of replication | What it means |
|---|---|
| **High availability** | Keep running when a machine, several machines, a zone or a whole region goes down |
| **Durability** | Don't lose data even if a machine or region is destroyed |
| **Disconnected operation** | Keep working through a network interruption |
| **Latency** | Put data near users so they interact with it faster |
| **Scalability** | Serve more reads than one machine could, by reading from replicas |
{: .wrap-first}

Simple in concept, **remarkably tricky** in practice: you must think about concurrency and every fault, at least unavailable nodes and network breaks, before even considering silent corruption from software bugs or hardware errors.

| Approach | How it works | Trade-off |
|---|---|---|
| **Single-leader** | All writes to one leader, which streams changes to followers; reads anywhere, but followers may be stale | Easy to understand; **strong consistency** possible |
| **Multi-leader** | Writes to any of several leaders, which stream changes to each other and to followers | More robust to faults, network breaks and latency spikes; needs **conflict resolution**, weaker consistency |
| **Leaderless** | Clients write to several nodes and read from several in parallel to spot and fix stale ones | Same as multi-leader |
{: .wrap-first}

- **Synchronous vs asynchronous** matters most when things fail: asynchronous is fast in good times, but promoting an asynchronous follower can **lose recently committed writes**.
- **Consistency models for lag:** **read-after-write** (see your own writes), **monotonic reads** (never back in time) and **consistent prefix reads** (causes before effects).
- **Converging:** multi-leader and leaderless systems use **version vectors** (or similar) to detect concurrent writes and a resolution algorithm such as a **CRDT** to merge them; LWW and manual resolution are the alternatives.
- Next, drop the assumption that every replica holds **everything**: sharding (Chapter 7).

Which approach fits, pulling the chapter's trade-offs together:

| Need | Choose | Why |
|---|---|---|
| Rules across records: **unique usernames**, **no negative balances**, serialisable transactions | **Single-leader** (or a consensus-based NewSQL database) | One node orders all writes, so the constraint can be checked; multi-leader fundamentally can't |
| **Low write latency in every region**, or surviving a region or link outage without failover | **Multi-leader**, one leader per region | Writes are local and replicated in the background, at the cost of conflict resolution |
| Editing **offline** or **real-time collaboration** | **Multi-leader** via a **sync engine** with CRDTs or OT | Every device or tab is a leader; automatic merging makes replicas converge |
| No failover pauses, tolerance of **slow or gray-failing** nodes, low **tail latency** | **Leaderless** quorums | Requests go to many replicas and use the fastest replies; failure and normal cases are handled alike |
| **Read throughput** for a read-heavy app | **Single-leader** with many asynchronous followers | Easy to add followers, if the app copes with replication lag (section 5) |
{: .wrap-first}

<div class="hook" markdown="1">
**Pick who may accept writes (one, several, any), then pay for it: in failover risk, in conflicts, or in quorum maths.**
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Replication vs backup | Copies each write to other nodes quickly **vs** keeps old snapshots so you can go back in time |
| Replication vs sharding | Every node holds a full copy **vs** each node holds part of the data |
| Synchronous vs asynchronous follower | Leader waits for its confirmation **vs** leader sends and moves on |
| Semi-synchronous vs fully synchronous | One synchronous follower, the rest asynchronous **vs** every follower synchronous (impractical) |
| Leader vs coordinator node | Decides the order of writes **vs** just forwards a client's write to replicas, imposing no order |
| Failover vs catch-up recovery | Replacing a dead leader **vs** a follower replaying the log it missed |
| Split brain vs fencing | Two nodes both think they lead **vs** limiting or shutting down the old leader to stop it |
| WAL shipping vs logical log | Byte-level disk changes, tied to the engine **vs** row-level changes, portable across versions |
| Statement-based vs state machine replication | Shipping SQL statements **vs** the general idea of running deterministic operations in a fixed order |
| Eventual consistency vs strong eventual consistency | Replicas agree **eventually** **vs** also guaranteed the **same state** once they've seen the same writes |
| Read-after-write vs monotonic reads | You see **your own** writes **vs** you never see **older** data after newer |
| Monotonic reads vs consistent prefix reads | One user's reads don't go back in time **vs** writes are seen in the order they happened |
| Region vs availability zone | A geographic location with several datacentres **vs** one datacentre with its own power and cooling |
| Multi-leader vs leaderless | Each write goes to **one** of several leaders **vs** each write goes to **several** replicas at once |
| Offline-first vs local-first | Works offline **vs** also survives its developer shutting down their servers |
| Siblings vs CRDT merge | Concurrent values kept for the app to merge **vs** an algorithm merging them automatically |
| OT vs CRDT | Transforms index-based operations **vs** uses fixed character IDs, no transformation |
| Read repair vs hinted handoff vs anti-entropy | Fix stale replicas found while reading **vs** another node holds missed writes and hands them over **vs** a background diff |
| Strict quorum vs sloppy quorum | Only the key's n home nodes count **vs** any reachable node may accept the write |
| Dynamo vs DynamoDB | Leaderless (paper only, never released) **vs** single-leader with Multi-Paxos |
| Concurrent vs simultaneous | Unaware of each other **vs** at the same clock time (irrelevant) |
| Version vector vs vector clock | Compares replica states (the right tool here) **vs** a subtly different structure, often confused with it |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Give three reasons to replicate data. | Lower latency (data near users), availability and durability despite failures, and more read throughput. |
| Why do you still need backups with replication? | An accidental delete is replicated too; only a backup lets you go back in time. |
| What is semi-synchronous replication? | One follower synchronous and the rest asynchronous, so data is always on at least two nodes. |
| What's the risk of fully asynchronous replication? | A write confirmed to the client can be lost if the leader fails before sending it. |
| What does a new follower need besides a snapshot? | The snapshot's exact position in the replication log (e.g. LSN, binlog coordinates, GTID) so it can request all later changes. |
| Name two benefits and two drawbacks of databases on object storage. | Benefits: cheap, built-in durable replication, CAS for transactions/leader election, easy integration. Drawbacks: high latency, per-call fees, immutable objects, no POSIX filesystem. |
| What is a zero-disk architecture? | All data persists to object storage; disks and memory are only caches, so nodes are stateless. |
| What are the three steps of automatic failover? | Detect the leader has failed (timeout), choose a new leader, reconfigure clients and the old leader. |
| What went wrong in GitHub's failover incident? | A lagging MySQL follower became leader, reused auto-increment keys also used in Redis, and private data reached the wrong users. |
| Why is a short failover timeout risky? | Load spikes or delayed packets trigger needless failovers, worsening an already struggling system. |
| Why does statement-based replication break? | Nondeterministic functions, order-dependent statements, and side effects from triggers or procedures can differ per replica. |
| What's the main drawback of WAL shipping? | It's tied to the storage format, so leader and followers can't run different versions; upgrades need downtime. |
| What does a logical log record for a deleted row? | Enough to identify it: usually the primary key, otherwise all its old column values. |
| What is replication lag, and how long can it be? | The delay before a leader's write reaches a follower; usually under a second, but no upper bound. |
| Give two ways to provide read-after-write consistency. | Any two of: read what the user can edit from the leader; read from the leader for a window after their last write; make replicas be at least as fresh as the user's last-write timestamp. |
| What makes cross-device read-after-write harder? | The last-write timestamp must be centralised, and devices may be routed to different regions. |
| How do you provide monotonic reads? | Always serve each user from the same replica, e.g. by hashing the user ID. |
| Why are consistent prefix reads mainly a sharding problem? | Shards replicate independently with no global write order, so a reply can arrive before its question. |
| Why does multi-leader make a username uniqueness rule impossible? | Two leaders can each accept the same name, each write being fine alone. |
| How do circular and star topologies avoid infinite loops? | Each write is tagged with the IDs of nodes it has passed; a node ignores writes carrying its own ID. |
| Why can writes arrive out of order in all-to-all topologies, and why don't timestamps fix it? | Some links are faster, so updates overtake inserts; clocks aren't synchronised well enough to order them. |
| What makes an app local-first rather than just offline-first? | It keeps working even if its developer shuts down their servers, via an open sync protocol with several providers. |
| When is a sync engine a poor fit? | When users can reach huge amounts of data, since it works best with everything downloaded in advance. |
| What does last write wins really do? | Picks one concurrent write at random to keep and silently discards the others. |
| How did Amazon's cart lose deletions? | Siblings were merged by set union, so an item removed in one sibling but present in another reappeared. |
| How does OT handle "insert at index 3" after a concurrent insert at index 0? | Transforms it to index 4 to allow for the earlier insert. |
| With n = 5, how many unavailable nodes can w = 3, r = 3 tolerate? | Two, for both reads and writes. |
| Name three cases where w + r > n still returns stale data. | Any three of: node restored from a stale replica; rebalancing; read concurrent with write; failed write not rolled back; clock-based LWW drops writes; concurrent writes. |
| What is request hedging? | Sending to several replicas and using the fastest replies, which cuts tail latency. |
| What does NewSQL offer that early NoSQL said was impossible at scale? | Strong consistency and transactions together with fault tolerance, high availability and scalability. |
| What survives a zone outage but not a regional one? | A multi-zone deployment within one region; surviving a regional outage needs multiple regions. |
| How is DynamoDB different from Dynamo? | Dynamo was leaderless and never released; DynamoDB uses single-leader replication with Multi-Paxos. |
| What is a gray failure, and why does it favour leaderless systems? | A node that's degraded and slow but not dead; a leader system must decide whether to fail over, while leaderless clients just use faster replicas. |
| What is a sloppy quorum? | Letting any reachable node accept a write when the key's home nodes can't form a quorum. |
| When are two operations concurrent? | When neither happens before the other: each was made without knowing about the other. |
| In the version-number algorithm, which values does a write overwrite? | Those with versions at or below the version the client last read; higher ones are concurrent and kept. |
| Why are version vectors needed with several replicas? | One counter per key can't capture writes made concurrently on different replicas; you need one per replica per key. |
| Vectors A:2, B:0 and A:1, B:1: overwrite or concurrent? | Concurrent: each has a write the other hasn't seen, so both are kept as siblings. |
| You need unique usernames across regions. Which replication approach? | Single-leader (or a consensus-based database): multi-leader can't enforce the rule. |
{: .wrap-first}

## Where Chapter 6 points next
{: .era-none}

| Idea from Chapter 6 | Chapter |
|---|---|
| Sharding, rebalancing and request routing to the right leader | 7. Sharding |
| ACID transactions; more kinds of conflict (meeting-room bookings) | 8. Transactions |
| Unreliable clocks breaking LWW; split brain, fencing and leases | 9. The Trouble with Distributed Systems |
| Consensus and leader election; linearizability; logical clocks; shared logs | 10. Consistency and Consensus |
| Change data capture from logical logs | 12. Stream Processing |
| Scalable conflict detection and resolution | 13. A Philosophy of Streaming Systems |
{: .wrap-first}
