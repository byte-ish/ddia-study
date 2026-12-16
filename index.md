---
layout: default
title: Chapters
---

<p class="eyebrow">Designing Data-Intensive Applications · 2nd edition (2026)</p>

# DDIA study notes

<p class="lead">Cheat sheets, diagrams and self-tests for <em>Designing Data-Intensive Applications</em>, 2nd edition, by Martin Kleppmann and Chris Riccomini. One page per chapter, added as the reading goes on. Written as a companion to the book, not a replacement for it.</p>

<ul class="chapters">
  <li><a class="card" href="{{ '/trade-offs/' | relative_url }}"><div class="card-top"><span class="card-num">1</span><span class="chip ready">Ready</span></div><h2>Trade-offs in data systems architecture</h2><p>Operational vs analytical systems, warehouses and lakes, systems of record, cloud vs self-hosting, distributed vs single-node, and data, law and society. 3 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/nonfunctional-requirements/' | relative_url }}"><div class="card-top"><span class="card-num">2</span><span class="chip ready">Ready</span></div><h2>Defining nonfunctional requirements</h2><p>The home timeline case study, response time and percentiles, SLOs, overload and retry storms, faults vs failures, scaling architectures, and maintainability. 4 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/data-models/' | relative_url }}"><div class="card-top"><span class="card-num">3</span><span class="chip ready">Ready</span></div><h2>Data models and query languages</h2><p>Relational vs document, normalisation and joins, star and snowflake schemas, graphs with Cypher, SPARQL, Datalog and GraphQL, event sourcing and CQRS, and DataFrames. 5 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/storage-and-retrieval/' | relative_url }}"><div class="card-top"><span class="card-num">4</span><span class="chip ready">Ready</span></div><h2>Storage and retrieval</h2><p>Logs and indexes, SSTables and LSM-trees, Bloom filters and compaction, B-trees, write amplification, clustered and covering indexes, column storage and cloud warehouses, query execution, and spatial, full-text and vector indexes. 5 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/encoding-and-evolution/' | relative_url }}"><div class="card-top"><span class="card-num">5</span><span class="chip ready">Ready</span></div><h2>Encoding and evolution</h2><p>Backward and forward compatibility, JSON and JSON Schema, Protocol Buffers, Avro's writer and reader schemas, REST vs RPC, service discovery, durable execution with Temporal, and message brokers. 5 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/replication/' | relative_url }}"><div class="card-top"><span class="card-num">6</span><span class="chip ready">Ready</span></div><h2>Replication</h2><p>Single-leader, multi-leader and leaderless replication, failover, replication logs, read-your-writes and the other lag guarantees, sync engines, conflict resolution with LWW, CRDTs and OT, quorums, and version vectors. 5 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/sharding/' | relative_url }}"><div class="card-top"><span class="card-num">7</span><span class="chip ready">Ready</span></div><h2>Sharding</h2><p>When sharding is worth it, multitenancy and cells, key-range vs hash sharding, fixed shards and consistent hashing, hot keys, rebalancing, request routing, and local vs global secondary indexes. 6 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><a class="card" href="{{ '/transactions/' | relative_url }}"><div class="card-top"><span class="card-num">8</span><span class="chip ready">Ready</span></div><h2>Transactions</h2><p>ACID, isolation levels and their race conditions, serializability three ways, and two-phase commit. 5 diagrams and a self-test.</p><span class="go">Open the cheat sheet →</span></a></li>
  <li><div class="card soon"><div class="card-top"><span class="card-num">9</span><span class="chip later">Coming later</span></div><h2>The trouble with distributed systems</h2></div></li>
  <li><div class="card soon"><div class="card-top"><span class="card-num">10</span><span class="chip later">Coming later</span></div><h2>Consistency and consensus</h2></div></li>
  <li><div class="card soon"><div class="card-top"><span class="card-num">11</span><span class="chip later">Coming later</span></div><h2>Batch processing</h2></div></li>
  <li><div class="card soon"><div class="card-top"><span class="card-num">12</span><span class="chip later">Coming later</span></div><h2>Stream processing</h2></div></li>
  <li><div class="card soon"><div class="card-top"><span class="card-num">13</span><span class="chip later">Coming later</span></div><h2>A philosophy of streaming systems</h2></div></li>
  <li><div class="card soon"><div class="card-top"><span class="card-num">14</span><span class="chip later">Coming later</span></div><h2>Doing the right thing</h2></div></li>
</ul>
