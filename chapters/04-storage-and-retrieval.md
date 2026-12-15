---
layout: default
title: "Chapter 4: Storage and retrieval"
description: "Cheat sheet for DDIA 2nd edition, Chapter 4: logs and indexes, SSTables and LSM-trees, Bloom filters and compaction, B-trees, write amplification, secondary and covering indexes, column-oriented storage, cloud data warehouses, query execution, data cubes, and spatial, full-text and vector indexes."
permalink: /storage-and-retrieval/
chapter: 4
nav_title: Storage and retrieval
---

# Chapter 4: Storage and retrieval

<p class="lead">Chapter 3 looked at data from the application's side. This chapter looks from the database's side: how it writes your data to disk and finds it again. OLTP engines come in two families, log-structured (append and merge) and B-trees (overwrite pages in place). Analytics engines store data by column. Special indexes handle maps, text and meaning.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 4 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 3 of the 1st edition (2017). The 1st edition's hash-index section is now a short lead-in, and star and snowflake schemas moved to Chapter 3. New or much expanded in this edition: embedded storage engines, how SSDs handle writes, cloud data warehouses and the parts they are built from, query compilation alongside vectorised processing, and vector embeddings for semantic search.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the code samples use their own examples rather than the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Logs and indexes
{: .era-1}

A database has two basic jobs: **store** the data you give it, and **give it back** when you ask. Application developers rarely build a storage engine, but they do have to **choose** one and **tune** it, and that needs a rough idea of what it does inside. Engines built for OLTP and engines built for analytics look very different.

### The simplest possible database

```python
def db_set(key, value):
    with open("stations.db", "a") as f:      # append a line; never overwrite
        f.write(f"{key},{value}\n")

def db_get(key):
    found = None
    for line in open("stations.db"):          # scan the whole file...
        k, v = line.rstrip("\n").split(",", 1)
        if k == key:
            found = v                         # ...the LAST match is the latest value
    return found
```

| Term | What it means |
|---|---|
| **Log** | An **append-only** sequence of records on disk. Not an application log for humans: it can be binary and used only inside the database. |
| **Append** | The cheapest write there is. Updating a key just appends a newer line; old versions stay in the file. |
| **O(n) lookup** | `db_get` scans everything, so doubling the data doubles the read time |
| **Index** | An extra structure, **derived** from the primary data, that makes finding data fast (e.g. by keeping it sorted by key). Adding or dropping one changes only query speed, never the data. |
{: .wrap-first}

Real log-based databases also have to handle concurrent writes, reclaim the space taken by old values, and recover from records half-written in a crash.

### The fundamental trade-off

- **Well-chosen indexes speed up reads**, but **every index takes disk space and slows down writes**, because it must be updated on every write. Nothing beats a plain append for write speed.
- So databases **don't index everything by default**. Whoever builds or runs the application picks the indexes from the queries it actually runs.

### Embedded storage engines

- Most databases run as a **service** you reach over the network. An **embedded** database is a **library** inside your application's process: plain function calls, reading and writing local files. Examples: **RocksDB, SQLite, LMDB, DuckDB, KùzuDB**.
- Common in **mobile apps** for the user's local data. On a backend they fit when the data fits on one machine and there aren't many concurrent transactions, e.g. **one embedded database per tenant** when tenants are small and never queried together.
- Everything in this chapter applies to both embedded and client/server databases. Spreading data over many machines is Chapters 6 and 7.

<div class="hook" markdown="1">
**Appending is the fastest write; scanning is the slowest read. An index buys read speed with write cost and disk space.**
</div>

## 2. Log-structured storage: SSTables and LSM-trees
{: .era-2}

### First attempt: a hash map over the log

Keep the append-only file, and keep an **in-memory hash map** from each key to the **byte offset** of its latest value. A read is one seek (or none, if that part of the file is in the filesystem cache). Its problems:

| Problem | Why |
|---|---|
| Disk fills up | Overwritten values are never cleaned out |
| Slow restarts | The hash map isn't saved, so it's rebuilt by scanning the whole log |
| Keys must fit in RAM | On-disk hash maps perform badly: lots of random I/O, costly to grow, fiddly collision handling |
| No range queries | "All keys from 10000 to 19999" means looking up each key one by one |
{: .wrap-first}

So real databases rarely use hash indexes. They keep data **sorted by key**.

### SSTables

| Term | What it means |
|---|---|
| **SSTable** (Sorted Strings Table) | A file of key-value pairs **sorted by key**, with **each key at most once** |
| **Block** | A group of a few kilobytes of pairs. Each block can be **compressed**, saving disk space and I/O bandwidth for a little CPU. |
| **Sparse index** | Stores only the **first key of each block**, kept in its own part of the file (e.g. as an immutable B-tree or a trie). Looking for `manor`? The index says one block starts at `mango` and the next at `maple`, so it must be in the `mango` block; seek there and scan a few KB. |
{: .wrap-first}

### Building them: memtables, segments and merging

You can't append to a sorted file without breaking the order, and rewriting it for every insert would be far too slow. The **log-structured** answer:

| Step | How it works |
|---|---|
| **1. Write to the memtable** | New writes go into an **in-memory sorted structure** (red-black tree, skip list or trie), which accepts keys in any order and reads them back sorted |
| **2. Log it for safety** | Every write is also appended to a separate **unsorted log on disk**, only to rebuild the memtable after a crash. It's discarded once that memtable is safely on disk. |
| **3. Flush to a segment** | When the memtable passes a threshold (typically a few MB), write it out in order as a new **SSTable segment**, each with its own index. Writes carry on into a fresh memtable meanwhile. |
| **4. Read newest first** | Check the memtable, then segments **from newest to oldest**. The first hit wins; no hit in any segment means the key doesn't exist. |
| **5. Merge and compact** | In the background, **merge** segments like **mergesort**: walk the files side by side, always copy the smallest key, and keep only the **newest value** when a key repeats. Little memory is needed, since it goes one key at a time. |
| **6. Delete with a tombstone** | Deleting appends a special **tombstone** record. Merges drop older values for that key; once the tombstone reaches the oldest segment, it can be dropped too. |
{: .wrap-first}

- **Segments are immutable**: written in one pass, never edited. Reads keep using the old segments during a merge, then switch to the merged one, and the old files are deleted.
- **Crash recovery is simple**: an unfinished SSTable is just deleted and redone. Half-written records at the end of the log are caught with **checksums** and thrown away (durability is Chapter 8).
- Immutable files suit **object storage** too: SlateDB and Delta Lake store segments there.
- **Who uses it:** RocksDB, Cassandra, ScyllaDB and HBase, all inspired by Google's **Bigtable** paper (which coined *SSTable* and *memtable*). The algorithm was published in **1996** as the **Log-Structured Merge-tree (LSM-tree)**, building on log-structured filesystems. Engines built this way are called **LSM storage engines**.

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="c4d1-title c4d1-desc">
<title id="c4d1-title">The write and read paths of an LSM storage engine</title>
<desc id="c4d1-desc">Write path: an incoming write is appended to an unsorted log on disk, used only for crash recovery, and inserted into the memtable, a sorted structure in memory. When the memtable reaches a few megabytes it is flushed to disk as a new immutable SSTable segment. On disk there are three segments, newest first, and a background compaction merges them into one segment that keeps only the latest value per key and drops deleted keys. Read path: a read checks the memtable first, then each segment from newest to oldest, stopping at the first hit. Each segment has a Bloom filter that lets the read skip segments that definitely do not contain the key.</desc>
<defs><marker id="c4d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">An LSM engine: writes flow down, reads look newest first</text>
<rect class="box" x="24" y="66" width="130" height="48" rx="8"/>
<text class="t-head" x="89" y="96" text-anchor="middle">write(k, v)</text>
<path class="wire" d="M154 90H226" marker-end="url(#c4d1-arrow)"/>
<path class="wire" d="M89 114V176H226" marker-end="url(#c4d1-arrow)"/>
<text class="t-cap" x="24" y="56">IN MEMORY</text>
<rect x="228" y="62" width="250" height="60" rx="8" style="fill:color-mix(in srgb, var(--era-2) 12%, #fff);stroke:var(--era-2);stroke-width:1.5"/>
<text class="t-head" x="244" y="86">Memtable</text>
<text class="t-sub" x="244" y="108">sorted tree, in RAM</text>
<rect class="box" x="228" y="150" width="250" height="56" rx="8" style="stroke-dasharray:5 4"/>
<text class="t-head" x="244" y="174">Recovery log</text>
<text class="t-sub" x="244" y="194">unsorted, append-only, on disk</text>
<path class="wire" d="M478 92H560" marker-end="url(#c4d1-arrow)"/>
<text class="t-cap" x="519" y="84" text-anchor="middle">FLUSH</text>
<text class="t-sub" x="519" y="112" text-anchor="middle">at a few MB</text>
<text class="t-cap" x="562" y="56">ON DISK · IMMUTABLE SEGMENTS</text>
<rect class="box" x="562" y="66" width="180" height="48" rx="8"/>
<text class="t-item" x="578" y="95">Segment 3 · newest</text>
<rect class="box" x="562" y="126" width="180" height="48" rx="8"/>
<text class="t-item" x="578" y="155">Segment 2</text>
<rect class="box" x="562" y="186" width="180" height="48" rx="8"/>
<text class="t-item" x="578" y="215">Segment 1 · oldest</text>
<g style="fill:#fff;stroke:var(--era-2);stroke-width:1.5"><rect x="716" y="74" width="18" height="32" rx="3"/><rect x="716" y="134" width="18" height="32" rx="3"/><rect x="716" y="194" width="18" height="32" rx="3"/></g>
<path class="wire" d="M742 150H812" marker-end="url(#c4d1-arrow)"/>
<text class="t-cap" x="777" y="142" text-anchor="middle">MERGE</text>
<rect x="814" y="108" width="162" height="84" rx="8" style="fill:color-mix(in srgb, var(--era-2) 12%, #fff);stroke:var(--era-2);stroke-width:1.5"/>
<text class="t-head" x="830" y="134">Compacted</text>
<text class="t-sub" x="830" y="156">newest value per key;</text>
<text class="t-sub" x="830" y="176">deletes dropped</text>
<text class="t-sub" x="562" y="258">Small boxes = each segment's Bloom filter</text>
<path class="wire" d="M24 296H976"/>
<text class="t-cap" x="24" y="326">READ PATH FOR KEY k</text>
<rect class="box" x="24" y="340" width="150" height="44" rx="8"/><text class="t-item" x="99" y="367" text-anchor="middle">1 · memtable</text>
<rect class="box" x="234" y="340" width="150" height="44" rx="8"/><text class="t-item" x="309" y="367" text-anchor="middle">2 · segment 3</text>
<rect class="box" x="444" y="340" width="150" height="44" rx="8"/><text class="t-item" x="519" y="367" text-anchor="middle">3 · segment 2</text>
<rect class="box" x="654" y="340" width="150" height="44" rx="8"/><text class="t-item" x="729" y="367" text-anchor="middle">4 · segment 1</text>
<path class="wire" d="M174 362H232" marker-end="url(#c4d1-arrow)"/>
<path class="wire" d="M384 362H442" marker-end="url(#c4d1-arrow)"/>
<path class="wire" d="M594 362H652" marker-end="url(#c4d1-arrow)"/>
<text class="t-sub" x="820" y="358">Stop at the first hit.</text>
<text class="t-sub" x="820" y="378">Bloom filter says</text>
<text class="t-sub" x="820" y="398">"definitely not" → skip.</text>
</svg>
</figure>

<div class="hook" markdown="1">
**Memtable in RAM, log for safety, sorted segments on disk, merge in the background.** Segments are never edited, only replaced, and deletes are tombstones.
</div>

## 3. Bloom filters and compaction strategies
{: .era-3}

### Bloom filters

Reading a key last written long ago, or one that **doesn't exist at all**, means checking many segments. A **Bloom filter** in each segment gives a fast, approximate answer to "could this key be in this SSTable?"

| Step | How it works |
|---|---|
| **Build** | Start with an array of bits, all 0. For each key in the segment, a hash gives a few bit positions; set those bits to 1. Stored alongside the sparse index, and small next to the data. |
| **Check** | Hash the key you're looking for the same way. **Any bit 0 → the key is definitely not here.** All bits 1 → it's **probably** here. Checks are a few bitwise operations, so very fast. |
| **False positive** | All the bits were set by *other* keys by coincidence. Harmless: you read the block, don't find the key, and move to the next segment. False negatives never happen. |
| **Sizing rule of thumb** | **10 bits per key → about 1% false positives**; every **5 extra bits per key** cuts the rate **tenfold**. The rate depends on the number of keys, bits per key and total bits. |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c4d2-title c4d2-desc">
<title id="c4d2-title">A 16-bit Bloom filter</title>
<desc id="c4d2-desc">A row of 16 bits numbered 0 to 15. The segment holds two keys: mango hashes to bits 1, 7 and 12, and melon hashes to bits 4, 7 and 14, so bits 1, 4, 7, 12 and 14 are set to 1 and the rest are 0. Checking maple, which hashes to bits 4, 9 and 12: bit 9 is 0, so maple is definitely not in the segment and the segment is skipped. Checking lemon, which hashes to bits 1, 4 and 14: all three are 1, so lemon might be present. It is not, so this is a false positive, and the only cost is reading one block for nothing.</desc>
<defs><marker id="c4d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">A Bloom filter: "definitely not" or "maybe"</text>
<text class="t-sub" x="24" y="64">Segment holds mango → bits 1, 7, 12 and melon → bits 4, 7, 14</text>
<g style="stroke:var(--line);stroke-width:1.5">
<rect x="180" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="220" y="132" width="40" height="40" style="fill:color-mix(in srgb, var(--era-3) 22%, #fff)"/>
<rect x="260" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="300" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="340" y="132" width="40" height="40" style="fill:color-mix(in srgb, var(--era-3) 22%, #fff)"/>
<rect x="380" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="420" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="460" y="132" width="40" height="40" style="fill:color-mix(in srgb, var(--era-3) 22%, #fff)"/>
<rect x="500" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="540" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="580" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="620" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="660" y="132" width="40" height="40" style="fill:color-mix(in srgb, var(--era-3) 22%, #fff)"/>
<rect x="700" y="132" width="40" height="40" style="fill:#fff"/>
<rect x="740" y="132" width="40" height="40" style="fill:color-mix(in srgb, var(--era-3) 22%, #fff)"/>
<rect x="780" y="132" width="40" height="40" style="fill:#fff"/>
</g>
<g class="t-item" text-anchor="middle">
<text x="200" y="158">0</text><text x="240" y="158" style="font-weight:700">1</text><text x="280" y="158">0</text><text x="320" y="158">0</text><text x="360" y="158" style="font-weight:700">1</text><text x="400" y="158">0</text><text x="440" y="158">0</text><text x="480" y="158" style="font-weight:700">1</text><text x="520" y="158">0</text><text x="560" y="158">0</text><text x="600" y="158">0</text><text x="640" y="158">0</text><text x="680" y="158" style="font-weight:700">1</text><text x="720" y="158">0</text><text x="760" y="158" style="font-weight:700">1</text><text x="800" y="158">0</text>
</g>
<g class="t-cap" text-anchor="middle">
<text x="200" y="124">0</text><text x="240" y="124">1</text><text x="280" y="124">2</text><text x="320" y="124">3</text><text x="360" y="124">4</text><text x="400" y="124">5</text><text x="440" y="124">6</text><text x="480" y="124">7</text><text x="520" y="124">8</text><text x="560" y="124">9</text><text x="600" y="124">10</text><text x="640" y="124">11</text><text x="680" y="124">12</text><text x="720" y="124">13</text><text x="760" y="124">14</text><text x="800" y="124">15</text>
</g>
<text class="t-cap" x="24" y="158">BITS</text>
<text class="t-cap" x="24" y="124">POSITION</text>
<rect class="box" x="24" y="206" width="460" height="100" rx="10"/>
<text class="t-head" x="40" y="234">Check maple → bits 4, 9, 12</text>
<text class="t-sub" x="40" y="258">Bit 9 is 0, so maple is definitely not here.</text>
<text class="t-sub" x="40" y="280" style="fill:var(--era-3);font-weight:700">Skip this segment without reading it.</text>
<path class="wire" d="M560 196V174" marker-end="url(#c4d2-arrow)"/>
<rect class="box" x="516" y="206" width="460" height="100" rx="10" style="stroke-dasharray:5 4"/>
<text class="t-head" x="532" y="234">Check lemon → bits 1, 4, 14</text>
<text class="t-sub" x="532" y="258">All three are 1, so lemon is "maybe" here.</text>
<text class="t-sub" x="532" y="280">It isn't: a false positive. Cost: one wasted block read.</text>
</svg>
</figure>

### Compaction strategies

When to compact, and which SSTables to merge, is usually configurable:

| Strategy | How it works | Best when |
|---|---|---|
| **Size-tiered** | Newer, smaller SSTables are merged into older, larger ones (four 256 MB files might become one of about 900 MB, smaller because of overwrites, deletes and expired values). Old files get very large, and merging them needs a lot of **temporary disk space**. | Mostly **writes**, few reads: each value is rewritten only a few times, in big sequential merges |
| **Leveled** | SSTables stay a **fixed size** and are grouped into **levels** L0, L1, L2…, each larger than the last. L0 holds the newest data; from L1 on, each level is split by **key range** (e.g. a–m and n–z). When a level outgrows its limit, some of its tables are merged into the next level. | Mostly **reads** (fewer SSTables to check per key), and when a few keys are written very often and most keys rarely. Compacts more incrementally and uses less disk. |
{: .wrap-first}

Most LSM engines let you choose. The core idea stays simple: **a cascade of SSTables, merged in the background**.

<div class="hook" markdown="1">
**A Bloom filter can say "definitely not" but only ever "maybe" yes.** Size-tiered compaction suits writes; leveled compaction suits reads.
</div>

## 4. B-trees
{: .era-4}

The **B-tree** (introduced in **1970**, called "ubiquitous" within a decade) is the most widely used structure for reading and writing records by key: the standard index in **almost every relational database**, and in many others. Like SSTables it keeps keys **sorted**, so lookups and **range queries** are efficient. The design philosophy is opposite:

| Term | What it means |
|---|---|
| **Page** | A **fixed-size block** that is **overwritten in place**. Traditionally 4 KiB; PostgreSQL now uses 8 KiB and MySQL 16 KiB. (LSM segments are variable-sized, several MB, and never edited.) |
| **Page number** | A page's address. Multiplying it by the page size gives its byte offset in the file, so pages can point to each other: a pointer on disk. |
| **Root page** | Where every lookup starts. It holds keys and references to child pages; **each child covers a continuous key range**, and the keys mark the boundaries. |
| **Leaf page** | The bottom level: individual keys, with each value stored inline or as a reference to where it lives. (This shape is sometimes called a **B+ tree**.) |
| **Branching factor** | How many child references fit in one page. Typically **several hundred**. |
| **Page split** | Inserting into a full page splits it into **two half-full pages**, and the parent gets a new boundary. A full parent splits too, possibly up to the root, which gets a **new root** above it. (Deleting, which may merge pages, is more complex.) |
| **Balanced** | Splits keep every leaf at the same depth: **O(log n)** levels. Most databases need only **3–4 levels**; four levels of 4 KiB pages with a branching factor of 500 hold up to **250 TB**. |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 400" role="img" aria-labelledby="c4d3-title c4d3-desc">
<title id="c4d3-title">Looking up a key in a B-tree, and splitting a full page</title>
<desc id="c4d3-desc">Left: looking up key 4,712. The root page has boundaries 1000, 3000, 5000 and 7000; the key falls between 3000 and 5000, so the lookup follows that reference to a child page with boundaries 3500, 4000, 4500 and 4800. The key falls between 4500 and 4800, so it follows that reference to a leaf page holding keys 4,502, 4,630, 4,712 and 4,790, where the value is found. Three page reads in all. Right: inserting key 4,655 into that leaf, which is full. The leaf splits into two half-full pages, 4,502 to 4,630 plus the new 4,655, and 4,712 to 4,790, and the parent page gains a new boundary, 4700, pointing to both.</desc>
<defs><marker id="c4d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">B-tree: follow ranges down; split pages when full</text>
<text class="t-cap" x="24" y="64">LOOK UP KEY 4,712 · ONE PAGE PER LEVEL</text>
<rect class="box" x="24" y="76" width="440" height="44" rx="6"/>
<text class="t-cap" x="36" y="103">ROOT</text>
<text class="t-item" x="100" y="104">1000</text><text class="t-item" x="186" y="104" style="fill:var(--era-4);font-weight:700">3000</text><text class="t-item" x="272" y="104" style="fill:var(--era-4);font-weight:700">5000</text><text class="t-item" x="358" y="104">7000</text>
<path class="wire" d="M250 120V170" marker-end="url(#c4d3-arrow)"/>
<text class="t-sub" x="262" y="152">3000–5000</text>
<rect class="box" x="24" y="172" width="440" height="44" rx="6"/>
<text class="t-cap" x="36" y="199">PAGE 41</text>
<text class="t-item" x="116" y="200">3500</text><text class="t-item" x="196" y="200">4000</text><text class="t-item" x="276" y="200" style="fill:var(--era-4);font-weight:700">4500</text><text class="t-item" x="356" y="200" style="fill:var(--era-4);font-weight:700">4800</text>
<path class="wire" d="M330 216V266" marker-end="url(#c4d3-arrow)"/>
<text class="t-sub" x="342" y="248">4500–4800</text>
<rect x="24" y="268" width="440" height="44" rx="6" style="fill:color-mix(in srgb, var(--era-4) 12%, #fff);stroke:var(--era-4);stroke-width:1.5"/>
<text class="t-cap" x="36" y="295">LEAF</text>
<text class="t-item" x="100" y="296">4,502</text><text class="t-item" x="186" y="296">4,630</text><text class="t-item" x="272" y="296" style="font-weight:700">4,712 ✓</text><text class="t-item" x="372" y="296">4,790</text>
<text class="t-sub" x="24" y="344">Three levels, three page reads. Real pages hold</text>
<text class="t-sub" x="24" y="364">hundreds of keys, so 3–4 levels cover most databases.</text>
<path class="wire" d="M500 60V380" style="stroke-dasharray:4 4"/>
<text class="t-cap" x="536" y="64">INSERT 4,655 INTO THAT FULL LEAF</text>
<rect class="box" x="536" y="76" width="440" height="44" rx="6" style="stroke-dasharray:5 4"/>
<text class="t-cap" x="548" y="103">BEFORE</text>
<text class="t-item" x="620" y="104">4,502 · 4,630 · 4,712 · 4,790</text>
<text class="t-sub" x="886" y="104" style="fill:var(--era-4);font-weight:700">full</text>
<path class="wire" d="M756 120V170" marker-end="url(#c4d3-arrow)"/>
<text class="t-sub" x="768" y="152">split in two</text>
<rect class="box" x="536" y="172" width="440" height="44" rx="6"/>
<text class="t-cap" x="548" y="199">PARENT</text>
<text class="t-item" x="628" y="200">… 4500</text><text class="t-item" x="728" y="200" style="fill:var(--era-4);font-weight:700">4700</text><text class="t-item" x="800" y="200">4800 …</text>
<text class="t-sub" x="880" y="200">new boundary</text>
<path class="wire" d="M740 216L660 266" marker-end="url(#c4d3-arrow)"/>
<path class="wire" d="M760 216L850 266" marker-end="url(#c4d3-arrow)"/>
<rect x="536" y="268" width="206" height="44" rx="6" style="fill:color-mix(in srgb, var(--era-4) 12%, #fff);stroke:var(--era-4);stroke-width:1.5"/>
<text class="t-item" x="639" y="295" text-anchor="middle">4,502 · 4,630 · <tspan style="font-weight:700">4,655</tspan></text>
<rect x="770" y="268" width="206" height="44" rx="6" style="fill:color-mix(in srgb, var(--era-4) 12%, #fff);stroke:var(--era-4);stroke-width:1.5"/>
<text class="t-item" x="873" y="295" text-anchor="middle">4,712 · 4,790</text>
<text class="t-sub" x="536" y="344">Two half-full pages; the parent points to both.</text>
<text class="t-sub" x="536" y="364">A full parent splits too, up to a new root.</text>
</svg>
</figure>

### Making B-trees reliable

- A B-tree's basic write **overwrites a page in place**, and every reference to that page stays valid. LSM-trees never modify a file; they only append and delete whole files.
- Overwriting several pages at once (a split) is risky: a crash part-way can leave an **orphan page** with no parent. Hardware that can't write a whole page atomically can leave a **torn page**, half old and half new.
- The fix is a **write-ahead log (WAL)**: an append-only file where every change is written **before** it is applied to the tree's pages, so the tree can be restored to a consistent state after a crash. Filesystems call the same idea **journaling**.
- For speed, changed pages are **buffered in memory** and written later. Data is durable once it is in the WAL and **flushed with `fsync`**.

### B-tree variants

| Variant | Detail |
|---|---|
| **Copy-on-write** (e.g. LMDB) | Instead of overwriting plus a WAL, write the changed page somewhere new and create new versions of its parent pages pointing to it. Also helps concurrency control (snapshot isolation, Chapter 8). |
| **Abbreviated keys** | Interior pages only need enough of each key to mark range boundaries. Shorter keys → more per page → higher branching factor → fewer levels. |
| **Sequential leaf layout** | Try to keep leaf pages in key order on disk so range scans need fewer seeks. Hard to maintain as the tree grows. |
| **Sibling pointers** | Each leaf points to its left and right neighbours, so an in-order scan doesn't climb back up to parent pages |
{: .wrap-first}

<div class="hook" markdown="1">
**B-tree: fixed-size pages, overwritten in place, kept balanced by splitting, protected by a write-ahead log.** Three or four levels hold almost any database.
</div>

## 5. B-trees vs LSM-trees
{: .era-5}

**Rule of thumb: LSM-trees suit write-heavy workloads; B-trees are faster for reads.** But benchmarks are sensitive to workload details, so test with your own. And it isn't strictly either/or: some engines blend both, e.g. several B-trees merged LSM-style.

| Aspect | LSM-tree | B-tree |
|---|---|---|
| **Point reads** | May check several SSTables; Bloom filters cut the disk reads | One page per level, few levels: **fast and predictable** |
| **Range queries** | Must scan every segment in parallel and combine. Bloom filters can't help (you'd have to hash every possible key in the range). | **Simple and fast**, straight from the sorted tree |
| **Write pattern** | **Sequential**: whole segments at a time | **Random**: small page overwrites scattered across the disk |
| **Write throughput** | Generally **higher** on the same hardware | Lower |
| **Write amplification** | Usually **lower**: no whole-page rewrites, and SSTable blocks compress well | Every write goes **at least twice** (WAL + page), sometimes a whole page for a few changed bytes |
| **Latency under heavy writes** | **Spikes** if compaction can't keep up and the memtable fills; engines such as RocksDB apply **backpressure**, pausing reads and writes until it's flushed | No compaction to fall behind |
| **Disk space** | Little fragmentation and good compression, so often smaller files. Old values linger until compacted (little overhead with leveled, more with size-tiered). | **Fragments** over time: freed pages sit mid-file and can't easily go back to the OS. Needs a background tidy-up such as PostgreSQL's **vacuum**. |
| **Snapshots** (backups, test copies) | Easy: flush the memtable and note which immutable files exist; keep them instead of copying | Hard to do efficiently when pages are overwritten |
{: .wrap-first}

- **Really deleting data is slower in LSM engines.** A deleted record can survive in higher levels until its tombstone has worked through every compaction level, which may take a long time. That matters when data must provably be gone (data-protection rules); specialist engine designs propagate deletes faster.
- **Read throughput:** modern **NVMe SSDs** (on the fast **PCIe** bus rather than SATA) serve many reads in parallel. Both designs can achieve high read throughput, if the engine is built to exploit that parallelism.

### Sequential vs random writes, even on SSDs

| Term | What it means |
|---|---|
| **Random writes** | Many small writes scattered across the disk (B-trees) |
| **Sequential writes** | Fewer, larger writes (LSM-trees). Faster on any disk, so an LSM engine generally handles more writes on the same hardware. |
| **Why HDDs care** | A random write moves the disk head and waits for the platter: several milliseconds, an eternity for a computer |
| **Why SSDs still care** | Flash is written in **pages** (~4 KiB) but erased only in whole **blocks** (~512 KiB). Before erasing a block, the controller must move its still-valid pages elsewhere: **garbage collection (GC)**. |
| **Sequential on SSD** | A whole block tends to belong to one file, so when the file is deleted the block is erased with **no GC** |
| **Random on SSD** | Blocks mix valid and stale pages, so GC does more copying. That **eats write bandwidth** and **wears out the flash faster**. |
{: .wrap-first}

### Write amplification

| Term | What it means |
|---|---|
| **Write amplification** | Total bytes written to disk ÷ the bytes a plain append-only log would have written (sometimes counted in I/O operations instead) |
| **In an LSM-tree** | A value is written to the log, again when the memtable is flushed, and again in every compaction it takes part in. If values are much bigger than keys, storing values separately and compacting only keys plus references cuts this. |
| **In a B-tree** | At least twice (WAL and page), plus sometimes a full page for a tiny change, so the page can be recovered after a power failure |
| **Why it matters** | When disk bandwidth is the bottleneck, higher amplification means **fewer writes per second**. It also **wears out SSDs** faster. |
{: .wrap-first}

- **Benchmark long enough.** An empty LSM-tree has nothing to compact, so all its bandwidth goes to new writes. As data grows, compaction starts competing for the same bandwidth.

<div class="hook" markdown="1">
**LSM: sequential writes, low amplification, fast ingest; reads and range scans pay. B-tree: predictable reads and ranges; random writes pay.** Always benchmark your own workload, for long enough.
</div>

<div class="interview" markdown="1">
When asked "which database?", tie the storage engine to the access pattern: an append-heavy event or metrics store leans LSM (Cassandra, RocksDB-based); a read-heavy store with range scans leans B-tree (PostgreSQL, MySQL). Mention write amplification and compaction backpressure; it shows you know where the hidden costs are.
</div>

## 6. Secondary indexes, values in the index, and in-memory databases
{: .era-6}

### Primary and secondary indexes

| Term | What it means |
|---|---|
| **Primary key index** | Maps a key that **uniquely** identifies a row, document or vertex to that record. Other records refer to it by this key. |
| **Secondary index** | An index on another column (SQL: `CREATE INDEX`), e.g. on `user_id` to find all of one user's rows. Built the same way as a key-value index. |
| **Non-unique entries** | Many rows can share a secondary-index value. Either store **a list of row IDs** per value (like a full-text **postings list**), or make each entry unique by **appending the row ID** to the key. |
{: .wrap-first}

Both B-trees and log-structured storage can implement either kind.

### Where the row actually lives

| Option | How it works |
|---|---|
| **Clustered index** | The **row itself is stored in the index**. MySQL's InnoDB always clusters on the primary key; SQL Server allows one clustered index per table. |
| **Reference to the row** | The index stores either the row's **primary key** (InnoDB's secondary indexes do this) or a **direct disk location** |
| **Heap file** | Where rows live when indexes point to locations: rows in **no particular order**, appended or written into freed slots. PostgreSQL works this way. |
| **Covering index** (index with included columns) | Stores **some** columns in the index as well as the full row elsewhere, so some queries are **answered from the index alone**: the index *covers* the query. Faster reads, but more disk and slower writes. |
{: .wrap-first}

```sql
-- A covering index (PostgreSQL syntax): look up by email, and get the
-- display name without visiting the table at all
CREATE INDEX members_by_email ON members (email) INCLUDE (display_name);
```

- **Updating a heap row in place** works if the new value isn't bigger. If it grows and must move, either **every index is updated** to the new location, or a **forwarding pointer** is left at the old one.

### Keeping everything in memory

Every structure so far works around the awkwardness of disks. We put up with disks because they are **durable** and **cheaper per gigabyte**. As RAM gets cheaper and many datasets aren't that big, **in-memory databases** make sense.

| Kind | Detail |
|---|---|
| **Cache only** | E.g. **Memcached**: losing data on restart is acceptable |
| **Durable in-memory** | Survives restarts via battery-backed RAM, or more often an append-only **log of changes** on disk, periodic **snapshots**, or **replicas** on other machines. Still "in-memory" because **reads are served entirely from RAM**; the disk is only for durability (and handy for backups and inspection). |
| **Relational in-memory** | **VoltDB, SingleStore, Oracle TimesTen**: claim big speed-ups by dropping on-disk data structures |
| **Others** | **RAMCloud**: durable key-value store, log-structured in memory and on disk. **Redis, Couchbase**: weak durability, writing to disk **asynchronously**. |
{: .wrap-first}

- **Why they're fast (the counterintuitive part):** not because they skip disk reads. With enough RAM the OS caches a disk-based engine's blocks anyway. The win is **not having to encode in-memory structures into a disk format**.
- **New data models:** structures that are hard to build as disk indexes, such as Redis's **priority queues and sets**, are simple when everything is in memory.

<div class="hook" markdown="1">
**Clustered: the row is in the index. Heap: the index points to the row. Covering: the index carries just enough columns.** In-memory databases win by skipping encoding, not by skipping disk reads.
</div>

## 7. Storage for analytics: column-oriented storage
{: .era-7}

Data warehouses are usually relational, because SQL suits analytics (and BI tools generate SQL for **drill-down** and **slicing and dicing**). They look like OLTP databases from outside, since both speak SQL, but inside they are built for very different queries. That is why many vendors now build for **transactions or analytics, not both**. Even **HTAP** products that offer both (SQL Server, SAP HANA, SingleStore) are increasingly **two separate engines behind one SQL interface**.

### Cloud data warehouses

- Traditional vendors (Teradata, Vertica, SAP HANA) sell on-premises and cloud versions; **cloud-only** warehouses (**BigQuery, Redshift, Snowflake**) are now widely used.
- They use **object storage** and **serverless compute**, integrate easily with other cloud services (automatic log ingestion, Dataflow, Kinesis), and are **elastic** because **compute is separate from storage**, so each can be scaled on its own (Chapter 1).
- Open-source warehouses (Hive, Trino, Spark) have broken apart into separate components, now that analytics data lives in **data lakes** on object storage:

| Component | What it does |
|---|---|
| **Query engine** (Trino, DataFusion, Presto) | Parses SQL, optimises it into an execution plan, and runs it, usually as parallel distributed tasks, built in or on Spark or Flink |
| **Storage format** (Parquet, ORC, Lance, Nimble) | How a table's rows are encoded as bytes in a file in object storage or a distributed filesystem, readable by other tools too |
| **Table format** (Apache Iceberg, Delta) | Parquet files are immutable, so a table format records **which files make up a table** and its schema, enabling inserts and deletes, **time travel** (query the table as it was), GC and even transactions |
| **Data catalog** (Polaris, Unity Catalog, Iceberg's catalog) | Records **which tables a database contains**; creates, renames and drops tables. Usually a standalone service with a REST API (Iceberg's catalog can also run inside the client). Query engines consult it whenever they read or write tables, and because it is separate from the engine, data discovery and governance tools can read its metadata too. |
{: .wrap-first}

### Rows vs columns

Fact tables can hold **trillions of rows** and be over **100 columns** wide, yet a typical query touches only **4 or 5 columns** (`SELECT *` is rare in analytics). Dimension tables are much smaller (millions of rows), so the focus is on storing facts.

```sql
-- Coffee chain (Chapter 3's example): do oat-milk drinks sell better at weekends?
SELECT d.is_weekend, p.milk, SUM(f.quantity) AS cups
FROM fact_sales f
  JOIN dim_date    d ON f.date_key    = d.date_key
  JOIN dim_product p ON f.product_key = p.product_key
WHERE d.year = 2026 AND p.milk IN ('oat', 'dairy')
GROUP BY d.is_weekend, p.milk;
-- Touches 3 of fact_sales' 100+ columns: date_key, product_key, quantity
```

| | Row-oriented | Column-oriented |
|---|---|---|
| **Layout** | All values of one row stored together (most OLTP databases; documents are similar) | All values of **one column** stored together, each column in the **same row order** |
| **This query** | Loads every matching row, all 100+ columns, parses them, then discards most | Reads and parses **only the 3 columns** it uses |
| **Rebuilding a row** | Already together | Take the *k*th entry from each column |
| **Used by** | OLTP databases | Almost every analytical database: Snowflake, DuckDB, Pinot, Druid; formats Parquet, ORC, Lance, Nimble; in memory Apache Arrow and Pandas/NumPy; time-series databases InfluxDB IOx and TimescaleDB |
{: .wrap-first}

- **In practice**, tables are split into **blocks of thousands to millions of rows**, and columns are stored separately within each block. Blocks usually cover a **time range**, so a date-filtered query reads only the needed columns of the overlapping blocks.
- Columns work for **non-relational data** too: **Parquet** supports a document model, based on Google's **Dremel**, using **shredding** (also called **striping**).

### Column compression and bitmaps

Columns are full of repeated values, which compress well, and **each column can use whichever compression technique suits its data**. A favourite warehouse technique is **bitmap encoding**:

| Term | What it means |
|---|---|
| **Bitmap** | For a column with *n* distinct values (few compared to the rows: billions of sales, maybe 100,000 products), make *n* bitmaps, **one bit per row**: 1 if the row has that value |
| **Run-length encoding (RLE)** | Bitmaps are mostly 0s (**sparse**), so store the **lengths of the runs** of 0s and 1s instead of the bits |
| **Roaring bitmaps** | Switch between plain and run-length forms, whichever is smaller |
| **`IN (…)` filter** | Load one bitmap per listed value and **bitwise OR** them |
| **`a = x AND b = y`** | Load one bitmap from each column and **bitwise AND** them. This works because every column keeps the same row order, so bit *k* is row *k* everywhere. |
| **Graph queries too** | E.g. users followed by X **and** following Y |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 430" role="img" aria-labelledby="c4d4-title c4d4-desc">
<title id="c4d4-title">Row storage, column storage and bitmap encoding</title>
<desc id="c4d4-desc">Top left: row-oriented storage of a coffee chain's sales, where each row's date, store, drink and quantity are stored together, so reading the drink column means reading every whole row. Top right: column-oriented storage of the same ten rows, with one file per column (date, store, drink, quantity), all in the same row order, so a query reads only the columns it needs. Bottom: the drink column of ten rows, latte, mocha, latte, latte, tea, tea, latte, mocha, latte, latte, turned into one bitmap per distinct value. Latte is 1011001011, run-length encoded as 0,1,1,2,2,1,1,2. Mocha is 0100000100, encoded as 1,1,5,1,2. Tea is 0000110000, encoded as 4,2,4. Run lengths alternate between zeros and ones, starting with zeros.</desc>
<text class="t-title" x="24" y="32">Store by column, then encode each column compactly</text>
<text class="t-cap" x="24" y="64">ROW-ORIENTED</text>
<rect class="box" x="24" y="74" width="440" height="120" rx="8"/>
<text class="t-sub" x="40" y="100">row 1 → 2026-03-02 · Leeds · latte · 2</text>
<text class="t-sub" x="40" y="124">row 2 → 2026-03-02 · York · mocha · 1</text>
<text class="t-sub" x="40" y="148">row 3 → 2026-03-02 · Leeds · latte · 1</text>
<text class="t-sub" x="40" y="172">…each row's values sit together on disk</text>
<text class="t-cap" x="536" y="64">COLUMN-ORIENTED · SAME ROW ORDER</text>
<rect class="box" x="536" y="74" width="440" height="120" rx="8"/>
<text class="t-sub" x="552" y="100">date: 2026-03-02, 2026-03-02, 2026-03-02, …</text>
<text class="t-sub" x="552" y="124">store: Leeds, York, Leeds, …</text>
<rect x="546" y="132" width="420" height="24" rx="4" style="fill:color-mix(in srgb, var(--era-7) 12%, #fff);stroke:var(--era-7)"/>
<text class="t-sub" x="552" y="149" style="fill:var(--text);font-weight:700">drink: latte, mocha, latte, latte, tea, …</text>
<text class="t-sub" x="552" y="178">quantity: 2, 1, 1, …</text>
<text class="t-sub" x="24" y="222">A query on drinks must read every whole row.</text>
<text class="t-sub" x="536" y="222">A query on drinks reads just the highlighted file.</text>
<path class="wire" d="M24 244H976"/>
<text class="t-cap" x="24" y="272">BITMAP ENCODING OF THE DRINK COLUMN (10 ROWS, ONE BITMAP PER DRINK)</text>
<text class="t-cap" x="40" y="298">ROW</text>
<text class="t-cap" x="272" y="298" text-anchor="middle">1</text>
<text class="t-cap" x="312" y="298" text-anchor="middle">2</text>
<text class="t-cap" x="352" y="298" text-anchor="middle">3</text>
<text class="t-cap" x="392" y="298" text-anchor="middle">4</text>
<text class="t-cap" x="432" y="298" text-anchor="middle">5</text>
<text class="t-cap" x="472" y="298" text-anchor="middle">6</text>
<text class="t-cap" x="512" y="298" text-anchor="middle">7</text>
<text class="t-cap" x="552" y="298" text-anchor="middle">8</text>
<text class="t-cap" x="592" y="298" text-anchor="middle">9</text>
<text class="t-cap" x="632" y="298" text-anchor="middle">10</text>
<text class="t-cap" x="40" y="322">DRINK</text>
<text class="t-sub" x="272" y="322" text-anchor="middle" style="font-size:12px">latte</text>
<text class="t-sub" x="312" y="322" text-anchor="middle" style="font-size:12px">mocha</text>
<text class="t-sub" x="352" y="322" text-anchor="middle" style="font-size:12px">latte</text>
<text class="t-sub" x="392" y="322" text-anchor="middle" style="font-size:12px">latte</text>
<text class="t-sub" x="432" y="322" text-anchor="middle" style="font-size:12px">tea</text>
<text class="t-sub" x="472" y="322" text-anchor="middle" style="font-size:12px">tea</text>
<text class="t-sub" x="512" y="322" text-anchor="middle" style="font-size:12px">latte</text>
<text class="t-sub" x="552" y="322" text-anchor="middle" style="font-size:12px">mocha</text>
<text class="t-sub" x="592" y="322" text-anchor="middle" style="font-size:12px">latte</text>
<text class="t-sub" x="632" y="322" text-anchor="middle" style="font-size:12px">latte</text>
<text class="t-cap" x="700" y="298">RUN LENGTHS</text><text class="t-cap" x="700" y="322">0s, 1s, 0s, …</text>
<text class="t-head" x="40" y="350" style="fill:var(--era-7)">latte</text>
<text class="t-item" x="272" y="350" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="312" y="350" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="352" y="350" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="392" y="350" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="432" y="350" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="472" y="350" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="512" y="350" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="552" y="350" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="592" y="350" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="632" y="350" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="700" y="350">0, 1, 1, 2, 2, 1, 1, 2</text>
<text class="t-head" x="40" y="378" style="fill:var(--era-7)">mocha</text>
<text class="t-item" x="272" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="312" y="378" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="352" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="392" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="432" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="472" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="512" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="552" y="378" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="592" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="632" y="378" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="700" y="378">1, 1, 5, 1, 2</text>
<text class="t-head" x="40" y="406" style="fill:var(--era-7)">tea</text>
<text class="t-item" x="272" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="312" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="352" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="392" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="432" y="406" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="472" y="406" text-anchor="middle" style="font-weight:700;fill:var(--era-7)">1</text>
<text class="t-item" x="512" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="552" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="592" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="632" y="406" text-anchor="middle" style="fill:var(--muted)">0</text>
<text class="t-item" x="700" y="406">4, 2, 4</text>
</svg>
</figure>

### Sort order

| Point | Detail |
|---|---|
| **Insertion order is simplest** | A new row is just appended to every column |
| **Sort whole rows, not columns** | Sorting each column on its own would lose which values belong to the same row. Rows are sorted together, then stored by column. |
| **First sort key** | Chosen from common queries, e.g. `date_key`, so a "last month" query scans only last month's rows |
| **Second sort key** | Orders rows that tie on the first, e.g. `product_key`, grouping one product's sales on one day |
| **Compression bonus** | The first sort key ends up in **long runs** of repeated values, so RLE can shrink billions of rows to a few KB. Later sort keys are more jumbled and compress less. |
{: .wrap-first}

### Writing to column storage

- Warehouse writes are mostly **bulk imports**, often via ETL. Inserting one row into the middle of a sorted, compressed table would mean rewriting every column from that point on; a **bulk write amortises** that cost.
- So writes go **log-structured style**: first into a **row-oriented, sorted, in-memory store**; when enough pile up, they're merged with the column files and written as **new files in bulk**. Old files stay immutable, which suits **object storage**.
- Queries read both the on-disk columns and the recent in-memory writes and combine them, so analysts see inserts, updates and deletes **immediately**. Snowflake, Vertica, Pinot and Druid all work this way.

<div class="hook" markdown="1">
**Analytics reads few columns from many rows, so store by column.** Repetition compresses (bitmaps, run lengths); sort by the column you filter on most; batch writes through an in-memory store.
</div>

<div class="interview" markdown="1">
Don't confuse **column-oriented** with **wide-column**. Bigtable, HBase and Accumulo (the wide-column or "column-family" model) keep each row's values together, so they are row-oriented despite the name. Interviewers like this trap.
</div>

## 8. Query execution, materialised views and data cubes
{: .era-8}

### Making the CPU fast too

A query is split into a **query plan** of stages called **operators**, possibly spread over machines; the planner chooses which operators, in what order, and where each runs. When scanning millions of rows, CPU time matters as much as disk reads. An operator that behaves like an **interpreter** (checking, for every row, a data structure that describes the query) is too slow. Two faster approaches are used in practice:

| Approach | How it works |
|---|---|
| **Query compilation** | Generate code for this specific query (loop over rows, compare, copy matches to an output buffer), compile it to machine code (often with **LLVM**), and run it over the column data in memory. Like the **JIT** compilation in the JVM. |
| **Vectorised processing** | Still interpreted, but each built-in operator processes **a batch of column values** at once. E.g. "equals" on the `product` column returns a **bitmap**; "equals" on `store` returns another; a bitwise **AND** combines them. |
{: .wrap-first}

| | Query compilation | Vectorised processing |
|---|---|---|
| **Per query** | Generates and compiles new code | Reuses fixed, pre-built operators |
| **Unit of work** | Row by row, in compiled code | A batch of values from one column |
{: .wrap-first}

Both exploit how modern CPUs work:

| Technique | Why |
|---|---|
| **Sequential memory access** | Fewer CPU cache misses than jumping around |
| **Tight inner loops** | Few instructions, no function calls: the instruction pipeline stays busy and **branch mispredictions** are rare |
| **Parallelism** | Multiple threads, and **SIMD** (single instruction, multiple data) instructions |
| **Work on compressed data** | Skip decoding into a separate in-memory form: no extra allocation or copying |
{: .wrap-first}

### Materialised views

| Term | What it means |
|---|---|
| **Virtual view** | A saved query; reading it just expands and runs the query |
| **Materialised view** | An **actual copy of the query's results**, on disk. It must be updated when the data changes (some databases do this automatically; **Materialize** specialises in it; more in Chapter 12). More work on writes, faster repeated reads. |
| **Materialised aggregates** | A materialised view of aggregates many queries use (COUNT, SUM, AVG, MIN, MAX), so they aren't recomputed from raw data every time |
| **Data cube** (OLAP cube) | A materialised grid of **aggregates** (SUM, COUNT, AVG…) grouped by dimensions: e.g. sales per date × product, plus totals along each row and column. Real cubes have more dimensions (date, product, store, promotion, customer), but the idea is the same. |
{: .wrap-first}

A two-dimensional slice of a cube for the coffee chain: cups sold (the SUM of `quantity`) by date and drink.

| Cups sold | Latte | Mocha | Tea | **All drinks** |
|---|---|---|---|---|
| **Mon 2 Mar** | 120 | 45 | 30 | **195** |
| **Tue 3 Mar** | 110 | 50 | 35 | **195** |
| **Wed 4 Mar** | 135 | 40 | 25 | **200** |
| **All dates** | **365** | **135** | **90** | **590** |
{: .wrap-first}

- Each inner cell is the total for one **date + drink** combination, computed once and stored.
- The **All drinks** column sums each row: sales **by date, whatever the drink**. The **All dates** row sums each column: sales **by drink, whatever the date**. Each total has **one dimension summed away**.
- A real fact table has more dimensions (date, drink, store, promotion, customer), so the cube becomes a **hypercube**, but it is summarised the same way, one dimension at a time. "Lattes sold in all of March" is then one lookup.

| Data cube strength | Data cube weakness |
|---|---|
| Common queries are **precomputed**: "total sales per store yesterday" is a lookup, not a scan of millions of rows | **Less flexible**: you can't ask about anything that isn't a dimension (e.g. the share of sales from items over £100, if price isn't a dimension). So warehouses keep the raw data and use cubes only as a speed-up. |
{: .wrap-first}

<div class="hook" markdown="1">
**Compile the query, or vectorise it in batches; either way, keep loops tight and memory access sequential.** Cubes precompute the common answers but can't answer what they didn't anticipate.
</div>

## 9. Multidimensional, full-text and vector indexes
{: .era-9}

### Multi-column and spatial indexes

| Term | What it means |
|---|---|
| **Concatenated index** | Several columns joined into one key, in a set order, like a phone book sorted by (surname, first name). Finds a surname, or a surname + first name; **useless for first name alone**. |
| **Multidimensional index** | Queries **several columns at once**, essential for map searches (latitude **and** longitude in a box) |
| **Space-filling curve** | Turn a 2D location into one number, then use an ordinary B-tree |
| **R-tree / Bkd-tree** | Specialised spatial indexes that put **nearby points in the same subtree**. PostGIS builds R-trees on PostgreSQL's **GiST** facility. |
| **Grids** | Regular grids of triangles, squares or hexagons also work |
{: .wrap-first}

```sql
-- Cafés visible on a map of central Manchester: a 2D range query.
-- A concatenated (lat, lng) index gives every café in a band of latitude
-- at ANY longitude, or vice versa. A spatial index narrows both at once.
SELECT * FROM cafes
WHERE lat BETWEEN 53.474 AND 53.486
  AND lng BETWEEN -2.252 AND -2.230;
```

Not just maps: a 3D (red, green, blue) index to find products by colour range, or (date, temperature) to find days in a year between 25 °C and 30 °C without scanning the whole year.

### Full-text search

| Term | What it means |
|---|---|
| **Full-text search** | Find documents by keywords anywhere in their text. The hard language problems (splitting words in languages written without spaces, typos, word forms, synonyms) are beyond the book. |
| **As a multidimensional query** | Every possible word (**term**) is a dimension with 1 if a document contains it. "red apples" = 1 in *red* **and** 1 in *apples*. |
| **Inverted index** | Key = term, value = the **postings list** of IDs of documents containing it. With sequential IDs, it can be a **sparse bitmap**, so "both terms" is a bitwise AND, just like a warehouse query. |
| **Lucene** (inside Elasticsearch and Solr) | Keeps term → postings in **SSTable-like sorted files**, merged in the background, LSM-style. PostgreSQL's **GIN** index also uses postings lists, for text and for values inside JSON. |
| **n-grams** | Index every substring of length *n*: the **trigrams** of `kettle` are `ket ett ttl tle`. Lets you search any substring of 3+ characters, even regular expressions, but the index is **large**. |
| **Edit distance** | Typo tolerance: distance 1 = one letter added, removed or changed. Lucene stores its terms as a trie-like **finite state automaton** and turns it into a **Levenshtein automaton** to find words within a given distance. |
{: .wrap-first}

### Vector embeddings and semantic search

**Semantic search** looks for **meaning**, not words: a help page called "Changing your delivery address" should match "I've moved house". It matters for AI applications such as **retrieval-augmented generation (RAG)**, which feeds search results into an LLM's answer.

| Term | What it means |
|---|---|
| **Embedding model** | Turns a document (often using an LLM) into a **vector embedding**: an array of floating-point numbers, a **point in a multidimensional space**. Similar meanings land close together. |
| **Dimensions** | Real embeddings often have **over 1,000** numbers. Individual numbers don't mean anything you can read. |
| **Cosine similarity** | Closeness measured by the **angle** between two vectors |
| **Euclidean distance** | Closeness measured as the **straight-line distance** between two points |
| **Models** | Early ones (Word2Vec, BERT, GPT) were text-only neural networks; later ones covered images, audio and video, and today's are **multimodal**: one model, several kinds of input |
| **Query time** | The user's query (plus context such as their location) is embedded too, then a **vector index** finds the documents with the nearest vectors |
{: .wrap-first}

Toy example with 3 numbers: "bread recipes" [0.71, 0.52, 0.12] sits near "baking tips" [0.66, 0.58, 0.20] and far from "tax returns" [−0.40, 0.08, 0.91].

R-trees break down with this many dimensions, so vector indexes are specialised:

| Index | How it works | Trade-off |
|---|---|---|
| **Flat** | Store vectors as they are; compare the query with **every** vector | **Exact** but slow |
| **IVF** (inverted file) | Cluster the space into partitions around **centroids**; compare only within the nearest partitions. **Probes** = how many partitions to check. | Faster but **approximate**: a close match can sit just over a partition boundary. More probes → more accurate, slower. |
| **HNSW** (Hierarchical Navigable Small World) | Several **layers of proximity graphs**, sparse at the top, dense at the bottom. Find the nearest node on the top layer, drop to the same node below, keep walking closer, down to the last layer. | Fast, **approximate** |
{: .wrap-first}

Facebook's **Faiss** library has several variants of each; PostgreSQL's **pgvector** supports both IVF and HNSW.

<figure class="diagram">
<svg viewBox="0 0 1000 380" role="img" aria-labelledby="c4d5-title c4d5-desc">
<title id="c4d5-title">Three kinds of vector index</title>
<desc id="c4d5-desc">Three panels showing the same idea: finding the stored vectors nearest to a query vector, drawn as a star. Flat: the query is compared with every stored point, which is exact but slow. IVF: the points are grouped into four partitions, each around a centroid; with one probe, only the partition whose centroid is nearest the query is searched. That is faster but approximate, because a close point just across a boundary can be missed. HNSW: three stacked layers. The top layer has 3 nodes, the middle 6, the bottom all of them. The search finds the closest node on the top layer, drops down to the same node on the next layer, moves to closer neighbours there, and repeats until it reaches the nearest node on the bottom layer. Also approximate.</desc>
<defs><marker id="c4d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Finding the nearest vectors: flat, IVF, HNSW</text>
<rect class="box-soft" x="24" y="52" width="296" height="250" rx="12"/>
<text class="t-cap" x="44" y="80">FLAT · EXACT, SLOW</text>
<g style="stroke:#c9ced6;stroke-width:1">
<path d="M172 180L70 120"/><path d="M172 180L120 250"/><path d="M172 180L250 110"/><path d="M172 180L290 200"/><path d="M172 180L80 200"/><path d="M172 180L220 260"/><path d="M172 180L150 110"/><path d="M172 180L205 185"/>
</g>
<g style="fill:var(--muted)"><circle cx="70" cy="120" r="5"/><circle cx="120" cy="250" r="5"/><circle cx="250" cy="110" r="5"/><circle cx="290" cy="200" r="5"/><circle cx="80" cy="200" r="5"/><circle cx="220" cy="260" r="5"/><circle cx="150" cy="110" r="5"/></g>
<circle cx="205" cy="185" r="6" style="fill:var(--era-9)"/>
<text x="172" y="187" text-anchor="middle" style="font-size:20px;fill:var(--era-9)">★</text>
<text class="t-sub" x="44" y="290">Measure the distance to every vector.</text>
<rect class="box-soft" x="352" y="52" width="296" height="250" rx="12"/>
<text class="t-cap" x="372" y="80">IVF · PARTITIONS, APPROXIMATE</text>
<path d="M500 92V268M368 180H632" style="stroke:var(--line);stroke-width:1.5;stroke-dasharray:5 4"/>
<rect x="502" y="94" width="128" height="84" style="fill:color-mix(in srgb, var(--era-9) 10%, #fff)"/>
<g style="fill:var(--muted)"><circle cx="400" cy="120" r="5"/><circle cx="450" cy="150" r="5"/><circle cx="420" cy="230" r="5"/><circle cx="470" cy="250" r="5"/><circle cx="590" cy="230" r="5"/><circle cx="540" cy="250" r="5"/><circle cx="520" cy="120" r="5"/></g>
<circle cx="490" cy="168" r="6" style="fill:#fff;stroke:var(--era-9);stroke-width:2"/>
<circle cx="580" cy="150" r="6" style="fill:var(--era-9)"/>
<g style="fill:none;stroke:var(--text);stroke-width:1.5"><path d="M418 135l8 8m0 -8l-8 8"/><path d="M578 114l8 8m0 -8l-8 8"/><path d="M428 232l8 8m0 -8l-8 8"/><path d="M558 232l8 8m0 -8l-8 8"/></g>
<text x="522" y="167" text-anchor="middle" style="font-size:20px;fill:var(--era-9)">★</text>
<text class="t-sub" x="372" y="290">1 probe: search only the shaded cell.</text>
<text class="t-sub" x="494" y="200" text-anchor="end" style="font-size:11px">true nearest, missed:</text>
<text class="t-sub" x="494" y="214" text-anchor="end" style="font-size:11px">just over the line</text>
<rect class="box-soft" x="680" y="52" width="296" height="250" rx="12"/>
<text class="t-cap" x="700" y="80">HNSW · LAYERS, APPROXIMATE</text>
<text class="t-cap" x="700" y="112">TOP</text>
<path d="M740 116H960" style="stroke:var(--line)"/>
<g style="fill:var(--muted)"><circle cx="760" cy="116" r="5"/><circle cx="860" cy="116" r="5"/><circle cx="940" cy="116" r="5"/></g>
<text class="t-cap" x="700" y="172">MID</text>
<path d="M740 176H960" style="stroke:var(--line)"/>
<g style="fill:var(--muted)"><circle cx="760" cy="176" r="5"/><circle cx="800" cy="176" r="5"/><circle cx="860" cy="176" r="5"/><circle cx="890" cy="176" r="5"/><circle cx="915" cy="176" r="5"/><circle cx="940" cy="176" r="5"/></g>
<text class="t-cap" x="700" y="232">ALL</text>
<path d="M740 236H960" style="stroke:var(--line)"/>
<g style="fill:var(--muted)"><circle cx="750" cy="236" r="4"/><circle cx="770" cy="236" r="4"/><circle cx="790" cy="236" r="4"/><circle cx="810" cy="236" r="4"/><circle cx="830" cy="236" r="4"/><circle cx="850" cy="236" r="4"/><circle cx="870" cy="236" r="4"/><circle cx="890" cy="236" r="4"/><circle cx="910" cy="236" r="4"/><circle cx="930" cy="236" r="4"/><circle cx="950" cy="236" r="4"/></g>
<path class="wire" d="M860 122V168" marker-end="url(#c4d5-arrow)" style="stroke:var(--era-9)"/>
<path class="wire" d="M864 172Q878 160 886 170" marker-end="url(#c4d5-arrow)" style="stroke:var(--era-9)"/>
<path class="wire" d="M890 182V228" marker-end="url(#c4d5-arrow)" style="stroke:var(--era-9)"/>
<path class="wire" d="M894 232Q902 222 906 230" marker-end="url(#c4d5-arrow)" style="stroke:var(--era-9)"/>
<circle cx="910" cy="236" r="6" style="fill:var(--era-9)"/>
<text class="t-sub" x="700" y="272">Start sparse, step closer,</text>
<text class="t-sub" x="700" y="290">drop a layer, repeat.</text>
<text class="t-sub" x="24" y="336">★ = query vector · filled dot = nearest match found · hollow dot = true nearest that IVF missed · ✕ = IVF centroid</text>
<text class="t-sub" x="24" y="360">IVF and HNSW trade a little accuracy for a lot of speed; Faiss and pgvector support both.</text>
</svg>
</figure>

<div class="hook" markdown="1">
**Concatenated index: one column after another. Spatial index: several at once. Inverted index: term → documents. Vector index: meaning → nearest neighbours.**
</div>

<div class="interview" markdown="1">
In a RAG or semantic-search design, say which vector index you'd use and why: HNSW for low-latency queries with memory to spare, IVF when memory is tighter, with probes tuned for recall vs speed. Many teams combine it with a keyword (inverted) index for exact terms such as product codes.
</div>

## 10. Summary
{: .era-10}

| Workload | What it needs | Storage answer |
|---|---|---|
| **OLTP** | Many small requests, each touching a few records by primary or secondary key, answered fast | **Ordered key → record indexes** that also support range queries |
| **Analytics** | Complex reads scanning huge numbers of records | **Column storage + compression** to read less from disk; **compiled or vectorised execution** to spend less CPU |
{: .wrap-first}

| OLTP school | How it works | Examples | Strength |
|---|---|---|---|
| **Log-structured** | Append to files and delete obsolete files; **never modify** a written file | SSTables, LSM-trees, RocksDB, Cassandra, HBase, ScyllaDB, Lucene | **High write throughput** |
| **Update-in-place** | The disk is a set of **fixed-size pages, overwritten** in place | B-trees: every major relational database and many others | **Reads**: higher throughput, lower response times |
{: .wrap-first}

- **Indexes for several conditions at once:** multidimensional (R-trees for map searches) and full-text (several keywords in one text).
- **Vector databases** support semantic search over text and other media, comparing high-dimensional vectors for similarity.
- **Why it matters to an application developer:** you can pick the engine that fits the workload, picture what turning a tuning knob up or down will do, and read your database's documentation with the right vocabulary.

<div class="hook" markdown="1">
**OLTP: logs that merge or pages that split. Analytics: columns that compress. Search: postings lists and vectors.**
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Log (storage) vs application log | An append-only sequence of records, possibly binary, used inside the database **vs** human-readable text describing what an app did |
| Index vs primary data | A derived structure that only changes query speed **vs** the data itself |
| Memtable vs recovery log | The sorted in-memory structure reads use **vs** an unsorted file on disk used only to rebuild it after a crash |
| SSTable vs segment | The sorted file format **vs** one such file in the LSM cascade |
| Sparse index vs dense hash map | The first key of each block **vs** every key, which must all fit in memory |
| Tombstone vs deleting in place | A deletion record that merges later honour **vs** removing the data where it sits (B-tree style) |
| Bloom filter "no" vs "yes" | **Definitely** absent **vs** **probably** present (a false positive is possible) |
| Size-tiered vs leveled compaction | Merge small into ever-larger files (write-heavy) **vs** fixed-size files in key-ranged levels (read-heavy, less disk) |
| LSM segment vs B-tree page | Variable-size, several MB, written once **vs** fixed-size, a few KiB, overwritten |
| WAL vs copy-on-write | Log the change first, then overwrite the page **vs** write a new page and new parents, never overwrite |
| Orphan page vs torn page | A page no parent points to after a crashed split **vs** a single page left half-written |
| Random vs sequential writes | Small scattered writes (B-tree) **vs** fewer, larger writes (LSM) |
| SSD page vs SSD block | Unit of reading and writing (~4 KiB) **vs** unit of erasing (~512 KiB) |
| Clustered index vs heap file | Rows stored inside the index **vs** rows stored separately, in no order, with indexes pointing at them |
| Covering index vs clustered index | Carries *some* columns to answer certain queries alone **vs** carries the whole row |
| Column-oriented vs wide-column | Each column stored separately (analytics) **vs** column families where a row's values stay together (Bigtable, HBase: row-oriented) |
| Virtual vs materialised view | A saved query, run on read **vs** stored results that must be kept up to date |
| Query compilation vs vectorised processing | Generate and compile code per query **vs** interpret with pre-built operators over batches |
| Vectorised processing vs vector embedding | A batch of column values processed together **vs** an array of floats placing a document in "meaning space" |
| Concatenated vs multidimensional index | Sorted by column A, then B (A alone works, B alone doesn't) **vs** narrows several columns at once |
| Storage format vs table format vs catalog | How rows become bytes in a file (Parquet) **vs** which files form a table (Iceberg) **vs** which tables exist (Unity Catalog) |
| Flat vs IVF vs HNSW | Compare with everything (exact) **vs** search nearby partitions **vs** walk down layered graphs (both approximate) |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why does every index slow down writes? | Each write must also update every index, and nothing is cheaper than a plain append. |
| Why don't databases index every column by default? | Each index costs disk space and write speed; you pick indexes to match the queries you actually run. |
| Name two problems with an in-memory hash map over a log. | Any two of: all keys must fit in RAM; slow restarts (rebuild by scanning); disk fills with old values; no efficient range queries. |
| How does a sparse index find a key it doesn't list? | Keys are sorted, so it finds the block whose first key comes just before, seeks there and scans a few KB. |
| What are the steps of an LSM write? | Append to the recovery log, insert into the memtable; when it reaches a few MB, flush it as a new sorted, immutable SSTable segment. |
| In what order does an LSM read check its data? | Memtable first, then segments from newest to oldest; the first hit wins. |
| How is a key deleted in an LSM-tree? | By writing a tombstone; merges discard older values, and the tombstone itself goes once it reaches the oldest segment. |
| What can a Bloom filter tell you for certain? | That a key is definitely not in the segment (a 0 bit). "All 1s" only means probably present. |
| Bloom filter rule of thumb? | About 10 bits per key for a 1% false-positive rate; each extra 5 bits per key cuts it tenfold. |
| Size-tiered or leveled compaction for a read-heavy workload? | Leveled: fewer SSTables to check per lookup, and less disk space. |
| What happens when a B-tree page is full? | It splits into two half-full pages, and the parent gets a new boundary key (possibly splitting up to a new root). |
| How much can a 4-level B-tree hold? | With 4 KiB pages and a branching factor of 500, up to 250 TB. |
| What is a write-ahead log for? | Every change is logged before pages are modified, so a crash mid-split can be recovered to a consistent tree. |
| Why are range queries cheaper on a B-tree than on an LSM-tree? | The B-tree reads one sorted structure; LSM must merge scans of every segment, and Bloom filters can't help with ranges. |
| Why do random writes hurt SSDs? | Flash erases whole blocks, so blocks with mixed valid and stale pages need garbage collection: lost bandwidth and extra wear. |
| What is write amplification? | Bytes actually written to disk divided by the bytes a plain append-only log would write. |
| Why must write benchmarks on an LSM-tree run for a long time? | An empty tree has no compaction yet; as data grows, compaction competes for disk bandwidth. |
| Clustered vs covering index? | Clustered stores the whole row in the index; covering stores just enough extra columns to answer some queries from the index alone. |
| Why are in-memory databases fast? | Mainly because they skip encoding data into on-disk structures, not because they avoid disk reads (the OS cache does that anyway). |
| Why is columnar storage good for analytics? | Queries touch a few of 100+ columns across many rows, so reading only those columns saves most of the I/O. |
| How is `product = 30 AND store = 3` answered with bitmaps? | Bitwise AND of the two bitmaps; bit k is row k in every column. |
| Why does the first sort key compress best? | Sorting puts its repeated values into long runs, which run-length encoding shrinks to almost nothing. |
| How do column stores handle a stream of small writes? | Buffer them in a sorted in-memory row store, then merge into new column files in bulk; queries read both. |
| What can't a data cube answer? | Anything about an attribute that isn't one of its dimensions, e.g. sales of items over a price threshold. |
| Why is a (lat, lng) concatenated index bad for a map box? | It narrows only one dimension at a time; a spatial index (R-tree) narrows both together. |
| What is an inverted index? | Term → postings list of the documents containing it; AND two lists (or bitmaps) to find documents with both terms. |
| What do IVF probes control? | How many partitions are searched: more probes, more accurate but slower. |
{: .wrap-first}

## Where Chapter 4 points next
{: .era-none}

| Idea from Chapter 4 | Chapter |
|---|---|
| Spreading a database across many machines | 6. Replication and 7. Sharding |
| Durability and crash recovery; copy-on-write B-trees and snapshot isolation | 8. Transactions |
| Keeping materialised views up to date | 12. Stream Processing |
{: .wrap-first}
