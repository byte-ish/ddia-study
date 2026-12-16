---
layout: default
title: "Chapter 7: Sharding"
description: "Cheat sheet for DDIA 2nd edition, Chapter 7: why and when to shard, sharding for multitenancy, key-range and hash sharding, fixed shards, hash ranges and consistent hashing, hot spots, automatic vs manual rebalancing, request routing, and local vs global secondary indexes."
permalink: /sharding/
chapter: 7
nav_title: Sharding
---

# Chapter 7: Sharding

<p class="lead">When there's too much data, or too many writes, for one machine, you split the data into shards and put different shards on different nodes. This chapter covers how to decide which record goes in which shard, how to keep the load even as nodes come and go, how a request finds the right node, and what happens to secondary indexes.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 7 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 6 of the 1st edition (2017), which was called *Partitioning*. **New or much expanded:** when sharding is worth it, sharding on one machine, **sharding for multitenancy** and cell-based architecture, **hash-range sharding**, more consistent hashing algorithms (rendezvous and jump hashing), partitioning in data warehouses, and automated heat management. Parallel query execution moved to Chapter 11.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (sensor timestamps, holiday-let listings, hash values computed with MD5) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Shards, partitions and replicas
{: .era-1}

A distributed database spreads data across nodes in two ways:

| Technique | What it means |
|---|---|
| **Replication** (Chapter 6) | The **same data** on several nodes |
| **Sharding** (partitioning) | Data **split** into smaller **shards**, with different shards on different nodes, because one node can't cope with the data volume or write throughput |
{: .wrap-first}

- Usually each record (row, document) belongs to **exactly one shard**, so each shard is effectively a small database of its own; some databases also support operations spanning shards.
- Sharding is normally **combined with replication**: each shard has copies on several nodes. With single-leader replication, each shard has one leader, and a node can be **leader for some shards and follower for others**.
- The choice of sharding scheme is mostly **independent** of the replication scheme, so the chapter ignores replication.

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c7d1-title c7d1-desc">
<title id="c7d1-title">Sharding combined with single-leader replication</title>
<desc id="c7d1-desc">Three nodes, each holding a copy of shards A, B and C. Node 1 is the leader for shard A and a follower for B and C. Node 2 leads shard B and follows A and C. Node 3 leads shard C and follows A and B. Arrows show shard A's leader on node 1 streaming its changes to shard A's followers on nodes 2 and 3. Each shard has exactly one leader, and each node is a leader for some shards and a follower for others.</desc>
<defs><marker id="c7d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Every shard has one leader; every node mixes roles</text>
<rect class="box-soft" x="60" y="80" width="240" height="200" rx="12"/>
<rect class="box-soft" x="380" y="80" width="240" height="200" rx="12"/>
<rect class="box-soft" x="700" y="80" width="240" height="200" rx="12"/>
<text class="t-head" x="80" y="108">Node 1</text>
<text class="t-head" x="400" y="108">Node 2</text>
<text class="t-head" x="720" y="108">Node 3</text>
<g style="fill:color-mix(in srgb, var(--era-1) 12%, #fff);stroke:var(--era-1);stroke-width:1.5">
<rect x="80" y="124" width="200" height="44" rx="8"/>
<rect x="400" y="176" width="200" height="44" rx="8"/>
<rect x="720" y="228" width="200" height="44" rx="8"/>
</g>
<g class="box">
<rect x="80" y="176" width="200" height="44" rx="8"/><rect x="80" y="228" width="200" height="44" rx="8"/>
<rect x="400" y="124" width="200" height="44" rx="8"/><rect x="400" y="228" width="200" height="44" rx="8"/>
<rect x="720" y="124" width="200" height="44" rx="8"/><rect x="720" y="176" width="200" height="44" rx="8"/>
</g>
<g class="t-item">
<text x="96" y="151"><tspan font-weight="700">Shard A</tspan> · leader</text>
<text x="96" y="203">Shard B · follower</text>
<text x="96" y="255">Shard C · follower</text>
<text x="416" y="151">Shard A · follower</text>
<text x="416" y="203"><tspan font-weight="700">Shard B</tspan> · leader</text>
<text x="416" y="255">Shard C · follower</text>
<text x="736" y="151">Shard A · follower</text>
<text x="736" y="203">Shard B · follower</text>
<text x="736" y="255"><tspan font-weight="700">Shard C</tspan> · leader</text>
</g>
<path class="wire" d="M280 146H396" marker-end="url(#c7d1-arrow)"/>
<path class="wire" d="M180 124C180 40 820 40 820 120" marker-end="url(#c7d1-arrow)"/>
<text class="t-sub" x="500" y="50" text-anchor="middle">shard A's leader streams changes to its followers</text>
<text class="t-sub" x="24" y="312">Each node leads one shard and follows the other two; the same pattern repeats for shards B and C.</text>
</svg>
</figure>

### What it's called

| Term | Where |
|---|---|
| **Partition** | Kafka (and many systems use it as a synonym for shard) |
| **Range** | CockroachDB |
| **Region** | HBase, TiDB |
| **vBucket** | Couchbase |
| **vnode** | Riak |
| **Token-range** | Cassandra |
| **Tablet** | Bigtable, YugabyteDB, ScyllaDB |
{: .wrap-first}

- **PostgreSQL separates the two:** *partitioning* splits a big table into several files **on one machine** (so dropping a whole partition is very fast); *sharding* splits data **across machines**.
- **Why "shard"?** One theory: the game *Ultima Online*, whose world was a shattered crystal, each shard reflecting a copy of the world, so a shard came to mean one of several parallel game servers. Another: an acronym for **System for Highly Available Replicated Data**, a 1980s database now lost to history.
- **Partitioning ≠ network partitions** (netsplits), which are network faults (Chapter 9).

<div class="hook" markdown="1">
**Replication copies the data; sharding splits it.** Real systems do both: each shard is replicated, and each node holds a mix of leader and follower shards.
</div>

## 2. When sharding is worth it
{: .era-2}

| Pros | Cons |
|---|---|
| **Scalability**: spread data volume and **write throughput** over many nodes (for read throughput alone, read scaling from Chapter 6 may be enough) | **Complexity**: you must choose a **partition key**; all records with the same key go in the same shard |
| The main tool for **horizontal scaling** (scale-out, shared-nothing): add more, smaller machines instead of a bigger one | Finding a record is fast if you know its shard, but otherwise needs an **inefficient search of every shard** |
| Shards can process their data and queries **in parallel** | The sharding scheme is **hard to change** later |
| | Fine for key-value data; harder for relational data with **secondary indexes** and **joins** across shards (section 9) |
| | Writes touching several shards need **distributed transactions** (Chapter 8): available in some databases, but usually much slower and a possible bottleneck |
{: .wrap-first}

- **Rule of thumb:** replication is useful at any scale; sharding is a **heavyweight solution for large scale**. If one machine can handle your data and writes (and one machine can do a lot), stick to a **single-shard** database.
- **Sharding inside one machine:** some systems run **one single-threaded process per CPU core** and shard across them, to use all cores or to suit **NUMA** (nonuniform memory access) hardware, where some memory banks are closer to some CPUs. Examples: **Redis**, **VoltDB**, **FoundationDB**.

<div class="hook" markdown="1">
**Shard when one machine can't hold the data or take the writes, not before.** The partition key you pick decides which queries stay cheap, and it's hard to change.
</div>

## 3. Sharding for multitenancy
{: .era-3}

**Multitenant** SaaS and cloud services serve many **tenants** (customers). A tenant may have many users, but its dataset is **self-contained**, e.g. each business on an email marketing service. Sharding can give each tenant its own shard, or group small tenants into a bigger shard; shards may be separate databases (Chapter 4's embedded engines) or separately managed parts of one logical database.

| Advantage | Why |
|---|---|
| **Resource isolation** | One tenant's expensive operation is less likely to slow tenants on other shards |
| **Permission isolation** | With data physically separate, an access-control bug is less likely to show one tenant another's data |
| **Cell-based architecture** | Shard the **application services** too: a **cell** holds the services and storage for a set of tenants and runs largely independently, so a fault stays inside one cell (**fault isolation**) |
| **Per-tenant backup and restore** | Restore one tenant (say, after they deleted something important) without touching the others |
| **Regulatory compliance** | GDPR and CCPA give people the right to access and delete their data; with one shard per person, that's a simple export or delete |
| **Data residence** | A region-aware database can place a tenant's shard in the **jurisdiction** the law requires |
| **Gradual schema rollout** | Migrate one tenant at a time and catch problems early, though doing it **transactionally** is hard |
{: .wrap-first}

| Challenge | Why |
|---|---|
| **A tenant too big for one node** | Then you must shard **within** the tenant, which is back to sharding for scale |
| **Many tiny tenants** | One shard each costs too much overhead; grouping them raises the question of **moving tenants** as they grow |
| **Cross-tenant features** | Joining data across tenants means joining across shards |
{: .wrap-first}

<div class="hook" markdown="1">
**One tenant, one shard (or cell):** isolation of load, permissions, faults, backups, law and schema changes, as long as no tenant outgrows a node.
</div>

## 4. Sharding by key range
{: .era-4}

**Goal of any scheme:** spread data **and query load** evenly, so 10 nodes handle 10 times the data and throughput of one, and **rebalance** when nodes are added or removed. You need an algorithm from **partition key** to shard: in a key-value store, usually the key or its first part; in a relational table, a column (not necessarily the primary key). The algorithm must also make **rebalancing** possible, so hot spots can be relieved.

| Term | What it means |
|---|---|
| **Skew** | Some shards get more data or queries than others; in the extreme, 9 of 10 nodes sit idle |
| **Hot shard** (hot spot) | A shard with disproportionately high load |
| **Hot key** | One key with very high load, e.g. a celebrity on a social network |
{: .wrap-first}

**Key-range sharding:** each shard owns a **contiguous range** of keys, from a minimum to a maximum, like the volumes of a printed encyclopedia.

- **Boundaries follow the data**, not the alphabet: equal letter ranges would make some volumes far bigger than others.
- Set **manually** (Vitess, the MySQL sharding layer) or **automatically** (Bigtable, HBase, MongoDB's range option, CockroachDB, RethinkDB, FoundationDB). YugabyteDB offers both kinds of tablet splitting.
- **Sorted within each shard** (B-tree or SSTables, Chapter 4), so **range scans are easy**, and a key can act as a **concatenated index**, fetching related records in one query.

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="c7d2-title c7d2-desc">
<title id="c7d2-title">Six sensor readings, sharded by key range and by hash range</title>
<desc id="c7d2-desc">Six consecutive readings keyed by timestamp, 09:04 to 09:09 on 16 December 2026. Left, key-range sharding by time: shard 0 holds up to September 2026, shard 1 October, shard 2 November and shard 3 December onwards. All six writes go to shard 3, a hot spot, while range scans stay cheap because one month is one shard. The fix is to prefix keys with a sensor ID. Right, hash-range sharding using the first 16 bits of MD5, a number from 0 to 65,535, split into four equal ranges. The six timestamps hash to 7,756 (shard 0), 63,720 (shard 3), 44,143 (shard 2), 15,022 (shard 0), 49,102 (shard 2) and 24,561 (shard 1), so neighbouring timestamps scatter across all four shards, and a time-range query must ask every shard.</desc>
<defs><marker id="c7d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Same six writes, two ways to shard them</text>
<rect class="box-soft" x="24" y="52" width="466" height="350" rx="12"/>
<rect class="box-soft" x="510" y="52" width="466" height="350" rx="12"/>
<text class="t-head" x="44" y="82" style="fill:var(--era-4)">Key range (sorted by time)</text>
<text class="t-head" x="530" y="82" style="fill:var(--era-4)">Hash range (first 16 bits of MD5)</text>
<g class="box"><rect x="44" y="96" width="62" height="30" rx="6"/><rect x="112" y="96" width="62" height="30" rx="6"/><rect x="180" y="96" width="62" height="30" rx="6"/><rect x="248" y="96" width="62" height="30" rx="6"/><rect x="316" y="96" width="62" height="30" rx="6"/><rect x="384" y="96" width="62" height="30" rx="6"/></g>
<g class="t-sub" text-anchor="middle" style="fill:#1f2430"><text x="75" y="116">09:04</text><text x="143" y="116">09:05</text><text x="211" y="116">09:06</text><text x="279" y="116">09:07</text><text x="347" y="116">09:08</text><text x="415" y="116">09:09</text></g>
<g class="wire"><path d="M75 126L412 194" marker-end="url(#c7d2-arrow)"/><path d="M143 126L414 194" marker-end="url(#c7d2-arrow)"/><path d="M211 126L416 194" marker-end="url(#c7d2-arrow)"/><path d="M279 126L418 194" marker-end="url(#c7d2-arrow)"/><path d="M347 126L420 194" marker-end="url(#c7d2-arrow)"/><path d="M415 126L422 194" marker-end="url(#c7d2-arrow)"/></g>
<g class="box"><rect x="44" y="200" width="100" height="62" rx="8"/><rect x="152" y="200" width="100" height="62" rx="8"/><rect x="260" y="200" width="100" height="62" rx="8"/></g>
<rect x="368" y="200" width="106" height="62" rx="8" style="fill:color-mix(in srgb, var(--era-4) 14%, #fff);stroke:var(--era-4);stroke-width:2"/>
<g class="t-sub" text-anchor="middle"><text x="94" y="224" style="fill:#1f2430;font-weight:700">Shard 0</text><text x="94" y="244">to Sep 2026</text><text x="202" y="224" style="fill:#1f2430;font-weight:700">Shard 1</text><text x="202" y="244">Oct 2026</text><text x="310" y="224" style="fill:#1f2430;font-weight:700">Shard 2</text><text x="310" y="244">Nov 2026</text><text x="421" y="224" style="fill:var(--era-4);font-weight:700">Shard 3</text><text x="421" y="244">Dec 2026 →</text></g>
<text class="t-sub" x="44" y="296" style="fill:var(--era-4);font-weight:700">All six writes hit shard 3: a hot spot.</text>
<text class="t-sub" x="44" y="320">+ Range scans are cheap: one month is one shard.</text>
<text class="t-sub" x="44" y="344">Fix: key = sensor ID + timestamp, spreading writes</text>
<text class="t-sub" x="44" y="364">across sensors, but then a time range needs</text>
<text class="t-sub" x="44" y="384">one range query per sensor.</text>
<g style="fill:color-mix(in srgb, var(--era-4) 6%, #fff);stroke:#d5d9e0;stroke-width:1.5"><rect x="530" y="140" width="106" height="36"/><rect x="636" y="140" width="107" height="36"/><rect x="743" y="140" width="106" height="36"/><rect x="849" y="140" width="107" height="36"/></g>
<g class="t-sub" text-anchor="middle"><text x="583" y="198">shard 0</text><text x="690" y="198">shard 1</text><text x="796" y="198">shard 2</text><text x="903" y="198">shard 3</text></g>
<g class="t-sub" style="font-size:12px"><text x="530" y="218">0</text><text x="636" y="218" text-anchor="middle">16,384</text><text x="743" y="218" text-anchor="middle">32,768</text><text x="849" y="218" text-anchor="middle">49,152</text><text x="956" y="218" text-anchor="end">65,535</text></g>
<g style="fill:var(--era-4)"><circle cx="580" cy="158" r="6"/><circle cx="944" cy="158" r="6"/><circle cx="817" cy="158" r="6"/><circle cx="628" cy="158" r="6"/><circle cx="845" cy="158" r="6"/><circle cx="690" cy="158" r="6"/></g>
<g class="t-sub" text-anchor="middle" style="font-size:12px;fill:#1f2430"><text x="580" y="132">09:04</text><text x="628" y="132">09:07</text><text x="690" y="132">09:09</text><text x="812" y="132">09:06</text><text x="852" y="118">09:08</text><text x="940" y="132">09:05</text></g>
<g class="t-sub"><text x="530" y="250">09:04 → 7,756 → shard 0</text><text x="530" y="272">09:05 → 63,720 → shard 3</text><text x="530" y="294">09:06 → 44,143 → shard 2</text><text x="750" y="250">09:07 → 15,022 → shard 0</text><text x="750" y="272">09:08 → 49,102 → shard 2</text><text x="750" y="294">09:09 → 24,561 → shard 1</text></g>
<text class="t-sub" x="530" y="330" style="fill:var(--era-4);font-weight:700">Neighbouring timestamps scatter: no hot spot.</text>
<text class="t-sub" x="530" y="354">− A time-range query must ask every shard.</text>
<text class="t-sub" x="530" y="378">Shards can still split when too big or too busy.</text>
</svg>
</figure>

**The catch: hot spots from nearby keys.** If the key is a timestamp, each shard is a slice of time and **every new write lands in the current one**. Fix: put something else first, e.g. **sensor ID, then timestamp**. Writes from many sensors spread out, but fetching several sensors over a time range now takes **one range query per sensor**.

### Rebalancing key ranges

| Mechanism | Detail |
|---|---|
| **Pre-splitting** | An empty database has no ranges to split, so HBase and MongoDB let you configure initial shards; you must **guess the key distribution** |
| **Splitting** | As data and writes grow, a shard splits into two or more contiguous subranges, which can move to other nodes. Like a B-tree's top level splitting (Chapter 4). |
| **Merging** | After big deletes, adjacent small shards can merge |
| **Split triggers** | A **size** limit (HBase's default: **10 GB**) or, in some systems, **sustained high write throughput**, so a hot but small shard can still split |
| **Shard count** | **Adapts to the data volume**: few shards (little overhead) for little data, with a cap on each shard's size as data grows |
| **Cost** | Splitting **rewrites all the shard's data** into new files, like LSM compaction, and the shard that needs splitting is usually the busy one, so splitting can **overload** it |
{: .wrap-first}

<div class="hook" markdown="1">
**Key ranges keep neighbours together:** cheap range scans, but sequential keys like timestamps all hammer one shard. Shards split as they grow, at the cost of rewriting them.
</div>

## 5. Sharding by hash of key
{: .era-5}

If you don't need nearby keys together (e.g. **tenant IDs**), **hash the partition key first**. A good hash turns skewed input into **uniformly spread** output: a 32-bit hash gives a seemingly random number from 0 to 2^32 − 1, and similar inputs get very different hashes, but the **same input always gets the same output**.

- **Needn't be cryptographic:** MongoDB uses **MD5**; Cassandra and ScyllaDB use **Murmur3**.
- **Language built-ins can be unsuitable:** Java's `Object.hashCode()` and Ruby's `Object#hash` may give **different values in different processes**. Python's `hash()` on strings has the same trap, since it's randomised per process:

```python
import hashlib

# python3 -c 'print(hash("asha"))' prints a different number on every run: fine for a dict, wrong for sharding

def stable_hash(key: str) -> int:
    """Same number for the same key, in every process, on every machine."""
    return int.from_bytes(hashlib.md5(key.encode()).digest()[:8], "big")

def shard_for(key: str, num_shards: int = 1000) -> int:
    return stable_hash(key) % num_shards
```

### Fixed number of shards, not hash mod N

<figure class="diagram">
<svg viewBox="0 0 1000 490" role="img" aria-labelledby="c7d3-title c7d3-desc">
<title id="c7d3-title">Adding a fourth node: hash mod N versus a fixed number of shards</title>
<desc id="c7d3-desc">Top: keys with hashes 0 to 11 assigned by hash modulo the number of nodes. With 3 nodes the nodes are 0,1,2,0,1,2,0,1,2,0,1,2; with 4 nodes they are 0,1,2,3,0,1,2,3,0,1,2,3. Only hashes 0, 1 and 2 stay put; 9 of 12 keys change node, 75 percent, even though the new node only needs a quarter of the data. Bottom: 12 fixed shards, where a key's shard never changes. Before, node 0 holds shards 0 to 3, node 1 holds 4 to 7 and node 2 holds 8 to 11. After adding node 3, each existing node hands it one whole shard, shards 3, 7 and 11, so only 3 of 12 shards move, 25 percent, which is the minimum.</desc>
<text class="t-title" x="24" y="32">Adding a fourth node</text>
<rect class="box-soft" x="24" y="52" width="952" height="196" rx="12"/>
<text class="t-cap" x="44" y="80">HASH % NUMBER OF NODES</text>
<text class="t-sub" x="44" y="112" style="font-weight:700;fill:#1f2430">hash</text>
<text class="t-sub" x="44" y="152" style="font-weight:700;fill:#1f2430">3 nodes</text>
<text class="t-sub" x="44" y="192" style="font-weight:700;fill:#1f2430">4 nodes</text>
<g class="t-sub" text-anchor="middle"><text x="201" y="112">0</text><text x="267" y="112">1</text><text x="333" y="112">2</text><text x="399" y="112">3</text><text x="465" y="112">4</text><text x="531" y="112">5</text><text x="597" y="112">6</text><text x="663" y="112">7</text><text x="729" y="112">8</text><text x="795" y="112">9</text><text x="861" y="112">10</text><text x="927" y="112">11</text></g>
<g class="box"><rect x="170" y="130" width="62" height="34" rx="6"/><rect x="236" y="130" width="62" height="34" rx="6"/><rect x="302" y="130" width="62" height="34" rx="6"/><rect x="368" y="130" width="62" height="34" rx="6"/><rect x="434" y="130" width="62" height="34" rx="6"/><rect x="500" y="130" width="62" height="34" rx="6"/><rect x="566" y="130" width="62" height="34" rx="6"/><rect x="632" y="130" width="62" height="34" rx="6"/><rect x="698" y="130" width="62" height="34" rx="6"/><rect x="764" y="130" width="62" height="34" rx="6"/><rect x="830" y="130" width="62" height="34" rx="6"/><rect x="896" y="130" width="62" height="34" rx="6"/>
<rect x="170" y="170" width="62" height="34" rx="6"/><rect x="236" y="170" width="62" height="34" rx="6"/><rect x="302" y="170" width="62" height="34" rx="6"/></g>
<g style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5);stroke-width:1.5"><rect x="368" y="170" width="62" height="34" rx="6"/><rect x="434" y="170" width="62" height="34" rx="6"/><rect x="500" y="170" width="62" height="34" rx="6"/><rect x="566" y="170" width="62" height="34" rx="6"/><rect x="632" y="170" width="62" height="34" rx="6"/><rect x="698" y="170" width="62" height="34" rx="6"/><rect x="764" y="170" width="62" height="34" rx="6"/><rect x="830" y="170" width="62" height="34" rx="6"/><rect x="896" y="170" width="62" height="34" rx="6"/></g>
<g class="t-item" text-anchor="middle"><text x="201" y="152">N0</text><text x="267" y="152">N1</text><text x="333" y="152">N2</text><text x="399" y="152">N0</text><text x="465" y="152">N1</text><text x="531" y="152">N2</text><text x="597" y="152">N0</text><text x="663" y="152">N1</text><text x="729" y="152">N2</text><text x="795" y="152">N0</text><text x="861" y="152">N1</text><text x="927" y="152">N2</text>
<text x="201" y="192">N0</text><text x="267" y="192">N1</text><text x="333" y="192">N2</text><text x="399" y="192">N3</text><text x="465" y="192">N0</text><text x="531" y="192">N1</text><text x="597" y="192">N2</text><text x="663" y="192">N3</text><text x="729" y="192">N0</text><text x="795" y="192">N1</text><text x="861" y="192">N2</text><text x="927" y="192">N3</text></g>
<text class="t-sub" x="44" y="232" style="fill:var(--era-5);font-weight:700">9 of 12 keys change node (75%), though the new node needs only a quarter of the data.</text>
<rect class="box-soft" x="24" y="264" width="952" height="210" rx="12"/>
<text class="t-cap" x="44" y="292">FIXED 12 SHARDS: KEY → SHARD NEVER CHANGES, ONLY SHARD → NODE</text>
<text class="t-sub" x="44" y="340" style="font-weight:700;fill:#1f2430">Before</text>
<text class="t-sub" x="44" y="414" style="font-weight:700;fill:#1f2430">After</text>
<g class="box"><rect x="170" y="306" width="250" height="60" rx="8"/><rect x="440" y="306" width="250" height="60" rx="8"/><rect x="710" y="306" width="250" height="60" rx="8"/>
<rect x="170" y="380" width="186" height="60" rx="8"/><rect x="368" y="380" width="186" height="60" rx="8"/><rect x="566" y="380" width="186" height="60" rx="8"/></g>
<rect x="764" y="380" width="194" height="60" rx="8" style="fill:color-mix(in srgb, var(--era-5) 8%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<g class="t-cap" style="font-size:11px"><text x="182" y="322">NODE 0</text><text x="452" y="322">NODE 1</text><text x="722" y="322">NODE 2</text><text x="182" y="396">NODE 0</text><text x="380" y="396">NODE 1</text><text x="578" y="396">NODE 2</text><text x="776" y="396" style="fill:var(--era-5)">NODE 3 (NEW)</text></g>
<g style="fill:#f7f8fa;stroke:#d5d9e0;stroke-width:1">
<rect x="182" y="328" width="52" height="28" rx="5"/><rect x="240" y="328" width="52" height="28" rx="5"/><rect x="298" y="328" width="52" height="28" rx="5"/>
<rect x="452" y="328" width="52" height="28" rx="5"/><rect x="510" y="328" width="52" height="28" rx="5"/><rect x="568" y="328" width="52" height="28" rx="5"/>
<rect x="722" y="328" width="52" height="28" rx="5"/><rect x="780" y="328" width="52" height="28" rx="5"/><rect x="838" y="328" width="52" height="28" rx="5"/>
<rect x="182" y="402" width="52" height="28" rx="5"/><rect x="240" y="402" width="52" height="28" rx="5"/><rect x="298" y="402" width="52" height="28" rx="5"/>
<rect x="380" y="402" width="52" height="28" rx="5"/><rect x="438" y="402" width="52" height="28" rx="5"/><rect x="496" y="402" width="52" height="28" rx="5"/>
<rect x="578" y="402" width="52" height="28" rx="5"/><rect x="636" y="402" width="52" height="28" rx="5"/><rect x="694" y="402" width="52" height="28" rx="5"/>
</g>
<g style="fill:color-mix(in srgb, var(--era-5) 16%, #fff);stroke:var(--era-5);stroke-width:1.5">
<rect x="356" y="328" width="52" height="28" rx="5"/><rect x="626" y="328" width="52" height="28" rx="5"/><rect x="896" y="328" width="52" height="28" rx="5"/>
<rect x="776" y="402" width="52" height="28" rx="5"/><rect x="834" y="402" width="52" height="28" rx="5"/><rect x="892" y="402" width="52" height="28" rx="5"/>
</g>
<g class="t-sub" text-anchor="middle" style="fill:#1f2430;font-size:13px">
<text x="208" y="347">S0</text><text x="266" y="347">S1</text><text x="324" y="347">S2</text><text x="382" y="347">S3</text>
<text x="478" y="347">S4</text><text x="536" y="347">S5</text><text x="594" y="347">S6</text><text x="652" y="347">S7</text>
<text x="748" y="347">S8</text><text x="806" y="347">S9</text><text x="864" y="347">S10</text><text x="922" y="347">S11</text>
<text x="208" y="421">S0</text><text x="266" y="421">S1</text><text x="324" y="421">S2</text>
<text x="406" y="421">S4</text><text x="464" y="421">S5</text><text x="522" y="421">S6</text>
<text x="604" y="421">S8</text><text x="662" y="421">S9</text><text x="720" y="421">S10</text>
<text x="802" y="421">S3</text><text x="860" y="421">S7</text><text x="918" y="421">S11</text>
</g>
<text class="t-sub" x="44" y="462" style="fill:var(--era-5);font-weight:700">3 of 12 shards move (25%): exactly the new node's fair share, and nothing else.</text>
</svg>
</figure>

| Approach | How it works | Trade-off |
|---|---|---|
| **Hash mod N** | `hash(key) % N` picks one of N nodes | Change N and **most keys move** (3 → 4 nodes: about 75%). Easy to compute, terrible to rebalance. |
| **Fixed number of shards** | Create **many more shards than nodes** from the start (e.g. 1,000 shards on 10 nodes, 100 each); `hash(key) % 1000` picks the shard; the system tracks **shard → node** separately. A new node takes whole shards from the others; a removed node's shards are handed out in reverse. | Only **whole shards move** (cheaper than splitting). Reads and writes use the **old assignment** until a transfer finishes. **Can't have more nodes than shards**; a wrong guess means expensive **resharding**, sometimes with downtime. |
| **Hash range** | Each shard owns a **contiguous range of hash values**, e.g. with a 16-bit hash (0–65,535): 0–16,383 to shard 0, 16,384–32,767 to shard 1, and so on | Shards **split** when too big or busy, so their number adapts to the data. **Range queries on the partition key are inefficient**, because its keys are scattered across shards. |
{: .wrap-first}

- **Choosing the shard count:** pick one **divisible by many numbers**, so data splits evenly over various node counts (not only powers of 2). Give **more shards to more powerful nodes** to handle mixed hardware.
- **Fixed shards are used by** Citus (PostgreSQL sharding), Riak, Elasticsearch and Couchbase. They work if you can estimate the number of shards needed up front.
- **Sizing problem:** each shard holds a fixed **fraction** of the data, so shards grow with the dataset. Too big: rebalancing and recovery from node failures become expensive. Too small: too much overhead. It's hard to stay "just right" if the dataset size varies a lot.
- **Hash range keeps compound keys useful:** if the key has several columns and only the **first is the partition key**, records sharing it stay in one shard, sorted by the rest, so **range queries on the later columns** are still efficient. For example, in Cassandra-style syntax:

```sql
-- Partition key: sensor_id (hashed to pick the shard). Within the shard, rows sorted by taken_at.
CREATE TABLE readings (
  sensor_id text, taken_at timestamp, value double,
  PRIMARY KEY ((sensor_id), taken_at)
);

-- One shard, one sorted range scan:
SELECT * FROM readings WHERE sensor_id = 'leeds-17' AND taken_at >= '2026-12-01' AND taken_at < '2027-01-01';

-- No partition key: every shard has to be asked
SELECT * FROM readings WHERE taken_at >= '2026-12-01' AND taken_at < '2027-01-01';
```
- **Hash range is used by** YugabyteDB and DynamoDB, and is an option in MongoDB.

**Cassandra and ScyllaDB's variant:** split the hash space into ranges **proportional to the number of nodes** with **random boundaries**: **16 ranges per node** by default in Cassandra, **256** in ScyllaDB. Random ranges vary in size, but with many per node the imbalance **evens out**. A new node takes **parts of several existing ranges** from different nodes: a roughly fair share, with no more data moved than needed.

<figure class="diagram">
<svg viewBox="0 0 1000 340" role="img" aria-labelledby="c7d6-title c7d6-desc">
<title id="c7d6-title">Cassandra-style hash ranges: random boundaries, several ranges per node</title>
<desc id="c7d6-desc">The hash space, here 0 to 1023, is cut at random boundaries into two ranges per node. Before: node 0 owns 0 to 140 and 420 to 600 (320 values), node 1 owns 140 to 310 and 600 to 790 (360), node 2 owns 310 to 420 and 790 to 1024 (344). The ranges are uneven, but each node's total evens out. After node 3 joins, it takes part of one range from each existing node: 250 to 310 from node 1, 520 to 600 from node 0 and 910 to 1024 from node 2, 254 values in total. Totals become node 0: 240, node 1: 300, node 2: 230, node 3: 254, roughly a quarter each, and no other data moves.</desc>
<text class="t-title" x="24" y="32">Many random ranges per node (Cassandra, ScyllaDB)</text>
<text class="t-cap" x="24" y="74">HASH SPACE 0–1023 · TWO RANGES PER NODE (CASSANDRA: 16, SCYLLADB: 256)</text>
<text class="t-head" x="24" y="117">Before</text>
<text class="t-sub" x="24" y="136">3 nodes</text>
<rect class="box" x="150.0" y="92" width="109.4" height="44"/>
<text class="t-sub" x="204.7" y="119" text-anchor="middle" style="fill:#1f2430;font-weight:700">N0</text>
<rect class="box" x="259.4" y="92" width="132.8" height="44"/>
<text class="t-sub" x="325.8" y="119" text-anchor="middle" style="fill:#1f2430;font-weight:700">N1</text>
<rect class="box" x="392.2" y="92" width="85.9" height="44"/>
<text class="t-sub" x="435.1" y="119" text-anchor="middle" style="fill:#1f2430;font-weight:700">N2</text>
<rect class="box" x="478.1" y="92" width="140.7" height="44"/>
<text class="t-sub" x="548.5" y="119" text-anchor="middle" style="fill:#1f2430;font-weight:700">N0</text>
<rect class="box" x="618.8" y="92" width="148.4" height="44"/>
<text class="t-sub" x="693.0" y="119" text-anchor="middle" style="fill:#1f2430;font-weight:700">N1</text>
<rect class="box" x="767.2" y="92" width="182.8" height="44"/>
<text class="t-sub" x="858.6" y="119" text-anchor="middle" style="fill:#1f2430;font-weight:700">N2</text>
<text class="t-sub" x="150.0" y="152" text-anchor="middle" style="font-size:11.5px">0</text>
<text class="t-sub" x="259.4" y="152" text-anchor="middle" style="font-size:11.5px">140</text>
<text class="t-sub" x="392.2" y="152" text-anchor="middle" style="font-size:11.5px">310</text>
<text class="t-sub" x="478.1" y="152" text-anchor="middle" style="font-size:11.5px">420</text>
<text class="t-sub" x="618.8" y="152" text-anchor="middle" style="font-size:11.5px">600</text>
<text class="t-sub" x="767.2" y="152" text-anchor="middle" style="font-size:11.5px">790</text>
<text class="t-sub" x="950.0" y="152" text-anchor="middle" style="font-size:11.5px">1024</text>
<text class="t-head" x="24" y="221">After</text>
<text class="t-sub" x="24" y="240">node 3 joins</text>
<rect class="box" x="150.0" y="196" width="109.4" height="44"/>
<text class="t-sub" x="204.7" y="223" text-anchor="middle" style="fill:#1f2430;font-weight:700">N0</text>
<rect class="box" x="259.4" y="196" width="85.9" height="44"/>
<text class="t-sub" x="302.4" y="223" text-anchor="middle" style="fill:#1f2430;font-weight:700">N1</text>
<rect style="fill:color-mix(in srgb, var(--era-5) 18%, #fff);stroke:var(--era-5);stroke-width:1.5" x="345.3" y="196" width="46.9" height="44"/>
<text class="t-sub" x="368.8" y="223" text-anchor="middle" style="fill:var(--era-5);font-weight:700">N3</text>
<rect class="box" x="392.2" y="196" width="85.9" height="44"/>
<text class="t-sub" x="435.1" y="223" text-anchor="middle" style="fill:#1f2430;font-weight:700">N2</text>
<rect class="box" x="478.1" y="196" width="78.1" height="44"/>
<text class="t-sub" x="517.2" y="223" text-anchor="middle" style="fill:#1f2430;font-weight:700">N0</text>
<rect style="fill:color-mix(in srgb, var(--era-5) 18%, #fff);stroke:var(--era-5);stroke-width:1.5" x="556.2" y="196" width="62.6" height="44"/>
<text class="t-sub" x="587.5" y="223" text-anchor="middle" style="fill:var(--era-5);font-weight:700">N3</text>
<rect class="box" x="618.8" y="196" width="148.4" height="44"/>
<text class="t-sub" x="693.0" y="223" text-anchor="middle" style="fill:#1f2430;font-weight:700">N1</text>
<rect class="box" x="767.2" y="196" width="93.7" height="44"/>
<text class="t-sub" x="814.0" y="223" text-anchor="middle" style="fill:#1f2430;font-weight:700">N2</text>
<rect style="fill:color-mix(in srgb, var(--era-5) 18%, #fff);stroke:var(--era-5);stroke-width:1.5" x="860.9" y="196" width="89.1" height="44"/>
<text class="t-sub" x="905.5" y="223" text-anchor="middle" style="fill:var(--era-5);font-weight:700">N3</text>
<text class="t-sub" x="150.0" y="256" text-anchor="middle" style="font-size:11.5px">0</text>
<text class="t-sub" x="259.4" y="256" text-anchor="middle" style="font-size:11.5px">140</text>
<text class="t-sub" x="345.3" y="256" text-anchor="middle" style="font-size:11.5px">250</text>
<text class="t-sub" x="392.2" y="256" text-anchor="middle" style="font-size:11.5px">310</text>
<text class="t-sub" x="478.1" y="256" text-anchor="middle" style="font-size:11.5px">420</text>
<text class="t-sub" x="556.2" y="256" text-anchor="middle" style="font-size:11.5px">520</text>
<text class="t-sub" x="618.8" y="256" text-anchor="middle" style="font-size:11.5px">600</text>
<text class="t-sub" x="767.2" y="256" text-anchor="middle" style="font-size:11.5px">790</text>
<text class="t-sub" x="860.9" y="256" text-anchor="middle" style="font-size:11.5px">910</text>
<text class="t-sub" x="950.0" y="256" text-anchor="middle" style="font-size:11.5px">1024</text>
<text class="t-sub" x="24" y="296">Before: N0 320, N1 360, N2 344. Ranges are uneven, but with several per node the totals even out.</text>
<text class="t-sub" x="24" y="320" style="fill:var(--era-5);font-weight:700">After: N3 takes a slice from each node (60 + 80 + 114 = 254). Totals 240 / 300 / 230 / 254; nothing else moves.</text>
</svg>
</figure>

### Partitioning in data warehouses

The same idea with different words: in **BigQuery** the partition key picks the partition and **cluster columns** set the sort order within it; **Snowflake** assigns **micro-partitions** automatically but lets you define **cluster keys**; **Delta Lake** supports manual and automatic partitioning plus cluster keys. Clustering speeds up range scans and also improves **compression and filtering**.

### Consistent hashing

A **consistent hashing** algorithm maps keys to a given number of shards so that (1) each shard gets **roughly equal** numbers of keys, and (2) when the number of shards changes, **as few keys as possible move**. "Consistent" here means a key **tends to stay put**; nothing to do with replica consistency (Chapter 6) or ACID consistency (Chapter 8).

| Algorithm | When a node is added |
|---|---|
| **Original consistent hashing** (close to Cassandra and ScyllaDB's scheme) | A few existing ranges are **split** to give the new node subranges |
| **Rendezvous hashing** (highest random weight) | The new node takes **individual keys scattered** across all the other nodes |
| **Jump consistent hashing** | The same: individual keys from everywhere |
{: .wrap-first}

Which suits you depends on the application. Rendezvous hashing is short enough to sketch: score every node for a key and pick the highest, so a new node only wins the keys where **it** scores highest:

```python
def rendezvous(key: str, nodes: list[str]) -> str:
    return max(nodes, key=lambda node: stable_hash(f"{node}:{key}"))   # stable_hash from above

# Measured on 100,000 keys, going from 3 nodes to 4:
#   hash % N:   about 75% of keys change node
#   rendezvous: about 25% move, and every one of them moves to the new node
```

<div class="hook" markdown="1">
**Never `hash % nodes`.** Use many fixed shards (move whole shards), hash ranges (split as you grow) or consistent hashing (move only the new node's share).
</div>

<div class="interview" markdown="1">
When you shard in a design, name the partition key and say why: what the hot queries filter on, whether you need range scans (key range) or even spread (hash), and how you'll add nodes (fixed shards or splitting). Then say which queries become scatter/gather across all shards.
</div>

## 6. Skewed workloads and hot spots
{: .era-6}

Even hashing spreads **keys** evenly, not **load**. If some keys have far more data or requests (a **celebrity's post** drawing millions of comments, keyed by user ID or post ID), some nodes still overload while others idle.

| Remedy | How | Cost |
|---|---|---|
| **Flexible shard boundaries** | Range-based (key or hash) sharding can put one hot key in **a shard of its own**, even on a dedicated machine | Needs a system that supports it |
| **Split the key in the application** | Add a **random number** to the start or end of a hot key; two random digits spread its writes over **100 keys** on different shards | **Reads** must fetch and combine all 100 (read load per shard isn't reduced, only writes); you must **track which keys are split** and have a process to convert a key into a managed hot key |
| **Automated heat management** | Large cloud services detect and handle hot shards themselves: Amazon calls it **heat management** or **adaptive capacity** | Details beyond the book |
{: .wrap-first}

```python
import random

HOT_KEYS = {"post:9001"}        # bookkeeping: which keys are currently split

def key_for_write(key: str) -> str:
    if key in HOT_KEYS:
        return f"{key}#{random.randrange(100):02d}"     # writes spread over 100 keys
    return key

def keys_for_read(key: str) -> list[str]:
    if key in HOT_KEYS:
        return [f"{key}#{i:02d}" for i in range(100)]   # reads must gather all 100
    return [key]
```

- Only split the **few** hot keys; for everything else it's pure overhead.
- **Load changes over time:** a viral post is hot for a couple of days, then calms down. And some keys are **hot for writes**, others **for reads**, needing different strategies.

<div class="hook" markdown="1">
**Uniform keys don't mean uniform load.** Isolate a hot key in its own shard, or salt it to split writes, and pay for it on every read.
</div>

## 7. Automatic vs manual rebalancing
{: .era-7}

| Mode | Upside | Downside |
|---|---|---|
| **Fully automatic** | Little routine operational work; can **autoscale**. DynamoDB is promoted as adding or removing shards **within minutes** as load changes. | **Unpredictable.** Rebalancing reroutes requests and moves lots of data, which can **overload the network or nodes** and hurt other requests. Near maximum write throughput, splitting may **not keep up** with incoming writes. |
| **Middle ground** | Couchbase and Riak **suggest** an assignment; an administrator **commits** it | Slower |
| **Manual** (human in the loop) | Prevents operational surprises; lets you **rebalance ahead** of known surges (Cyber Monday sales, World Cup ticket sales) | Slower than automatic |
{: .wrap-first}

**The dangerous combination: automatic rebalancing + automatic failure detection.** One node is overloaded and slow. Others decide it's dead and move its load away, piling load onto **other nodes and the network**. They slow down, get suspected too, and you have a **cascading failure**.

<div class="hook" markdown="1">
**Moving shards is itself heavy load.** Automate it with care, and never let "slow" be mistaken for "dead" in a way that triggers more moving.
</div>

## 8. Request routing
{: .era-8}

**Request routing:** knowing which node (IP address and port) to contact for a key. It's like **service discovery** (Chapter 5), except stateless service instances are interchangeable, while a key can only be served by **a replica of its shard**. So routing must know **key → shard** and **shard → node**.

<figure class="diagram">
<svg viewBox="0 0 1000 418" role="img" aria-labelledby="c7d4-title c7d4-desc">
<title id="c7d4-title">Three ways to route a request to the node that owns the key</title>
<desc id="c7d4-desc">Three panels, each with a client and nodes 0, 1 and 2, where node 2 owns the key. Panel 1, ask any node: the client contacts node 0, perhaps via a round-robin load balancer; node 0 does not own the key, so it forwards the request to node 2 and passes the reply back. Panel 2, routing tier: the client sends every request to a routing tier, a shard-aware load balancer that handles no data itself, which forwards it to node 2. Panel 3, shard-aware client: the client knows the shard map and connects straight to node 2. Below, a coordination service such as ZooKeeper or etcd, or a built-in Raft implementation, holds the authoritative map from shards to nodes, using consensus to avoid split brain; routing tiers and clients subscribe and are notified of changes.</desc>
<defs><marker id="c7d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Finding the node that owns the key</text>
<rect class="box-soft" x="24" y="52" width="308" height="262" rx="12"/>
<rect class="box-soft" x="346" y="52" width="308" height="262" rx="12"/>
<rect class="box-soft" x="668" y="52" width="308" height="262" rx="12"/>
<text class="t-cap" x="44" y="80">1 · ASK ANY NODE</text>
<text class="t-cap" x="366" y="80">2 · ROUTING TIER</text>
<text class="t-cap" x="688" y="80">3 · SHARD-AWARE CLIENT</text>
<g class="box"><rect x="118" y="94" width="120" height="40" rx="8"/><rect x="440" y="94" width="120" height="40" rx="8"/><rect x="440" y="164" width="120" height="40" rx="8"/><rect x="742" y="94" width="160" height="40" rx="8"/>
<rect x="44" y="234" width="76" height="40" rx="8"/><rect x="140" y="234" width="76" height="40" rx="8"/>
<rect x="366" y="234" width="76" height="40" rx="8"/><rect x="462" y="234" width="76" height="40" rx="8"/>
<rect x="688" y="234" width="76" height="40" rx="8"/><rect x="784" y="234" width="76" height="40" rx="8"/></g>
<g style="fill:color-mix(in srgb, var(--era-8) 14%, #fff);stroke:var(--era-8);stroke-width:2"><rect x="236" y="234" width="76" height="40" rx="8"/><rect x="558" y="234" width="76" height="40" rx="8"/><rect x="880" y="234" width="76" height="40" rx="8"/></g>
<g class="t-sub" text-anchor="middle" style="fill:#1f2430;font-weight:700"><text x="178" y="119">Client</text><text x="500" y="119">Client</text><text x="500" y="189">Routing tier</text><text x="822" y="119">Client + shard map</text>
<text x="82" y="259">Node 0</text><text x="178" y="259">Node 1</text><text x="274" y="259" style="fill:var(--era-8)">Node 2</text>
<text x="404" y="259">Node 0</text><text x="500" y="259">Node 1</text><text x="596" y="259" style="fill:var(--era-8)">Node 2</text>
<text x="726" y="259">Node 0</text><text x="822" y="259">Node 1</text><text x="918" y="259" style="fill:var(--era-8)">Node 2</text></g>
<path class="wire" d="M160 134L92 230" marker-end="url(#c7d4-arrow)"/>
<path class="wire" d="M82 274C82 292 274 292 274 278" marker-end="url(#c7d4-arrow)"/>
<text class="t-sub" x="146" y="196">wrong node</text>
<text class="t-sub" x="178" y="306" text-anchor="middle" style="font-size:12px">forwards</text>
<path class="wire" d="M500 134V160" marker-end="url(#c7d4-arrow)"/>
<path class="wire" d="M530 204L586 230" marker-end="url(#c7d4-arrow)"/>
<path class="wire" d="M860 134L912 230" marker-end="url(#c7d4-arrow)"/>
<text class="t-sub" x="896" y="182">direct</text>
<rect class="box" x="24" y="330" width="952" height="72" rx="10"/>
<text class="t-head" x="44" y="358">Coordination service holds the shard → node map</text>
<text class="t-sub" x="44" y="382">ZooKeeper or etcd (or built-in Raft) keeps it consistent with consensus; routing tiers and clients subscribe and get told of changes.</text>
</svg>
</figure>

| Approach | How it works |
|---|---|
| **Any node** | Clients contact any node (e.g. via a **round-robin load balancer**); if it doesn't own the shard, it **forwards** the request and relays the reply |
| **Routing tier** | All requests go to a **shard-aware load balancer** that handles no data itself, just forwards |
| **Shard-aware client** | The client knows the assignment and connects **directly** to the right node |
{: .wrap-first}

The hard questions, whichever you pick:

| Question | Why it's hard |
|---|---|
| **Who decides which shard lives where?** | A single coordinator is simplest, but must survive failure, and if it fails over you must prevent **split brain** (two coordinators making contradictory assignments) |
| **How does the router learn of changes?** | Whether it's a node, the routing tier or the client, its map must stay current |
| **What about the cutover?** | While a shard moves, requests to the **old node** may still be in flight |
{: .wrap-first}

| Solution | Used by |
|---|---|
| **Separate coordination service** (consensus, Chapter 10): nodes register; it keeps the **authoritative shard → node map**; routers and clients **subscribe** and are notified of changes | **ZooKeeper**: HBase, SolrCloud. **etcd**: Kubernetes (which instance runs where). **MongoDB**: its own **config servers**, with **mongos** daemons as the routing tier |
| **Built-in Raft** for the same job | Kafka, YugabyteDB, TiDB, ScyllaDB |
| **Gossip protocol** among nodes | Riak. Much **weaker consistency**: split brain is possible, with parts of the cluster disagreeing about a shard's owner. Leaderless databases tolerate this, as their guarantees are weak anyway. |
{: .wrap-first}

- **Finding the routers or nodes themselves:** their IP addresses change far less often than shard assignments, so **DNS** is usually enough.
- This is about **single-key** lookups in sharded OLTP databases. Analytical databases also shard, but a query typically **aggregates and joins across many shards in parallel** (Chapter 11).

<div class="hook" markdown="1">
**Route via any node, a routing tier or a smart client, but keep the shard map in one consensus-backed place** (ZooKeeper, etcd, Raft), so nobody routes by a stale or split-brained map.
</div>

## 9. Sharding and secondary indexes
{: .era-9}

All of the above assumes you know the **partition key**. A **secondary index** finds records by some other value ("all listings in Leeds"), usually matching many records. Standard in relational databases, common in document databases, and the whole point of **Solr** and **Elasticsearch**; key-value stores often lack them. They don't map neatly onto shards. Two approaches:

<figure class="diagram">
<svg viewBox="0 0 1000 430" role="img" aria-labelledby="c7d5-title c7d5-desc">
<title id="c7d5-title">Local and global secondary indexes for holiday-let listings by city</title>
<desc id="c7d5-desc">Listings are sharded by ID: shard 0 holds IDs 0 to 499 (listing 12 in Leeds, 205 in Pune, 340 in Leeds) and shard 1 holds IDs 500 to 999 (611 in Leeds, 733 in Pune, 870 in Leeds). Left, local index: each shard indexes only its own listings, so shard 0 has leeds pointing to 12 and 340 and pune to 205, and shard 1 has leeds pointing to 611 and 870 and pune to 733. A query for city = Leeds must go to every shard and merge the results; a write touches only one shard. Right, global index: the index is sharded by city instead. Index shard A covers cities starting a to l and holds leeds pointing to 12, 340, 611 and 870; index shard B covers m to z and holds pune pointing to 205 and 733. A query for Leeds reads only index shard A, then fetches the records from data shards 0 and 1. A write must update the data shard and every index shard its terms fall in.</desc>
<defs><marker id="c7d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Finding every listing in Leeds</text>
<rect class="box-soft" x="24" y="52" width="466" height="362" rx="12"/>
<rect class="box-soft" x="510" y="52" width="466" height="362" rx="12"/>
<text class="t-head" x="44" y="82" style="fill:var(--era-9)">Local index (document-partitioned)</text>
<text class="t-head" x="530" y="82" style="fill:var(--era-9)">Global index (term-partitioned)</text>
<rect x="157" y="98" width="200" height="34" rx="17" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<rect x="643" y="98" width="200" height="34" rx="17" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<g class="t-sub" text-anchor="middle" style="fill:#1f2430;font-weight:700"><text x="257" y="120">query: city = Leeds</text><text x="743" y="120">query: city = Leeds</text></g>
<path class="wire" d="M220 132L150 166" marker-end="url(#c7d5-arrow)"/>
<path class="wire" d="M294 132L364 166" marker-end="url(#c7d5-arrow)"/>
<g class="box"><rect x="44" y="170" width="206" height="160" rx="8"/><rect x="264" y="170" width="206" height="160" rx="8"/></g>
<g class="t-cap" style="font-size:11px"><text x="58" y="192">SHARD 0 · IDS 0–499</text><text x="278" y="192">SHARD 1 · IDS 500–999</text><text x="58" y="270">LOCAL INDEX</text><text x="278" y="270">LOCAL INDEX</text></g>
<g class="t-sub"><text x="58" y="216">12 Leeds, 205 Pune,</text><text x="58" y="236">340 Leeds</text><text x="278" y="216">611 Leeds, 733 Pune,</text><text x="278" y="236">870 Leeds</text>
<text x="58" y="294" style="fill:var(--era-9);font-weight:700">leeds → 12, 340</text><text x="58" y="314">pune → 205</text>
<text x="278" y="294" style="fill:var(--era-9);font-weight:700">leeds → 611, 870</text><text x="278" y="314">pune → 733</text></g>
<g style="stroke:#d5d9e0;stroke-width:1"><path d="M58 252H236"/><path d="M278 252H456"/></g>
<text class="t-sub" x="44" y="362" style="fill:var(--era-9);font-weight:700">Read by city: ask every shard, then merge.</text>
<text class="t-sub" x="44" y="384">Write: one shard only. More shards add data</text>
<text class="t-sub" x="44" y="404">capacity, not query throughput.</text>
<path class="wire" d="M710 132L640 166" marker-end="url(#c7d5-arrow)"/>
<rect x="530" y="170" width="206" height="80" rx="8" style="fill:color-mix(in srgb, var(--era-9) 8%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<rect class="box" x="750" y="170" width="206" height="80" rx="8"/>
<g class="t-cap" style="font-size:11px"><text x="544" y="192">INDEX A · CITIES A–L</text><text x="764" y="192">INDEX B · CITIES M–Z</text></g>
<text class="t-sub" x="544" y="222" style="fill:var(--era-9);font-weight:700">leeds → 12, 340,</text>
<text class="t-sub" x="544" y="240" style="fill:var(--era-9);font-weight:700">611, 870</text>
<text class="t-sub" x="764" y="222">pune → 205, 733</text>
<path class="wire" d="M600 250L600 276" style="stroke-dasharray:5 4" marker-end="url(#c7d5-arrow)"/>
<path class="wire" d="M680 250L830 276" style="stroke-dasharray:5 4" marker-end="url(#c7d5-arrow)"/>
<g class="box"><rect x="530" y="280" width="206" height="50" rx="8"/><rect x="750" y="280" width="206" height="50" rx="8"/></g>
<g class="t-sub"><text x="544" y="310">Data shard 0: 12, 205, 340</text><text x="764" y="310">Data shard 1: 611, 733, 870</text></g>
<text class="t-sub" x="530" y="362" style="fill:var(--era-9);font-weight:700">Read by city: one index shard (records may</text>
<text class="t-sub" x="530" y="382" style="fill:var(--era-9);font-weight:700">still span all data shards).</text>
<text class="t-sub" x="530" y="404">Write: data shard plus every affected index shard.</text>
</svg>
</figure>

### Local secondary indexes

**Each shard indexes only its own records** (a **document-partitioned index**, in information-retrieval terms). Declare the index and the shard maintains it: adding a listing in Leeds appends its ID to the **postings list** for `city:leeds` (Chapter 4).

| Aspect | Effect |
|---|---|
| **Writes** | Touch only the shard holding the record |
| **Reads with a known partition key** | Go to that one shard |
| **Reads wanting only some results** | Any shard will do |
| **Reads wanting all results** | **Query every shard and combine** (scatter/gather). Even in parallel, prone to **tail latency amplification** (Chapter 2). More shards add storage but **no query throughput**, since every shard handles every query. |
| **Used by** | MongoDB, Riak, Cassandra, Elasticsearch, SolrCloud, VoltDB |
{: .wrap-first}

**Warning:** in a pure key-value store, it's tempting to build your own index as a value → IDs mapping in application code. Race conditions and **partial write failures** easily put it **out of sync** with the data (multi-object transactions, Chapter 8).

### Global secondary indexes

**One index covering all shards**, itself **sharded by the indexed value** (the **term**: any searchable value, generalising the full-text sense from Chapter 4), differently from the data. Also called **term-partitioned**. Terms can go to index shards by **range** (cities a–l, m–z) or by **hash of the term**.

| Aspect | Effect |
|---|---|
| **Single-condition reads** | Read the postings list from **one index shard**, though fetching the actual **records** still means reading every shard that holds them |
| **Multi-condition reads** (city AND bedrooms, or several words) | The terms are probably on different shards, so postings lists must travel over the network to be **intersected**: fine if short, slow if long |
| **Writes** | One record may update **several index shards** (each term may live elsewhere), so keeping the index in sync is harder; one option is a **distributed transaction** (Chapter 8) |
| **Used by** | CockroachDB, TiDB, YugabyteDB; **DynamoDB** has both local and global indexes, updating global ones **asynchronously**, so reads from them can be **stale** (like replication lag) |
| **Best when** | Reads outnumber writes and postings lists are not too long |
{: .wrap-first}

<div class="hook" markdown="1">
**Local index: cheap writes, scatter/gather reads. Global index: targeted reads, writes that fan out.** Choose by which side of your workload is heavier.
</div>

<div class="interview" markdown="1">
"Users table sharded by user ID, but we need lookup by email" is the classic setup. A local index means asking every shard; a global index (email → user ID, sharded by email) means one lookup but an extra, possibly asynchronous, write. Say which you'd pick and how you'd handle the index lagging behind.
</div>

## 10. Summary
{: .era-10}

Sharding is necessary when one machine can no longer store and process all the data. The goal is to **spread data and query load evenly** and avoid hot spots, which means choosing a scheme that fits your data and **rebalancing** as nodes are added or removed.

| Scheme | How it works | Trade-off |
|---|---|---|
| **Key-range sharding** | Keys sorted; each shard owns keys from a minimum to a maximum. Rebalanced by **splitting** a shard that gets too big. | Efficient **range queries**; **hot spots** if the app often touches keys close together |
| **Hash sharding** | Hash each key; a shard owns a **range of hashes** (or another consistent hashing algorithm maps hashes to shards). Often a **fixed number of shards**, several per node, moved whole as nodes change; splitting is also possible. | Destroys key order, so range queries are inefficient; **more even load** |
{: .wrap-first}

- **Best of both:** use the **first part of the key as the partition key** and sort records within the shard by the rest, so range queries over records sharing a partition key stay efficient.
Picking a scheme, from the chapter's trade-offs:

| Need | Choose | Why |
|---|---|---|
| Range scans over the key (time series, sorted IDs) | **Key-range** sharding, with a non-sequential prefix if writes arrive in key order | Neighbouring keys share a shard; a prefix such as sensor ID avoids one hot shard |
| Even spread of keys you only look up exactly (user or tenant IDs) | **Hash** sharding | Hashing destroys order and evens out skewed keys |
| Both: many entities, range scans within one | **Compound key**: hashed partition key + sort key | Each entity's records stay together and sorted |
| A shard count you can predict, and easy node changes | **Fixed number of shards** | Only whole shards move |
| Data volume you can't predict | **Key-range or hash-range** with splitting | Shard count adapts to the data |
| Isolation per customer | **One shard (or cell) per tenant** | Load, permission, fault and backup isolation |
{: .wrap-first}

- **Request routing** sends queries to the right shard; a **coordination service** often tracks the shard → node assignment.

| Secondary index | Write | Read |
|---|---|---|
| **Local** (stored with the records) | One shard | **Every shard** |
| **Global** (sharded by indexed value) | **Several** index shards may change | The postings list from **one** shard (records may still need several) |
{: .wrap-first}

Shards work mostly **independently**, which is what lets sharding scale. But a write spanning shards raises a question: what if one shard's write succeeds and another's fails? The next chapters answer it.

<div class="hook" markdown="1">
**Partition key → shard → node.** Choose the key for even load and cheap common queries, move as little as possible when nodes change, and know which queries become scatter/gather.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Sharding vs replication | Splits data so each node holds part **vs** copies the same data to several nodes |
| Sharding vs partitioning | Usually synonyms **vs** in PostgreSQL, partitioning means splitting a table into files on one machine |
| Partitioning vs network partition | Splitting data **vs** a network fault cutting nodes off from each other |
| Partition key vs primary key | Decides which shard a record lives in **vs** uniquely identifies the record (the partition key may be only part of it, or another column) |
| Hot shard vs hot key | A shard with too much load **vs** one key with too much load (which may cause a hot shard) |
| Skewed data vs skewed load | Uneven amounts of data per key **vs** uneven request rates; even hashing fixes neither |
| Key-range vs hash-range sharding | Ranges of the keys themselves (cheap range scans, sequential hot spots) **vs** ranges of their hashes (even spread, no range scans on the partition key) |
| Hash mod N vs fixed number of shards | Node = hash % nodes, so most keys move **vs** shard = hash % shards, and only whole shards move |
| Splitting vs moving shards | Rewriting a shard into two (expensive, changes the shard count) **vs** relocating whole shards to another node |
| Pre-splitting vs splitting | Creating initial shards on an empty database **vs** dividing a shard that grew too big or busy |
| Resharding vs rebalancing | Changing a fixed shard count, splitting every shard **vs** reassigning shards to nodes |
| Consistent hashing vs consistency | A key tends to stay on the same shard **vs** replicas agreeing (Ch 6) or ACID invariants (Ch 8) |
| Original consistent hashing vs rendezvous / jump hashing | New node gets subranges split from a few ranges **vs** individual keys from all nodes |
| Multitenancy sharding vs scale sharding | One tenant per shard for isolation **vs** splitting data that's too big for one node |
| Cell vs shard | Services plus storage for a set of tenants, isolated from faults elsewhere **vs** just a slice of data |
| Request routing vs service discovery | Must reach the node owning the key's shard **vs** any stateless instance will do |
| Routing tier vs shard-aware client | A separate shard-aware load balancer **vs** clients that know the map and connect directly |
| Partition key vs cluster columns (BigQuery) | Picks the partition a record goes in **vs** sets the sort order inside the partition |
| Coordination service vs gossip | Consensus-backed authoritative map **vs** nodes spreading state among themselves, with split brain possible |
| Local vs global secondary index | Each shard indexes its own records (writes local, reads everywhere) **vs** index sharded by term (reads targeted, writes fan out) |
| Document-partitioned vs term-partitioned | Another name for a local index **vs** another name for a global index |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| What problem does sharding solve that read replicas don't? | Too much data or too much write throughput for one node. |
| How do sharding and single-leader replication combine? | Each shard has one leader and followers on other nodes; each node leads some shards and follows others. |
| Name three costs of sharding. | Any three of: choosing a partition key; searching all shards when the key is unknown; hard to change; secondary indexes and joins across shards; distributed transactions. |
| Why would a single machine use sharding? | One single-threaded process per CPU core, to use all cores or suit NUMA memory (e.g. Redis, VoltDB, FoundationDB). |
| Give four benefits of one shard per tenant. | Any four of: resource isolation; permission isolation; cell-based fault isolation; per-tenant backup and restore; GDPR/CCPA export and deletion; data residence; gradual schema rollout. |
| What is a cell-based architecture? | Services and storage for a set of tenants grouped into a self-contained cell, so a fault stays in that cell. |
| What are the challenges of sharding by tenant? | Tenants too big for a node; too many tiny tenants; moving tenants as they grow; cross-tenant features. |
| What is skew, and what is a hot spot? | Uneven data or load across shards; a shard with disproportionately high load. |
| Why are key-range boundaries uneven? | They adapt to the data distribution so each shard holds a similar amount. |
| Why do timestamp keys cause a hot spot, and what's the fix? | All current writes fall in the latest time range; prefix the key with something like sensor ID. |
| What triggers a key-range split? | Reaching a size limit (10 GB by default in HBase) or, in some systems, sustained high write throughput. |
| Why is splitting a shard risky? | It rewrites all its data, and the shard needing a split is usually already the busy one. |
| Why can't you shard with Java's `Object.hashCode()` or Python's `hash()`? | The same key can hash differently in different processes. |
| Going from 3 to 4 nodes, roughly what share of keys move with hash mod N? | About 75%. |
| How does a fixed number of shards make rebalancing cheap? | Keys never change shard; only whole shards move between nodes. |
| What limits a fixed number of shards? | You can't have more nodes than shards; changing the count needs expensive resharding; shard size grows with the data. |
| Why pick a shard count with many divisors? | So the data divides evenly across many possible node counts. |
| What does hash-range sharding give up compared with key-range? | Efficient range queries on the partition key. |
| How can you still range-scan with hash sharding? | Make the partition key the first column of a compound key; records sharing it stay together, sorted by the rest. |
| How do Cassandra and ScyllaDB split the hash space? | Into ranges with random boundaries, a number per node (16 in Cassandra, 256 in ScyllaDB), so imbalances average out. |
| What two properties define consistent hashing? | Roughly equal keys per shard, and as few keys as possible move when the number of shards changes. |
| How do rendezvous and jump hashing differ from the original consistent hashing when a node joins? | The new node takes individual keys from all nodes instead of subranges split from a few. |
| In BigQuery, what do cluster columns do, and why does clustering help? | Set the sort order within a partition; it speeds range scans and improves compression and filtering. |
| In Cassandra and ScyllaDB, what happens when a node joins? | It takes parts of several existing ranges from different nodes, a roughly fair share, moving no more data than needed. |
| What does a fixed number of shards do when a node is removed? | Hands that node's whole shards out to the remaining nodes (the reverse of adding one). |
| What does adding two random digits to a hot key do, and what does it cost? | Spreads its writes over 100 keys; every read must fetch and merge all 100, and you must track which keys are split. |
| Why is automatic rebalancing plus automatic failure detection dangerous? | A slow node is presumed dead, its load moves to others, they slow too: a cascading failure. |
| When is manual rebalancing especially useful? | Before a known surge, such as big sales or popular ticket releases. |
| How does request routing differ from service discovery? | Only a replica of the key's shard can serve it; service instances are interchangeable. |
| Name the three request-routing approaches. | Any node that forwards; a routing tier; a shard-aware client. |
| What does ZooKeeper do in a sharded database? | Holds the authoritative shard-to-node map using consensus, and notifies routers and clients of changes. |
| How do clients find the routing tier or nodes themselves? | Usually DNS, since those IP addresses change far less often than shard assignments. |
| What does PostgreSQL mean by partitioning, as opposed to sharding? | Splitting a big table into several files on one machine (fast to drop a partition); sharding splits data across machines. |
| What's the risk of Riak's gossip approach? | Weaker consistency: parts of the cluster can disagree about a shard's owner (split brain). |
| With local secondary indexes, why don't more shards raise query throughput? | Every query must still go to every shard. |
| With a global index, what's still expensive about a single-condition read? | Fetching the records themselves, which may be on every data shard. |
| Why are global index writes harder? | One record can affect several index shards, needing a distributed transaction or accepting async lag (as in DynamoDB). |
{: .wrap-first}

## Where Chapter 7 points next
{: .era-none}

| Idea from Chapter 7 | Chapter |
|---|---|
| Distributed transactions across shards; keeping hand-built indexes in sync | 8. Transactions |
| Network partitions; nodes wrongly declared dead | 9. The Trouble with Distributed Systems |
| Consensus in ZooKeeper, etcd and Raft for shard assignment | 10. Consistency and Consensus |
| Parallel query execution across many shards | 11. Batch Processing |
| Writes that succeed on one shard and fail on another | 8 and later chapters |
{: .wrap-first}
