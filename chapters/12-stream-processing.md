---
layout: default
title: "Chapter 12: Stream Processing"
description: "Cheat sheet for DDIA 2nd edition, Chapter 12: events, producers and consumers, direct messaging, AMQP/JMS brokers vs log-based brokers like Kafka, acknowledgments and dead letter queues, offsets and replay, dual writes vs change data capture, log compaction, the outbox pattern, event sourcing and immutability, crypto-shredding, CEP, stream analytics, incremental view maintenance, event time vs processing time, windows, stream joins, and exactly-once fault tolerance."
permalink: /stream-processing/
chapter: 12
nav_title: Stream processing
---

# Chapter 12: Stream Processing

<p class="lead">Batch jobs assume the input ends. Real data doesn't: users keep producing it. Stream processing handles each event shortly after it happens, so derived data stays fresh. This chapter covers how events are carried (message brokers and logs like Kafka), why a database's writes are themselves a stream (change data capture and event sourcing), and how to process streams correctly when time is slippery, joins never finish and machines crash.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 12 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 11 of the 1st edition (2017). **New or much expanded:** **dead letter queues**, **webhooks**, brokers that keep data in **object storage** (tiered storage, Iceberg tables), databases offering **change streams as an API** (including Cassandra's per-node logs), **CDC and database schemas** with the **outbox pattern** and data contracts, **crypto-shredding** for deleting immutable data, **incremental view maintenance** (Materialize, RisingWave, Feldera), and the "product rule" view of table–table joins.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a grocery stock changelog, a recipe site's search and clicks, a phone app sending events after a train journey, a running total of donations) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Events, streams and messaging systems
{: .era-1}

Batch input is **bounded**: of known, finite size, so the job knows when it's done (a sort must read **everything** before writing the first output, since the last record might sort first). But data arrives **gradually and never ends**, so batch has to chop it into artificial chunks (a day, an hour), and a daily job shows changes **a day late**. Process every second, or **continuously as each event happens**, and you have **stream processing**.

A **stream** is data made available **incrementally over time**: Unix stdin and stdout, **lazy lists** in programming languages, Java's `FileInputStream`, TCP connections, audio and video over the internet. This chapter is about **event streams** as a data management tool: the unbounded counterpart to batch data.

| Batch term | Streaming term | What it means |
|---|---|---|
| **Record** | **Event** | A small, self-contained, **immutable** object describing something that happened at a point in time, usually with a **time-of-day timestamp**: a page view, a purchase, a sensor reading, a CPU metric, a log line. Encoded as text, JSON or binary (Chapter 5) |
| **Writer of a file** | **Producer** (**publisher**, **sender**) | Generates each event once |
| **Jobs reading the file** | **Consumers** (**subscribers**, **recipients**) | Potentially many, each processing the event |
| **Filename** | **Topic** (**stream**) | Groups related events |
{: .wrap-first}

- **Why not just a database?** A producer could write events to a table and consumers **poll** it. But at low delay, frequent polling means most requests return nothing: high overhead. Better for consumers to be **notified**. Databases do this poorly: **triggers** can react to an insert but are limited and something of an **afterthought**.

### Messaging systems

A **messaging system** pushes messages from producers to consumers. A pipe or TCP connection links **one** sender to **one** receiver; messaging allows **many producers** and **many consumers** per topic: the **publish/subscribe** model. Two questions tell systems apart:

| Question | Options | Detail |
|---|---|---|
| **Producers faster than consumers?** | **Drop** messages, **buffer** them in a queue, or apply **backpressure** (**flow control**: block the producer) | Unix pipes and TCP use backpressure with a small fixed buffer. If queueing: does the system crash when the queue outgrows memory, or spill to disk, and how does disk affect speed, and what happens when **the disk fills**? |
| **Nodes crash or go offline: are messages lost?** | Durability needs **disk writes and/or replication**, at a cost | If you can lose some, you get more throughput and lower latency. A missing **periodic metric** may not matter (the next one comes soon), though heavy silent loss can make metrics wrong unnoticed; **counting events** needs reliable delivery |
{: .wrap-first}

Batch gave a strong guarantee: failed tasks retry and partial output is discarded, so output is **as if nothing failed**. Streaming wants the same (section 10).

### Direct messaging from producers to consumers

| Approach | Example |
|---|---|
| **UDP multicast** | Financial **market data feeds**, where latency matters; application protocols recover lost packets (the producer keeps sent packets to retransmit) |
| **Brokerless libraries** | **ZeroMQ**, **nanomsg**: pub/sub over TCP or IP multicast |
| **UDP metrics** | **StatsD**: counters are right only if every message arrives, so metrics are **approximate** at best |
| **HTTP or RPC push** | **Webhooks**: register a callback URL with a service, which calls it on each event |
{: .wrap-first}

These work in their niches but make **application code handle message loss**, and generally assume producers and consumers are **always online**: an offline consumer misses messages, and a producer that crashes loses its **retry buffer**.

<div class="hook" markdown="1">
**An event is an immutable fact with a timestamp; a topic groups them.** Ask any messaging system two things: what happens when consumers fall behind, and what's lost when a node dies.
</div>

## 2. Message brokers (AMQP/JMS style)
{: .era-2}

A **message broker** (**message queue**) is a kind of **database optimised for message streams**, run as a server. Centralising data there tolerates clients that **connect, disconnect and crash**, and moves **durability** to the broker (memory only, or disk, per configuration). Facing slow consumers, brokers usually allow **unbounded queueing**. So consumers are **asynchronous**: the producer waits only for the broker to **buffer** the message, and delivery happens later (usually within a fraction of a second, longer if there's a backlog).

| | **Database** | **Traditional message broker** |
|---|---|---|
| **Retention** | Keeps data until **explicitly deleted** | Often **deletes** a message once delivered and acknowledged: unsuitable for long-term storage |
| **Working set** | Can be large | Assumes **short queues**; a big backlog (spilled to disk) slows every message and can cut **throughput** |
| **Finding data** | Secondary indexes, rich **query languages** | Subscribe to topics matching a **pattern** |
| **Change notification** | A query returns a **point-in-time snapshot**; you don't learn it went stale unless you re-query or poll | No arbitrary queries and no updates after sending, but clients are **notified** when new messages arrive |
{: .wrap-first}

- Some brokers even join **two-phase commit** via **XA** or **JTA** (Chapter 8), making them database-like.
- This "traditional" view is captured by the **JMS** and **AMQP** standards, implemented by **RabbitMQ**, **ActiveMQ**, **HornetQ**, **Qpid**, **TIBCO Enterprise Message Service**, **IBM MQ**, **Azure Service Bus** and **Google Cloud Pub/Sub**. You can use a database as a queue, but tuning it well isn't straightforward.

### Multiple consumers

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c12d1-title c12d1-desc">
<title id="c12d1-title">Load balancing, fan-out, and consumer groups</title>
<desc id="c12d1-desc">Three panels. Load balancing: a producer sends messages 1, 2, 3 and 4 to a topic, and each message goes to just one of two consumers, so consumer A gets 1 and 3 and consumer B gets 2 and 4; useful when messages are expensive to process. Fan-out: each message goes to every consumer, so a search indexer and an analytics job each get 1, 2, 3 and 4 independently, like several batch jobs reading the same file. Consumer groups combine both: two groups subscribe to the same topic; within each group the messages are shared out, and each group as a whole sees every message.</desc>
<defs><marker id="c12d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Who gets each message?</text>
<rect class="box-soft" x="24" y="52" width="302" height="226" rx="12"/><rect class="box-soft" x="349" y="52" width="302" height="226" rx="12"/><rect class="box-soft" x="674" y="52" width="302" height="226" rx="12"/>
<g class="t-head"><text x="40" y="80">Load balancing</text><text x="365" y="80">Fan-out</text><text x="690" y="80">Consumer groups</text></g>
<g class="box"><rect x="40" y="140" width="96" height="56" rx="8"/><rect x="200" y="100" width="110" height="52" rx="8"/><rect x="200" y="188" width="110" height="52" rx="8"/>
<rect x="365" y="140" width="96" height="56" rx="8"/><rect x="525" y="100" width="110" height="52" rx="8"/><rect x="525" y="188" width="110" height="52" rx="8"/>
<rect x="690" y="140" width="76" height="56" rx="8"/><rect x="820" y="92" width="140" height="78" rx="8" style="stroke:var(--era-2)"/><rect x="820" y="182" width="140" height="78" rx="8" style="stroke:var(--era-2)"/></g>
<g class="t-item"><text x="52" y="164">Topic</text><text x="212" y="122">Consumer A</text><text x="212" y="210">Consumer B</text><text x="377" y="164">Topic</text><text x="537" y="122">Indexer</text><text x="537" y="210">Analytics</text><text x="702" y="164">Topic</text><text x="832" y="112">Group 1</text><text x="832" y="202">Group 2</text></g>
<g class="t-sub"><text x="52" y="184">1 2 3 4</text><text x="212" y="142">gets 1, 3</text><text x="212" y="230">gets 2, 4</text><text x="377" y="184">1 2 3 4</text><text x="537" y="142">gets 1 2 3 4</text><text x="537" y="230">gets 1 2 3 4</text><text x="702" y="184">1 2 3 4</text>
<text x="832" y="134">C1: 1, 3 · C2: 2, 4</text><text x="832" y="154">(shared within)</text><text x="832" y="224">C3: all four</text><text x="832" y="244">(every group sees all)</text></g>
<g class="wire"><path d="M138 160L196 128" marker-end="url(#c12d1-arrow)"/><path d="M138 176L196 210" marker-end="url(#c12d1-arrow)"/><path d="M463 160L521 128" marker-end="url(#c12d1-arrow)"/><path d="M463 176L521 210" marker-end="url(#c12d1-arrow)"/><path d="M768 160L816 132" marker-end="url(#c12d1-arrow)"/><path d="M768 176L816 220" marker-end="url(#c12d1-arrow)"/></g>
<g class="t-sub"><text x="40" y="266">for expensive messages</text><text x="365" y="266">independent readers</text><text x="690" y="270">Kafka: both at once</text></g>
</svg>
</figure>

| Pattern | Who gets each message | Names |
|---|---|---|
| **Load balancing** | **One** consumer; they share the work. Add consumers to parallelise expensive processing | AMQP: several clients on one queue; JMS: **shared subscription** |
| **Fan-out** | **Every** consumer, independently, like several batch jobs reading one file | JMS **topic subscriptions**; AMQP **exchange bindings** |
| **Both** | Kafka **consumer groups**: within a group, load-balanced; across groups, fan-out | |
{: .wrap-first}

### Acknowledgments, redelivery and dead letter queues

A consumer may crash mid-message, so brokers use **acknowledgments**: the client says when it's **done**, and only then is the message removed. No ack before the connection closes or times out? The broker **redelivers** it to another consumer. (Maybe it **was** processed and only the ack was lost: handling that needs atomic commit, unless the operation is **idempotent** or exactly-once isn't needed.)

<figure class="diagram">
<svg viewBox="0 0 1000 280" role="img" aria-labelledby="c12d2-title c12d2-desc">
<title id="c12d2-title">Load balancing plus redelivery reorders messages</title>
<desc id="c12d2-desc">A producer sends messages m1 to m5 in order. With load balancing, consumer 1 processes m1, consumer 2 processes m2, consumer 2 then starts m3, while consumer 1 processes m4. Consumer 2 crashes before acknowledging m3, so after a timeout the broker redelivers m3 to consumer 1, which ends up processing m4, then m3, then m5. Messages m3 and m4 were processed in the opposite order from the one they were sent in. A separate queue per consumer avoids this.</desc>
<defs><marker id="c12d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">A crash plus redelivery breaks the order</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M150 90H970M150 160H970M150 230H970"/></g>
<g class="t-head"><text x="24" y="95">Producer</text><text x="24" y="165">Consumer 1</text><text x="24" y="235">Consumer 2</text></g>
<g class="box"><rect x="170" y="76" width="60" height="28" rx="6"/><rect x="250" y="76" width="60" height="28" rx="6"/><rect x="330" y="76" width="60" height="28" rx="6"/><rect x="410" y="76" width="60" height="28" rx="6"/><rect x="490" y="76" width="60" height="28" rx="6"/>
<rect x="200" y="146" width="60" height="28" rx="6"/><rect x="440" y="146" width="60" height="28" rx="6"/><rect x="560" y="146" width="60" height="28" rx="6" style="stroke:var(--era-2);stroke-width:2"/><rect x="680" y="146" width="60" height="28" rx="6"/>
<rect x="280" y="216" width="60" height="28" rx="6"/><rect x="360" y="216" width="60" height="28" rx="6" style="stroke-dasharray:4 3"/></g>
<g class="t-item" text-anchor="middle"><text x="200" y="95">m1</text><text x="280" y="95">m2</text><text x="360" y="95">m3</text><text x="440" y="95">m4</text><text x="520" y="95">m5</text>
<text x="230" y="165">m1</text><text x="470" y="165">m4</text><text x="590" y="165">m3</text><text x="710" y="165">m5</text><text x="310" y="235">m2</text><text x="390" y="235">m3</text></g>
<text x="430" y="240" style="font-size:18px;font-weight:700;fill:var(--era-2)">✗</text>
<rect x="448" y="222" width="168" height="20" style="fill:#fff"/><text class="t-sub" x="452" y="236">crashes before acking m3</text>
<path class="wire" d="M420 222C480 210 520 186 556 168" marker-end="url(#c12d2-arrow)" style="stroke-dasharray:4 3"/>
<text class="t-sub" x="630" y="200">broker redelivers m3 after a timeout</text>
<text class="t-sub" x="24" y="272">Consumer 1 processes m4 before m3. Fine if messages are independent; a problem if one depends on another.</text>
</svg>
</figure>

- **Reordering is inevitable** with load balancing plus redelivery, even though JMS and AMQP try to preserve order. Avoid it with **a separate queue per consumer**. It matters when messages have **causal dependencies**.
- **Poison messages:** a malformed message (say, JSON missing a required key) crashes each consumer that gets it; it's never acked, so it's redelivered forever. With strict ordering **nothing else progresses**; with reordering, resources are **wasted**.
- **Dead letter queues (DLQs)** fix this: move the message to a separate queue instead of retrying forever. Monitor the DLQ (**any** message there is an error); an operator drops it, fixes and replays it, or fixes the consumer. Common in queueing systems; now also **Apache Pulsar** and **Kafka Streams**.

<div class="hook" markdown="1">
**Traditional brokers hand each message to a consumer, wait for an ack, then delete it.** Redelivery keeps messages safe but reorders them; a DLQ stops one bad message from jamming the queue.
</div>

## 3. Log-based message brokers
{: .era-3}

Network messages are **transient**, and AMQP/JMS brokers kept that mindset: consuming is **destructive** (the ack deletes the message), so you can't rerun a consumer and get the same result, and a **new consumer** only sees messages sent after it joined. Databases and files are the opposite: **permanent** until deleted, readable by new clients any time. **Log-based message brokers** combine **durable storage** with **low-latency notification**.

<figure class="diagram">
<svg viewBox="0 0 1000 340" role="img" aria-labelledby="c12d3-title c12d3-desc">
<title id="c12d3-title">A topic as sharded, append-only logs</title>
<desc id="c12d3-desc">A topic called orders is split into three partitions, each an append-only log of messages numbered by offset. Partition 0 holds offsets 0 to 7, partition 1 offsets 0 to 5, partition 2 offsets 0 to 6. Producers append to the end of a partition, choosing the partition by a key such as the user ID so that one user's events stay in order. Messages are totally ordered within a partition but not across partitions. Consumer group A has consumer A1 reading partitions 0 and 1 and consumer A2 reading partition 2; each records its current offset, such as offset 5 in partition 0. Consumer group B reads the same partitions independently from its own offsets. Reading does not delete anything; old segments are deleted or archived only when disk space runs out.</desc>
<defs><marker id="c12d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Topic "orders": three partitions, each an append-only log</text>
<g class="t-head"><text x="24" y="88">Partition 0</text><text x="24" y="158">Partition 1</text><text x="24" y="228">Partition 2</text></g>
<g class="box">
<rect x="150" y="66" width="44" height="34" rx="4"/><rect x="198" y="66" width="44" height="34" rx="4"/><rect x="246" y="66" width="44" height="34" rx="4"/><rect x="294" y="66" width="44" height="34" rx="4"/><rect x="342" y="66" width="44" height="34" rx="4"/><rect x="390" y="66" width="44" height="34" rx="4" style="stroke:var(--era-3);stroke-width:2.5"/><rect x="438" y="66" width="44" height="34" rx="4"/><rect x="486" y="66" width="44" height="34" rx="4"/>
<rect x="150" y="136" width="44" height="34" rx="4"/><rect x="198" y="136" width="44" height="34" rx="4"/><rect x="246" y="136" width="44" height="34" rx="4"/><rect x="294" y="136" width="44" height="34" rx="4" style="stroke:var(--era-3);stroke-width:2.5"/><rect x="342" y="136" width="44" height="34" rx="4"/><rect x="390" y="136" width="44" height="34" rx="4"/>
<rect x="150" y="206" width="44" height="34" rx="4"/><rect x="198" y="206" width="44" height="34" rx="4"/><rect x="246" y="206" width="44" height="34" rx="4"/><rect x="294" y="206" width="44" height="34" rx="4"/><rect x="342" y="206" width="44" height="34" rx="4"/><rect x="390" y="206" width="44" height="34" rx="4"/><rect x="438" y="206" width="44" height="34" rx="4" style="stroke:var(--era-3);stroke-width:2.5"/>
</g>
<g class="t-item" text-anchor="middle"><text x="172" y="88">0</text><text x="220" y="88">1</text><text x="268" y="88">2</text><text x="316" y="88">3</text><text x="364" y="88">4</text><text x="412" y="88">5</text><text x="460" y="88">6</text><text x="508" y="88">7</text>
<text x="172" y="158">0</text><text x="220" y="158">1</text><text x="268" y="158">2</text><text x="316" y="158">3</text><text x="364" y="158">4</text><text x="412" y="158">5</text>
<text x="172" y="228">0</text><text x="220" y="228">1</text><text x="268" y="228">2</text><text x="316" y="228">3</text><text x="364" y="228">4</text><text x="412" y="228">5</text><text x="460" y="228">6</text></g>
<g class="wire"><path d="M582 83H536" marker-end="url(#c12d3-arrow)"/><path d="M582 153H440" marker-end="url(#c12d3-arrow)"/><path d="M582 223H488" marker-end="url(#c12d3-arrow)"/></g>
<rect x="586" y="66" width="152" height="174" rx="10" class="box-soft"/>
<g class="t-sub"><text x="598" y="92" style="font-weight:700;fill:#1f2430">Producers</text><text x="598" y="114">append to the end;</text><text x="598" y="134">partition chosen by</text><text x="598" y="154">a key, e.g. user ID,</text><text x="598" y="174">so one user's events</text><text x="598" y="194">stay in order</text></g>
<g class="box"><rect x="760" y="66" width="216" height="80" rx="10" style="stroke:var(--era-3)"/><rect x="760" y="160" width="216" height="80" rx="10"/></g>
<g class="t-head"><text x="776" y="92" style="fill:var(--era-3)">Consumer group A</text><text x="776" y="186">Consumer group B</text></g>
<g class="t-sub"><text x="776" y="114">A1: partitions 0, 1 (at 5, 3)</text><text x="776" y="134">A2: partition 2 (at 6)</text><text x="776" y="208">its own offsets, reads the</text><text x="776" y="228">same data independently</text></g>
<text class="t-sub" x="150" y="122">outlined: group A's current offset in each partition</text>
<text class="t-sub" x="24" y="282">Ordered within a partition, not across partitions. Reading deletes nothing: the broker just records each consumer's offset.</text>
<text class="t-sub" x="24" y="304">Old segments are deleted or archived when space runs out, so the log is a huge on-disk ring buffer.</text>
</svg>
</figure>

| Term | What it means |
|---|---|
| **Log** | An **append-only sequence of records on disk** (seen in log-structured storage and WALs, Chapter 4; replication, Chapter 6; consensus, Chapter 10). Producers **append**; consumers **read sequentially** and, at the end, wait for a notification, like `tail -f` |
| **Partition** (a shard) | A topic is a group of logs that can live on different machines and be read and written independently, for throughput beyond one disk |
| **Offset** | A **monotonically increasing sequence number** per message within a partition. Messages are **totally ordered within a partition**, with **no ordering across partitions** |
| **Partition key** | Route messages that must stay in order (e.g. all of one user's events) to the same partition by key |
{: .wrap-first}

**Apache Kafka** and **Amazon Kinesis Streams** work this way; **Google Cloud Pub/Sub** is similar inside but exposes a JMS-style API. Despite writing everything to disk they reach **millions of messages per second** by sharding, and tolerate faults by **replicating**.

### Logs vs traditional messaging

| | **Log-based** | **AMQP/JMS-style** |
|---|---|---|
| **Fan-out** | Trivial: readers don't affect each other or delete anything | Needs explicit configuration |
| **Load balancing** | Assign **whole partitions** to consumers in a group; each reads its partitions sequentially, **single-threaded** | Assign **individual messages** |
| **Max parallelism** | At most **one consumer per partition** (tricks exist, like even/odd offsets or thread pools, but they complicate offsets: prefer **more partitions**) | Add consumers freely |
| **A slow message** | Holds up the rest of its partition (**head-of-line blocking**) | Others carry on |
| **Best when** | **High throughput**, **fast** messages, **order matters** | Messages are **expensive**, you want per-message parallelism, and order matters little |
{: .wrap-first}

The line is blurring: Kafka now supports **JMS/AMQP-style consumer groups** (several consumers on one partition).

### Consumer offsets

- Everything below a consumer's offset is processed; everything above isn't. So the broker records **periodic offsets**, not per-message acks: less bookkeeping, more **batching and pipelining**, higher throughput.
- An offset works like a replication **log sequence number** (Chapter 6): the broker is like a **leader**, the consumer like a **follower** that can reconnect and resume without skipping.
- If a consumer fails, another in the group takes its partitions from the **last recorded** offset; anything processed after that is **processed twice** (section 10).

### Disk space and slow consumers

- The log is split into **segments**; old ones are **deleted or archived**. The log is a bounded **circular buffer** (**ring buffer**), but on disk, so **huge**.
- **Back-of-envelope:** a **20 TB** drive written at **250 MB/s** fills in about **22 hours**, so a log holds **at least 22 hours** of messages even at full speed (more disks add space and bandwidth equally). Real deployments rarely max out writes, so **days or weeks** is typical.
- **Object storage:** **Kafka** and **Redpanda** serve old messages from object storage (**tiered storage**); **WarpStream**, **Confluent Freight** and **Bufstream** store **everything** there. Cheaper, and messages kept as **Iceberg tables** let batch jobs and warehouses query them **in place**.
- **Slow consumers:** this is buffering with a large fixed buffer. A consumer that falls behind the retained data **misses** old messages, so **monitor consumer lag** and alert: there's usually time to fix it. Only **that** consumer suffers, so you can safely attach **experimental consumers** to production logs. A stopped consumer costs nothing but its offset (unlike traditional brokers, where abandoned queues keep filling).

### Replaying old messages

Consuming is **read-only**: the only side effect is the offset moving, and the consumer controls it. Start a copy with **yesterday's offset**, write to a new location, and reprocess a day of messages, as often as you like with different code. Like batch jobs, derived data stays separate from input via a **repeatable transformation**: good for experimentation, recovering from bugs and **integrating dataflows** across an organisation.

<div class="hook" markdown="1">
**A log-based broker is a sharded, append-only file with consumer offsets: ordered per partition, replayable, and reading deletes nothing.**
</div>

<div class="interview" markdown="1">
Choosing Kafka vs a queue (SQS, RabbitMQ): Kafka for high-volume events that need ordering per key and replay (pick a partition key, size partitions for consumer parallelism, monitor lag); a work queue for independent, slow tasks where per-message acks and a DLQ matter more than order. Say which keys must stay ordered and why that's your partition key.
</div>

## 4. Databases and streams: dual writes vs CDC
{: .era-4}

Log brokers borrowed from databases; databases can borrow from streams too.

- **Event sourcing** (Chapter 3) makes an event log the **system of record**: every state change is an immutable event, and read-optimised views are derived. Log brokers configured to **never delete** suit it well.
- Even with mutable data, **every write is an event**. A **replication log** is a stream of write events that followers apply; **state machine replication** (Chapter 10) says replicas processing the same deterministic events in the same order end up identical. Streams everywhere.

### Keeping systems in sync

Real applications combine an **OLTP database**, a **cache**, a **full-text index** and a **data warehouse**, each with its own copy in its own representation, which must stay in sync. Warehouses are usually fed by **ETL** (full copies, a batch process). If full dumps are too slow, teams try **dual writes**: application code writes to the database, then the search index, then invalidates the cache (or does them concurrently).

<figure class="diagram">
<svg viewBox="0 0 1000 360" role="img" aria-labelledby="c12d4-title c12d4-desc">
<title id="c12d4-title">Dual writes race; change data capture doesn't</title>
<desc id="c12d4-desc">Left panel, dual writes: two clients update the same product's price at the same time. Client 1 sets it to 90 and client 2 to 95, each writing first to the database and then to the search index. The database sees 90 then 95 and ends at 95; the search index sees 95 then 90 and ends at 90. They are now permanently inconsistent, and no error was raised. Right panel, change data capture: both clients write only to the database, which decides an order, 90 then 95, and records it in its log. A CDC connector streams that log through a log-based broker, and the search index and the warehouse apply the changes in the same order, so all end at 95.</desc>
<defs><marker id="c12d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Two ways to keep a search index in sync</text>
<rect class="box-soft" x="24" y="52" width="465" height="286" rx="12"/><rect class="box-soft" x="511" y="52" width="465" height="286" rx="12" style="stroke:var(--era-4)"/>
<text class="t-head" x="40" y="80" style="fill:var(--era-2)">Dual writes ✗</text><text class="t-head" x="527" y="80" style="fill:var(--era-4)">Change data capture ✓</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M150 110H470M150 170H470M150 230H470M150 290H470"/></g>
<g class="t-item"><text x="40" y="115">Client 1</text><text x="40" y="175">Database</text><text x="40" y="235">Search index</text><text x="40" y="295">Client 2</text></g>
<g class="wire"><path d="M170 110L205 166" marker-end="url(#c12d4-arrow)"/><path d="M235 290L262 174" marker-end="url(#c12d4-arrow)"/><path d="M285 290L312 234" marker-end="url(#c12d4-arrow)"/><path d="M190 110L360 226" marker-end="url(#c12d4-arrow)" style="stroke-dasharray:4 3"/></g>
<g class="t-sub" style="font-weight:700"><text x="156" y="100">set price 90</text><text x="214" y="310">set price 95</text></g>
<g class="t-sub"><text x="330" y="192">90, then 95 → ends 95</text><text x="330" y="254">95, then 90 → ends 90</text></g>
<text class="t-sub" x="40" y="330" style="fill:var(--era-2);font-weight:700">Permanently different, and nobody got an error.</text>
<g class="box"><rect x="527" y="96" width="180" height="56" rx="8"/><rect x="527" y="176" width="180" height="56" rx="8" style="stroke:var(--era-4)"/><rect x="760" y="110" width="200" height="40" rx="8"/><rect x="760" y="176" width="200" height="56" rx="8"/><rect x="760" y="250" width="200" height="40" rx="8"/></g>
<g class="t-item"><text x="539" y="118">Clients 1 and 2</text><text x="539" y="198">Database (leader)</text><text x="772" y="135">CDC connector</text><text x="772" y="198">Log broker (Kafka)</text><text x="772" y="275">Search index, warehouse</text></g>
<g class="t-sub"><text x="539" y="140">write to the DB only</text><text x="539" y="220">log order: 90, then 95</text><text x="772" y="220">same order, durable</text><text x="539" y="276">Every consumer applies the</text><text x="539" y="296">same changes in the same order.</text></g>
<g class="wire"><path d="M617 154V172" marker-end="url(#c12d4-arrow)"/><path d="M709 196L756 136" marker-end="url(#c12d4-arrow)"/><path d="M860 152V172" marker-end="url(#c12d4-arrow)"/><path d="M860 234V246" marker-end="url(#c12d4-arrow)"/></g>
</svg>
</figure>

| Dual-write problem | Detail |
|---|---|
| **Race condition** | Interleaved writes reach the two systems in **different orders**, leaving them **permanently inconsistent** with no error. Without something like **version vectors** you won't even notice |
| **Partial failure** | One write succeeds and the other fails. Making both succeed or fail together is **atomic commit**, expensive to solve (two-phase commit) |
| **Root cause** | Each system has its own leader and neither follows the other: effectively **multi-leader**, so conflicts happen. Better: **one** leader (the database) with the index as its **follower** |
{: .wrap-first}

### Change data capture (CDC)

Replication logs were long an **internal detail**, not a public API, so getting a database's changes into other systems was hard. **Change data capture** observes every change written to a database and extracts it for replication elsewhere, ideally as a **stream, immediately**.

- The database decides the order of concurrent writes and logs them; **derived data systems** (**search index**, **warehouse**, **cache**) consume the log and apply changes **in the same order**. Need another copy? Add another consumer.
- CDC makes **one database the leader** and the rest **followers**. A **log-based broker** suits the transport because it **preserves order** (no redelivery reordering).
- **Implementations:** built on **logical (row-based) replication logs** (Chapter 6), with challenges around schema changes and modelling updates. **Debezium** provides **source connectors** for MySQL, PostgreSQL, Oracle, SQL Server, Db2, Cassandra and more, in a **standard event schema**; **Kafka Connect** has CDC connectors; **Maxwell** parses MySQL's **binlog**; **GoldenGate** for Oracle; **pgcapture** for PostgreSQL.
- **Usually asynchronous:** the source commits without waiting for consumers, so a slow consumer barely affects it, but all the **replication lag** problems apply.

### Initial snapshot and log compaction

- Replaying the **entire** change history rebuilds the database, but that history is usually too big, so the log is **truncated**. A new full-text index needs **everything**, not just recent changes, so start from a **consistent snapshot** tied to a **known log offset**, then apply changes from there. Some tools do this for you; **Debezium** uses Netflix's **DBLog** watermarking for **incremental snapshots**.
- **Log compaction** avoids repeated snapshots: periodically drop older records for the same key, keeping only the **latest** (Chapter 4), merging segments in the background. A **tombstone** (null value) deletes a key. Space then depends on the database's **current contents**, not the number of writes ever made.
- If every CDC change carries a **primary key** and replaces the previous value, a compacted topic holds the **latest value of every key**: rebuild a derived system by consuming from **offset 0**, no new snapshot needed. **Kafka** supports this, which makes it usable as **durable storage**.

<figure class="diagram">
<svg viewBox="0 0 1000 250" role="img" aria-labelledby="c12d5-title c12d5-desc">
<title id="c12d5-title">Log compaction keeps the latest value per key</title>
<desc id="c12d5-desc">A changelog of grocery stock levels has eight records: chai 40, dal 12, chai 38, rice 90, dal 11, chai 35, rice deleted with a tombstone, dal 9. After compaction only the latest value for each key remains, in log order: chai 35 at offset 5 and dal 9 at offset 7. Rice is gone because its latest record was a tombstone. Offsets are kept, so the compacted log is still in order, and a new consumer reading from offset 0 gets a full copy of the current state.</desc>
<defs><marker id="c12d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Compaction: keep the last write for each key</text>
<text class="t-cap" x="24" y="66">BEFORE · 8 RECORDS</text>
<g class="box"><rect x="24" y="78" width="112" height="54" rx="6"/><rect x="142" y="78" width="112" height="54" rx="6"/><rect x="260" y="78" width="112" height="54" rx="6"/><rect x="378" y="78" width="112" height="54" rx="6"/><rect x="496" y="78" width="112" height="54" rx="6"/><rect x="614" y="78" width="112" height="54" rx="6" style="stroke:var(--era-4);stroke-width:2"/><rect x="732" y="78" width="112" height="54" rx="6"/><rect x="850" y="78" width="112" height="54" rx="6" style="stroke:var(--era-4);stroke-width:2"/></g>
<g class="t-item"><text x="36" y="102">chai: 40</text><text x="154" y="102">dal: 12</text><text x="272" y="102">chai: 38</text><text x="390" y="102">rice: 90</text><text x="508" y="102">dal: 11</text><text x="626" y="102">chai: 35</text><text x="744" y="102">rice: null</text><text x="862" y="102">dal: 9</text></g>
<g class="t-sub"><text x="36" y="122">offset 0</text><text x="154" y="122">offset 1</text><text x="272" y="122">offset 2</text><text x="390" y="122">offset 3</text><text x="508" y="122">offset 4</text><text x="626" y="122">offset 5</text><text x="744" y="122">tombstone</text><text x="862" y="122">offset 7</text></g>
<text class="t-cap" x="24" y="172">AFTER · 2 RECORDS</text>
<g class="box"><rect x="614" y="184" width="112" height="54" rx="6" style="stroke:var(--era-4);stroke-width:2"/><rect x="850" y="184" width="112" height="54" rx="6" style="stroke:var(--era-4);stroke-width:2"/></g>
<g class="t-item"><text x="626" y="208">chai: 35</text><text x="862" y="208">dal: 9</text></g>
<g class="t-sub"><text x="626" y="228">offset 5</text><text x="862" y="228">offset 7</text></g>
<g class="wire"><path d="M670 134V180" marker-end="url(#c12d5-arrow)"/><path d="M906 134V180" marker-end="url(#c12d5-arrow)"/></g>
<g class="t-sub"><text x="24" y="202">Rice is gone (tombstone). Offsets are kept,</text><text x="24" y="222">and reading from offset 0 gives the full</text><text x="24" y="242">current state without a new snapshot.</text></g>
</svg>
</figure>

The same compaction in a few lines of Python, run to produce the output shown:

```python
# A changelog of (key, value): stock level per item. None is a tombstone (item deleted).
log = [("chai", 40), ("dal", 12), ("chai", 38), ("rice", 90), ("dal", 11),
       ("chai", 35), ("rice", None), ("dal", 9)]

def compact(log):
    latest = {}
    for offset, (key, value) in enumerate(log):
        latest[key] = (offset, value)              # later writes replace earlier ones
    return [(off, k, v) for k, (off, v) in sorted(latest.items(), key=lambda kv: kv[1][0])
            if v is not None]                       # tombstones drop the key entirely

print(f"{len(log)} records before:", log)
print("after compaction (offset, key, value):", compact(log))
```

```text
8 records before: [('chai', 40), ('dal', 12), ('chai', 38), ('rice', 90), ('dal', 11), ('chai', 35), ('rice', None), ('dal', 9)]
after compaction (offset, key, value): [(5, 'chai', 35), (7, 'dal', 9)]
```

### Change streams as an API

- Most popular databases now expose **change streams as a first-class interface**, not a reverse-engineered add-on. **MySQL** and **PostgreSQL** use the same replication log as their replicas; cloud vendors offer CDC (e.g. Google Cloud's **Datastream**).
- **Quorum-based databases** are harder: there's **no single source of truth** (visibility depends on each reader's consistency settings). **Cassandra** exposes **raw log segments per node**, and consumers merge them into one stream, much as a quorum reader would.
- **Kafka Connect** brings many databases' CDC into Kafka, feeding derived systems and stream processors.

<div class="hook" markdown="1">
**Don't write to two systems from the app: write to one database and let CDC stream its log, in order, to everything else.** Compaction keeps the latest value per key, so the topic doubles as a full copy.
</div>

<div class="interview" markdown="1">
"Keep Elasticsearch in sync with Postgres" is a CDC question: Debezium reads the WAL into Kafka, keyed by primary key so each row's changes stay ordered, with a compacted topic so a new index can be rebuilt from offset 0. Name the downside too: the index lags, so a user may not find what they just saved (read-your-writes from the primary if that matters).
</div>

## 5. CDC vs event sourcing, outboxes and schemas
{: .era-5}

| | **Change data capture** | **Event sourcing** |
|---|---|---|
| **How the app writes** | Uses the database **mutably**, updating and deleting at will | Built explicitly on **immutable events** in an append-only event store; updates and deletes discouraged or banned |
| **Where the log comes from** | Extracted **at a low level** (parsing the replication log), so its order matches the real write order | Written **by the application** |
| **What events describe** | Low-level **state changes** | Things that happened **at the application level**: the user's **intent** |
| **Adoption** | Added to an existing database with **minimal changes**; the app may not even know | A **big change** for an app not built that way (Chapter 3's pros and cons) |
| **Log compaction** | Works: each update holds the **whole new record**, so the latest event per key determines it | **Not possible** the same way: later events don't override earlier ones, so you need **full history**. Apps keep **snapshots** for fast reads and recovery, but the intent is to keep and be able to reprocess **all** raw events |
{: .wrap-first}

### CDC turns your schema into an API

- In **microservices**, a database belongs to **one service**; others use its public API, so its schema can change freely. CDC exposes that schema to consumers, making it a **public API**: drop a column and downstream consumers **break**. Data pipelines always had this problem, but CDC consumers are often **production services**, so breakage can cause a **customer-facing outage**. **Data contracts** help prevent it.
- **The outbox pattern** decouples internal from external schemas: write to an **outbox table** with its own schema, and expose **only that** to CDC. Internals can change freely.
  - It **is** a dual write, but both writes are in the **same database**, so they go in **one transaction**, avoiding the race and partial-failure problems.
  - Trade-offs: you must maintain the **mapping** from internal to outbox schema, and the database **writes more data**, which may hurt performance.

<div class="hook" markdown="1">
**CDC: mutable database, low-level changes, compactable. Event sourcing: immutable intents, full history.** Use an outbox so CDC publishes a contract, not your internal tables.
</div>

<div class="interview" markdown="1">
"Update the order table and publish an OrderPlaced event" without dual writes: insert the order and an outbox row in one transaction, and let CDC (or a relay) publish the outbox. Consumers must handle duplicates, so include an event ID.
</div>

## 6. State, streams and immutability
{: .era-6}

Databases store **current state**, optimised for reads, with updates and deletes. But state is always **the result of the events that changed it**: available seats come from reservations; a balance from credits and debits; a response-time graph from every request's response time. Even as things are done and undone, **those events happened**.

- **Mutable state and an append-only log of immutable events are two sides of the same coin.** The log of all changes, the **changelog**, is the evolution of state over time.
- **Calculus analogy:** state is the **integral** of the event stream over time; the change stream is the **derivative** of state. (Imperfect: a second derivative of state means nothing, but it's a useful starting point.)
- Store the changelog durably and state becomes **reproducible**. Treat the log as the **system of record** and state as derived, and dataflow gets easier to reason about. **Jim Gray and Andreas Reuter** (1992) said in effect that the log holds all the information; the database (the current end of the log) exists only for **read performance**.
- **Log compaction** bridges the two: keep only the latest version of each record.

### Advantages of immutable events

| Advantage | Example |
|---|---|
| **Auditability** | Accountants have used an append-only **ledger** for centuries; accounts (profit and loss, balance sheet) are derived by adding it up. A mistake isn't erased: a **compensating transaction** (e.g. a refund) is added, and already-published figures are corrected in the next period |
| **Recovering from bugs** | Buggy code that **overwrites** data is hard to recover from; with an immutable log, diagnosing and fixing is much easier. Customer service can use the audit log too |
| **More information** | A shopper adds an item to the cart, then removes it. For fulfilment that's nothing; for **analytics** it shows interest (maybe they buy later, or found a substitute). Deleting from a cart table loses it |
{: .wrap-first}

### Many views from one log

- Separate the immutable log from mutable state and you can derive **several read-optimised views**, like multiple stream consumers: **Druid** ingests from Kafka directly; **Kafka Connect sinks** export to databases and indexes.
- **Evolving the app** gets easier: build a **new view** for a new feature alongside the old system, switch readers, then shut the old one down. Often easier than a complex **schema migration**. This needn't be event sourcing: build materialised views from **CDC** too (CQRS, Chapter 3).
- The traditional assumption that data must be **written in the same form it's queried** is a fallacy. With a write-optimised log translated into read-optimised views, **normalisation vs denormalisation** debates matter much less: denormalise freely in views, since the translation keeps them consistent. Chapter 2's **home timelines** are an example: heavily denormalised, kept in sync by the fan-out service.

### Concurrency control

| | Detail |
|---|---|
| **Downside** | Views update **asynchronously**, so users may not **read their own writes** (Chapter 6). Updating views synchronously needs a distributed transaction or waiting for the view: usually **impractical** |
| **Upside** | Much need for **multi-object transactions** comes from one action touching several places. Design an event as a **self-contained description of the action**: one **append**, easily atomic |
| **Serial per shard** | Shard the log and state the same way and a **single-threaded consumer** needs **no concurrency control**: the log defines a **serial order** per shard (Chapter 8's actual serial execution). Events touching several shards need more work (Chapter 13) |
| **Immutability elsewhere** | Databases use immutable or **multiversion** data for snapshots (Chapter 8); **Git**, **Mercurial** and **Fossil** keep history with immutable data |
{: .wrap-first}

### Limitations of immutability

- **Churn:** add-mostly workloads are easy to keep immutable; **high update/delete rates on a small dataset** make history huge, cause **fragmentation**, and make **compaction and garbage collection** performance critical.
- **Legal and admin deletion:** **GDPR** requires deleting personal data and removing erroneous data on request; leaks must be contained. Appending "deleted" isn't enough: you must **rewrite history** as if it was never written. **Datomic** calls this **excision**; **Fossil** calls it **shunning**.
- **True deletion is hard:** copies live in many places; storage engines, filesystems and **SSDs** write to new locations rather than overwrite; **backups** are deliberately immutable.
- **Crypto-shredding:** store data **encrypted** and **forget the key** to delete it. It only moves the problem (the **key store** is mutable), and you must decide **up front** which data shares a key, since you can shred all or none of a key's data. A key per item makes the key store as big as the data. **Puncturable encryption** can revoke a key selectively but isn't widely used yet.
- Deletion is more **"making retrieval harder"** than **"making it impossible"**, but sometimes you must try (Chapter 14).

<div class="hook" markdown="1">
**State is the integral of events; the changelog is its derivative.** Immutable events give audits, bug recovery and many views, but deletion (GDPR) needs excision or crypto-shredding.
</div>

## 7. Processing streams and what it's used for
{: .era-7}

Once you have a stream, you can:

| Option | Example |
|---|---|
| **1. Write it to storage** | A database, cache or search index others query; the streaming version of batch's "serving derived data". Works best if the stream consumer is the database's **only writer** |
| **2. Push it to people** | Email alerts, push notifications, a real-time dashboard: a **human** is the final consumer |
| **3. Produce more streams** | Process input streams into output streams, possibly through a **pipeline** of stages that ends in option 1 or 2 |
{: .wrap-first}

Code doing option 3 is an **operator** or **job**. Like batch, it reads input **read-only** and appends output elsewhere; sharding, parallelism and simple map/filter work the same. The crucial difference: **a stream never ends**. So **sorting makes no sense** (no sort-merge joins), and fault tolerance must change: restarting a job that's run for **years** from the beginning isn't viable.

### Uses of stream processing

**Monitoring** came first: **fraud detection** (a card's usage pattern changes), **trading** systems acting on price changes, **manufacturing** machine status, **military and intelligence** tracking. These need sophisticated pattern matching.

| Use | What it is | Tools |
|---|---|---|
| **Complex event processing (CEP)** | Since the **1990s**: like a **regular expression** for event patterns. Rules in SQL or a GUI; the engine runs a **state machine** and emits a **complex event** on a match. Roles **reversed**: queries are stored long-term, data flows past them | **Esper**, **Apama**, **TIBCO StreamBase**; SQL in **Flink** and **Spark Streaming** |
| **Stream analytics** | **Aggregations and statistics** over many events: the **rate** of an event type, **rolling averages**, comparing with past intervals (alert on unusual values vs last week), e.g. queries per second and **p99** over five minutes. The interval is a **window** (section 8) | **Apache Storm**, **Spark Streaming**, **Flink**, **Samza**, **Apache Beam**, **Kafka Streams**; hosted **Google Cloud Dataflow**, **Azure Stream Analytics** |
| **Maintaining materialised views** | Keep caches, indexes and warehouses up to date, or event-sourced app state. Needs **all** events since the beginning of time (minus compacted ones), not a short window, which clashes with window-focused analytics frameworks | **Kafka Streams**, Confluent's **ksqlDB** (on log compaction) |
| **Search on streams** | Store **queries** in advance and match each document against them: media monitoring for mentions of a company, property sites alerting on new matching listings. Index the queries to avoid testing every query against every document | **Elasticsearch's percolator** |
{: .wrap-first}

- **Probabilistic algorithms** (Bloom filters for membership, **HyperLogLog** for cardinality, **percentile estimators**) save memory but give approximate answers. That doesn't make streaming **inherently lossy**: approximation is just an **optimisation**.

### Incremental view maintenance (IVM)

Databases support materialised views (Chapter 4's OLAP **data cubes** are one kind), but usually refresh them by **periodic batch** or on demand (PostgreSQL's `REFRESH MATERIALIZED VIEW`), which has **poor efficiency** (reprocesses everything) and **poor freshness** (stale until the next refresh). **Triggers** can update simple, naturally incremental views (add each sale to its day's revenue row), but many SQL queries can't easily be made incremental.

**IVM** converts SQL (or other) queries into **incremental operators** that recompute only what changed, so views can update far more often. **Materialize**, **RisingWave**, **ClickHouse** and **Feldera** ingest event streams, buffer recent events in memory, periodically fold them into on-disk views, and answer reads from both; with SQL and OLAP-style storage they also handle warehouse-scale queries.

### Stream processing vs actors and RPC

| | **Actor frameworks / RPC** | **Stream processing** |
|---|---|---|
| **Purpose** | Managing **concurrency** and distributed execution of communicating modules | A **data management** technique |
| **Communication** | Often **ephemeral, one-to-one** | **Durable, multi-subscriber** logs |
| **Shape** | Arbitrary, including **cyclic** request/response | Usually **acyclic** pipelines, each stream derived from well-defined inputs |
{: .wrap-first}

Some crossover: **Apache Storm's distributed RPC** interleaves user queries with stream events and aggregates results. You can process streams with actors, but many don't guarantee delivery after crashes, so you'd need **retry logic**.

<div class="hook" markdown="1">
**Streams feed storage, people, or more streams.** CEP stores queries and matches patterns; analytics aggregates over windows; view maintenance needs all of history; IVM updates only what changed.
</div>

## 8. Reasoning about time
{: .era-8}

"The average over the last five minutes" is surprisingly tricky. A **batch** job reading a year of history in minutes uses the **timestamps in the events** (the machine's clock is irrelevant), which also makes it **deterministic**. Many stream frameworks instead use the processing machine's clock (**processing time**): simple, and fine if processing follows creation almost instantly, but it breaks with any real **lag**.

| | **Event time** | **Processing time** |
|---|---|---|
| **What it is** | When the event **happened** (timestamp in the event) | When the stream processor **handles** it (its local clock) |
| **Differs because** | Queueing, network faults, broker or processor contention, consumer **restarts**, **reprocessing** past events after a fault or bug fix | |
| **Ordering** | Events can arrive **out of order**: a user's second request (server B) reaches the broker before their first (server A) | |
{: .wrap-first}

- **Analogy (the book uses Star Wars):** watching films in **release order** when their **story order** differs. The story order is event time; when you watched is processing time. People cope; algorithms must be **written** to.
- **Confusing them gives bad data:** redeploy a request-rate counter, it's down for a minute, then chews through the backlog. By processing time there's a **spike**; by event time the rate was **steady**:

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c12d6-title c12d6-desc">
<title id="c12d6-title">Windowing by processing time invents a spike</title>
<desc id="c12d6-desc">Two bar charts of requests per minute over eight minutes. By event time, every minute shows about the same height: the real request rate was steady. By processing time, minute 4 shows zero because the stream processor was down during a redeploy, and minute 5 shows a bar about twice as tall as normal because it processed the backlog from minute 4 as well as minute 5's own requests. The spike and the gap are artefacts of processing time, not real traffic.</desc>
<text class="t-title" x="24" y="32">A redeploy, counted two ways</text>
<rect class="box-soft" x="24" y="52" width="465" height="220" rx="12"/><rect class="box-soft" x="511" y="52" width="465" height="220" rx="12"/>
<text class="t-head" x="40" y="80">By event time: steady</text><text class="t-head" x="527" y="80">By processing time: gap and spike</text>
<g style="fill:color-mix(in srgb, var(--era-8) 55%, #fff)" transform="translate(0,46) scale(1,0.8)">
<rect x="60" y="150" width="36" height="80"/><rect x="110" y="146" width="36" height="84"/><rect x="160" y="152" width="36" height="78"/><rect x="210" y="148" width="36" height="82"/><rect x="260" y="150" width="36" height="80"/><rect x="310" y="147" width="36" height="83"/><rect x="360" y="151" width="36" height="79"/><rect x="410" y="149" width="36" height="81"/>
<rect x="547" y="150" width="36" height="80"/><rect x="597" y="146" width="36" height="84"/><rect x="647" y="152" width="36" height="78"/><rect x="747" y="68" width="36" height="162" style="fill:var(--era-2)"/><rect x="797" y="147" width="36" height="83"/><rect x="847" y="151" width="36" height="79"/><rect x="897" y="149" width="36" height="81"/>
</g>
<g style="stroke:#a3aab6;stroke-width:1.5"><path d="M50 230H460M537 230H947"/></g>
<g class="t-sub" text-anchor="middle"><text x="78" y="248">1</text><text x="128" y="248">2</text><text x="178" y="248">3</text><text x="228" y="248">4</text><text x="278" y="248">5</text><text x="328" y="248">6</text><text x="378" y="248">7</text><text x="428" y="248">8</text>
<text x="565" y="248">1</text><text x="615" y="248">2</text><text x="665" y="248">3</text><text x="715" y="248">4</text><text x="765" y="248">5</text><text x="815" y="248">6</text><text x="865" y="248">7</text><text x="915" y="248">8</text></g>
<text class="t-sub" x="715" y="222" text-anchor="middle" style="fill:var(--era-2);font-weight:700">down</text>
<text class="t-sub" x="790" y="114" style="fill:var(--era-2);font-weight:700">backlog</text>
<text class="t-sub" x="40" y="266">minute</text><text class="t-sub" x="527" y="266">minute</text>
</svg>
</figure>

### Handling straggler events

With event-time windows you never know you've seen **all** of a window's events. Counting per minute, when do you close minute 37 while events for 38 and 39 pour in? A timeout helps, but some events sit **buffered elsewhere** or delayed by the network: **stragglers**.

| Option | Detail |
|---|---|
| **Ignore them** | Usually a small share; track dropped events as a **metric** and alert if it grows |
| **Publish a correction** | Emit an updated value for the window including stragglers, possibly **retracting** the previous output |
| **"No more before *t*" markers** | A special message saying no more events earlier than *t* will come, letting consumers close windows. With many producers, consumers must track **each producer's** threshold, and adding or removing producers gets tricky |
{: .wrap-first}

### Whose clock are you using, anyway?

A phone app buffers usage events **offline** and sends them hours or days later: to consumers they're extreme stragglers. The right timestamp is when the user acted, by the **device clock**, but device clocks can be wrong (accidentally or deliberately); the **server's receive time** is accurate but less meaningful. Log **three timestamps**:

1. When the event **occurred**, by the device clock.
2. When it was **sent** to the server, by the device clock.
3. When it was **received**, by the server clock.

**(3) − (2)** estimates the device's clock offset (if network delay is small compared with the accuracy you need); add it to (1) for the true event time (assuming the offset didn't change in between). Run to produce the output shown:

```python
from datetime import datetime as dt
fmt = "%H:%M:%S"
occurred_device = dt.strptime("09:15:00", fmt)   # 1. event happened (phone's clock)
sent_device     = dt.strptime("11:40:00", fmt)   # 2. phone sent it once back online (phone's clock)
received_server = dt.strptime("11:52:30", fmt)   # 3. server received it (server's clock)

offset = received_server - sent_device           # phone runs 12.5 min slow (ignoring network delay)
print("estimated true time of event:", (occurred_device + offset).strftime(fmt))
```

```text
estimated true time of event: 09:27:30
```

Batch has exactly the same time problems; streaming just makes you **notice** time passing.

### Types of windows

<figure class="diagram">
<svg viewBox="0 0 1000 350" role="img" aria-labelledby="c12d7-title c12d7-desc">
<title id="c12d7-title">Four kinds of window</title>
<desc id="c12d7-desc">A timeline from 14:17 to 15:05 with one user's events at 14:21:05, 14:21:40, 14:25:50 and 15:02:00. Tumbling: fixed one-minute or five-minute windows with no overlap, so each event belongs to exactly one; with five-minute windows, 14:21:05 falls in 14:20 to 14:25 and 14:25:50 in 14:25 to 14:30. Hopping: fixed five-minute windows that start every minute and overlap, giving smoothing; the event at 14:21:05 belongs to five of them. Sliding: a window holds events within five minutes of each other, with no fixed boundaries, so 14:21:05 and 14:25:50 share one even though they fall in different tumbling windows. Session: no fixed length; events for the same user close together form one session, which ends after 30 minutes of inactivity, so the first three events form one session and the 15:02 event starts a second.</desc>
<text class="t-title" x="24" y="32">Four ways to cut time into windows</text>
<g class="t-head"><text x="24" y="92">Tumbling</text><text x="24" y="162">Hopping</text><text x="24" y="232">Sliding</text><text x="24" y="302">Session</text></g>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M150 100H970M150 170H970M150 240H970M150 310H970"/></g>
<g style="fill:var(--era-8)"><circle cx="230" cy="100" r="5"/><circle cx="240" cy="100" r="5"/><circle cx="312" cy="100" r="5"/><circle cx="900" cy="100" r="5"/><circle cx="230" cy="170" r="5"/><circle cx="240" cy="170" r="5"/><circle cx="312" cy="170" r="5"/><circle cx="900" cy="170" r="5"/><circle cx="230" cy="240" r="5"/><circle cx="240" cy="240" r="5"/><circle cx="312" cy="240" r="5"/><circle cx="900" cy="240" r="5"/><circle cx="230" cy="310" r="5"/><circle cx="240" cy="310" r="5"/><circle cx="312" cy="310" r="5"/><circle cx="900" cy="310" r="5"/></g>
<g style="fill:none;stroke:var(--era-8);stroke-width:1.5">
<rect x="212" y="84" width="88" height="32" rx="4"/><rect x="300" y="84" width="88" height="32" rx="4"/><rect x="388" y="84" width="88" height="32" rx="4"/>
<rect x="160" y="150" width="88" height="10" rx="3"/><rect x="178" y="138" width="88" height="10" rx="3"/><rect x="195" y="176" width="88" height="10" rx="3"/><rect x="212" y="188" width="88" height="10" rx="3"/><rect x="229" y="126" width="88" height="10" rx="3"/>
<rect x="226" y="224" width="92" height="32" rx="16"/>
<rect x="220" y="294" width="100" height="32" rx="8"/><rect x="890" y="294" width="20" height="32" rx="8"/>
</g>
<g class="t-sub"><text x="490" y="96">fixed, no overlap: each event in exactly one</text><text x="490" y="116">(5-min windows: 14:20–25, 14:25–30, …)</text>
<text x="490" y="166">fixed 5-min windows starting every minute:</text><text x="490" y="186">overlap smooths the result</text>
<text x="490" y="236">events within 5 min of each other, no fixed</text><text x="490" y="256">edges: 14:21:05 and 14:25:50 together</text>
<text x="490" y="306">per user; ends after 30 min of inactivity,</text><text x="490" y="326">so 15:02 starts a new session</text></g>
<g class="t-sub" text-anchor="middle"><text x="230" y="62">14:21</text><text x="312" y="62">14:25:50</text><text x="900" y="62">15:02</text></g>
</svg>
</figure>

| Window | What it is | How to implement |
|---|---|---|
| **Tumbling** | **Fixed length**, no overlap; each event in **exactly one** window | Round each timestamp down (e.g. to the minute) |
| **Hopping** | Fixed length with **overlap**, for smoothing: 5-minute windows with a 1-minute **hop** | Compute 1-minute tumbling windows, then aggregate adjacent ones |
| **Sliding** | All events **within some interval of each other**, no fixed boundaries (two events 4 min 45 s apart share a 5-minute sliding window even across tumbling edges) | Keep a time-sorted buffer and evict events as they expire |
| **Session** | **No fixed duration**: a user's events close together, ending after **inactivity** (e.g. 30 minutes). **Sessionisation** is common in web analytics | Track each user's last event time |
{: .wrap-first}

The four, assigned in Python for one user's events, run to produce the output shown:

```python
from datetime import datetime, timedelta

def t(s): return datetime.strptime(s, "%H:%M:%S")
clicks = [t("14:21:05"), t("14:21:40"), t("14:25:50"), t("15:02:00")]   # one user's events
minute = timedelta(minutes=1)

def tumbling(ts, size=minute):                 # exactly one window per event
    start = ts - timedelta(seconds=ts.second)  # round down to the minute
    return [start]

def hopping(ts, size=5 * minute, hop=minute):  # overlapping fixed windows
    first = tumbling(ts)[0] - size + hop
    return [first + i * hop for i in range(size // hop)]

def sessions(events, gap=timedelta(minutes=30)):   # split where the user went quiet
    out, current = [], [events[0]]
    for prev, ts in zip(events, events[1:]):
        if ts - prev > gap:
            out.append(current); current = []
        current.append(ts)
    return out + [current]

hm = lambda d: d.strftime("%H:%M")
print("tumbling 1 min:", [hm(tumbling(e)[0]) for e in clicks])
print("hopping 5 min, hop 1, for 14:21:05 ->", [hm(w) for w in hopping(clicks[0])])
print("sliding 5 min: 14:21:05 and 14:25:50 together?", clicks[2] - clicks[0] < 5 * minute)
print("sessions (30 min gap):", [[e.strftime("%H:%M:%S") for e in s] for s in sessions(clicks)])
```

```text
tumbling 1 min: ['14:21', '14:21', '14:25', '15:02']
hopping 5 min, hop 1, for 14:21:05 -> ['14:17', '14:18', '14:19', '14:20', '14:21']
sliding 5 min: 14:21:05 and 14:25:50 together? True
sessions (30 min gap): [['14:21:05', '14:21:40', '14:25:50'], ['15:02:00']]
```

**Window state:** a **count** needs one counter however big the window; **sliding windows** and **stream joins** must **buffer events** until the window ends. Big windows or high throughput mean lots of temporary state, so size machines (memory or disk) for it.

<div class="hook" markdown="1">
**Window by event time, not processing time; decide what to do with stragglers; and never fully trust a device's clock.** Tumbling: no overlap. Hopping: overlap. Sliding: relative. Session: gaps.
</div>

<div class="interview" markdown="1">
For "real-time metrics" designs, say: event-time windows with an allowed lateness (stragglers within it update the window, later ones are counted and dropped or sent as corrections), and that the client sends its own send time so you can correct device clock skew. Mention that window state must be checkpointed.
</div>

## 9. Stream joins
{: .era-9}

New events can arrive at **any time**, which makes stream joins harder than batch joins. Three kinds:

| Join | Inputs | How it works | Example |
|---|---|---|---|
| **Stream–stream** (**window join**) | Two activity streams | Keep recent events from both, **indexed by the join key** (e.g. session ID). On each event, add it to its index and check the other; emit a match. If one side **expires unmatched**, emit that too | A recipe site logs **searches** and **clicks** on results; joining them by session gives **click-through rates**. A click may never come, or come days later, or even arrive **before** the search; pick a window (e.g. one hour). Putting search details in the click event isn't enough: you'd miss searches with **no** click. Ads need the same |
| **Stream–table** (**stream enrichment**) | An activity stream and a **database changelog** | Look up each event's key and add profile data (**enriching** it). Querying a remote database per event is slow and can overload it, so keep a **local copy** (an in-memory **hash join** or a local disk index) kept current via **CDC** | Page views enriched with each user's profile. Unlike batch's point-in-time snapshot, the copy **changes over time**. The table side uses a window back to the **beginning of time** (newer versions overwrite older); the stream side may need no window |
| **Table–table** (**materialised view maintenance**) | Two database changelogs | Every change on one side is joined with the **latest state** of the other; the output is a stream of changes to the **materialised join** | **Home timelines** (Chapter 2): a new post goes into each follower's timeline; a deleted post or account comes out; following someone adds their recent posts; unfollowing removes them. The processor keeps each user's **followers** |
{: .wrap-first}

The timeline cache is a materialised view of a join query, roughly (our own SQL sketch of the idea):

```sql
SELECT f.follower_id AS timeline_owner,
       array_agg(p.* ORDER BY p.posted_at DESC) AS timeline
FROM posts p
JOIN follows f ON f.followee_id = p.author_id
GROUP BY f.follower_id;
```

- **The product rule:** treat a stream as a table's derivative and a join as a product *u·v*; then the change stream of the join follows **(*u·v*)′ = *u*′*v* + *uv*′**: each change to posts is joined with current follows, and each change to follows with current posts.
- **Self join:** both inputs can be the **same stream**, to find related events within it.

### Time dependence of joins

All three keep **state from one input** and query it for the other, so the **order** of state-changing events matters (follow then unfollow ≠ unfollow then follow). Kafka keeps order **within a partition**, not across streams or partitions. So if a user updates their profile around the same time as some activity, which events join the old profile and which the new?

- **Tax example:** an invoice should use the tax rate **at the time of sale**, which may differ from today's when reprocessing history.
- If cross-stream order isn't determined, the join is **nondeterministic**: rerunning the same job can give different results.
- Warehouses call this a **slowly changing dimension (SCD)**: give each **version** of the record its own ID (each tax rate change gets a new ID, and the invoice stores it). Deterministic, but **log compaction is impossible** (all versions must be kept). Alternatively, **denormalise**: put the applicable tax rate in every sale event.

<div class="hook" markdown="1">
**Stream–stream: match within a window. Stream–table: enrich from a local copy fed by CDC. Table–table: maintain a materialised join.** All depend on event order, so version the dimension or denormalise it.
</div>

## 10. Fault tolerance and exactly-once
{: .era-10}

Batch retries failed tasks transparently because inputs are immutable, each task writes its own file, and output appears only on success. The result looks as if each record was processed **exactly once**: **exactly-once semantics**, better called **effectively-once**. Streams **never finish**, so "wait until done, then publish" doesn't work.

| Technique | How it works | Limits |
|---|---|---|
| **Microbatching** (**Spark Streaming**) | Cut the stream into small blocks (about **one second**) and treat each like a mini batch job | Smaller batches mean more scheduling overhead; larger, more delay. Implies a **tumbling window** equal to the batch size, by **processing time**; bigger windows must carry state across batches |
| **Checkpointing** (**Apache Flink**) | Periodically write **rolling checkpoints** of state to durable storage, triggered by **barriers** in the stream; on a crash, restart from the last checkpoint and **discard output** since then | No forced window size |
| **Both, once output leaves the framework** | Writes to a database, messages to an external broker, **emails** | The framework can't discard them: a restart repeats the side effect. Needs atomic commit or idempotence |
{: .wrap-first}

### Atomic commit revisited

For effectively-once, every output and side effect of processing an event must persist **if and only if** processing succeeds: messages to downstream operators or external systems (including **email and push notifications**), database writes, **operator state** changes, and **acknowledging input** (moving the consumer **offset**). All or nothing: Chapter 8's exactly-once message processing.

- XA had problems (Chapter 8), but in a **restricted environment** atomic commit can be efficient: **Google Cloud Dataflow**, **VoltDB** and **Apache Kafka** do it. Unlike XA they don't span **heterogeneous** technologies; they keep transactions **internal**, managing state and messaging inside the framework, and amortise the cost by processing **several messages per transaction**.

### Idempotence

An **idempotent** operation has the same effect whether done once or many times: **deleting a key** is idempotent; **incrementing a counter** isn't. Extra metadata can make an operation idempotent: store the **offset** of the Kafka message that caused the last write alongside the value, and skip messages already applied. (**Storm's Trident** handles state similarly.)

A running total of donations made idempotent this way, run to produce the output shown:

```python
# Make "add to a running total" idempotent by storing the offset of the last message applied.
db = {"total": 0, "last_offset": -1}

def apply(offset, amount):
    if offset <= db["last_offset"]:
        return f"offset {offset}: already applied, skipped"
    db["total"] += amount                  # in a real system: one atomic write of both fields
    db["last_offset"] = offset
    return f"offset {offset}: total is now {db['total']}"

stream = [(0, 5), (1, 3), (2, 7)]
for msg in stream: print(apply(*msg))
# It had recorded only offset 0 when it crashed, so on restart it replays offsets 1 and 2:
for msg in stream[1:]: print(apply(*msg))
```

```text
offset 0: total is now 5
offset 1: total is now 8
offset 2: total is now 15
offset 1: already applied, skipped
offset 2: already applied, skipped
```

| Idempotence assumes | Why |
|---|---|
| **Replay in the same order** | A restarted task must see the same messages in the same order: a log-based broker does this |
| **Deterministic processing** | Same input, same output |
| **No concurrent writer** | No other node updates the same value; on failover use **fencing** (Chapter 9) against a node thought dead but alive |
{: .wrap-first}

With those caveats, idempotence gives exactly-once with **little overhead**.

### Rebuilding state after a failure

Windowed aggregations (counters, averages, histograms) and join tables and indexes must survive failures:

| Approach | Example | Trade-off |
|---|---|---|
| **Remote replicated datastore** | State lives in a database | A remote query **per message** can be slow |
| **Local state, replicated periodically** | **Flink** snapshots operator state to durable storage such as a DFS; **Kafka Streams** sends state changes to a **compacted Kafka topic** (like CDC); **VoltDB** processes each message **redundantly on several nodes** | Fast local access; recovery reads the replica |
| **Rebuild from input** | Replay a short window's events; rebuild a CDC-fed local database from its **compacted** change stream | No replication needed if replay is quick |
{: .wrap-first}

Which is best depends on infrastructure: sometimes **network latency is lower than disk**, and network bandwidth rivals disk. The balance shifts as technology changes.

### Summary

| Idea | What to remember |
|---|---|
| **Streams vs batch** | The same idea, continuous on **unbounded** input; brokers and logs are the streaming **filesystem** |
| **AMQP/JMS brokers** | Assign individual messages, **ack** and delete them: an asynchronous RPC or **task queue**, where order doesn't matter and old messages needn't be reread |
| **Log-based brokers** | A partition's messages go to one consumer, **in order**; parallelism by sharding; consumers **checkpoint offsets**; messages stay on disk for **rereading**. Like replication logs and log-structured storage, and a form of consensus |
| **Where streams come from** | User activity, sensors, data feeds (market data), and **database writes**: captured via **CDC** or **event sourcing**; compaction keeps a full copy |
| **Integration** | Keep search indexes, caches and analytics up to date from the change log; build **new views** by replaying from the start |
| **Uses** | **CEP** (patterns), **stream analytics** (windowed aggregates), **materialised views** |
| **Time** | Event time vs processing time; **stragglers** after a window closes |
| **Joins** | Stream–stream (window), stream–table (enrichment), table–table (materialised join) |
| **Fault tolerance** | Discard partial output of failed tasks at fine grain: **microbatching**, **checkpointing**, **transactions**, **idempotent writes** |
{: .wrap-first}

<div class="hook" markdown="1">
**Exactly-once really means effectively-once: checkpoint inside the framework, and make anything that leaves it either transactional or idempotent.**
</div>

<div class="interview" markdown="1">
When you claim "exactly-once", be precise: Kafka transactions cover Kafka-to-Kafka processing; anything external (a database write, an email) needs an idempotency key or a stored offset, plus fencing so a zombie consumer can't write after a rebalance. Interviewers often probe the email case: you can't un-send one, so dedupe with an ID before sending.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Bounded vs unbounded input | Known, finite size, so the job finishes **vs** keeps arriving forever |
| Event vs message | The fact that happened **vs** the envelope carrying it through a messaging system |
| Backpressure vs buffering | Block the producer **vs** queue messages for later |
| Direct messaging vs broker | Producer talks to consumer (UDP multicast, ZeroMQ, webhooks) **vs** a server stores and forwards |
| AMQP/JMS broker vs log-based broker | Per-message acks, deleted after delivery, reorders on redelivery **vs** per-partition order, offsets, retained and replayable |
| Load balancing vs fan-out | Each message to one consumer **vs** to every consumer |
| Acknowledgment vs offset | Per-message "done" **vs** one position per partition covering everything before it |
| Dead letter queue vs retry | Park a message that keeps failing **vs** try it again |
| Partition vs topic | One ordered log **vs** a group of partitions carrying the same kind of message |
| Consumer lag vs replication lag | How far a consumer trails the log head **vs** how far a follower trails the leader; same idea |
| Dual writes vs CDC | App writes to each system (races, partial failures) **vs** one database's log streamed in order to the rest |
| CDC vs event sourcing | Low-level changes from a mutable database **vs** application-level immutable events |
| Outbox vs dual write | Both writes in one database transaction **vs** writes to two systems |
| Log compaction vs log retention | Keep the latest value per key **vs** delete whole old segments by age or size |
| Tombstone vs deletion | A null record that removes a key at compaction **vs** the key actually disappearing |
| Excision vs crypto-shredding | Rewrite history to remove data **vs** encrypt it and destroy the key |
| CEP vs stream analytics | Detect specific event patterns **vs** aggregate statistics over windows |
| CEP vs a database query | Stored queries, data flows past **vs** stored data, transient queries |
| Materialised view refresh vs IVM | Recompute everything periodically **vs** update only what changed |
| Event time vs processing time | When it happened **vs** when it was processed |
| Straggler vs out-of-order event | Arrives after its window closed **vs** arrives after a later event |
| Tumbling vs hopping window | Fixed, no overlap **vs** fixed, overlapping |
| Sliding vs session window | Events within a fixed interval of each other **vs** activity separated by idle gaps |
| Stream–table vs table–table join | Enrich each event from a table **vs** maintain the join of two changing tables |
| Hash join (streaming) vs sort-merge join | Local copy of the table looked up per event **vs** sort both sides and merge (impossible on unbounded input) |
| Slowly changing dimension vs compacted table | Every version kept with its own ID **vs** only the latest value per key |
| Exactly-once vs effectively-once | The usual name **vs** the accurate one: processed possibly many times, visible effect once |
| Microbatching vs checkpointing | Small fixed batches (Spark Streaming) **vs** barrier-triggered state snapshots (Flink) |
| Idempotence vs atomic commit | Repeats are harmless **vs** all effects happen together or not at all |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why can't a sort produce output early? | The last input record might be the one that sorts first. |
| What is an event? | A small, self-contained, immutable record of something that happened, usually with a timestamp. |
| Why not have consumers poll a database for new events? | Frequent polling mostly returns nothing, so overhead is high; notification is better. |
| What three things can a system do when producers outpace consumers? | Drop messages, buffer them, or apply backpressure. |
| What do Unix pipes and TCP do when the buffer fills? | Backpressure: block the sender. |
| When is losing some messages acceptable? | For periodic metrics that will be resent soon; not when counting events. |
| Name two direct messaging approaches. | Any two of: UDP multicast, ZeroMQ/nanomsg, StatsD over UDP, webhooks. |
| What is a webhook? | A callback URL registered with a service, which it calls when an event occurs. |
| What's the main weakness of direct messaging? | Apps must handle loss, and producers and consumers are assumed to be online. |
| Why are broker consumers asynchronous? | The producer only waits for the broker to buffer the message, not for processing. |
| Name two differences between brokers and databases. | Brokers delete delivered messages, assume short queues, subscribe by topic pattern, and notify on new data instead of supporting arbitrary queries (any two). |
| Name the two standards for traditional brokers. | JMS and AMQP. |
| What is load balancing in messaging? | Each message goes to one of the consumers, sharing the work. |
| What do Kafka consumer groups provide? | Load balancing within a group and fan-out across groups. |
| Why do brokers need acknowledgments? | A consumer can crash mid-message; without an ack the broker redelivers. |
| Why does redelivery reorder messages? | With load balancing, a crashed consumer's message goes to another consumer that has already moved on. |
| What is a dead letter queue for? | Parking messages that keep failing so they don't block or waste the queue. |
| Why is consuming from an AMQP/JMS broker "destructive"? | The ack deletes the message, so you can't reprocess it. |
| What is an offset? | A monotonically increasing sequence number for a message within a partition. |
| What ordering does Kafka guarantee? | Total order within a partition, none across partitions. |
| How do you keep one user's events in order? | Use the user ID as the partition key. |
| What limits a log consumer group's parallelism? | At most one consumer per partition. |
| What is head-of-line blocking in a log? | A slow message holds up all later messages in its partition. |
| When is a traditional broker the better fit? | Expensive messages, per-message parallelism, order not important. |
| Why do offsets cost less than acks? | The broker records one position per partition periodically, enabling batching and pipelining. |
| What happens to messages processed after the last recorded offset if a consumer dies? | They're processed again. |
| What database concept is an offset like? | A replication log sequence number. |
| How long can a 20 TB disk at 250 MB/s buffer? | About 22 hours at full write speed; days or weeks in practice. |
| What is tiered storage? | Serving older messages from object storage (Kafka, Redpanda). |
| Why is a slow log consumer less harmful than a slow queue consumer? | Only it falls behind; others are unaffected and nothing piles up in memory. |
| How do you reprocess yesterday's messages? | Start a copy of the consumer from yesterday's offset and write to a new location. |
| Two problems with dual writes? | Race conditions leaving systems inconsistent, and one write failing while the other succeeds. |
| What is change data capture? | Extracting every change written to a database, ideally as a stream, to replicate elsewhere. |
| Why use a log-based broker for CDC? | It preserves order. |
| Name a CDC tool. | Any of: Debezium, Kafka Connect, Maxwell, GoldenGate, pgcapture. |
| Why do you need an initial snapshot? | The change log is truncated, so a new consumer needs a consistent snapshot tied to a log offset. |
| What does log compaction keep? | The latest value for each key; tombstones remove keys. |
| What does compaction enable for derived systems? | Rebuilding from offset 0 of a compacted topic without a new snapshot. |
| Why is CDC hard for Cassandra? | Quorum writes have no single source of truth; it exposes per-node log segments to merge. |
| Why can't you compact an event-sourced log the same way? | Later events express intent and don't override earlier ones, so full history is needed. |
| How does CDC turn a schema into a public API? | Consumers depend on the table's columns, so changing them breaks downstream services. |
| What is the outbox pattern? | Writing events to an outbox table in the same transaction, and exposing only that table to CDC. |
| What's the relationship between state and the event stream? | State is the integral of events over time; the change stream is the derivative of state. |
| How do accountants correct mistakes? | Add a compensating transaction; never erase the ledger. |
| What does the cart example show? | Immutable events keep information (a removed item) that current state loses. |
| Why does deriving views from a log ease schema changes? | You can build a new view alongside the old one and switch over. |
| How can event sourcing remove the need for multi-object transactions? | Make each event a self-contained description of the action: one atomic append. |
| Why is deleting from immutable logs hard? | Copies everywhere: logs, SSDs writing to new locations, immutable backups. |
| What is crypto-shredding? | Encrypting data and deleting the key to make it unreadable. |
| What's the catch with crypto-shredding? | Keys must be chosen up front; you can only shred all of a key's data, and key storage becomes mutable. |
| Three things you can do with a stream? | Write it to storage, push it to people, or process it into other streams. |
| Why can't stream processors use sort-merge joins? | Sorting needs the whole input, and a stream never ends. |
| How does CEP reverse the database model? | Queries are stored; data flows past them. |
| Does using HyperLogLog make stream processing inexact by nature? | No; approximation is only an optimisation. |
| Why do materialised views need an unbounded window? | They may depend on all events since the beginning of time. |
| Two problems with periodic materialised view refreshes? | Inefficient (recompute everything) and stale between refreshes. |
| What does incremental view maintenance do? | Turns queries into operators that update only what changed. |
| How does stream search work? | Queries are stored and each new document is matched against them (e.g. Elasticsearch percolator). |
| How do actors differ from stream processors? | Concurrency tool vs data management; ephemeral one-to-one vs durable multi-subscriber; cyclic vs acyclic. |
| Why is processing time misleading? | Lag (restarts, backlogs, reprocessing) shifts events into the wrong windows, creating fake spikes. |
| What is a straggler? | An event that arrives after its window was declared complete. |
| Two ways to handle stragglers? | Ignore and count them, or publish a correction. |
| What three timestamps fix device clock skew? | Occurred (device), sent (device), received (server). |
| How do you implement a hopping window? | Compute small tumbling windows and aggregate adjacent ones. |
| What defines a session window? | A user's activity ending after a period of inactivity. |
| Which windows need to buffer events? | Sliding windows (and stream joins); counters don't. |
| What does a stream–stream join keep? | Recent events from both streams indexed by the join key, within a window. |
| Why not just embed search details in click events? | You'd miss searches with no clicks, so click-through rate would be wrong. |
| How does a stream–table join stay current? | Its local copy of the table is updated from the table's CDC stream. |
| What is a table–table join's output? | A stream of changes to the materialised view of the join. |
| What is the product rule for joins? | (u·v)′ = u′v + uv′: changes on each side are joined with the current state of the other. |
| What makes stream joins nondeterministic? | Undetermined ordering of events across streams. |
| What is a slowly changing dimension fix? | Give each version of a record its own ID and reference it, at the cost of no compaction. |
| What does exactly-once really mean? | Effectively-once: records may be processed more than once, but the visible effect is once. |
| What's microbatching's trade-off? | Small batches cost scheduling overhead; large ones add delay. |
| How does Flink recover? | From the last checkpoint, triggered by barriers in the stream, discarding later output. |
| Why aren't checkpoints enough for exactly-once? | External side effects like database writes or emails can't be discarded. |
| How do Kafka and Dataflow make atomic commit efficient? | Keep transactions internal to the framework and batch several messages per transaction. |
| How do you make a non-idempotent write idempotent? | Store the offset of the last applied message and skip ones already applied. |
| What does idempotence assume? | Same messages in the same order on replay, deterministic processing, no concurrent writer (use fencing). |
| Three ways to recover operator state? | A remote replicated store, local state replicated periodically (Flink snapshots, Kafka Streams changelog topics), or rebuild from input. |
{: .wrap-first}

## Where Chapter 12 points next
{: .era-none}

| Idea from Chapter 12 | Chapter |
|---|---|
| Derived data vs distributed transactions, ordering events across streams, multishard request processing, end-to-end exactly-once | 13. A Philosophy of Streaming Systems |
| Deleting data for privacy law, and what streams of personal data mean for people | 14. Doing the Right Thing |
| Two-phase commit, XA and exactly-once message processing (look back) | 8. Transactions |
| Shared logs, total order broadcast and state machine replication (look back) | 10. Consistency and Consensus |
{: .wrap-first}
