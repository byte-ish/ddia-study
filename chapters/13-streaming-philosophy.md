---
layout: default
title: "Chapter 13: A Philosophy of Streaming Systems"
description: "Cheat sheet for DDIA 2nd edition, Chapter 13: data integration by deriving data, derived data vs distributed transactions, the limits of total ordering and capturing causality, reprocessing and the kappa architecture, unbundling databases (federated vs unbundled), designing applications around dataflow, write path and read path, pushing state to clients, reads as events, the end-to-end argument and request IDs, enforcing constraints with logs, multishard payments without atomic commit, timeliness vs integrity, coordination-avoiding systems, and auditing."
permalink: /streaming-philosophy/
chapter: 13
nav_title: Streaming philosophy
---

# Chapter 13: A Philosophy of Streaming Systems

<p class="lead">This chapter pulls the whole book together into one opinionated way of building applications that are reliable, scalable and maintainable (Chapter 2's goals). No single tool does everything, so you compose several, and the safest way to keep them consistent is to make one log the source of truth and derive everything else from it. Then it asks how to stay correct without distributed transactions: pass a request ID end to end, check constraints through ordered logs, care more about integrity than timeliness, and keep checking your data.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 13 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It is the 1st edition's Chapter 12, "The Future of Data Systems", **without its last section** (that became Chapter 14). **Changed:** the title, and the authors call it **more opinionated** than earlier chapters: one philosophy explored in depth rather than a comparison. The **lambda architecture** subsection is cut to a mention (it has "fallen out of use") and the **kappa architecture** is named. "What's missing?" is gone, replaced by **tools that now exist**: Debezium, Kafka's protocol as a de facto standard, and **incremental view maintenance** engines. Federated query engines (**Trino**, **Hoptimator**, **Xorq**) and links to **sync engines and local-first software** are new.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a ride-hailing app's surge prices, claiming usernames, a transfer from Asha to Ben with a fee, a road bridge rebuilt beside the old one) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Data integration: one order, many derived views
{: .era-1}

Every problem has several solutions with different trade-offs (log-structured vs B-tree storage, single-leader vs leaderless replication), and every product, even a "general-purpose" database, is built for some **usage pattern**. Vendors rarely say what their software is bad at. And even if you match tools to workloads perfectly, one application uses its data in many ways, so you end up **cobbling together several tools**.

- **Typical pair:** an OLTP database plus a **full-text search index**. PostgreSQL's built-in full-text search suits simple apps; serious search needs specialist tools, and search indexes make poor **systems of record**.
- **More copies:** warehouses, batch and stream systems, caches, denormalised objects, ML, ranking and recommendation, notifications. The more representations, the harder integration gets.

### Reasoning about dataflows

Be explicit about **inputs and outputs**: where is data written **first**, and which representations are **derived** from which? Write to a system-of-record database, capture its changes with **CDC**, and apply them to the search index **in the same order**. If CDC is the **only** way the index is updated, it's guaranteed consistent with the source (barring bugs). Let the app write to both and you get Chapter 12's race: nobody is in charge of ordering, so they disagree **permanently**.

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c13d1-title c13d1-desc">
<title id="c13d1-title">One system decides the order; everything else is derived</title>
<desc id="c13d1-desc">Clients send all writes to a single system of record, which may be a database or an event log. It decides one total order of writes and publishes them as an ordered change log, numbered 1 to 5. Four derived systems consume that log: a search index, a cache, a data warehouse and an ML model. Each applies the same changes in the same order, deterministically and idempotently, so each stays consistent with the source and can be rebuilt from the log at any time. Writing to the system of record is the only way to supply new input.</desc>
<defs><marker id="c13d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Funnel every write through one place that decides the order</text>
<g class="box"><rect x="24" y="118" width="130" height="64" rx="10"/><rect x="200" y="104" width="210" height="92" rx="10" style="stroke:var(--era-1);stroke-width:2"/>
<rect x="740" y="58" width="230" height="44" rx="8"/><rect x="740" y="114" width="230" height="44" rx="8"/><rect x="740" y="170" width="230" height="44" rx="8"/><rect x="740" y="226" width="230" height="44" rx="8"/></g>
<g class="t-item"><text x="38" y="146">Clients</text><text x="214" y="132">System of record</text><text x="756" y="85">Search index</text><text x="756" y="141">Cache</text><text x="756" y="197">Data warehouse</text><text x="756" y="253">ML model</text></g>
<g class="t-sub"><text x="38" y="166">all writes</text><text x="214" y="154">database or event log;</text><text x="214" y="174">decides one total order</text></g>
<g class="box"><rect x="456" y="130" width="40" height="40" rx="4"/><rect x="500" y="130" width="40" height="40" rx="4"/><rect x="544" y="130" width="40" height="40" rx="4"/><rect x="588" y="130" width="40" height="40" rx="4"/><rect x="632" y="130" width="40" height="40" rx="4"/></g>
<g class="t-item" text-anchor="middle"><text x="476" y="155">1</text><text x="520" y="155">2</text><text x="564" y="155">3</text><text x="608" y="155">4</text><text x="652" y="155">5</text></g>
<text class="t-sub" x="456" y="120">ordered change log</text>
<g class="wire"><path d="M156 150H196" marker-end="url(#c13d1-arrow)"/><path d="M412 150H452" marker-end="url(#c13d1-arrow)"/><path d="M674 146L736 82" marker-end="url(#c13d1-arrow)"/><path d="M674 148L736 136" marker-end="url(#c13d1-arrow)"/><path d="M674 152L736 190" marker-end="url(#c13d1-arrow)"/><path d="M674 156L736 244" marker-end="url(#c13d1-arrow)"/></g>
<g class="t-sub"><text x="24" y="232">Each derived system applies the same changes</text><text x="24" y="252">in the same order, deterministically and</text><text x="24" y="272">idempotently, so it can be rebuilt at any time.</text></g>
</svg>
</figure>

- **The principle:** if all input goes through **one system that decides the order of all writes**, deriving other representations is easy: process the writes in that order. This is **state machine replication** (Chapter 10). CDC or an event-sourcing log matters less than **deciding on a total order**.
- Updating derived data from a log can usually be made **deterministic and idempotent**, which makes recovering from faults easy.

### Derived data vs distributed transactions

| | **Distributed transactions** | **Log-based derived data** |
|---|---|---|
| **How it stays correct** | **Atomic commit** protocol | **Deterministic retry** and **idempotence** |
| **Reading your own writes** | Usually guaranteed: read right after writing and see it | Not by default: derived systems update **asynchronously** |
| **In practice** | Works where people accept the cost, but **XA** has poor fault tolerance and performance; a better protocol is unlikely to be widely adopted soon | The **most promising** way to integrate different systems today |
{: .wrap-first}

The authors won't just say "eventual consistency is inevitable, deal with it": read-your-writes and similar guarantees matter, so later sections look for a **middle ground**.

### The limits of total ordering

A totally ordered log is easy for small systems (every single-leader database builds one). At scale it breaks down:

| Situation | Why there's no total order |
|---|---|
| **Throughput beyond one machine** | Ordering needs a **single leader**; shard the log and the order **between shards** is ambiguous |
| **Multiple regions** (**geographically distributed**) | Usually a leader **per region** (synchronous cross-region coordination is too slow), so events from two regions have no defined order |
| **Microservices** | Each service owns its durable state; events from **different services** have no defined order |
| **Offline-capable clients** | Clients update local state immediately (and offline), so clients and servers see events in **different orders** |
{: .wrap-first}

Formally, a total order of events is **total order broadcast**, equivalent to **consensus** (Chapter 10), and most consensus algorithms assume **one node can handle the whole stream**: they can't share the work of ordering.

### Ordering events to capture causality

Without a causal link, order doesn't matter much (concurrent events can go either way), and updates to **one object** can be ordered by routing that object's ID to one shard. But causality can be **subtle**.

- **Example (own version):** Chen removes Dev from a group chat, then posts a message about Dev's surprise party. Membership lives in one system and messages in another. If the notification service sees the **message** before the **removal**, Dev gets notified and the surprise is spoiled. Notifications are a **join** of messages and membership, so this is Chapter 12's **time dependence of joins**. No simple answer exists; starting points:

| Starting point | Limit |
|---|---|
| **Logical timestamps** (Chapter 10) give a total order without coordination | Recipients must still handle **out-of-order delivery**, and extra metadata has to travel |
| **Log what the user saw** as an event with a unique ID; later events **reference** that ID to record the causal dependency | Needs the app to record it |
| **Conflict resolution** algorithms handle events arriving in an unexpected order | Fine for state, no help for **external side effects** like notifications |
{: .wrap-first}

<div class="hook" markdown="1">
**Pick one place that decides the order of writes and derive everything else from its log.** It breaks down across shards, regions, services and offline clients, where causality needs extra care.
</div>

<div class="interview" markdown="1">
When a design has a database plus search, cache and analytics, draw the arrows: name the system of record, show CDC or an event log feeding each derived store, and say each store is rebuildable from the log. Then name the cost (derived stores lag) and how you'd hide it for the user's own writes.
</div>

## 2. Batch and stream processing together
{: .era-2}

Data integration means getting data **into the right form in all the right places**: consuming, transforming, joining, filtering, aggregating, training and evaluating models, and writing outputs. Batch and stream processors do this; their outputs are **derived datasets** (search indexes, materialised views, recommendations, metrics). The one fundamental difference: streams are **unbounded**, batch inputs are **finite**.

### Maintaining derived state

- Batch has a **functional flavour**: deterministic, **pure functions**, output depends only on input, no side effects beyond explicit outputs, inputs **immutable**, outputs **append-only**. Streaming adds **managed, fault-tolerant state**.
- Deterministic functions with clear inputs and outputs help fault tolerance **and** make an organisation's dataflows easier to reason about: think in **pipelines** that derive one thing from another.
- **Why asynchronous?** Derived data could be updated synchronously (like a secondary index in the same transaction), but **asynchrony is what makes log-based systems robust**: a fault stays **local**, whereas distributed transactions **abort if any participant fails**, so they **amplify** failures.
- **Sharded secondary indexes** (Chapter 7) need writes to many shards (term-partitioned) or reads to all shards (document-partitioned); cross-shard maintenance is most reliable and scalable when **asynchronous** too.

### Reprocessing data for application evolution

Streaming reflects input changes **with low delay**; batch reprocesses **large amounts of history** to derive new views. Without reprocessing, schema evolution is limited to simple changes (a new optional field, a new record type); with it you can **restructure** a dataset into a **completely different model**.

- **Gradual migration:** keep the **old and new schemas side by side** as two views derived from the same data. Move a few users to the new view to test performance and find bugs, increase the share, then **drop the old view**. Every step is **reversible**, so you can move **faster** with less risk.
- **Analogy (the book uses railway gauges, converted via a third rail to *dual* or *mixed gauge*):** replacing a road bridge without closing the road. Build the new bridge **beside** the old one, move one lane of traffic across, then more, and demolish the old bridge only when everyone uses the new one. It's slow and costly, but traffic never stops, and you can move cars back if the new bridge has a problem.

### Unifying batch and stream processing

| Approach | What it is |
|---|---|
| **Lambda architecture** | An early proposal: run batch and streaming side by side. It **had a number of problems** and has **fallen out of use** |
| **Kappa architecture** (the name sometimes used) | One system runs **both** batch computations (reprocessing history) and stream computations (processing new events) |
{: .wrap-first}

| Unification needs | Why |
|---|---|
| **Replay history through the same engine** | Log-based brokers can replay; some stream processors read from a DFS or **object storage** |
| **Exactly-once semantics** | Output as if no faults happened, by **discarding partial output** of failed tasks, as in batch |
| **Windowing by event time** | Processing time is **meaningless** when reprocessing history. **Apache Beam** expresses such computations and runs them on **Flink** or **Google Cloud Dataflow** |
{: .wrap-first}

<div class="hook" markdown="1">
**Derive views with pure, deterministic, asynchronous pipelines; reprocess history to build new views beside old ones, then switch gradually.** One engine for both batch and stream needs replay, exactly-once and event time.
</div>

## 3. Unbundling databases
{: .era-3}

Databases, batch/stream processors and operating systems all **store data and let you process and query it**: databases in records of a data model, filesystems in files, both "information management". In practice they differ (a directory of 10 million tiny files troubles many filesystems; 10 million tiny rows is nothing for a database), but the comparison is useful.

| | **Unix** | **Relational databases** |
|---|---|---|
| **Philosophy** | A logical but fairly **low-level** hardware abstraction | A **high-level** abstraction hiding on-disk structures, concurrency and crash recovery |
| **Building blocks** | **Pipes** and **files** (sequences of bytes) | **SQL** and **transactions** |
| **"Simpler" means** | A thin wrapper over the hardware | A short declarative query draws on optimisers, indexes, join methods, concurrency control and replication without the author knowing how |
{: .wrap-first}

Both date from the early 1970s and the tension **still isn't resolved**: the NoSQL movement can be read as applying the Unix approach to distributed OLTP. This section tries to get the best of both.

### Databases already derive data internally

Secondary indexes, materialised views, replication logs and full-text indexes are all **derived data inside a database**, the same things Chapters 11 and 12 built with batch and stream processors.

- **`CREATE INDEX`:** scan a **consistent snapshot**, pick out and **sort** the indexed values, write the index, apply the **backlog** of writes since the snapshot, then keep the index current on every write. That's just like setting up a **new follower** (Chapter 6) and **bootstrapping CDC** (Chapter 12's initial snapshot): the database **reprocesses the dataset to derive a new view**.

### The meta-database of everything

Seen this way, an organisation's dataflow looks like **one huge database**. Batch, stream and ETL jobs act like the subsystem that keeps **indexes and materialised views** current: elaborate **triggers, stored procedures and view maintenance**. Derived systems are like different **index types** (B-tree, hash, spatial), but provided by **different software on different machines run by different teams**. Two ways to compose them:

<figure class="diagram">
<svg viewBox="0 0 1000 320" role="img" aria-labelledby="c13d2-title c13d2-desc">
<title id="c13d2-title">Federated databases unify reads; unbundled databases unify writes</title>
<desc id="c13d2-desc">Left panel, federated database or polystore: one query interface such as Trino or PostgreSQL foreign data wrappers sits above three different stores, an OLTP database, a search index and an object store, and sends reads down to each. It follows the relational tradition: one high-level query language with a complicated implementation. Right panel, unbundled database: writes go into an ordered event log, fed by CDC, and the log feeds the same three stores so that every change reaches all of them, even with faults. It follows the Unix tradition: small tools that do one thing well, a uniform low-level interface, and composition in application code.</desc>
<defs><marker id="c13d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Two ways to compose many stores into one system</text>
<rect class="box-soft" x="24" y="52" width="465" height="250" rx="12"/><rect class="box-soft" x="511" y="52" width="465" height="250" rx="12" style="stroke:var(--era-3)"/>
<text class="t-head" x="40" y="80">Federated: unifying reads</text><text class="t-head" x="527" y="80" style="fill:var(--era-3)">Unbundled: unifying writes</text>
<g class="box"><rect x="60" y="96" width="393" height="48" rx="8"/><rect x="547" y="96" width="393" height="48" rx="8" style="stroke:var(--era-3)"/>
<rect x="44" y="196" width="134" height="44" rx="8"/><rect x="190" y="196" width="134" height="44" rx="8"/><rect x="336" y="196" width="134" height="44" rx="8"/>
<rect x="531" y="196" width="134" height="44" rx="8"/><rect x="677" y="196" width="134" height="44" rx="8"/><rect x="823" y="196" width="134" height="44" rx="8"/></g>
<g class="t-item"><text x="74" y="118">One query interface</text><text x="561" y="118">Writes → ordered event log</text>
<text x="56" y="223">OLTP DB</text><text x="202" y="223">Search index</text><text x="348" y="223">Object store</text><text x="543" y="223">OLTP DB</text><text x="689" y="223">Search index</text><text x="835" y="223">Object store</text></g>
<g class="t-sub"><text x="74" y="136">e.g. Trino, Postgres foreign data wrappers</text><text x="561" y="136">via CDC; idempotent consumers</text></g>
<g class="wire"><path d="M150 146L118 192" marker-end="url(#c13d2-arrow)"/><path d="M256 146V192" marker-end="url(#c13d2-arrow)"/><path d="M362 146L396 192" marker-end="url(#c13d2-arrow)"/>
<path d="M637 146L605 192" marker-end="url(#c13d2-arrow)" style="stroke:var(--era-3)"/><path d="M743 146V192" marker-end="url(#c13d2-arrow)" style="stroke:var(--era-3)"/><path d="M849 146L883 192" marker-end="url(#c13d2-arrow)" style="stroke:var(--era-3)"/></g>
<g class="t-sub"><text x="268" y="174">reads</text><text x="755" y="174">every change</text></g>
<g class="t-sub"><text x="40" y="270">Relational tradition: one high-level language,</text><text x="40" y="290">elegant semantics, complicated implementation.</text>
<text x="527" y="270">Unix tradition: small tools, a uniform low-level</text><text x="527" y="290">interface (the log), composed by application code.</text></g>
</svg>
</figure>

| Approach | What it is | Tradition |
|---|---|---|
| **Federated database** (**polystore**): unifying **reads** | One query interface over many storage engines: PostgreSQL's **foreign data wrappers**, **Trino**, **Hoptimator**, **Xorq**. Specialised apps still use each store directly | **Relational**: one integrated system, a high-level query language, elegant semantics, complicated implementation |
| **Unbundled database**: unifying **writes** | Reliably plug stores together (via **CDC** and **event logs**) so every change reaches every store, even with faults: **unbundling** a database's index maintenance across technologies | **Unix**: small tools that do one thing well, a uniform low-level API (**pipes**), composed by a higher-level language (the **shell**) |
{: .wrap-first}

<div class="hook" markdown="1">
**An organisation's dataflow is one giant database whose indexes are maintained by batch and stream jobs.** Federation unifies reads (relational style); unbundling unifies writes through a log (Unix style).
</div>

## 4. Making unbundling work
{: .era-4}

Federation and unbundling are **two sides of one coin**. Federated reads need one data model mapped onto another: manageable. **Synchronising writes** is the harder problem, so that's the focus.

- The traditional answer, **distributed transactions across heterogeneous systems**, is problematic. Transactions **inside** one store or stream processor are fine (some stream processors use them for exactly-once), but across technologies built by **different groups** there's **no standard transaction protocol**. An **asynchronous, ordered event log with idempotent consumers** is a much simpler abstraction and far more practical.

| Loose coupling at… | What you get |
|---|---|
| **System level** | A slow or failed consumer doesn't stop the producer or other consumers: the log **buffers**, and the consumer **catches up** when fixed without missing data. Synchronous distributed transactions instead **escalate local faults into large failures** |
| **Human level** | Teams develop and run components **independently**, each doing one thing well behind a clear interface. Logs are strong enough for fairly strong **consistency** (durability, ordering) yet general enough for **almost any data** |
{: .wrap-first}

### Unbundled vs integrated systems

| Point | Detail |
|---|---|
| **Databases don't go away** | Still needed for **stream processor state** and to **serve** batch and stream output; specialised engines (e.g. warehouse query engines for exploratory analytics) stay important |
| **Operational cost** | Every component has a learning curve, configuration and quirks: deploy **as few moving parts as possible**. An integrated product may be **faster and more predictable** for its target workload |
| **Don't over-build** | Building for scale you don't need is wasted effort that can lock you into an inflexible design: **premature optimisation** |
| **The goal** | Not to beat one database at its own workload, but to cover a **much wider range** of workloads by combining several: **breadth, not depth** |
| **Rule of thumb** | If one product does everything you need, **use it**. Unbundling pays only when **no single product** meets all your requirements |
| **Tools are improving** | **Debezium** extracts change streams from many databases, **Kafka's protocol** is becoming a de facto standard, and **IVM engines** (Chapter 12) precompute and update caches of complex queries |
{: .wrap-first}

<div class="hook" markdown="1">
**Across technologies, an ordered log with idempotent consumers beats a distributed transaction: faults stay local and teams stay independent.** But if one product does the whole job, just use it.
</div>

<div class="interview" markdown="1">
Interviewers like "why not one database?" Answer both ways: unbundle (OLTP + Kafka + search + warehouse) when access patterns genuinely differ and scale demands it; otherwise keep one Postgres with its own full-text search and fewer moving parts. Saying when not to add Kafka shows judgement.
</div>

## 5. Designing applications around dataflow
{: .era-5}

**Spreadsheets** already do this: put a formula in a cell and it **recalculates** whenever an input changes. Data systems should behave the same: when a record changes, every index, cached view and aggregate depending on it should update automatically, and you should be able to **trust** that it does. Most data systems can still learn from **VisiCalc** (1979). The difference: data systems must also be **fault-tolerant, scalable and durable**, and integrate technologies written by different people over time.

### Application code as a derivation function

| Derived dataset | Its derivation function |
|---|---|
| **Secondary index** | Pick out the indexed columns and **sort** by them; so standard it's built in (`CREATE INDEX`) |
| **Full-text index** | Language detection, word segmentation, **stemming** or **lemmatisation**, spelling correction, **synonyms**, then an **inverted index**; basic features are built into some databases, advanced ones need domain tuning |
| **ML model** | Derived from training data by **feature extraction** and statistics; its predictions are derived from new input and learned parameters. **Feature engineering** is notoriously application-specific |
| **Cache** | Data aggregated in the form the **UI** shows it; a UI change can mean redefining and rebuilding the cache |
{: .wrap-first}

When the function isn't a cookie-cutter one like an index, you need **custom code**, and that's where databases struggle: **triggers, stored procedures and user-defined functions** exist but have been an **afterthought**.

### Separation of application code and state

- Databases make poor homes for application code: they don't fit **dependency and package management**, **version control**, **rolling upgrades**, evolvability, monitoring and metrics, calls to network services, or integration with external systems.
- **Kubernetes**, **Docker**, **Mesos** and **YARN** are built to run application code and do it much better.
- Most web apps run as **stateless services** (any request to any server, nothing remembered after the response), so servers come and go freely, but state must live somewhere: usually a database. The trend: **no application logic in the database, no persistent state in the application**. Functional programmers joke about "the separation of **Church** and state" (Alonzo Church's **lambda calculus** has no mutable state).
- In this model the database is a **mutable shared variable** reached over the network. But most languages can't **subscribe** to a variable's changes (the **observer pattern** has to be hand-built), and databases inherited that passivity: to learn of changes you **poll**. Subscribing to changes is only now emerging.

### Dataflow: state changes and code working together

Instead of a passive variable, think about the **interplay** between state, state changes and the code that processes them: code **responds to a state change in one place by triggering a state change in another**. CDC, actors, triggers and IVM already do this; unbundling applies it to derived datasets **outside** the primary database (caches, search, ML, analytics) using stream processing and messaging. Derived data needs:

| Requirement | Why |
|---|---|
| **Stable ordering of state changes** | Several views derived from one log must process events in the **same order** to stay consistent with each other |
| **Fault tolerance** | Losing **one** message leaves a derived dataset **permanently out of sync**; delivery and state updates must both be reliable |
{: .wrap-first}

These demands are strict but **much cheaper and more robust than distributed transactions**, and modern stream processors meet them at scale while running **application code as stream operators**, composed like Unix tools in a pipeline.

### Stream processors and services

The dominant style splits an application into **services** calling each other synchronously (e.g. REST); the main win is **organisational scalability** through loose coupling. Stream operators composed into dataflows share that, but communicate by **one-directional, asynchronous message streams** instead of request/response. Besides better fault tolerance, dataflow can be **faster**:

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c13d3-title c13d3-desc">
<title id="c13d3-title">Query a service on every request, or subscribe ahead of time</title>
<desc id="c13d3-desc">A ride-hailing app prices each ride using the current surge multiplier for the pickup zone. Left panel, microservices: for every ride request, the ride service makes a synchronous network call to a pricing service, which reads its database. This adds a network round trip to every ride and fails if the pricing service is down. Right panel, dataflow: the ride processor subscribes in advance to a stream of surge updates, such as zone 4 now 1.5 times, and keeps a local table of zone to multiplier. Each ride event is priced with a local lookup, which is a stream–table join. No network request is needed on the hot path.</desc>
<defs><marker id="c13d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Pricing a ride with the current surge multiplier</text>
<rect class="box-soft" x="24" y="52" width="465" height="230" rx="12"/><rect class="box-soft" x="511" y="52" width="465" height="230" rx="12" style="stroke:var(--era-5)"/>
<text class="t-head" x="40" y="80">Microservices: ask every time</text><text class="t-head" x="527" y="80" style="fill:var(--era-5)">Dataflow: subscribe ahead of time</text>
<g class="box"><rect x="44" y="110" width="150" height="56" rx="8"/><rect x="300" y="110" width="170" height="56" rx="8"/><rect x="300" y="196" width="170" height="40" rx="8"/>
<rect x="531" y="100" width="180" height="56" rx="8"/><rect x="760" y="140" width="196" height="84" rx="8" style="stroke:var(--era-5);stroke-width:2"/><rect x="531" y="200" width="180" height="40" rx="8"/></g>
<g class="t-item"><text x="58" y="134">Ride service</text><text x="314" y="134">Pricing service</text><text x="314" y="221">Its database</text>
<text x="545" y="124">Surge updates</text><text x="774" y="164">Ride processor</text><text x="545" y="225">Ride requests</text></g>
<g class="t-sub"><text x="58" y="154">1 ride = 1 call</text><text x="314" y="154">must be up</text><text x="545" y="144">"zone 4 now 1.5×"</text><text x="774" y="186">local table:</text><text x="774" y="206">zone → multiplier</text></g>
<g class="wire"><path d="M196 130H296" marker-end="url(#c13d3-arrow)"/><path d="M296 148H196" marker-end="url(#c13d3-arrow)"/><path d="M385 168V192" marker-end="url(#c13d3-arrow)"/>
<path d="M713 130L756 160" marker-end="url(#c13d3-arrow)"/><path d="M713 220L756 200" marker-end="url(#c13d3-arrow)"/></g>
<text class="t-sub" x="206" y="122">request</text><text class="t-sub" x="206" y="164">response</text>
<g class="t-sub"><text x="40" y="262">A network round trip on every ride; down if pricing is down.</text><text x="527" y="262">A local lookup: a stream–table join, no network call.</text></g>
</svg>
</figure>

- **Example (own version):** a ride-hailing app prices each ride with the **current surge multiplier** for its zone. Microservices: the ride service **queries** a pricing service per ride. Dataflow: the ride processor **subscribes** to surge updates and keeps a **local table**, so pricing a ride is a local lookup. (Caching locally in the microservice works too, but keeping that cache fresh means polling or subscribing to changes, which **is** the dataflow approach.)
- **"The fastest and most reliable network request is no network request at all."** RPC becomes a **stream join** of ride events with surge updates.
- **Time-dependent:** reprocess old rides later and the surge will have changed; to reproduce the original price you need the **historical** multiplier at the ride's time (Chapter 12's time dependence of joins), whether you query or subscribe.

<div class="hook" markdown="1">
**Treat the system like a spreadsheet: code reacts to state changes and updates derived state.** Subscribing to a stream and keeping a local copy replaces a network call with a local lookup.
</div>

## 6. Observing derived state: write path and read path
{: .era-6}

The dataflow that creates and maintains derived datasets is the **write path**: done **eagerly** as data arrives, whether or not anyone asks. Serving a request from a derived dataset is the **read path**: done **lazily**, only when asked. (Functional programmers: **eager vs lazy evaluation**.) The **derived dataset is where they meet**: a trade-off between work at write time and work at read time.

<figure class="diagram">
<svg viewBox="0 0 1000 345" role="img" aria-labelledby="c13d4-title c13d4-desc">
<title id="c13d4-title">Indexes and caches move the boundary between write path and read path</title>
<desc id="c13d4-desc">Top: a spectrum of four ways to support keyword search. On the left, no index: writes do nothing and every search scans all documents, like grep. Next, a full-text index: writes update index entries for each term, reads look up each query word and combine the results. Next, an index plus a cache of common queries: writes also keep popular results up to date, and rare queries still use the index. On the far right, precomputing results for every possible query: reads would be trivial, but the set of possible queries is infinite, so it is impossible. Moving right means more work on the write path and less on the read path. Bottom: extending the write path to end-user devices. A change made on device A flows through the event log, stream processors and derived state, and the server pushes it over WebSockets or server-sent events to device B, whose local state is a replica and whose screen is a materialised view of it. The read path is needed only for the initial load.</desc>
<defs><marker id="c13d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Where should the work happen?</text>
<g class="box"><rect x="24" y="56" width="220" height="92" rx="8"/><rect x="264" y="56" width="220" height="92" rx="8" style="stroke:var(--era-6);stroke-width:2"/><rect x="504" y="56" width="220" height="92" rx="8"/><rect x="744" y="56" width="232" height="92" rx="8" style="stroke-dasharray:5 4"/></g>
<g class="t-item"><text x="38" y="80">No index</text><text x="278" y="80">Full-text index</text><text x="518" y="80">Index + cache</text><text x="758" y="80">Precompute all queries</text></g>
<g class="t-sub"><text x="38" y="102">write: nothing</text><text x="38" y="122">read: scan everything</text><text x="38" y="140">(like grep)</text>
<text x="278" y="102">write: update each term</text><text x="278" y="122">read: look up words,</text><text x="278" y="140">combine with AND / OR</text>
<text x="518" y="102">write: also refresh the</text><text x="518" y="122">popular results</text><text x="518" y="140">read: rare ones use index</text>
<text x="758" y="102">read: trivial</text><text x="758" y="122">write: infinite queries,</text><text x="758" y="140">so impossible</text></g>
<path class="wire" d="M40 172H960" marker-end="url(#c13d4-arrow)"/>
<text class="t-sub" x="40" y="192">more work on the write path (eager), less on the read path (lazy) →</text>
<text class="t-cap" x="24" y="232">EXTENDING THE WRITE PATH TO THE DEVICE</text>
<g class="box"><rect x="24" y="246" width="130" height="56" rx="8"/><rect x="190" y="246" width="150" height="56" rx="8"/><rect x="376" y="246" width="170" height="56" rx="8"/><rect x="600" y="246" width="150" height="56" rx="8" style="stroke:var(--era-6)"/><rect x="786" y="246" width="190" height="56" rx="8" style="stroke:var(--era-6)"/></g>
<g class="t-item"><text x="38" y="270">Device A</text><text x="204" y="270">Event log</text><text x="390" y="270">Stream processors</text><text x="614" y="270">Push</text><text x="800" y="270">Device B</text></g>
<g class="t-sub"><text x="38" y="290">user edits</text><text x="204" y="290">ordered, durable</text><text x="390" y="290">derived state</text><text x="614" y="290">WebSocket / SSE</text><text x="800" y="290">local replica → pixels</text></g>
<g class="wire"><path d="M156 274H186" marker-end="url(#c13d4-arrow)"/><path d="M342 274H372" marker-end="url(#c13d4-arrow)"/><path d="M548 274H596" marker-end="url(#c13d4-arrow)"/><path d="M752 274H782" marker-end="url(#c13d4-arrow)"/></g>
<text class="t-sub" x="24" y="332">Offline devices resume from their last offset, like any log consumer. The read path is needed only for the initial load.</text>
</svg>
</figure>

### Materialised views and caching

- **Full-text search:** writes update index entries for **every term** in the document; reads look up each query word and apply **Boolean logic** (AND for all words, OR for synonyms).
- **No index:** less write work, but every query **scans everything** (like grep): expensive with many documents.
- **Precompute every query:** trivial reads, but the possible queries are **infinite** (or exponential in the number of terms): impossible.
- **Cache the common queries:** serve popular results directly, rare ones from the index. Call it a **cache** or a **materialised view**: it must update when new documents match.
- So **caches, indexes and materialised views shift the boundary** between write path and read path: more precomputation on writes, less effort on reads. Chapter 2's **home timelines** were exactly this (with the boundary drawn differently for celebrities). "After 500 pages, we have come full circle!"

### Stateful, offline-capable clients

- Browsers used to be **stateless** (offline you could only scroll a loaded page). Single-page apps and mobile apps now keep **lots of state** and persistent local storage, avoiding a round trip for most interactions.
- **Sync engines and local-first software** (Chapter 6): work **offline** and sync in the background, a big win on slow, flaky mobile connections.
- Think of on-device state as a **cache of state on the server**: the **pixels are a materialised view** of the client's model objects, which are a **local replica** of state in a remote datacentre.

### Pushing state changes to clients

- A loaded web page is a **stale cache**: it learns of changes only on reload (**RSS** is basic polling).
- **Server-sent events** (the **EventSource API**) and **WebSockets** keep a TCP connection open so the server can **push** messages while the client is connected.
- In write-path terms, pushing changes **extends the write path to the end user**: the client uses the read path once for its **initial state**, then relies on a **stream of changes**.
- **Offline devices** miss notifications, but that's solved: like a log consumer with **offsets** (Chapter 12), each device is a small subscriber to a small stream and **resumes where it left off**.

### End-to-end event streams

- UI tools like **React** and **Elm** already re-render when underlying state changes; extending this to **server-pushed events** gives an **end-to-end write path**: an interaction on one device flows through logs, derived systems and stream processors to the UI on another device, perhaps **under a second** end to end.
- **Instant messaging** and **online games** already work this way ("real-time" meaning low delay, not guaranteed response times). Why not everything? **Stateless clients and request/response** are deeply ingrained in databases, libraries, frameworks and protocols: many stores answer a request with **one response**, few with a **stream of responses over time** (subscriptions).
- Getting there means moving from request/response to **publish/subscribe dataflow**: real effort, rewarded with **more responsive UIs** and **better offline support**.

### Reads are events too

- A store written by a stream processor is the **boundary** between write and read paths, giving random-access reads that would otherwise need **scanning the whole log**. Some frameworks let outside clients **query a stream processor's internal state**, making it a simple database.
- Going further: send **read requests as events** through the same stream processor as writes; it emits results to an output stream. That's a **stream–table join** between the stream of queries and the database, with each read routed to the shard holding its data, like **copartitioned** joins.
- **A one-off read** passes through the join and is forgotten; **a subscription** is a **persistent join** with past and future events.
- **Logging reads** helps track **causal dependencies** and **provenance**: reconstruct **what the user saw** before deciding. In a shop, the **delivery estimate and stock status** shown probably affect whether someone buys, and analysing that needs the query result recorded. Costs extra storage and I/O (reducing it is open research), but if you already log reads for operations, making that log the **source** of requests is a small step.

### Multishard data processing

For a single-shard query, routing it through streams is overkill. But for queries that **combine many shards**, stream processors already provide **message routing, sharding and joining**:

| Use | Example |
|---|---|
| **Storm's distributed RPC** | Counting the people who have seen a URL on a social network: the **union of the follower sets** of everyone who posted it, across shards of users |
| **Fraud prevention** | Risk of a purchase from the **reputation scores** of its IP address, email, billing and shipping addresses, each in a **differently sharded** database, needing a sequence of joins |
{: .wrap-first}

Warehouse query engines have similar internal execution graphs, and if you need multishard joins, a database that does them is usually **simpler**. Queries-as-streams is an option for apps that **outgrow off-the-shelf solutions**.

<div class="hook" markdown="1">
**Write path is eager, read path is lazy; indexes, caches and views move the line between them.** Push changes to clients and the write path reaches the screen; treat reads as events and serving a request becomes a join.
</div>

<div class="interview" markdown="1">
"Design a live dashboard or collaborative app": initial load via an API (read path), then subscribe over WebSockets or SSE to a change stream (write path to the client), with each client resuming from its last event ID after reconnecting. That's the offset idea from Kafka applied to browsers.
</div>

## 7. The end-to-end argument
{: .era-7}

Stateless read-only services are easy to fix: patch and restart. **Stateful** systems remember forever, so mistakes **last forever**. For about **four decades**, **atomicity, isolation and durability** have been the tools for correctness, but they're weaker than they look (witness the confusion of **weak isolation levels**). Some areas dropped transactions for faster, messier models; "consistency" is poorly defined; and it's hard to tell whether an app is safe at a given isolation level or replication setting. **Kyle Kingsbury's Jepsen** tests show big gaps between claimed and actual safety under network faults and crashes. **Serializability** and **atomic commit** work, but usually in **one datacentre** and with limits on scale and fault tolerance.

- Even serializable transactions don't stop an **application bug** from writing bad data or deleting good data. That argues for **immutable, append-only** data (faulty code can't destroy good data), but immutability isn't a cure-all.

### Exactly-once and duplicate suppression

- On a failure you either **give up** (lose data) or **retry**, risking processing twice if the first attempt actually succeeded. **Processing twice is corruption**: charging a customer twice, double-counting a metric. **Exactly-once** (or **effectively-once**) means the final effect is as if **no fault** happened. The best tool is **idempotence**, which for non-idempotent operations needs metadata (e.g. the set of operation IDs applied) and **fencing** on failover.
- **TCP** suppresses duplicate packets with sequence numbers, but **only within one connection**. A client that loses its connection after sending `COMMIT` doesn't know whether the transaction committed (Chapter 9). Retrying on a new connection is **outside** TCP's deduplication, and a transfer like "add 25 to Ben, subtract 25 from Asha" is **not idempotent**: retry it and 50 moves. Textbook transaction examples like this aren't actually correct, and **real banks don't work that way**.
- **2PC** lets a coordinator reconnect and resolve an in-doubt transaction, so it dedupes between client and database, but **not** between the **end-user device and the app server**. A user on a weak signal sends a **POST**, loses the response, sees an error and taps **retry** (browsers ask "submit this form again?" and the user says yes). The **Post/Redirect/Get** pattern avoids the warning normally but not after a timeout. To the server it's a **new request**; to the database a **new transaction**.

<figure class="diagram">
<svg viewBox="0 0 1000 318" role="img" aria-labelledby="c13d5-title c13d5-desc">
<title id="c13d5-title">Each layer deduplicates only its own hop; a request ID covers them all</title>
<desc id="c13d5-desc">A chain of three systems: a phone or browser, an application server and a database. Under the first hop, between phone and server, the note says the HTTP POST goes over TCP, which removes duplicate packets only within one connection. Under the second hop, between server and database, the note says database transactions and two-phase commit deduplicate only within that session. A red dashed arrow shows the user tapping retry after a timeout: a new POST, on a new connection, becoming a new transaction, so no layer recognises it as a repeat. Along the bottom, a bar spans all three systems: a request ID generated once on the device, carried through every hop, and checked by a unique constraint in the database. Only this end-to-end ID catches the retry.</desc>
<defs><marker id="c13d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker>
<marker id="c13d5-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--era-2)"/></marker></defs>
<text class="t-title" x="24" y="32">Who notices that a request was sent twice?</text>
<g class="box"><rect x="40" y="62" width="180" height="60" rx="10"/><rect x="410" y="62" width="180" height="60" rx="10"/><rect x="780" y="62" width="180" height="60" rx="10"/></g>
<g class="t-item"><text x="56" y="90">Phone / browser</text><text x="426" y="90">App server</text><text x="796" y="90">Database</text></g>
<g class="t-sub"><text x="56" y="110">user taps "pay"</text><text x="426" y="110">handles the POST</text><text x="796" y="110">runs the transaction</text></g>
<g class="wire"><path d="M222 84H406" marker-end="url(#c13d5-arrow)"/><path d="M592 84H776" marker-end="url(#c13d5-arrow)"/></g>
<g class="t-sub"><text x="240" y="146">TCP: drops duplicate packets,</text><text x="240" y="164">but only within one connection</text><text x="610" y="146">Transactions / 2PC: dedupe</text><text x="610" y="164">only within that session</text></g>
<path d="M130 124C130 215 870 215 870 128" style="fill:none;stroke:var(--era-2);stroke-width:2;stroke-dasharray:6 4" marker-end="url(#c13d5-red)"/>
<text class="t-sub" x="500" y="222" text-anchor="middle" style="fill:var(--era-2);font-weight:700">retry after timeout: new POST, new connection, new transaction</text>
<rect x="40" y="240" width="920" height="44" rx="10" style="fill:color-mix(in srgb, var(--era-7) 16%, #fff);stroke:var(--era-7);stroke-width:2"/>
<text class="t-item" x="56" y="267">Request ID made once on the device → carried through every hop → unique constraint in the DB</text>
<text class="t-sub" x="40" y="306">Only the end-to-end ID recognises the retry as the same request.</text>
</svg>
</figure>

### Uniquely identifying requests

Make the request idempotent **end to end**: generate a unique ID (a **UUID** in a hidden form field, or a **hash of the form fields**), so a resubmitted form carries the **same ID**, pass it all the way to the database, and enforce **one execution per ID** with a **uniqueness constraint**. Run to produce the output shown:

```python
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE accounts (id TEXT PRIMARY KEY, balance INTEGER);
CREATE TABLE requests (request_id TEXT UNIQUE, from_acct TEXT, to_acct TEXT, amount INTEGER);
INSERT INTO accounts VALUES ('asha', 100), ('ben', 0);
""")

def transfer(request_id, src, dst, amount):
    try:
        with db:                                  # one transaction: all or nothing
            db.execute("INSERT INTO requests VALUES (?, ?, ?, ?)", (request_id, src, dst, amount))
            db.execute("UPDATE accounts SET balance = balance - ? WHERE id = ?", (amount, src))
            db.execute("UPDATE accounts SET balance = balance + ? WHERE id = ?", (amount, dst))
        return "applied"
    except sqlite3.IntegrityError:
        return "duplicate request ID, nothing changed"

# The browser generated the ID once (e.g. a hidden form field), so a resubmit reuses it
print("first POST:", transfer("4b1e-77c2", "asha", "ben", 30))
print("user taps retry after a timeout:", transfer("4b1e-77c2", "asha", "ben", 30))
print(dict(db.execute("SELECT id, balance FROM accounts")))
```

```text
first POST: applied
user taps retry after a timeout: duplicate request ID, nothing changed
{'asha': 70, 'ben': 30}
```

- Relational databases maintain uniqueness constraints correctly **even at weak isolation**, unlike an app-level check-then-insert (Chapter 8's **write skew**).
- The **requests table is an event log**: the balance updates needn't be in the same transaction, since a downstream consumer could **derive** them from the request event, as long as it's processed exactly once (again by request ID). Useful for **event sourcing** or **CDC**.

### The end-to-end argument

**Saltzer, Reed and Clark** (1984): a function can be implemented **completely and correctly only with the knowledge and help of the application at the endpoints**; providing it in the communication system alone isn't possible, though a partial version there can help **performance**.

| Function | Low-level version | What it misses | End-to-end fix |
|---|---|---|---|
| **Duplicate suppression** | TCP per connection; stream processors' exactly-once per message | A user resubmitting after a timeout | A **request ID** from client to database |
| **Integrity checking** | **Ethernet**, **TCP** and **TLS** checksums | Bugs in the sending and receiving software; corruption **on disk** | **End-to-end checksums** |
| **Encryption** | **Wi-Fi password**; **TLS** between client and server | Attackers elsewhere on the internet; a **compromised server** | **End-to-end encryption** and authentication |
{: .wrap-first}

Low-level features still matter (HTTP would be mangled without TCP reordering packets): they make higher-level problems **rarer**, but they're **not sufficient** on their own.

### Applying it to data systems

- Strong guarantees like **serializable transactions** don't make an app free of loss or corruption: the **application** must take end-to-end measures such as duplicate suppression.
- **Transactions** collapse many problems (concurrent writes, constraint violations, crashes, network interruptions, disk failures) into **commit or abort**: a huge simplification, but **not enough**, and **expensive** across heterogeneous systems.
- Refuse distributed transactions and you **reimplement fault tolerance in application code**, which is hard, so most of it is **wrong**, and the result is lost or corrupted data. Worth seeking **abstractions** that give app-specific end-to-end correctness with good performance at scale.

<div class="hook" markdown="1">
**Only the endpoints can guarantee exactly-once, integrity or secrecy.** TCP, transactions and 2PC each cover one hop; a request ID from the device to a unique constraint covers the whole trip.
</div>

<div class="interview" markdown="1">
Every payment or order API in an interview should take an idempotency key from the client, stored with a unique constraint and returning the original result on a repeat. Mention the double-tap and the mobile timeout as the cases it handles, and that the key must be generated before the first attempt, not on retry.
</div>

## 8. Enforcing constraints with logs
{: .era-8}

Duplicate suppression is one constraint. Others: a **username or email** must identify one user; no two files with the same name; no **double-booked** seats. Similar: a balance **never negative**, not selling **more stock** than you have, no **overlapping** meeting-room bookings. Techniques for uniqueness usually carry over.

### Uniqueness constraints require consensus

- With concurrent requests for the same value, the system must **decide which wins**: that's **consensus** (Chapter 10). Usually a **single leader** decides, fine if you accept funnelling requests through it (even from across the world) and it doesn't fail; **Raft** and friends handle electing a new leader without split brain.
- **Scale out by sharding on the unique value:** route all requests for one request ID, or one **username hash**, to the same shard.
- **Asynchronous multi-leader replication is ruled out:** two leaders could accept conflicting writes. To **reject violations immediately**, **synchronous coordination is unavoidable**.

### Uniqueness in log-based messaging

A shared log gives every consumer the **same order** (total order broadcast, equivalent to consensus). A stream processor reads one log shard **sequentially on one thread**, so if the log is **sharded by the unique value**, it can decide **deterministically** which conflicting request came first:

1. Each username request becomes a message, appended to the shard chosen by **hash of the username**.
2. A stream processor reads requests in order, tracking taken names in a **local database**: available ⇒ mark taken and emit **success**; taken ⇒ emit **rejection**.
3. The requesting client **watches the output stream** for its answer.

Run to produce the output shown:

```python
import zlib

SHARDS = 3
logs = [[] for _ in range(SHARDS)]                  # one append-only log per shard

def shard_for(name): return zlib.crc32(name.encode()) % SHARDS

# Concurrent sign-ups, appended to the shard chosen by hash of the username
for request_id, user, name in [("r1", "asha", "chai_lover"), ("r2", "ben", "leeds_cyclist"),
                               ("r3", "chen", "chai_lover"), ("r4", "dev", "pune_runner")]:
    logs[shard_for(name)].append((request_id, user, name))

# One single-threaded processor per shard: whoever is first in the log wins
for shard, log in enumerate(logs):
    taken = {}                                       # local state, derived only from the log
    for request_id, user, name in log:
        if name in taken:
            print(f"shard {shard}: {request_id} {user} -> rejected, '{name}' taken by {taken[name]}")
        else:
            taken[name] = user
            print(f"shard {shard}: {request_id} {user} -> ok, '{name}'")
```

```text
shard 1: r2 ben -> ok, 'leeds_cyclist'
shard 1: r4 dev -> ok, 'pune_runner'
shard 2: r1 asha -> ok, 'chai_lover'
shard 2: r3 chen -> rejected, 'chai_lover' taken by asha
```

This is the **consensus-from-a-shared-log** construction of Chapter 10, and it **scales** by adding shards. It works for **many constraints**: route any writes that **may conflict** to the **same shard** and process them **sequentially**, with arbitrary validation logic.

### Multishard request processing

A transfer touches **three** independent things that may be on different shards: the **request ID**, the **payer** and the **payee**. Traditionally that's an **atomic commit across all three**, forcing a total order with everything else on those shards and hurting throughput. Sharded logs and stream processors get the **same correctness without cross-shard transactions**:

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c13d6-title c13d6-desc">
<title id="c13d6-title">A transfer with a fee, split into stages instead of a cross-shard transaction</title>
<desc id="c13d6-desc">Step 1: Asha's phone appends one request event, with request ID req-7f3a, to the log shard for Asha's account: pay Ben 60 plus a fee of 2. This append is the only atomic step. Step 2: Asha's account processor reads its log in order. Its local state, derived only from the log, holds her balance, reserved amounts and the request IDs it has seen. It checks there is enough money and reserves 62. Step 3: it emits three events carrying the same request ID: an outgoing payment to its own log shard, an incoming payment of 60 to Ben's log shard, and an incoming payment of 2 to the fees account's log shard. Step 4: when the outgoing event comes back round, Asha's processor executes the payment; Ben's and the fees processors apply their incoming payments. Every processor ignores events whose request ID it has already applied, so a crash and replay produces duplicates that are harmlessly dropped.</desc>
<defs><marker id="c13d6-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Asha pays Ben 60 with a fee of 2, without atomic commit</text>
<g class="box"><rect x="24" y="70" width="150" height="70" rx="10"/><rect x="220" y="70" width="190" height="70" rx="10" style="stroke:var(--era-8);stroke-width:2"/><rect x="460" y="56" width="220" height="114" rx="10" style="stroke:var(--era-8);stroke-width:2"/>
<rect x="740" y="56" width="236" height="50" rx="8"/><rect x="740" y="116" width="236" height="50" rx="8"/><rect x="740" y="176" width="236" height="50" rx="8"/>
<rect x="740" y="262" width="236" height="50" rx="8"/></g>
<g class="t-item"><text x="38" y="98">Asha's phone</text><text x="234" y="98">Log: Asha's shard</text><text x="474" y="82">Asha's processor</text>
<text x="754" y="77">→ Asha's shard: outgoing</text><text x="754" y="137">→ Ben's shard: incoming</text><text x="754" y="197">→ Fees shard: incoming</text><text x="754" y="283">Ben's and fees processors</text></g>
<g class="t-sub"><text x="38" y="120">request ID req-7f3a</text><text x="234" y="120">"pay Ben 60 + fee 2"</text>
<text x="474" y="104">local: balance, reserved,</text><text x="474" y="124">request IDs already seen</text><text x="474" y="148">enough money? reserve 62</text>
<text x="754" y="96">62; comes back, then paid out</text><text x="754" y="156">60 for Ben</text><text x="754" y="216">2 for the fees account</text><text x="754" y="302">apply incoming; dedupe by ID</text></g>
<g class="wire"><path d="M176 105H216" marker-end="url(#c13d6-arrow)"/><path d="M412 105H456" marker-end="url(#c13d6-arrow)"/><path d="M682 81H736" marker-end="url(#c13d6-arrow)"/><path d="M682 141H736" marker-end="url(#c13d6-arrow)"/><path d="M682 160L736 196" marker-end="url(#c13d6-arrow)"/>
<path d="M858 228V258" marker-end="url(#c13d6-arrow)"/><path d="M978 141H990V287H980" marker-end="url(#c13d6-arrow)"/><path d="M740 81C712 60 696 60 684 66" marker-end="url(#c13d6-arrow)" style="stroke-dasharray:4 3"/></g>
<g style="fill:var(--era-8);font-weight:700;font-size:14px"><text x="190" y="64">1</text><text x="436" y="64">2</text><text x="714" y="52">3</text><text x="716" y="284">4</text></g>
<g class="t-sub"><text x="24" y="210">The only atomic step is appending the one</text><text x="24" y="230">request event. Everything after is deterministic</text><text x="24" y="250">and at-least-once: a crash and replay emits the</text><text x="24" y="270">same events with the same ID, and duplicates</text><text x="24" y="290">are dropped downstream.</text></g>
</svg>
</figure>

1. The client gives the transfer a **unique request ID** and appends it to the log shard for the **source account**.
2. A stream processor for that shard keeps a database (derived entirely from the log) of the account's state and **request IDs already processed**. For a new ID, it checks there's **enough money**.
3. If so, it **reserves** the amount and emits events carrying the request ID: an **outgoing payment** to its **own** input log, and **incoming payments** to the destination and **fees** accounts' shards.
4. When the outgoing event comes back round (maybe after unrelated events), the processor recognises the reservation and **executes** the payment, ignoring duplicates. The destination and fees processors apply incoming payments and **deduplicate by request ID**.

The same flow as a runnable simulation, including a crash and replay. Run to produce the output shown:

```python
from collections import defaultdict

logs = defaultdict(list)                 # one log shard per account
def append(account, event): logs[account].append(event)

class AccountProcessor:
    """Single-threaded, deterministic; state is derived only from its own log."""
    def __init__(self, account, balance=0):
        self.account, self.balance = account, balance
        self.reserved, self.seen = {}, set()
        self.pos = 0                     # how far through its log it has got

    def step(self):
        kind, rid, *rest = logs[self.account][self.pos]
        if (kind, rid) in self.seen:
            print(f"  {self.account}: duplicate {kind} {rid}, ignored")
        else:
            self.seen.add((kind, rid))
            getattr(self, kind)(rid, *rest)
        self.pos += 1

    def request(self, rid, to, amount, fee):
        if self.balance - sum(self.reserved.values()) < amount + fee:
            append(self.account, ("declined", rid)); return
        self.reserved[rid] = amount + fee                    # reserve, then emit three events
        append(self.account, ("outgoing", rid, amount + fee))
        append(to, ("incoming", rid, amount))
        append("fees", ("incoming", rid, fee))

    def outgoing(self, rid, total):
        self.balance -= self.reserved.pop(rid)
        print(f"  {self.account}: paid out {total} for {rid}, balance {self.balance}")

    def incoming(self, rid, amount):
        self.balance += amount
        print(f"  {self.account}: received {amount} for {rid}, balance {self.balance}")

    def declined(self, rid):
        print(f"  {self.account}: {rid} declined, not enough money")

def run(p):
    while p.pos < len(logs[p.account]): p.step()

asha, ben, fees = AccountProcessor("asha", 100), AccountProcessor("ben"), AccountProcessor("fees")

# The only atomic step: the client appends one request event, with its own request ID
append("asha", ("request", "req-7f3a", "ben", 60, 2))
asha.step()                              # reserves 62 and emits three events...
print("asha's processor crashes before saving its state; on restart it replays the request:")
asha = AccountProcessor("asha", 100)     # state is rebuilt from scratch, from the log
asha.step()                              # same decision, same events emitted again
append("asha", ("request", "req-9c1d", "ben", 50, 2))   # a second transfer: too much
for p in (asha, ben, fees): run(p)
```

```text
asha's processor crashes before saving its state; on restart it replays the request:
  asha: paid out 62 for req-7f3a, balance 38
  asha: duplicate outgoing req-7f3a, ignored
  asha: req-9c1d declined, not enough money
  ben: received 60 for req-7f3a, balance 60
  ben: duplicate incoming req-7f3a, ignored
  fees: received 2 for req-7f3a, balance 2
  fees: duplicate incoming req-7f3a, ignored
```

| Property | Why it holds |
|---|---|
| **Requirements** | Each account's events processed **strictly in log order**, **at-least-once**, by **deterministic** processors. The accounts could even share a shard: it doesn't matter |
| **Crash recovery** | A crashed processor reprocesses the request, makes the **same decision** and emits the **same events with the same ID**; downstream **drops duplicates** |
| **Atomicity** | Comes from **appending the one request event**, an atomic action. Every downstream event then **eventually** appears, maybe after recoveries and with duplicates |
| **Exactly-once helps** | It keeps the processor's local state consistent with the messages processed, so a replay also **resets** the state |
| **Telling the user** | Subscribe to the source shard and wait for the outgoing payment; the processor can emit a **"declined payment"** event if funds are short |
{: .wrap-first}

Splitting a multishard transaction into **differently sharded stages** with an **end-to-end request ID** gives the same guarantee (each request applied **exactly once** to payer and payee) **without an atomic commit protocol**.

<div class="hook" markdown="1">
**Route conflicting writes to one log shard and let a single-threaded processor decide.** For multishard operations, append one request event atomically, then fan out deterministic, deduplicated stages.
</div>

## 9. Timeliness and integrity
{: .era-9}

In many transactional systems, a committed write is **immediately visible** to others (formalised as **strict serializability**, Chapter 10). Multi-stage stream processing doesn't do that: consumers are **asynchronous**. A client **can** wait for a result on an output stream (like waiting for the outgoing or declined payment event), but the **correctness** of the balance check doesn't depend on waiting: waiting only **informs the user**. "Consistency" mixes up two separate requirements:

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c13d7-title c13d7-desc">
<title id="c13d7-title">Timeliness vs integrity</title>
<desc id="c13d7-desc">Two cards. Timeliness: users see the system in an up-to-date state. A violation is temporary: wait and try again. Example: a card payment from this morning not yet on the statement. Strong form: linearizability, the C in CAP; weaker forms such as read-after-write consistency also help. Integrity: no corruption, meaning nothing lost and nothing contradictory or false; derived data must be derived correctly. A violation is permanent and needs explicit checking and repair. Example: the statement balance not equal to the previous balance plus the transactions, or money charged to you but never paid to the merchant. Tools: atomicity, durability, exactly-once processing and duplicate suppression. Below: in most applications integrity matters far more than timeliness, and dataflow systems decouple the two, offering weak timeliness but strong integrity.</desc>
<text class="t-title" x="24" y="32">"Consistency" is really two different things</text>
<rect x="24" y="52" width="465" height="196" rx="12" style="fill:color-mix(in srgb, var(--era-9) 10%, #fff);stroke:#d5d9e0;stroke-width:1.5"/>
<rect x="511" y="52" width="465" height="196" rx="12" style="fill:color-mix(in srgb, var(--era-9) 22%, #fff);stroke:var(--era-9);stroke-width:2"/>
<text class="t-head" x="40" y="82">Timeliness</text><text class="t-head" x="527" y="82" style="fill:var(--era-9)">Integrity</text>
<g class="t-sub"><text x="40" y="106">Users see the system up to date.</text>
<text x="40" y="132"><tspan style="font-weight:700">Violation:</tspan> temporary; wait and retry.</text>
<text x="40" y="158"><tspan style="font-weight:700">Example:</tspan> this morning's card payment</text><text x="40" y="176">isn't on the statement yet.</text>
<text x="40" y="202"><tspan style="font-weight:700">Strong form:</tspan> linearizability (CAP's C);</text><text x="40" y="220">weaker: read-after-write consistency.</text>
<text x="527" y="106">No corruption: nothing lost, nothing contradictory.</text>
<text x="527" y="132"><tspan style="font-weight:700">Violation:</tspan> permanent; needs checking and repair.</text>
<text x="527" y="158"><tspan style="font-weight:700">Example:</tspan> statement balance ≠ previous balance</text><text x="527" y="176">+ transactions; money charged but never paid out.</text>
<text x="527" y="202"><tspan style="font-weight:700">Tools:</tspan> atomicity, durability, exactly-once,</text><text x="527" y="220">duplicate suppression.</text></g>
<g class="t-sub"><text x="24" y="274">Integrity usually matters far more. Dataflow systems decouple the two: weak timeliness, strong integrity.</text></g>
</svg>
</figure>

| | **Timeliness** | **Integrity** |
|---|---|---|
| **Meaning** | Users observe the system **up to date** | **No corruption**: no data loss, nothing contradictory or false; derived data correctly derived (an index missing records isn't much use) |
| **When violated** | **Temporary**: replication lag (Chapter 6) resolves if you wait and retry | **Permanent**: waiting won't fix it; needs **explicit checking and repair** |
| **Formal versions** | **Linearizability** (the C in **CAP**) is a strong form; **read-after-write** is weaker | ACID's "consistency" usually means app-specific integrity; **atomicity** and **durability** preserve it |
| **Slogan** | Violations allowed under **eventual consistency** | Violations mean **perpetual inconsistency** |
{: .wrap-first}

**Integrity matters much more** in most apps. A card payment from the last day not yet on your statement is normal (banks reconcile and settle asynchronously). A statement balance that doesn't equal the previous balance plus transactions, or a charge never paid to the merchant, is an integrity failure.

### Correctness of dataflow systems

- **ACID** gives both timeliness (linearizability) and integrity (atomic commit), so the distinction barely matters there. **Event-based dataflow decouples them:** no timeliness guarantee unless a consumer explicitly waits (a user may request a payment and read their balance before it's processed), but **integrity is central**: losing an event or applying it twice violates it, which is why **exactly-once**, **reliable delivery** and **duplicate suppression** matter.
- Integrity **without** distributed transactions or atomic commit, potentially with **much better performance and robustness**, comes from:

| Mechanism | Detail |
|---|---|
| **One message per write** | The write's content as a **single message**, easily written atomically; fits **event sourcing** |
| **Deterministic derivation** | All other state updates derived from it by deterministic functions, like **stored procedures** |
| **End-to-end request ID** | Passed through every level for **duplicate suppression and idempotence** |
| **Immutable messages, reprocessable views** | Recover from bugs by **reprocessing** derived data |
{: .wrap-first}

### Loosely interpreted constraints

A traditional **uniqueness constraint** needs consensus through one node per shard, and streaming can't avoid that. But many businesses **allow** violations of apparently hard constraints:

| Situation | How the business handles it |
|---|---|
| **Oversold stock** | Order more, **apologise**, offer a discount: the same process you need anyway if stock is damaged in the warehouse, so a hard stock constraint may be unnecessary |
| **Overbooking** | Airlines and hotels **deliberately** overbook, with compensation (refunds, upgrades, a room nearby); they need those processes anyway for cancelled flights and strikes |
| **Overdrafts** | Charge a fee and ask for repayment; a **daily withdrawal limit** bounds the bank's risk |
| **Cross-organisation data** | Inconsistencies are inevitable, so **correction mechanisms** exist (e.g. bank **settlement**, Chapter 11) |
{: .wrap-first}

- A fix-up after the fact is a **compensating transaction**. The **cost of an apology** varies but is often low: you can't unsend an email but can send a correction; a double card charge can be refunded. Cash from an ATM is harder to recover, though debt collectors exist.
- Whether that cost is acceptable is a **business decision**. If it is, **write optimistically and check the constraint afterwards**, still validating before **hard-to-reverse** actions. These apps **need integrity** (no lost reservations, no vanishing money) but **not timeliness** in enforcing the constraint, much like Chapter 6's conflict resolution.

### Coordination-avoiding data systems

1. Dataflow systems keep **integrity** on derived data **without** atomic commit, linearizability or synchronous cross-shard coordination.
2. Many apps are fine with **loose constraints** fixed up later, as long as integrity holds.

Together: **coordination-avoiding** systems with strong integrity and better performance and fault tolerance. Example: **multi-leader across regions**, replicating asynchronously, each region **operating independently**: weak timeliness (not linearizable) but **strong integrity**. Serializable transactions still help **at small scope** for derived state; **XA isn't needed**; add synchronous coordination only where needed (e.g. before an **irreversible** operation).

- **Apologies trade-off:** coordination and constraints mean **fewer apologies for inconsistencies** but potentially **more apologies for outages**. You can't reach zero; find the **sweet spot**.

<div class="hook" markdown="1">
**Timeliness is "is it up to date?"; integrity is "is it right?".** Dataflow gives up the first to keep the second cheaply, and many constraints can be checked afterwards with an apology.
</div>

<div class="interview" markdown="1">
For booking, inventory or wallet designs, separate the two out loud: "the balance must never be corrupted (integrity: idempotency keys, a ledger, exactly-once), but showing it a second late is fine (timeliness)". Then decide per constraint whether to check synchronously (an irreversible payout) or optimistically with compensation (overselling a T-shirt).
</div>

## 10. Trust, but verify
{: .era-10}

All correctness reasoning rests on a **system model** (Chapter 9): assume processes crash, power fails, networks delay and drop messages, but data survives `fsync`, memory isn't corrupted, and the CPU multiplies correctly. Traditionally binary (can happen / can't happen), reality is **probabilities**. Data **does** get corrupted in memory, on disk and on the network, and at scale **unlikely things happen**.

### Integrity despite software bugs

- Even mature databases have had bugs: past **MySQL** versions failed to maintain **uniqueness constraints**; **PostgreSQL's serializable** level has shown **write skew** in the past. Less mature software is likely worse.
- Bugs get found and fixed, but corrupt data meanwhile. **Application code** gets far less review and testing than database code, and many apps don't even use **foreign-key or uniqueness constraints** correctly.
- **ACID consistency** assumes transactions are **bug-free**: if the app misuses the database (e.g. an unsafe weak isolation level), integrity isn't guaranteed.

### Don't just blindly trust what they promise

- Corruption is inevitable sooner or later, so be able to **detect** it: **auditing**. Finance values auditability because **everyone knows mistakes happen**.
- **HDFS** and **Amazon S3** don't fully trust disks: background processes **read files back**, compare replicas and move files to avoid **silent corruption**.
- To be sure data is there, **read it and check**. Likewise, **test-restore your backups** from time to time, or you'll learn they're broken too late.
- Few systems take this **"trust, but verify"** approach; expect more **self-validating** or **self-auditing** systems that continually check their own integrity.

### Designing for auditability

| Approach | Auditability |
|---|---|
| **Mutating transactions** | The insertions, updates and deletes don't show **why**; the app logic that decided them was **transient** and can't be reproduced |
| **Event sourcing** | User input is one **immutable event**; state updates are **derived deterministically**, so rerunning the same log with the same code gives the **same state** |
{: .wrap-first}

- **Explicit dataflow** makes **provenance** clear: **hash** the event log to detect storage corruption; **rerun** batch and stream processors (or a **redundant derivation in parallel**) to check derived state.
- Deterministic dataflow also helps **debugging**: reproduce the exact circumstances of an unexpected event, a kind of **time-travel debugging**.

### The end-to-end argument again

- If you can't trust every component, **periodically check** integrity, or corruption surfaces only after **downstream damage**, when it's harder and costlier to trace.
- Check **end to end**: the more systems inside one check, the fewer places corruption can hide. Verify a whole derived pipeline and every disk, network, service and algorithm on the path is **implicitly checked**.
- Continuous end-to-end checks give **confidence to move faster**: like automated tests, they catch bugs early and make changes (or new storage technology) less scary.

### Tools for auditable data systems

| Tool | What it does | Catch |
|---|---|---|
| **Audit tables** | Apps log all changes to a separate table | Guaranteeing the audit log matches the database is still hard |
| **HSM-signed transaction logs** | Periodically signing with a **hardware security module** makes a log **tamper-proof** | Doesn't prove the **right** transactions went in |
| **Blockchains** (**Bitcoin**, **Ethereum**) | Shared append-only logs with cryptographic checks: transactions are events, **smart contracts** are basically stream processors. **Byzantine fault-tolerant**: replicas check one another, so it works even if some have corrupt data | **Too much overhead** for most applications |
| **Merkle trees** | Trees of hashes that efficiently **prove a record is in a dataset** | Lightweight: borrowable without a blockchain |
| **Certificate transparency** | Cryptographically verified append-only logs plus Merkle trees to check **TLS/SSL certificates**; avoids consensus with a **single leader per log** | |
{: .wrap-first}

A tiny Merkle-root check, the kind of lightweight tool that could audit an event log. Run to produce the output shown:

```python
from hashlib import sha256
h = lambda b: sha256(b).hexdigest()[:8]           # shortened so the output is readable

def merkle_root(records):
    level = [h(r.encode()) for r in records]
    while len(level) > 1:
        if len(level) % 2: level.append(level[-1])   # odd count: pair the last with itself
        level = [h((a + b).encode()) for a, b in zip(level[::2], level[1::2])]
    return level[0]

log = ["asha pays ben 60", "fee 2", "ben pays chen 15", "chen pays asha 5"]
published = merkle_root(log)
print("published root:", published)

# Later, an auditor recomputes the root from the stored log
print("unchanged log matches?", merkle_root(log) == published)
tampered = log.copy(); tampered[2] = "ben pays chen 150"
print("tampered log matches?", merkle_root(tampered) == published)
```

```text
published root: 1cad2e37
unchanged log matches? True
tampered log matches? False
```

Such integrity-checking algorithms may spread into data systems generally, once they're **scalable** with a **low performance penalty**.

### Summary

| Idea | What to remember |
|---|---|
| **Data integration** | No single tool serves every use, so compose several; designate **systems of record** and **derive** everything else via batch and event streams |
| **Loose coupling** | Asynchronous derivations keep a problem in one area from **spreading** |
| **Evolution** | Change a step by **rerunning** the new transformation over the whole input; fix bugs by reprocessing |
| **Unbundling** | Dataflow applications compose a database's components: federation unifies reads, logs unify writes |
| **To the device** | Derived state can be observed downstream, all the way to **UIs** that update live and work offline |
| **Correctness** | **End-to-end request IDs** for idempotence, **asynchronous constraint checks**: wait for the check, or go ahead and maybe **apologise** |
| **Coordination** | Avoid most of it: keep **integrity**, give up some **timeliness**, even geo-distributed and under faults |
| **Auditing** | Verify integrity and detect corruption; blockchain-style techniques resemble event-based systems |
{: .wrap-first}

<div class="hook" markdown="1">
**Assume corruption will happen and check for it end to end.** Event logs make data auditable: hash the log, rerun the derivations, compare.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| System of record vs derived data | Where data is first written, the truth **vs** anything rebuilt from it (index, cache, model) |
| Distributed transactions vs log-based derived data | Atomic commit, read-your-writes **vs** deterministic retry and idempotence, asynchronous |
| Total order vs causal order | Every event in one sequence **vs** only cause-before-effect preserved |
| Total order broadcast vs consensus | Different names for problems shown equivalent in Chapter 10 |
| Lambda vs kappa architecture | Separate batch and streaming systems in parallel (fallen out of use) **vs** one system doing both |
| Federated database vs unbundled database | Unifies **reads** behind one query interface **vs** unifies **writes** through a log |
| Polystore vs data lake | A federated query layer over several stores **vs** raw files in one store (Chapter 1) |
| Unbundled vs integrated system | Many specialised tools composed (breadth) **vs** one product tuned for its workload (depth) |
| Stateless service vs stateful stream operator | Forgets everything after each request **vs** keeps managed, fault-tolerant state |
| Microservice call vs dataflow subscription | Query another service per request **vs** keep a local copy fed by its change stream |
| Write path vs read path | Eager precomputation when data arrives **vs** lazy work when someone asks |
| Cache vs materialised view vs index | All move the write/read boundary; cache and view hold precomputed results, an index speeds lookups |
| Polling vs push (SSE, WebSockets) | Client asks repeatedly **vs** server sends changes over an open connection |
| One-off read vs subscription | A join that forgets the request **vs** a persistent join with future events |
| TCP duplicate suppression vs request ID | One connection **vs** the whole path from device to database |
| Idempotency key vs Post/Redirect/Get | Dedupes retries in the database **vs** only avoids the browser's resubmit warning |
| End-to-end argument vs layered reliability | Endpoints must implement the function **vs** lower layers just make failures rarer |
| Uniqueness via leader vs via log shard | A leader decides synchronously **vs** a single-threaded processor decides in log order |
| Atomic commit vs single-event atomicity | All shards agree together **vs** one appended event, with the rest derived and deduped |
| Timeliness vs integrity | Up to date (temporary when violated) **vs** not corrupt (permanent when violated) |
| Strict serializability vs eventual consistency | Commits visible immediately **vs** visible after a delay |
| Hard constraint vs loosely interpreted constraint | Rejected up front **vs** allowed, then fixed with a compensating transaction |
| Compensating transaction vs rollback | A new action that corrects a past one **vs** undoing an uncommitted transaction |
| Coordination-avoiding vs coordination-free | Avoids coordination where it can **vs** never coordinates (not the claim: use it where needed) |
| Auditing vs testing | Checks the data in production **vs** checks the code before release |
| Blockchain vs certificate transparency | Byzantine consensus among replicas **vs** a single leader per log plus Merkle trees |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why do applications end up combining several data tools? | Data is used in many ways, and no single product suits all of them. |
| Why is a search index a poor system of record? | Search indexes aren't built to be durable sources of truth. |
| What guarantees a search index is consistent with the database? | Updating it only via CDC from the system of record, in the same order. |
| What is the key principle of data integration? | One system decides a total order of writes; everything else is derived by processing them in that order. |
| Which Chapter 10 idea is this? | State machine replication. |
| How do log-based derived systems achieve correctness? | Deterministic retry and idempotence, not atomic commit. |
| What do distributed transactions give that derived data doesn't by default? | Reading your own writes immediately. |
| Why is XA not the answer? | Poor fault tolerance and performance. |
| Name four situations where a total order breaks down. | Throughput beyond one leader (sharding), multiple regions, microservices, offline-capable clients. |
| Why can't most consensus algorithms scale ordering? | They assume one node can process the whole stream; they can't share the work. |
| Why is the unfriend-then-message case hard? | The two events live in different systems, so the notification join may see them in the wrong order. |
| Three starting points for capturing causality? | Logical timestamps, logging what the user saw with an ID to reference, conflict resolution. |
| Why don't conflict resolution algorithms fix notification bugs? | They maintain state but can't undo external side effects. |
| Why are derived systems maintained asynchronously? | Faults stay local; distributed transactions abort if any participant fails, amplifying failures. |
| What does reprocessing allow that plain schema evolution doesn't? | Restructuring data into a completely different model. |
| How do you migrate gradually with derived views? | Keep old and new views side by side, shift users over a bit at a time, then drop the old one. |
| Why is gradual migration less risky? | Every step is reversible, so you always have a working system. |
| What happened to the lambda architecture? | It had problems and has fallen out of use. |
| What does unifying batch and stream need? | Replay through the same engine, exactly-once semantics, windowing by event time. |
| Why event time when reprocessing? | Processing time is meaningless for historical events. |
| How did Unix and relational databases differ in philosophy? | Low-level abstraction (pipes, files) vs high-level abstraction (SQL, transactions). |
| How is CREATE INDEX like stream processing? | Snapshot, derive, apply the backlog, then keep it up to date: like a new follower or CDC bootstrap. |
| What is the "meta-database of everything"? | Seeing an organisation's dataflow as one big database whose indexes are maintained by batch and stream jobs. |
| What is a federated database? | One query interface over many stores, unifying reads (e.g. Trino, Postgres foreign data wrappers). |
| What is an unbundled database? | Stores kept in sync through logs and CDC, unifying writes. |
| Which is the harder problem, federating reads or syncing writes? | Syncing writes. |
| Why not distributed transactions across technologies? | No standard protocol across systems from different groups; a log with idempotent consumers is simpler. |
| Two kinds of loose coupling from log-based integration? | System level (faults contained, consumers catch up) and human level (teams work independently). |
| When should you not unbundle? | When a single product already does everything you need. |
| What's the goal of unbundling? | Breadth: covering many workloads by combining tools, not beating one database at its workload. |
| What three tools make composing systems easier now? | Debezium, Kafka's protocol, and incremental view maintenance engines. |
| What's the spreadsheet analogy? | Change an input and every dependent formula recalculates automatically. |
| Why are databases poor hosts for application code? | They lack package management, version control, rolling upgrades, monitoring and integration. |
| What does "separation of Church and state" mean? | Keep application logic out of the database and persistent state out of the application. |
| Why can't you subscribe to a database by default? | Databases treat data as a passive variable; you usually have to poll. |
| Two properties derived data needs from messaging? | Stable ordering and fault-tolerant processing. |
| How does dataflow beat a synchronous service call? | It keeps a local copy fed by a change stream, so the lookup is local, faster and survives the other service failing. |
| What makes that join time-dependent? | Reprocessing later needs the historical value at the original time. |
| What are the write path and read path? | Eager precomputation as data arrives vs lazy work when a request comes. |
| What do caches, indexes and materialised views do to them? | Shift the boundary: more work on writes, less on reads. |
| Why can't you precompute every search? | The set of possible queries is infinite. |
| What is the on-device state a cache of? | Server state: the pixels are a view of client model objects, which replicate server state. |
| How do servers push changes to browsers? | Server-sent events (EventSource) and WebSockets. |
| How does an offline device catch up? | Like a log consumer, it resumes from its last offset. |
| Why don't all apps use end-to-end event streams? | Request/response and stateless clients are built into databases, libraries, frameworks and protocols. |
| What is a read sent through a stream processor? | A stream–table join between the query stream and the database. |
| What's the difference between a one-off read and a subscription? | The read is forgotten after the join; a subscription joins with future events too. |
| Why log read events? | To record what the user saw, for causality and provenance. |
| Give an example of multishard processing via streams. | Storm's distributed RPC counting a URL's reach, or fraud scoring across differently sharded reputation databases. |
| Why don't serializable transactions guarantee correctness? | An application bug can still write bad data or delete good data. |
| Why is processing twice a form of corruption? | It double-charges customers or overstates metrics. |
| Why doesn't TCP deduplication solve retries? | It works only within one connection. |
| Why doesn't 2PC solve a user's retried POST? | It covers client-to-database, not device-to-server; the retry is a new request. |
| How do you make a request idempotent end to end? | Generate a request ID on the client and enforce it with a unique constraint in the database. |
| Why use a unique constraint rather than check-then-insert? | Constraints hold even at weak isolation; check-then-insert can suffer write skew. |
| What is the end-to-end argument? | A function can be correct only if the endpoints implement it; lower layers just help performance. |
| Three areas where the end-to-end argument applies? | Duplicate suppression, integrity checking (checksums), encryption. |
| Why do uniqueness constraints need consensus? | Concurrent requests for the same value need one agreed winner. |
| Why is asynchronous multi-leader ruled out for uniqueness? | Two leaders could accept conflicting writes. |
| How do logs enforce uniqueness at scale? | Shard by the unique value; a single-threaded processor per shard decides in log order. |
| Where does atomicity come from in the multishard payment? | From appending the one request event to the source account's log. |
| What must hold for that payment flow to be correct? | Per-account log order, at-least-once processing, deterministic processors, dedupe by request ID. |
| How does the user learn the payment's outcome? | Subscribe to the source shard for the outgoing or declined event. |
| Define timeliness. | Users see the system in an up-to-date state; violations are temporary. |
| Define integrity. | No corruption or loss; violations are permanent and need repair. |
| Which matters more usually? | Integrity. |
| How do dataflow systems relate the two? | They decouple them: weak timeliness, strong integrity. |
| Four mechanisms that give dataflow integrity? | One message per write, deterministic derivation, end-to-end request IDs, immutable reprocessable data. |
| Give an example of a loosely interpreted constraint. | Overselling stock, airline overbooking, or overdrafts, each fixed by compensation. |
| What's a compensating transaction? | A later action that corrects a mistake, like a refund. |
| When should you still validate synchronously? | Before actions that are expensive or impossible to reverse. |
| What is a coordination-avoiding system? | One that keeps integrity without synchronous coordination, accepting weak timeliness. |
| What's the apology trade-off? | More coordination means fewer inconsistency apologies but more outage apologies. |
| Name two database bugs that broke integrity. | Past MySQL uniqueness failures; write skew under PostgreSQL's serializable level. |
| What do HDFS and S3 do about disks? | Continually read back and compare replicas to catch silent corruption. |
| Why test-restore backups? | Otherwise you discover they're broken only when you need them. |
| Why is event sourcing more auditable? | Input is one immutable event and state is derived deterministically, so it can be replayed and checked. |
| How do you check derived state? | Rerun the derivation (or a redundant one in parallel) and compare. |
| Why check integrity end to end? | Every component on the path is checked implicitly, leaving fewer places for corruption to hide. |
| What makes blockchains different from Chapter 10 consensus? | They're Byzantine fault-tolerant: replicas check one another's integrity. |
| What does a Merkle tree prove efficiently? | That a record appears in a dataset. |
| How does certificate transparency avoid consensus? | A single leader per log. |
{: .wrap-first}

## Where Chapter 13 points next
{: .era-none}

| Idea from Chapter 13 | Chapter |
|---|---|
| Predictive analytics, bias, feedback loops, and who is accountable for data-driven decisions | 14. Doing the Right Thing |
| Data as surveillance, consent, and what auditable systems should protect | 14. Doing the Right Thing |
| CDC, log compaction, stream joins and exactly-once (look back) | 12. Stream Processing |
| Total order broadcast, consensus from a shared log, strict serializability (look back) | 10. Consistency and Consensus |
| Two-phase commit, XA and write skew (look back) | 8. Transactions |
{: .wrap-first}
