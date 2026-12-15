---
layout: default
title: "Chapter 3: Data models and query languages"
description: "Cheat sheet for DDIA 2nd edition, Chapter 3: relational vs document models, normalisation and joins, star and snowflake schemas, graph models with Cypher, SPARQL, Datalog and GraphQL, event sourcing and CQRS, and DataFrames."
permalink: /data-models/
chapter: 3
nav_title: Data models
---

# Chapter 3: Data models and query languages

<p class="lead">The shape you give your data decides which questions are easy to ask. This chapter compares the relational, document and graph models, plus event sourcing and DataFrames, and the query languages that go with them. The deciding factor again and again is how your records relate to each other.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 3 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 2 of the 1st edition (2017). Star and snowflake schemas used to be in the storage chapter, and event sourcing in the stream chapters. GraphQL, DataFrames and "one big table" are new. The 1st edition's MapReduce querying section is gone.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the code samples use their own examples rather than the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Layers of data models
{: .era-1}

Data models may be the most important part of building software: they shape not only how the code is written but how we **think about the problem**. Most software is built as a **stack of data models**. Each layer is expressed in terms of the one below and hides that layer's complexity, so different groups of people (database engineers and application developers, say) can work together.

| Layer | What it means |
|---|---|
| **Application** | Objects, data structures and APIs modelling the real world: people, organisations, goods, payments, sensors |
| **General-purpose data model** | How you store those structures: JSON or XML documents, relational tables, or a graph of vertices and edges. **This chapter.** |
| **Storage engine** | How the database represents documents, rows or graphs as bytes in memory, on disk or on the network, so they can be queried. **Chapter 4.** |
| **Hardware** | How bytes become electrical currents, pulses of light or magnetic fields |
{: .wrap-first}

### Declarative query languages

| Term | What it means |
|---|---|
| **Declarative** (SQL, Cypher, SPARQL, Datalog) | You describe the *result* you want: what conditions it must meet and how to sort, group or aggregate it. Not *how* to compute it. |
| **Imperative** (most programming languages, e.g. Python, Java) | You write the algorithm: which operations, in which order |
| **Query optimiser** | The part of the database that decides which indexes, which join algorithms and what order to use for a declarative query |
{: .wrap-first}

Why declarative wins for databases:

- **Shorter and easier to write** than an explicit algorithm.
- **It hides the engine's implementation**, so the database can get faster (new indexes, new join methods) without anyone changing their queries.
- **Parallelism for free**: the database can split one query across many CPU cores and machines. Doing that by hand in your own algorithm would be a lot of work.

<div class="hook" markdown="1">
Each layer hides the one beneath it. Declarative queries say **what**, and leave the **how** to the optimiser.
</div>

## 2. Relational vs document models
{: .era-2}

### A short history

| Period | What happened |
|---|---|
| **1970** | Edgar Codd proposes the **relational model**: data in *relations* (SQL calls them *tables*), each an unordered collection of *tuples* (*rows*). Many doubted it could be made efficient. |
| **1970s–early 1980s** | The main rivals are the **network model** and the **hierarchical model**. Relational wins. |
| **Mid-1980s** | Relational databases (**RDBMSs**) and **SQL** become the default for structured data, and business analytics is still dominated by them today |
| **Late 1980s–early 1990s** | **Object databases** come and go (not to be confused with today's cloud *object storage* for large files) |
| **Early 2000s** | **XML databases** appear; adoption stays niche |
| **2010s** | **NoSQL**: not one technology but a loose set of ideas: new data models, schema flexibility, scalability, open-source licensing. **NewSQL** promises NoSQL-style scaling with relational data models and transactions. Both labels fade as their ideas become mainstream. |
| **Today** | SQL has absorbed its rivals' ideas, adding XML, JSON and graph support. NoSQL's lasting legacy is the **document model** (usually JSON), popularised by MongoDB and Couchbase and now supported by most relational databases. |
{: .wrap-first}

Every challenger was hyped in its day, and none displaced the relational model.

### The object-relational mismatch

| Term | What it means |
|---|---|
| **Impedance mismatch** | The awkward translation layer between objects in application code and tables, rows and columns in the database. Borrowed from electronics, where mismatched input and output impedances between two circuits waste power and cause signal reflections. |
| **ORM** (object-relational mapping, e.g. ActiveRecord, Hibernate) | A framework that generates much of the boilerplate for that translation |
| **N+1 query problem** | One query fetches N items (say, comments, each holding an author ID), then the ORM runs a separate query per item to fetch the author: N+1 round trips instead of one join in the database. The fix is to tell the ORM to fetch authors together with the comments. |
{: .wrap-first}

| ORM drawback | Why |
|---|---|
| Leaky abstraction | ORMs are complex and can't fully hide the differences, so developers still think about both models |
| Relational schema still matters | ORMs serve OLTP app code, but data engineers building analytics work directly with the tables |
| Narrow support | Many ORMs only handle relational OLTP databases, not search engines, graph databases or other NoSQL systems |
| Generated schemas can be poor | Awkward for anyone querying the tables directly, and possibly inefficient. Customising them can cost more than the ORM saves. |
| Easy to write slow queries | The N+1 problem above |
{: .wrap-first}

| ORM benefit | Why |
|---|---|
| Less boilerplate | Some translation is unavoidable for relational data. The ORM handles the simple, repetitive cases; complex queries can still be hand-written. |
| Caching | Some ORMs cache query results, reducing database load |
| Admin help | Schema migrations and other administrative tasks |
{: .wrap-first}

### Documents fit one-to-many trees

Take a résumé or professional profile. Name and headline appear once per person. Jobs, education and contact details appear **many times per person**: a **one-to-many** relationship.

| Approach | How it works |
|---|---|
| **Relational** | A `users` table plus separate `positions`, `education` and `contact_info` tables, each with a foreign key to `users`. Fetching a profile means several queries or a messy multi-way join. |
| **Document** | One JSON document per profile with nested arrays. The one-to-many relationships form a **tree**, and the document makes that tree explicit. All the data is in one place, so the fetch is simpler and faster (**locality**). |
{: .wrap-first}

- Many developers feel JSON **narrows the impedance mismatch**, because it looks like the objects in their code. Its lack of a schema is often listed as a plus (see section 6), though JSON as an encoding has its own problems (Chapter 5).
- One-to-many is sometimes called **one-to-few**: a résumé has only a handful of jobs. If the "many" is genuinely huge, like thousands of comments on a celebrity's post, embedding them all makes the document unwieldy, and separate rows are better.

<div class="hook" markdown="1">
**Tree-shaped and read together → document. Lots of cross-references → relational.** The ORM tries to paper over the gap between objects and tables, and N+1 is what leaks through.
</div>

## 3. Normalisation, denormalisation and joins
{: .era-3}

Should a profile store its region as the text `"Greater Manchester, England"` or as an ID like `region_id: 4417` pointing to a standard list? An ID with a standard list (chosen from a drop-down or autocomplete) gives you:

| Benefit of an ID | Example |
|---|---|
| Consistent spelling and style | Every profile says the same thing for the same place |
| No ambiguity | Two places with the same name (there is more than one Newport) |
| Easy updates | The name lives in one place, so renaming a city is one change |
| Localisation | The list can be translated, so viewers see the region in their own language |
| Better search | The list can record that a city is in a wider area, so a search for that area finds it |
{: .wrap-first}

| Term | What it means |
|---|---|
| **Normalised** | Human-meaningful information is stored **once**; everything else refers to it by an ID, which means nothing outside the database and so **never needs to change** |
| **Denormalised** | The human-meaningful text is **copied** into every record that uses it. If it changes, every copy must be found and updated: more code, more writes, more disk, and a risk of copies disagreeing. |
| **Join** | How a relational database resolves an ID back into readable data at query time |
| **Join in application code** | When the database has weak or no join support: fetch the document, read the ID, then query again for the referenced document. MongoDB can also join inside an aggregation pipeline with **`$lookup`**. |
{: .wrap-first}

### The trade-off

| | Normalised | Denormalised |
|---|---|---|
| **Writes** | Faster: one copy to update | Slower: every copy to update, more disk |
| **Reads** | Slower: needs joins | Faster: fewer joins |
| **Consistency** | Easy: nothing to keep in step | You need a process to update redundant copies, and a plan for crashes halfway through: atomic transactions (Chapter 8), though **not every database can update several documents atomically**, or stream processing (Chapter 12) |
| **Typical home** | OLTP, where both reads and updates must be fast; small and medium systems, where joins are affordable | Analytics, where updates come in bulk and read speed dominates; very large systems where joins get expensive |
{: .wrap-first}

- A useful way to think about it: **denormalised data is a kind of derived data** (Chapter 1), so it needs a process to keep it up to date.
- Document databases can hold either, but are associated with denormalisation: JSON makes extra copies easy, and weak join support makes normalising inconvenient.

### Back to the home timeline (Chapter 2)

- The **materialised timeline** is a cache of the result of joining posts with follows, and the fan-out process is what keeps that denormalised copy consistent.
- But X's real timelines store only **IDs**: the post ID, the poster's ID and a little extra to mark reposts and replies. Like counts, usernames and profile photos change often, sometimes many times a second, and copying them in would also cost a lot of storage.
- So every read still does two lookups: post ID → content and statistics, poster ID → profile. Looking up readable data by ID like this is called **hydrating** the IDs. It is a join done in application code.
- Hydration **scales well**: it parallelises easily, and its cost doesn't depend on how many accounts you follow or how many followers you have. Joins at read time are not automatically a scaling problem.
- The best design often **denormalises some fields and normalises others**. Decide per field, based on how often it changes and what reads and writes cost (outliers such as celebrity accounts may dominate).

<div class="hook" markdown="1">
**Normalise: write once, join on read. Denormalise: copy on write, read fast.** Neither is good or bad. X caches the *IDs* and hydrates the rest.
</div>

<div class="interview" markdown="1">
Whenever you propose denormalising, say who keeps the copies in step (a fan-out worker, a stream consumer, a transaction) and what readers see while the copies lag. That is the follow-up question that usually comes next.
</div>

## 4. One-to-many, many-to-one, many-to-many
{: .era-4}

**Where many-to-many comes from.** A profile that stores each employer as plain text (`"organisation": "Acme Ltd"`) is denormalised: many profiles repeat the same name, with nothing linking them. Now suppose each employer should also show its logo. Either copy the logo URL into every profile that mentions the company (self-contained, but changing the logo means finding every copy), or make the company **an entity of its own**, with its name, logo and other details stored once, and have each profile reference it by ID. Choose the second, and people and companies are now linked **many-to-many**.

| Relationship | Example | Natural fit |
|---|---|---|
| **One-to-many** (one-to-few) | One person has several jobs; each job entry belongs to one person | Nest it inside a document |
| **Many-to-one** | Many people live in one region (each person in one region at a time) | Reference by ID: normalised |
| **Many-to-many** | A person worked at several organisations; an organisation has many past and present staff | A **join table** (also called an **associative table**): each row links one user ID to one organisation ID |
{: .wrap-first}

- Many-to-one and many-to-many **don't fit inside one self-contained document**. In a document model, the person's own data forms one document, and organisations and schools become *references* to other documents.
- Many-to-many usually needs querying **in both directions**: where did this person work, and who worked here?
  - **Store references on both sides**: the person lists organisation IDs and the organisation lists person IDs. This is denormalised, and the two sides can drift apart.
  - **Store the link once and add secondary indexes** (Chapter 4) on both columns of the join table, `user_id` and `org_id`. Many document databases and relational databases with JSON support can also index a field *inside* an array, such as each `org_id` in a person's `positions` list.

<figure class="diagram">
<svg viewBox="0 0 1000 380" role="img" aria-labelledby="c3d1-title c3d1-desc">
<title id="c3d1-title">Which data model fits depends on how connected the data is</title>
<desc id="c3d1-desc">Three panels from left to right, with an arrow underneath labelled "more links between records". Left, tree, one-to-many: a profile with nested lists of jobs, schools and contact details, which suits the document model because it is self-contained and loaded in one go. Middle, references, many-to-many: a users table and an organisations table linked by a positions join table holding user_id and org_id, which suits the relational model with IDs, joins and indexes on both sides. Right, web, anything to anything: vertices Asha, Leeds, UK and Meetup connected by labelled edges LIVES_IN, WITHIN and ATTENDED, which suits the graph model because queries follow paths of any length.</desc>
<defs><marker id="c3d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">How connected is the data? That picks the model.</text>
<rect class="box-soft" x="24" y="52" width="296" height="258" rx="12"/>
<text class="t-cap" x="44" y="80">TREE · ONE-TO-MANY</text>
<rect class="box" x="44" y="96" width="256" height="40" rx="8"/>
<text class="t-head" x="172" y="122" text-anchor="middle">Profile #251</text>
<path class="wire" d="M83 136V168"/>
<path class="wire" d="M172 136V168"/>
<path class="wire" d="M261 136V168"/>
<rect class="box" x="44" y="168" width="78" height="34" rx="6"/>
<text class="t-sub" x="83" y="190" text-anchor="middle">jobs [ ]</text>
<rect class="box" x="133" y="168" width="78" height="34" rx="6"/>
<text class="t-sub" x="172" y="190" text-anchor="middle">schools [ ]</text>
<rect class="box" x="222" y="168" width="78" height="34" rx="6"/>
<text class="t-sub" x="261" y="190" text-anchor="middle">contact</text>
<text class="t-head" x="44" y="238" style="fill:var(--era-4)">Document model</text>
<text class="t-sub" x="44" y="260">One self-contained document,</text>
<text class="t-sub" x="44" y="278">loaded in one go. A huge child</text>
<text class="t-sub" x="44" y="296">list is better split out.</text>
<rect class="box-soft" x="352" y="52" width="296" height="258" rx="12"/>
<text class="t-cap" x="372" y="80">REFERENCES · MANY-TO-MANY</text>
<rect class="box" x="372" y="110" width="64" height="34" rx="6"/>
<text class="t-sub" x="404" y="132" text-anchor="middle">users</text>
<rect x="452" y="104" width="96" height="46" rx="6" style="fill:color-mix(in srgb, var(--era-4) 12%, #fff);stroke:var(--era-4);stroke-width:1.5"/>
<text class="t-sub" x="500" y="124" text-anchor="middle" style="fill:var(--text)">positions</text>
<text class="t-sub" x="500" y="142" text-anchor="middle">join table</text>
<rect class="box" x="564" y="110" width="64" height="34" rx="6"/>
<text class="t-sub" x="596" y="132" text-anchor="middle">orgs</text>
<path class="wire" d="M436 127H452"/>
<path class="wire" d="M548 127H564"/>
<text class="t-sub" x="500" y="178" text-anchor="middle">user_id · org_id</text>
<text class="t-sub" x="500" y="198" text-anchor="middle">(indexed both ways)</text>
<text class="t-head" x="372" y="238" style="fill:var(--era-4)">Relational model</text>
<text class="t-sub" x="372" y="260">IDs plus joins. Each link is</text>
<text class="t-sub" x="372" y="278">stored once and queryable from</text>
<text class="t-sub" x="372" y="296">either side.</text>
<rect class="box-soft" x="680" y="52" width="296" height="258" rx="12"/>
<text class="t-cap" x="700" y="80">WEB · ANYTHING TO ANYTHING</text>
<rect class="box" x="700" y="100" width="70" height="28" rx="14"/>
<text class="t-sub" x="735" y="119" text-anchor="middle" style="fill:var(--text)">Asha</text>
<rect class="box" x="860" y="100" width="70" height="28" rx="14"/>
<text class="t-sub" x="895" y="119" text-anchor="middle" style="fill:var(--text)">Leeds</text>
<rect class="box" x="880" y="176" width="56" height="28" rx="14"/>
<text class="t-sub" x="908" y="195" text-anchor="middle" style="fill:var(--text)">UK</text>
<rect class="box" x="700" y="176" width="80" height="28" rx="14"/>
<text class="t-sub" x="740" y="195" text-anchor="middle" style="fill:var(--text)">Meetup</text>
<path class="wire" d="M770 114H858" marker-end="url(#c3d1-arrow)"/>
<path class="wire" d="M900 128L906 174" marker-end="url(#c3d1-arrow)"/>
<path class="wire" d="M736 128L739 174" marker-end="url(#c3d1-arrow)"/>
<text class="t-cap" x="815" y="106" text-anchor="middle">LIVES_IN</text>
<text class="t-cap" x="894" y="156" text-anchor="end">WITHIN</text>
<text class="t-cap" x="748" y="156">ATTENDED</text>
<text class="t-head" x="700" y="238" style="fill:var(--era-4)">Graph model</text>
<text class="t-sub" x="700" y="260">Vertices and labelled edges.</text>
<text class="t-sub" x="700" y="278">Queries follow paths of any</text>
<text class="t-sub" x="700" y="296">length.</text>
<path class="wire" d="M40 336H958" marker-end="url(#c3d1-arrow)"/>
<text class="t-sub" x="500" y="366" text-anchor="middle">More links between records → move right. The models overlap: relational databases store JSON, and SQL can query graphs.</text>
</svg>
</figure>

<div class="hook" markdown="1">
**One-to-many nests; many-to-one references; many-to-many needs a join table** (or a graph).
</div>

## 5. Stars and snowflakes: schemas for analytics
{: .era-5}

Data warehouses are usually relational, and **ETL** reshapes operational data into one of a few standard layouts built for business analysts: the **star schema**, the **snowflake schema**, **dimensional modelling** in general, and **one big table (OBT)**.

| Term | What it means |
|---|---|
| **Fact table** | The centre of the schema. **One row per event** at a point in time: a sale, a page view, a click. Kept as individual events for maximum flexibility later, so it can grow to petabytes. |
| **Fact columns** | Some are attributes of the event (the sale price, the supplier cost, so margin can be computed); others are foreign keys into dimension tables |
| **Dimension table** | Describes the **who, what, where, when, how and why** of each event: the product, the store, the customer, the promotion |
| **Date dimension** | Even dates get a dimension table, so extra facts such as public holidays can be encoded and queried |
| **Star schema** | The fact table in the middle, its dimension tables around it like the rays of a star |
| **Snowflake schema** | Dimensions split further into **sub-dimensions** (e.g. brand and category tables referenced from the product table). More normalised, but analysts usually prefer the simpler star. |
| **One big table (OBT)** | Drop the dimension tables and fold their columns into the fact table: the join is precomputed. Uses more storage, but sometimes gives faster queries. |
{: .wrap-first}

- **Tables are wide**: fact tables often have over 100 columns, sometimes several hundred. Dimension tables are wide too, holding anything that might matter for analysis (does this store have a bakery? when was it last refurbished?).
- **Mostly many-to-one**: many sales point to one product and one store. Other relationships are flattened for simpler queries: a basket with five products becomes **five fact rows** that happen to share a customer ID, store ID and timestamp.
- **Denormalisation is fine here.** Analytics data is a log of history that doesn't change (apart from the odd correction), so the consistency and write-cost worries of denormalising in OLTP mostly don't apply.

<figure class="diagram">
<svg viewBox="0 0 1000 410" role="img" aria-labelledby="c3d2-title c3d2-desc">
<title id="c3d2-title">Star, snowflake and one big table</title>
<desc id="c3d2-desc">Three versions of a coffee chain's sales warehouse. Star: a central fact_sales table linked to four dimension tables, date, store, product and customer. Snowflake: the same, but the product dimension is itself linked to separate brand and category sub-dimension tables, which is more normalised and needs more joins. One big table: a single wide table whose columns already include the date, store, product and customer details, so the join is precomputed, at the cost of more storage.</desc>
<text class="t-title" x="24" y="32">One coffee chain's sales, three warehouse layouts</text>
<rect class="box-soft" x="24" y="52" width="296" height="338" rx="12"/>
<text class="t-cap" x="44" y="80">STAR</text>
<rect class="box" x="140" y="110" width="64" height="30" rx="6"/><text class="t-sub" x="172" y="130" text-anchor="middle">date</text>
<rect class="box" x="140" y="252" width="64" height="30" rx="6"/><text class="t-sub" x="172" y="272" text-anchor="middle">store</text>
<rect class="box" x="36" y="181" width="64" height="30" rx="6"/><text class="t-sub" x="68" y="201" text-anchor="middle">product</text>
<rect class="box" x="244" y="181" width="68" height="30" rx="6"/><text class="t-sub" x="278" y="201" text-anchor="middle">customer</text>
<path class="wire" d="M172 140V178"/><path class="wire" d="M172 214V252"/><path class="wire" d="M100 196H116"/><path class="wire" d="M228 196H244"/>
<rect x="116" y="178" width="112" height="36" rx="6" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-sub" x="172" y="201" text-anchor="middle" style="fill:var(--text);font-weight:700">fact_sales</text>
<text class="t-head" x="44" y="318" style="fill:var(--era-5)">Star</text>
<text class="t-sub" x="44" y="340">Events in the middle, one ring</text>
<text class="t-sub" x="44" y="358">of dimension tables. The easiest</text>
<text class="t-sub" x="44" y="376">for analysts to query.</text>
<rect class="box-soft" x="352" y="52" width="296" height="338" rx="12"/>
<text class="t-cap" x="372" y="80">SNOWFLAKE</text>
<rect class="box" x="468" y="110" width="64" height="30" rx="6"/><text class="t-sub" x="500" y="130" text-anchor="middle">date</text>
<rect class="box" x="468" y="252" width="64" height="30" rx="6"/><text class="t-sub" x="500" y="272" text-anchor="middle">store</text>
<rect class="box" x="364" y="181" width="64" height="30" rx="6"/><text class="t-sub" x="396" y="201" text-anchor="middle">product</text>
<rect class="box" x="572" y="181" width="68" height="30" rx="6"/><text class="t-sub" x="606" y="201" text-anchor="middle">customer</text>
<rect class="box" x="364" y="110" width="64" height="30" rx="6" style="stroke-dasharray:4 3"/><text class="t-sub" x="396" y="130" text-anchor="middle">category</text>
<rect class="box" x="364" y="252" width="64" height="30" rx="6" style="stroke-dasharray:4 3"/><text class="t-sub" x="396" y="272" text-anchor="middle">brand</text>
<path class="wire" d="M500 140V178"/><path class="wire" d="M500 214V252"/><path class="wire" d="M428 196H444"/><path class="wire" d="M556 196H572"/>
<path class="wire" d="M396 181V140"/><path class="wire" d="M396 211V252"/>
<rect x="444" y="178" width="112" height="36" rx="6" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-sub" x="500" y="201" text-anchor="middle" style="fill:var(--text);font-weight:700">fact_sales</text>
<text class="t-head" x="372" y="318" style="fill:var(--era-5)">Snowflake</text>
<text class="t-sub" x="372" y="340">Dimensions split into dashed</text>
<text class="t-sub" x="372" y="358">sub-dimensions. More normalised,</text>
<text class="t-sub" x="372" y="376">more joins.</text>
<rect class="box-soft" x="680" y="52" width="296" height="338" rx="12"/>
<text class="t-cap" x="700" y="80">ONE BIG TABLE (OBT)</text>
<rect x="696" y="106" width="264" height="184" rx="6" style="fill:#fff;stroke:var(--era-5);stroke-width:1.5"/>
<rect x="696" y="106" width="264" height="32" rx="6" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-sub" x="710" y="127" style="fill:var(--text);font-weight:700">sales_wide</text>
<text class="t-sub" x="710" y="164">sale_id · amount · cost</text>
<text class="t-sub" x="710" y="190">date · weekday · is_holiday</text>
<text class="t-sub" x="710" y="216">store_city · store_size</text>
<text class="t-sub" x="710" y="242">product · brand · category</text>
<text class="t-sub" x="710" y="268">customer · loyalty_tier · …</text>
<text class="t-head" x="700" y="318" style="fill:var(--era-5)">One big table</text>
<text class="t-sub" x="700" y="340">Dimensions folded in: the join</text>
<text class="t-sub" x="700" y="358">is precomputed. More storage,</text>
<text class="t-sub" x="700" y="376">sometimes faster queries.</text>
</svg>
</figure>

<div class="hook" markdown="1">
**Facts are events; dimensions answer who, what, where, when, how and why.** A star has one ring of dimensions, a snowflake branches further, and OBT flattens it all into one table.
</div>

## 6. Choosing between document and relational
{: .era-6}

| Argument | Document model | Relational model |
|---|---|---|
| **Data shape** | A tree of one-to-many relationships, usually loaded whole | Many-to-one and many-to-many relationships, with joins |
| **Splitting a tree** | Natural: one document | **Shredding**: breaking a document-like structure into many tables, which can mean clumsy schemas and complicated code |
| **Pointing at a nested item** | Awkward: "the second job in user 251's list" | Easy: every row has its own ID |
| **User-ordered lists** (drag-to-reorder to-dos, issue trackers) | Easy: store the items or their IDs in a JSON array | No standard way. Tricks: an integer sort column (renumber on insert), a linked list of IDs, or **fractional indexing** |
| **Schema** | Flexible: usually not enforced | Explicit and enforced |
| **Locality** | Whole document stored together | Spread across tables, unless the database offers interleaving |
{: .wrap-first}

### Schema flexibility

Most document databases, and the JSON support in relational databases, **don't enforce a schema** (XML support often has optional validation). Any keys can be added, and readers get no guarantee about which fields exist.

| Term | What it means |
|---|---|
| **"Schemaless"** | Misleading: the code that reads the data still assumes a structure. The schema is **implicit**, just not enforced by the database. |
| **Schema-on-read** | The structure is implicit and interpreted when the data is read. Like **dynamic** (runtime) type checking. |
| **Schema-on-write** | The schema is explicit and the database rejects data that doesn't fit when it is written. Like **static** (compile-time) type checking. Traditional relational approach. |
{: .wrap-first}

As with static vs dynamic typing, there is **no clear winner**. The difference shows when the data format changes. Say you want to store a list of phone numbers where you used to store one:

```js
// Schema-on-read: new documents get "phones"; old ones still have "phone"
if (user && user.phone && !user.phones) {
  user.phones = [user.phone];   // every reader must handle old formats forever
}
```

```sql
-- Schema-on-write: migrate the table
ALTER TABLE users ADD COLUMN phones text[] DEFAULT NULL;  -- fast, even on big tables
UPDATE users SET phones = ARRAY[phone];                   -- slow: rewrites every row
```

- **Adding a column with a default** is quick in most relational databases. **Rewriting every row** (an `UPDATE` across the table, or changing a column's type, which often copies the whole table) is slow.
- Tools exist to run such migrations in the background without downtime, but they remain operationally hard on big databases.
- **A middle path:** add the column as `NULL` (fast) and fill it in at read time, exactly as a document database would.

| Schema-on-read is better when | Schema-on-write is better when |
|---|---|
| There are many different types of object, and a table per type isn't practical | All records are expected to have the same structure: the schema documents and enforces it |
| The structure is set by external systems you don't control, which can change at any time | |
{: .wrap-first}

### Data locality

- A document is usually stored as **one continuous string**: JSON, XML or a binary form such as MongoDB's **BSON**. If you usually need the whole thing (to render a page), that is one read instead of several index lookups and disk seeks across tables.
- **The catch:** the database usually loads the **whole document** even when you need a small part, and **rewrites the whole document** on update. So keep documents fairly small and avoid frequent small updates.
- **Locality isn't unique to documents:**

| System | How it works |
|---|---|
| **Google Spanner** | The schema can declare that a table's rows are **interleaved** (nested) inside a parent table |
| **Oracle** | **Multi-table index cluster tables** store related rows from different tables together |
| **Wide-column stores** (Bigtable, HBase, Accumulo) | **Column families** group data that is read together |
{: .wrap-first}

### Query languages for documents

| Approach | How it works |
|---|---|
| **Key-value access** | Some document databases only allow lookup by primary key |
| **Secondary indexes** | Others can also query values *inside* documents |
| **XQuery and XPath** | Rich query languages for XML databases, including joins across documents; results come out as XML |
| **JSON Pointer and JSONPath** | The JSON equivalents of XPath, for addressing parts of a document |
| **MongoDB aggregation pipeline** | A JSON-syntax query language for collections of documents, about as expressive as a subset of SQL. Includes `$lookup` for joins. |
{: .wrap-first}

The same aggregation both ways (units of books sold per month):

```sql
SELECT date_trunc('month', placed_at) AS month,   -- round down to the start of the month
       sum(quantity) AS units
FROM orders
WHERE category = 'Books'
GROUP BY month;
```

```js
db.orders.aggregate([
  { $match: { category: "Books" } },
  { $group: {
      _id: { year: { $year: "$placedAt" }, month: { $month: "$placedAt" } },
      units: { $sum: "$quantity" }
  } }
]);
```

SQL reads like an English sentence; the pipeline is JSON. Which you prefer is largely a matter of taste.

### Convergence

- **Relational databases added** JSON column types, JSON query operators and indexes on fields inside documents.
- **Document databases added** (MongoDB, Couchbase, RethinkDB) joins, secondary indexes and declarative query languages.
- That's good news: document databases often need relational-style references, and relational databases often have corners that benefit from a flexible schema. **Relational–document hybrids** are a powerful combination.
- Not even new: Codd's original 1970 paper allowed **nonsimple domains**, where a value in a row could itself be a nested table. That is roughly what SQL's JSON and XML support delivered over 30 years later.

<div class="hook" markdown="1">
**Document = flexibility + locality. Relational = joins + references.** "Schemaless" really means *schema-on-read*. And the two models keep borrowing from each other.
</div>

<div class="interview" markdown="1">
Pick the model from the access patterns, not the brand. State what is read together, what changes often, and which relationships are many-to-many. Those three answers usually justify document vs relational in one sentence.
</div>

## 7. Graph-like data models
{: .era-7}

When **many-to-many relationships are everywhere** and the connections get complicated, modelling the data as a graph becomes the natural choice.

| Term | What it means |
|---|---|
| **Vertex** (node, entity) | A thing: a person, a page, a junction |
| **Edge** (relationship, arc) | A connection between two vertices |
| **Adjacency list** | Each vertex stores the IDs of its neighbours one edge away. Good for **traversals**. |
| **Adjacency matrix** | A 2D grid with one row and one column per vertex: 1 where there's an edge, 0 where there isn't. Good for **machine learning** (section 9). |
| **Traversal** | Following a path through a chain of vertices, forwards or backwards |
{: .wrap-first}

| Graph | Vertices | Edges | Classic algorithm |
|---|---|---|---|
| **Social graph** | People | Who knows whom | |
| **Web graph** | Web pages | HTML links | **PageRank**: popularity of a page for search ranking |
| **Road or rail network** | Junctions | Roads or rail lines | **Shortest path**, for navigation |
{: .wrap-first}

In those examples every vertex is the same kind of thing (the graph is **homogeneous**). Graphs also give a consistent way to store **completely different kinds of things in one database**:

- **Facebook** keeps a single graph whose vertices are people, places, events, check-ins and comments, and whose edges record friendships, who checked in where, who commented on what, and who attended which event.
- **Search engines** keep **knowledge graphs** of facts about organisations, people and places that come up in searches. The facts come from crawling websites; some sites, such as Wikidata, publish graph data directly.

Two families of graph model, which can express much the same things (Amazon Neptune supports both):

| Model | Used by |
|---|---|
| **Property graph** (labelled property graph) | Neo4j, Memgraph, KùzuDB and others |
| **Triple store** | Datomic, AllegroGraph, Blazegraph and others |
{: .wrap-first}

### Property graphs

| Part | What it has |
|---|---|
| **Vertex** | A unique ID; a **label** saying what kind of thing it is; its outgoing edges; its incoming edges; a set of **properties** (key-value pairs) |
| **Edge** | A unique ID; the **tail vertex** (where it starts); the **head vertex** (where it ends); a **label** for the kind of relationship; properties |
{: .wrap-first}

- You can picture a graph store as **two relational tables**, `vertices` and `edges`, with properties in a JSON column, and **indexes on both the tail and head columns** so edges can be followed in both directions.
- The `edges` table is the **many-to-many join table generalised**: many kinds of relationship in one table.
- **Any vertex can connect to any other**; no schema restricts what may be linked.
- **Labels** let one graph hold many kinds of information while staying clean.
- **Limit:** an edge joins exactly **two** vertices. A join table row can link three or more things; in a graph you need an extra vertex for that row (with edges to each participant) or a **hypergraph**.
- **Flexibility:** graphs cope easily with different regional structures in different countries (France has *départements* and *régions*, the US has counties and states), odd cases like a country within a country, and **varying granularity** (one person's home recorded as a city, their birthplace only as a state).
- **Evolvability:** as the application grows, new kinds of vertex and edge slot in. (The book's example: add allergen vertices and "contains" edges, then ask what is safe for each person to eat.)

<figure class="diagram">
<svg viewBox="0 0 1000 380" role="img" aria-labelledby="c3d3-title c3d3-desc">
<title id="c3d3-title">A variable-length path query</title>
<desc id="c3d3-desc">A person vertex, Asha, has a BORN_IN edge to Pune and a LIVES_IN edge to Leeds. From Pune, WITHIN edges lead to Maharashtra, then India, then Asia. From Leeds, WITHIN edges lead to England, then the UK, then Europe. To find people born in India who now live in Europe, the query must follow two WITHIN edges on the birth side and three on the residence side, so it says "follow WITHIN zero or more times" instead of a fixed number of joins.</desc>
<defs><marker id="c3d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">"Born in India, lives in Europe": the hop count isn't fixed</text>
<rect x="24" y="152" width="100" height="54" rx="10" style="fill:color-mix(in srgb, var(--era-7) 12%, #fff);stroke:var(--era-7);stroke-width:1.5"/>
<text class="t-head" x="74" y="176" text-anchor="middle">Asha</text>
<text class="t-sub" x="74" y="196" text-anchor="middle">:Person</text>
<path class="wire" d="M124 166H150V92H248" marker-end="url(#c3d3-arrow)"/>
<path class="wire" d="M124 192H150V268H248" marker-end="url(#c3d3-arrow)"/>
<text class="t-cap" x="200" y="84" text-anchor="middle">BORN_IN</text>
<text class="t-cap" x="200" y="260" text-anchor="middle">LIVES_IN</text>
<rect class="box" x="250" y="70" width="100" height="44" rx="8"/><text class="t-item" x="300" y="97" text-anchor="middle">Pune</text>
<rect class="box" x="420" y="70" width="140" height="44" rx="8"/><text class="t-item" x="490" y="97" text-anchor="middle">Maharashtra</text>
<rect x="630" y="70" width="100" height="44" rx="8" style="fill:color-mix(in srgb, var(--era-7) 12%, #fff);stroke:var(--era-7);stroke-width:2"/><text class="t-item" x="680" y="97" text-anchor="middle" style="font-weight:700">India</text>
<rect class="box" x="800" y="70" width="100" height="44" rx="8" style="stroke-dasharray:5 4"/><text class="t-item" x="850" y="97" text-anchor="middle" style="fill:var(--muted)">Asia</text>
<path class="wire" d="M350 92H418" marker-end="url(#c3d3-arrow)"/>
<path class="wire" d="M560 92H628" marker-end="url(#c3d3-arrow)"/>
<path class="wire" d="M730 92H798" marker-end="url(#c3d3-arrow)"/>
<text class="t-cap" x="385" y="84" text-anchor="middle">WITHIN</text>
<text class="t-cap" x="595" y="84" text-anchor="middle">WITHIN</text>
<text class="t-cap" x="765" y="84" text-anchor="middle">WITHIN</text>
<text class="t-sub" x="680" y="136" text-anchor="middle" style="fill:var(--era-7);font-weight:700">target: 2 hops</text>
<text class="t-sub" x="850" y="136" text-anchor="middle">not needed</text>
<rect class="box" x="250" y="246" width="100" height="44" rx="8"/><text class="t-item" x="300" y="273" text-anchor="middle">Leeds</text>
<rect class="box" x="420" y="246" width="140" height="44" rx="8"/><text class="t-item" x="490" y="273" text-anchor="middle">England</text>
<rect class="box" x="630" y="246" width="100" height="44" rx="8"/><text class="t-item" x="680" y="273" text-anchor="middle">UK</text>
<rect x="800" y="246" width="100" height="44" rx="8" style="fill:color-mix(in srgb, var(--era-7) 12%, #fff);stroke:var(--era-7);stroke-width:2"/><text class="t-item" x="850" y="273" text-anchor="middle" style="font-weight:700">Europe</text>
<path class="wire" d="M350 268H418" marker-end="url(#c3d3-arrow)"/>
<path class="wire" d="M560 268H628" marker-end="url(#c3d3-arrow)"/>
<path class="wire" d="M730 268H798" marker-end="url(#c3d3-arrow)"/>
<text class="t-cap" x="385" y="260" text-anchor="middle">WITHIN</text>
<text class="t-cap" x="595" y="260" text-anchor="middle">WITHIN</text>
<text class="t-cap" x="765" y="260" text-anchor="middle">WITHIN</text>
<text class="t-sub" x="850" y="312" text-anchor="middle" style="fill:var(--era-7);font-weight:700">target: 3 hops</text>
<text class="t-sub" x="24" y="346">Each hop is one more join in SQL, and the number of hops differs per person and per country.</text>
<text class="t-sub" x="24" y="366">Graph query languages just say "follow WITHIN zero or more times": WITHIN*0.. in Cypher, :within* in SPARQL.</text>
</svg>
</figure>

### Cypher

**Cypher** is the query language for property graphs, created for Neo4j and opened up as **openCypher**. Also supported by Memgraph, KùzuDB, Amazon Neptune and Apache AGE (which stores the graph in PostgreSQL). The name comes from a character in *The Matrix*, not from cryptography.

- **Arrow notation:** `(pune) -[:WITHIN]-> (maharashtra)` is an edge labelled `WITHIN` with `pune` as tail and `maharashtra` as head. Names like `pune` exist only inside the query, to wire up the edges; they aren't stored.
- **`MATCH`** uses the same arrows to find patterns, and **`*0..`** means "follow this edge zero or more times", like `*` in a regular expression.

```
MATCH
  (p:Person) -[:BORN_IN]->  () -[:WITHIN*0..]-> (:Location {name: 'India'}),
  (p)        -[:LIVES_IN]-> () -[:WITHIN*0..]-> (:Location {name: 'Europe'})
RETURN p.name
```

Because it's declarative, the database picks the plan. It could **scan every person** and check each one's birthplace and home, or **start from the two named locations** (via an index on `name`), walk incoming `WITHIN` edges to collect every place inside them, then find people with incoming `BORN_IN` or `LIVES_IN` edges.

### Graph queries in SQL

You *can* store a graph in two tables and query it with SQL, but it's clumsy. In SQL you normally know up front **how many joins** a query needs; in a graph query, each hop is a join and the number of hops **isn't known in advance**. The SQL tool for that is the **recursive common table expression** (`WITH RECURSIVE`):

```sql
WITH RECURSIVE in_india(id) AS (
    SELECT vertex_id FROM vertices
    WHERE label = 'Location' AND properties->>'name' = 'India'
  UNION
    SELECT e.tail_vertex FROM edges e
    JOIN in_india ON e.head_vertex = in_india.id
    WHERE e.label = 'WITHIN'
)
-- ...then the same for Europe, then follow BORN_IN and LIVES_IN,
-- then join the two sets of people: about 30 lines in all
SELECT ...
```

| Fact | Detail |
|---|---|
| **Length** | The book's version of this query is 4 lines in Cypher and 31 in SQL: the right model and language make a big difference |
| **More to think about** | Handling cycles, and choosing breadth-first or depth-first traversal |
| **Other dialects** | Oracle's own recursive syntax (*hierarchical* queries); TigerGraph's **GSQL**; the **Property Graph Query Language (PGQL)** |
| **GQL** | An ISO standard **Graph Query Language**, based on Cypher, published **2024**. Not widely adopted yet, but it may bring uniformity. |
{: .wrap-first}

### Triple stores, RDF and SPARQL

The triple-store model is **mostly the property-graph model in different words**, but its tools are worth knowing.

| Term | What it means |
|---|---|
| **Triple** | A three-part statement **(subject, predicate, object)**, e.g. (Asha, likes, mangoes) |
| **Subject** | Equivalent to a vertex |
| **Object is a value** (string, number) | Predicate + object = a **property** of the subject: (asha, birthYear, 1994) |
| **Object is a vertex** | The predicate is an **edge**: (asha, marriedTo, ben) |
| **Quads and 5-tuples** | Real systems add metadata. Amazon Neptune adds a graph ID (quads); Datomic adds a transaction ID and a deleted flag (5-tuples). Still called triple stores. |
| **Turtle** | A readable text format for triples, a subset of **Notation3 (N3)**. Semicolons let you say several things about one subject. |
{: .wrap-first}

```
@prefix : <urn:example:>.
_:asha  a :Person;   :name "Asha";        :bornIn _:pune.
_:pune  a :Location; :name "Pune";        :within _:mh.
_:mh    a :Location; :name "Maharashtra"; :within _:india.
```

(`_:asha` is a name that only matters inside this file, so triples about the same vertex can find each other.)

#### The Semantic Web and RDF

| Term | What it means |
|---|---|
| **Semantic Web** | An early-2000s effort to publish data on the internet in a standard machine-readable form, not just as human-readable pages. It didn't succeed as planned. |
| **Its legacy** | Linked-data standards such as **JSON-LD**; ontologies in biomedical science; Facebook's **Open Graph** protocol (used for link previews, "link unfurling"); knowledge graphs such as **Wikidata**; the shared vocabularies of **Schema.org**. Triple stores themselves are useful internally even if you never touch the Semantic Web. |
| **RDF** (Resource Description Framework) | The data model designed for the Semantic Web. Turtle is one encoding; RDF/XML is a more verbose one. Tools such as **Apache Jena** convert between them. |
| **URIs as names** | Subjects, predicates and objects are often URIs, so that your `within` and someone else's `within` never clash when data is combined. The URI is just a namespace and needn't resolve to anything (hence `urn:example:`). Declare the prefix once at the top. |
{: .wrap-first}

#### SPARQL

**SPARQL** ("sparkle", a recursive acronym for *SPARQL Protocol and RDF Query Language*) queries RDF triple stores. It **predates Cypher**, and Cypher borrowed its pattern matching, so they look alike. Variables start with `?`. Because RDF uses predicates for both properties and edges, matching a property uses the same syntax as following an edge.

```
PREFIX : <urn:example:>
SELECT ?name WHERE {
  ?p :name ?name.
  ?p :bornIn  / :within* / :name "India".
  ?p :livesIn / :within* / :name "Europe".
}
```

Supported by Amazon Neptune, AllegroGraph, Blazegraph, OpenLink Virtuoso, Apache Jena and others.

### Datalog: recursive relational queries

**Datalog** comes from 1980s academic research and is much older than SPARQL or Cypher. It's not widely supported, but it is very expressive for complex queries. Used by Datomic, LogicBlox, CozoDB and LinkedIn's LIquid. It is a **relational** model (not a graph model), included here because **recursion** is its strength. It's a subset of **Prolog**.

| Term | What it means |
|---|---|
| **Fact** | One row of a table: `location(2, "India", "country")` means the `location` table has that row |
| **Rule** | `head :- body`. If every pattern in the body matches existing facts, the head is added as a **derived fact**, with variables filled in. |
| **Derived (virtual) table** | What a rule defines, like a SQL **view**: not stored, but queryable like a table |
| **Recursive rule** | A rule that refers to itself, which is how Datalog follows paths of any length |
{: .wrap-first}

```
inside(Loc, Name)  :- location(Loc, Name, _).               /* a place is inside itself */
inside(Loc, Name)  :- within(Loc, Via), inside(Via, Name).  /* ...and inside whatever its parent is inside */
moved(P, From, To) :- person(Id, P), born_in(Id, B), inside(B, From),
                      lives_in(Id, L), inside(L, To).
india_to_europe(P) :- moved(P, "India", "Europe").
```

- Cypher and SPARQL jump straight to the answer. Datalog **builds it up one rule at a time**, each rule able to use the others, much as code is split into functions that call each other.
- **Graph edges become two-column tables.** Each kind of edge is its own join table, one row per edge:

```
location(1, "Asia", "continent").    within(2, 1).   /* India is in Asia */
location(2, "India", "country").     within(3, 2).   /* Maharashtra is in India */
location(3, "Maharashtra", "state"). within(4, 3).   /* Pune is in Maharashtra */
location(4, "Pune", "city").
person(100, "Asha").                 born_in(100, 4).
```

- **How the answer is worked out.** The rules are applied over and over, and each application adds new derived facts. Tracing how the system learns which places are inside Asia:

| Step | Rule used | Matches | New derived fact |
|---|---|---|---|
| 1 | Rule 1 (a place is inside itself) | `location(1, "Asia", _)` | `inside(1, "Asia")` |
| 2 | Rule 2 (inside the parent) | `within(2, 1)` + `inside(1, "Asia")` | `inside(2, "Asia")`: India |
| 3 | Rule 2 | `within(3, 2)` + `inside(2, "Asia")` | `inside(3, "Asia")`: Maharashtra |
| 4 | Rule 2 | `within(4, 3)` + `inside(3, "Asia")` | `inside(4, "Asia")`: Pune |
{: .wrap-first}

- Repeating rules 1 and 2 like this fills `inside` with every place contained in every other. Rule 3 then joins people to those places through `born_in` and `lives_in`, and rule 4 picks out India → Europe.

### GraphQL

**GraphQL** is deliberately **much more restrictive** than the languages above. It is for **OLTP**: a client app (mobile app, JavaScript frontend) asks for a JSON document shaped exactly the way its UI needs.

```
query OrderPage {
  order(id: "812") {
    status
    items { quantity  product { name  imageUrl } }
    customer { firstName }
  }
}
```

| Property | Why |
|---|---|
| **The response mirrors the query** | You get exactly the fields asked for, no more and no less. If the UI later needs another field, the client adds it to the query without any server change. |
| **Duplication is accepted** | If the same product or sender appears many times, its details are repeated each time. A bigger response is traded for simpler UI code (no extra round trip to resolve IDs). |
| **No recursion, no arbitrary search conditions** | Queries come from untrusted clients, so anything expensive is ruled out to avoid accidental or deliberate denial of service. A search like "born in India, living in Europe" only works if the service explicitly offers it. |
| **Only declared joins** | The server may store data normalised and resolve IDs, but clients can only follow relationships declared in the GraphQL schema |
| **Costs** | Tooling to turn queries into calls to internal services (often REST or gRPC, Chapter 5); authorisation, rate limiting and performance challenges |
| **Database-agnostic** | Despite the name and the JSON-shaped output, it can sit on top of relational, document or graph databases |
{: .wrap-first}

<div class="hook" markdown="1">
**Cypher arrows, SPARQL triples, Datalog rules: all three recurse. SQL recurses clumsily with `WITH RECURSIVE`. GraphQL never recurses**, on purpose.
</div>

<div class="interview" markdown="1">
A graph database is a good answer when queries hop a *variable* number of links: fraud rings, "people you may know", org charts, permission inheritance. For fixed one- or two-hop lookups, a join table with indexes on both columns is usually enough.
</div>

## 8. Event sourcing and CQRS
{: .era-8}

In every model so far, data is **read in the same shape it was written**. In complex domains no single shape serves every query well. So: write in a form optimised for *writing*, and derive forms optimised for *reading* (the derived-data idea from Chapter 1, taken further).

The simplest, fastest, most expressive write format is an **event log**: each change is a self-contained, timestamped record appended to a sequence. Events are **immutable**: never changed or deleted, only superseded by later events.

| Term | What it means |
|---|---|
| **Event sourcing** | Treat the event log as the **source of truth** and express every state change as an event |
| **CQRS** (command query responsibility segregation) | Keep separate **read-optimised** representations, derived from the **write-optimised** one |
| **Materialised view** (projection, read model) | A representation updated as each event is appended: e.g. a booking-status view, an organiser's dashboard, a badge-printing file |
| **Command** | An incoming user request. It is **validated** first (were there enough seats?). Only if valid does it become a **fact**, and the event is logged. |
| **Past-tense naming** | Call events things like "seats were booked". An event records something that happened; a later cancellation is a *new* event, and the booking still happened. |
| **Origins** | The terms come from the **domain-driven design (DDD)** community; similar ideas are older, e.g. state machine replication (Chapter 10) |
{: .wrap-first}

- **The log holds only valid events**, so a consumer building a view **may not reject** an event.
- The one firm requirement: **every view must process the events in exactly the same order** as the log. That's harder than it sounds in a distributed system (Chapter 10).

<figure class="diagram">
<svg viewBox="0 0 1000 400" role="img" aria-labelledby="c3d4-title c3d4-desc">
<title id="c3d4-title">Event sourcing and CQRS in an online shop</title>
<desc id="c3d4-desc">Write side: a command, cancel order 812, is validated. If it is invalid it is rejected and nothing is logged; if it is valid it becomes a fact and is appended to the event log. The append-only log holds events in order: OrderPlaced 812, PaymentTaken 812, OrderPlaced 813, and the new OrderCancelled 812. Read side: three materialised views are derived from the log: an order status page per customer, a warehouse pick list, and a sales dashboard. Any view can be deleted and rebuilt by replaying the log in the same order.</desc>
<defs><marker id="c3d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Write events, derive views</text>
<text class="t-cap" x="24" y="66">WRITE SIDE</text>
<rect class="box" x="24" y="120" width="190" height="60" rx="8"/>
<text class="t-cap" x="40" y="142">COMMAND</text>
<text class="t-item" x="40" y="166">Cancel order 812</text>
<path class="wire" d="M119 180V248" marker-end="url(#c3d4-arrow)"/>
<rect class="box" x="24" y="250" width="190" height="60" rx="8"/>
<text class="t-head" x="40" y="274">Validate</text>
<text class="t-sub" x="40" y="296">still cancellable?</text>
<text class="t-sub" x="24" y="334">Invalid → rejected,</text>
<text class="t-sub" x="24" y="352">nothing is logged</text>
<path class="wire" d="M214 280H302" marker-end="url(#c3d4-arrow)"/>
<text class="t-sub" x="226" y="270">valid</text>
<text class="t-cap" x="290" y="66">EVENT LOG · APPEND-ONLY</text>
<rect class="box-soft" x="290" y="80" width="280" height="240" rx="10"/>
<rect class="box" x="304" y="94" width="252" height="44" rx="6"/><text class="t-sub" x="318" y="121">1</text><text class="t-item" x="340" y="121">OrderPlaced · #812</text>
<rect class="box" x="304" y="148" width="252" height="44" rx="6"/><text class="t-sub" x="318" y="175">2</text><text class="t-item" x="340" y="175">PaymentTaken · #812</text>
<rect class="box" x="304" y="202" width="252" height="44" rx="6"/><text class="t-sub" x="318" y="229">3</text><text class="t-item" x="340" y="229">OrderPlaced · #813</text>
<rect x="304" y="258" width="252" height="44" rx="6" style="fill:color-mix(in srgb, var(--era-8) 12%, #fff);stroke:var(--era-8);stroke-width:2"/><text class="t-sub" x="318" y="285">4</text><text class="t-item" x="340" y="285" style="font-weight:700">OrderCancelled · #812</text>
<text class="t-sub" x="430" y="344" text-anchor="middle">Past tense. Never edited or deleted.</text>
<text class="t-cap" x="660" y="66">READ SIDE · VIEWS (PROJECTIONS)</text>
<path class="wire" d="M570 200C610 200 620 115 658 115" marker-end="url(#c3d4-arrow)"/>
<path class="wire" d="M570 200H658" marker-end="url(#c3d4-arrow)"/>
<path class="wire" d="M570 200C610 200 620 290 658 290" marker-end="url(#c3d4-arrow)"/>
<rect class="box" x="660" y="82" width="316" height="66" rx="8"/>
<text class="t-head" x="676" y="108">Order status page</text>
<text class="t-sub" x="676" y="130">per customer: #812 cancelled, refund due</text>
<rect class="box" x="660" y="167" width="316" height="66" rx="8"/>
<text class="t-head" x="676" y="193">Warehouse pick list</text>
<text class="t-sub" x="676" y="215">only #813 left to pack</text>
<rect class="box" x="660" y="257" width="316" height="66" rx="8"/>
<text class="t-head" x="676" y="283">Sales dashboard</text>
<text class="t-sub" x="676" y="305">orders, cancellations, revenue per day</text>
<text class="t-sub" x="500" y="386" text-anchor="middle">Bug in a view? Delete it, fix the code, replay the same events in the same order, and the view is rebuilt.</text>
</svg>
</figure>

### Event log vs star-schema fact table

Both are collections of things that happened. The differences:

| | Event sourcing log | Fact table |
|---|---|---|
| **Shape** | Many event types, each with its own properties | Every row has the same columns |
| **Order** | **Matters**: processing "cancelled" before "booked" makes no sense | Unordered collection |
{: .wrap-first}

### Advantages

| Advantage | Why |
|---|---|
| **Intent is clear** | "The booking was cancelled" explains itself, unlike "row 4001's active flag set to false, three seat rows deleted, a refund row inserted". Those row changes may still happen inside a view, but now the reason is recorded. |
| **Views are reproducible** | Delete a view and rebuild it from the same events, in the same order, with the same code. Fix a bug in the view code by rebuilding; rerun it as often as you like to find the bug. |
| **Views fit their queries** | Several views, each optimised for particular reads, in the same database or another, in any data model, denormalised as you like, even kept only in memory and rebuilt on restart |
| **Easy to evolve** | Present the data a new way by building a new view from the existing log. Add event types or properties without touching old events. Chain new behaviour off existing events (a cancellation offers the seat to the waiting list). |
| **Mistakes are reversible** | Undo a wrong event by appending a correcting event; views pick it up. Far easier than reversing a committed transaction, so fewer irreversible actions (Chapter 2's evolvability). |
| **Built-in audit log** | Valuable in regulated industries |
| **High write throughput** | Sequential appends are fast. The log absorbs bursts while views catch up at their own pace. |
{: .wrap-first}

### Downsides

| Downside | Mitigation |
|---|---|
| **External data breaks determinism** (e.g. converting a price at today's exchange rate gives a different view when rebuilt next month) | Put the rate in the event, or look up the **historical** rate for the event's timestamp from a source that always returns the same answer |
| **Personal data vs immutability** (e.g. a GDPR deletion request) | A per-user log can simply be deleted. Otherwise keep personal data outside the event, or encrypt it with a per-user key and delete the key (**crypto-shredding**). Both make rebuilding views harder. |
| **External side effects on replay** | Don't resend confirmation emails every time a view is rebuilt |
{: .wrap-first}

**Tools:** event sourcing works on any database, but EventStoreDB, MartenDB (built on PostgreSQL) and Axon Framework are designed for it. A message broker such as **Apache Kafka** can hold the log, with stream processors keeping views current (Chapter 12).

<div class="hook" markdown="1">
**Event sourcing: the log of past-tense facts is the truth. CQRS: reads come from views derived from it.** Same events, same order, same code → same views.
</div>

<div class="interview" markdown="1">
Event sourcing is a strong answer for audit-heavy domains (payments, bookings, inventory). Expect follow-ups on ordering guarantees, how long a full replay takes (snapshots help), GDPR deletion, and making side effects such as emails run only once.
</div>

## 9. DataFrames, matrices and arrays
{: .era-9}

The models above serve both OLTP and analytics. These ones turn up mainly in **analytics, data science and scientific computing**, and rarely in OLTP.

| Term | What it means |
|---|---|
| **DataFrame** | A table-like structure, supported by **R**, **Pandas** (Python), **Apache Spark**, **ArcticDB**, **Dask** and others. Used to prepare ML training data, explore data, run statistics and make charts. |
| **Relational-like operations** | Apply a function to every row, filter rows, group and aggregate, and join two DataFrames on a key, which DataFrames usually call a **merge** |
| **Imperative wrangling** | Instead of one declarative query, data scientists apply a **sequence of commands**, step by step, usually to their own copy of the data on their own machine |
| **Beyond relational** | DataFrame APIs offer many operations databases don't, notably reshaping a table into a **matrix** or **multidimensional array**, the input many ML algorithms expect |
| **Pivot to a matrix** | Reshape rows like (user, item, rating) into one row per user and one column per item, like a spreadsheet **pivot table** |
| **Sparse matrix** | Most cells are empty (most users haven't rated most items). Fine for DataFrames and sparse-array libraries such as **NumPy**; thousands of columns would suit a relational table badly. |
| **One-hot encoding** | Turn a category with a few possible values into one 0/1 column per value. Also works when an item belongs to several categories at once. |
| **Scaling** | Dates and other non-numbers become numbers, e.g. floating-point values in a suitable range, because a **matrix holds only numbers** |
| **Linear algebra** | Once data is a numeric matrix, linear algebra (the basis of many ML algorithms, e.g. recommendations) can run on it |
| **Array database** | Stores huge multidimensional numeric arrays, e.g. **TileDB**. Used for geospatial **raster** data (measurements on a regular grid), medical imaging and astronomy. |
{: .wrap-first}

- DataFrames also represent **time series** in finance (asset prices, trades over time).
- Their popularity got them added to batch frameworks such as **Spark and Flink** (Chapter 11).
- They bridge the two worlds, letting data move **gradually from relational form to a matrix**, with the data scientist choosing the representation at each step.

<figure class="diagram">
<svg viewBox="0 0 1000 270" role="img" aria-labelledby="c3d5-title c3d5-desc">
<title id="c3d5-title">From rows to a matrix</title>
<desc id="c3d5-desc">Left: a relational-style table of play counts with columns user, song and plays: ana played song A 12 times and song C 3 times, ben played song B 7 times, cai played song A once and song D 9 times. An arrow labelled pivot leads to a matrix with one row per user and one column per song, holding the play counts and leaving most cells empty, which makes it sparse. Right: one-hot encoding turns each song's genre into three 0 or 1 columns, rock, pop and jazz.</desc>
<defs><marker id="c3d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">From rows to a matrix: how DataFrames feed ML</text>
<text class="t-cap" x="24" y="66">TABLE (ONE ROW PER FACT)</text>
<rect class="box" x="24" y="78" width="276" height="180" rx="6"/>
<rect x="24" y="78" width="276" height="30" rx="6" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--line)"/>
<text class="t-sub" x="40" y="98" style="fill:var(--text);font-weight:700">user</text><text class="t-sub" x="120" y="98" style="fill:var(--text);font-weight:700">song</text><text class="t-sub" x="236" y="98" style="fill:var(--text);font-weight:700">plays</text>
<text class="t-item" x="40" y="132">ana</text><text class="t-item" x="120" y="132">A</text><text class="t-item" x="236" y="132">12</text>
<text class="t-item" x="40" y="162">ana</text><text class="t-item" x="120" y="162">C</text><text class="t-item" x="236" y="162">3</text>
<text class="t-item" x="40" y="192">ben</text><text class="t-item" x="120" y="192">B</text><text class="t-item" x="236" y="192">7</text>
<text class="t-item" x="40" y="222">cai</text><text class="t-item" x="120" y="222">A</text><text class="t-item" x="236" y="222">1</text>
<text class="t-item" x="40" y="250">cai</text><text class="t-item" x="120" y="250">D</text><text class="t-item" x="236" y="250">9</text>
<path class="wire" d="M310 168H404" marker-end="url(#c3d5-arrow)"/>
<text class="t-cap" x="356" y="158" text-anchor="middle">PIVOT</text>
<text class="t-cap" x="412" y="66">MATRIX (USERS × SONGS)</text>
<rect class="box" x="412" y="78" width="320" height="120" rx="6"/>
<rect x="412" y="78" width="320" height="30" rx="6" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--line)"/>
<text class="t-sub" x="532" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">A</text><text class="t-sub" x="590" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">B</text><text class="t-sub" x="648" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">C</text><text class="t-sub" x="706" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">D</text>
<text class="t-item" x="428" y="132">ana</text><text class="t-item" x="532" y="132" text-anchor="middle">12</text><text class="t-sub" x="590" y="132" text-anchor="middle">·</text><text class="t-item" x="648" y="132" text-anchor="middle">3</text><text class="t-sub" x="706" y="132" text-anchor="middle">·</text>
<text class="t-item" x="428" y="160">ben</text><text class="t-sub" x="532" y="160" text-anchor="middle">·</text><text class="t-item" x="590" y="160" text-anchor="middle">7</text><text class="t-sub" x="648" y="160" text-anchor="middle">·</text><text class="t-sub" x="706" y="160" text-anchor="middle">·</text>
<text class="t-item" x="428" y="188">cai</text><text class="t-item" x="532" y="188" text-anchor="middle">1</text><text class="t-sub" x="590" y="188" text-anchor="middle">·</text><text class="t-sub" x="648" y="188" text-anchor="middle">·</text><text class="t-item" x="706" y="188" text-anchor="middle">9</text>
<text class="t-sub" x="412" y="226">Sparse: most cells are empty (·). Thousands of</text>
<text class="t-sub" x="412" y="246">columns are fine for NumPy, awkward for SQL.</text>
<text class="t-cap" x="770" y="66">ONE-HOT GENRE</text>
<rect class="box" x="770" y="78" width="206" height="120" rx="6"/>
<rect x="770" y="78" width="206" height="30" rx="6" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--line)"/>
<text class="t-sub" x="874" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">rock</text><text class="t-sub" x="914" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">pop</text><text class="t-sub" x="952" y="98" text-anchor="middle" style="fill:var(--text);font-weight:700">jazz</text>
<text class="t-item" x="786" y="132">song A</text><text class="t-item" x="874" y="132" text-anchor="middle">1</text><text class="t-item" x="914" y="132" text-anchor="middle">0</text><text class="t-item" x="952" y="132" text-anchor="middle">0</text>
<text class="t-item" x="786" y="160">song B</text><text class="t-item" x="874" y="160" text-anchor="middle">0</text><text class="t-item" x="914" y="160" text-anchor="middle">0</text><text class="t-item" x="952" y="160" text-anchor="middle">1</text>
<text class="t-item" x="786" y="188">song C</text><text class="t-item" x="874" y="188" text-anchor="middle">0</text><text class="t-item" x="914" y="188" text-anchor="middle">1</text><text class="t-item" x="952" y="188" text-anchor="middle">0</text>
<text class="t-sub" x="770" y="226">A category becomes</text>
<text class="t-sub" x="770" y="246">one 0/1 column per value.</text>
</svg>
</figure>

<div class="hook" markdown="1">
**DataFrames: tables you reshape step by step until they become matrices.** Matrices hold only numbers, so categories go one-hot and dates get scaled.
</div>

## 10. Summary: which model when
{: .era-10}

| Model | Best when | Weak at |
|---|---|---|
| **Relational** | Structured data with many-to-one and many-to-many links; analytics (star and snowflake schemas plus SQL are everywhere) | Deep tree structures (shredding); variable-length paths (clumsy recursive SQL) |
| **Document** | Self-contained documents, loaded whole, with few links between them | Many-to-many relationships; referring to nested items; large documents with small, frequent updates |
| **Graph** | Anything may be linked to anything; queries hop many links | Data that is mostly one-to-many trees, where a document model fits more simply |
| **Event sourcing + CQRS** | Complex business domains where intent, auditability and rebuilding views matter | External data, personal-data deletion, side effects on replay; it needs a strict event order |
| **DataFrames and arrays** | Many columns, ML, statistics and scientific data; the bridge from tables to matrices | OLTP |
{: .wrap-first}

- **One model can emulate another** (a graph in relational tables, say), but the result is often awkward.
- So there are **specialist databases** per model, with query languages and storage engines tuned for it, **and** a trend for databases to **spread into neighbouring models**: JSON columns in relational databases, joins in document databases, gradually better graph support in SQL.
- **Nonrelational models usually don't enforce a schema**, which makes adapting to change easier. But the application still assumes a structure; the only question is whether the schema is **explicit (on write)** or **implicit (on read)**.

### Models the chapter doesn't cover in depth

| Model | Example |
|---|---|
| **Genome sequences** | Sequence-similarity search: match one very long DNA string against a huge database of similar-but-not-identical strings. General databases can't do it, hence specialist software such as **GenBank**. |
| **Double-entry ledgers** | The data model of many financial systems. Can live in a relational database, but specialist databases exist (e.g. **TigerBeetle**). Blockchains are **distributed ledgers** with value transfer built in. |
| **Full-text search** | Arguably a data model of its own, often used alongside a database. Search indexes and vector search appear in Chapter 4. |
{: .wrap-first}

<div class="hook" markdown="1">
**Documents: few links. Graphs: everything linked. Relational: the dependable middle. Event logs: history as the truth. DataFrames: the road to matrices.**
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Declarative vs imperative | Describe the result and let the optimiser plan it **vs** write the steps yourself |
| Relation vs table, tuple vs row | The relational model's words **vs** SQL's words for the same things |
| Object database vs object storage | A 1980s–90s database for objects **vs** today's cloud service for large files |
| NoSQL vs NewSQL | New models, flexible schemas, scale **vs** NoSQL-style scale with relational models and transactions |
| Impedance mismatch vs N+1 problem | The general awkwardness of mapping objects to tables **vs** one specific ORM trap: a query per item instead of one join |
| Normalised vs denormalised | Stored once and referenced by ID **vs** copied wherever it's used |
| Join vs hydration | Resolving IDs inside the database **vs** resolving them in application code (as X does for timelines) |
| One-to-many vs many-to-many | A tree: each child has one parent **vs** links both ways, needing a join table |
| Star vs snowflake | One ring of dimension tables **vs** dimensions split into sub-dimensions (more normalised) |
| Snowflake vs OBT | More normalised than a star **vs** fully denormalised, with the join precomputed |
| Schema-on-read vs schema-on-write | Implicit, interpreted when read (dynamic typing) **vs** explicit, enforced when written (static typing) |
| Shredding vs one big table | Splitting a document into many tables **vs** folding dimension tables into one wide fact table |
| Property graph vs triple store | Vertices and edges with properties **vs** (subject, predicate, object) statements: mostly the same ideas in different words |
| Tail vertex vs head vertex | Where an edge starts **vs** where it ends |
| Cypher vs SPARQL | Property graphs, `-[:EDGE]->` arrows **vs** RDF triple stores, `?variables` and `/` paths. Cypher borrowed SPARQL's pattern matching. |
| GraphQL vs graph query languages | Restrictive client-to-server API, no recursion, any database behind it **vs** full graph traversal languages |
| Event sourcing vs CQRS | The event log is the source of truth **vs** separate read models derived from the write model |
| Command vs event | A request that may still be rejected **vs** a validated fact, named in the past tense, that consumers may not reject |
| Event log vs fact table | Ordered, many event types **vs** unordered, every row has the same columns |
| Adjacency list vs adjacency matrix | Each vertex lists its neighbours (good for traversals) **vs** a 0/1 grid (good for ML) |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why does a declarative language let the database get faster without query changes? | The query states only the result; the optimiser chooses indexes, join methods, order and parallelism, so the engine can improve behind it. |
| What is the N+1 query problem? | Fetching N items, then running one more query per item to resolve a reference (e.g. author), instead of one join. |
| Why does a résumé suit the document model? | Its jobs, schools and contacts are one-to-many: a tree that is loaded whole, so one document gives locality and simple code. |
| When should a "many" be split out of a document? | When it's genuinely large (thousands of comments on a post): embedding them makes the document unwieldy. |
| Give three reasons to store a region as an ID. | Any three of: consistent spelling; no ambiguity between same-named places; one place to update; localisation; better search via the region hierarchy. |
| Normalised or denormalised: which is faster to write, which to read? | Normalised writes faster (one copy); denormalised reads faster (fewer joins). |
| Why does X store only IDs in materialised timelines? | Likes, usernames and photos change often, so copies would go stale; copying them would also cost a lot of storage. IDs are hydrated at read time. |
| How does turning plain text into an entity create a many-to-many relationship? | Once a company (say) is its own record referenced by ID instead of a name copied into each profile, a person links to many companies and a company to many people. |
| How does a relational database model many-to-many? | A join (associative) table, with indexes on both ID columns so it can be queried in both directions. |
| In a star schema, what is a fact table and what are dimensions? | Facts: one row per event (e.g. a sale). Dimensions: tables describing who, what, where, when, how and why of the event. |
| Why are dates often a dimension table? | So extra facts about dates, such as public holidays, can be stored and queried. |
| What is one big table (OBT)? | Dimension columns folded into the fact table, precomputing the join: more storage, sometimes faster queries. |
| Why is "schemaless" misleading? | The reading code still assumes a structure; the schema is implicit (schema-on-read), just not enforced. |
| Which schema change is fast and which is slow in most relational databases? | Adding a column with a default is fast; an UPDATE that rewrites every row, or a type change that copies the table, is slow. |
| When is schema-on-read the better choice? | When records are heterogeneous: many object types, or structure dictated by external systems that may change. |
| What's the catch with document locality? | The whole document is usually loaded and rewritten even for small reads and updates, so keep documents small. |
| Why is a graph query hard in plain SQL? | Each hop is a join and the number of hops isn't known in advance; you need recursive CTEs (`WITH RECURSIVE`). |
| What does `WITHIN*0..` mean in Cypher? | Follow WITHIN edges zero or more times, like `*` in a regular expression. |
| In a triple, when is the predicate a property and when an edge? | Property when the object is a value (string, number); edge when the object is another vertex. |
| Why is denormalising riskier in some document databases? | Keeping copies consistent through a crash needs atomic updates, and not every database can update several documents atomically. |
| How does Datalog express recursion? | A rule that refers to itself, e.g. a place is inside X if its parent is inside X. |
| Why can't GraphQL do recursive queries? | Queries come from untrusted clients, so expensive operations are ruled out to avoid denial of service. |
| What must every materialised view in event sourcing agree on? | Processing the events in exactly the same order as the log. |
| How do you delete one user's personal data from an immutable shared log? | Keep personal data outside the events, or encrypt it with a per-user key and delete the key (crypto-shredding). |
| Why must event processing be deterministic? | So rebuilding a view from the same events gives the same result, e.g. use the exchange rate stored in the event, not today's. |
| What is one-hot encoding for? | Turning a category into 0/1 columns, so data fits a numeric matrix for ML. |
{: .wrap-first}

## Where Chapter 3 points next
{: .era-none}

| Idea from Chapter 3 | Chapter |
|---|---|
| Storage engines; secondary indexes; append-only logs; full-text and vector search | 4. Storage and Retrieval |
| Problems with JSON as an encoding; schemas and schema evolution; REST and gRPC | 5. Encoding and Evolution |
| Atomic transactions for keeping denormalised copies consistent | 8. Transactions |
| Ordering events consistently; state machine replication and shared logs | 10. Consistency and Consensus |
| DataFrames in batch frameworks (Spark, Flink) | 11. Batch Processing |
| Kafka as the event log; stream processors keeping views and denormalised data up to date | 12. Stream Processing |
{: .wrap-first}
