---
layout: default
title: "Chapter 1: Trade-offs in data systems architecture"
description: "Cheat sheet for DDIA 2nd edition, Chapter 1: operational vs analytical systems, cloud vs self-hosting, distributed vs single-node, and data, law and society."
permalink: /trade-offs/
chapter: 1
nav_title: Trade-offs
---

# Chapter 1: Trade-offs in data systems architecture

<p class="lead">The chapter that sets up the whole book: four choices every data system makes (operational or analytical, cloud or self-hosted, distributed or single-node, business needs or users' rights), plus the vocabulary used in every later chapter.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 1 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, February 2026). The 1st edition (2017) opened with "Reliable, Scalable, and Maintainable Applications"; in the 2nd edition that material has moved to Chapter 2, "Defining Nonfunctional Requirements".
- Everything is summarised in these notes' own words. The book's own figures are not reproduced; the diagrams here are drawn fresh. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. The big idea
{: .era-1}

An application is **data-intensive** when managing data is one of its main challenges: storing and processing large volumes, coping with data that changes, keeping it consistent when things fail or run concurrently, and keeping services available. A **compute-intensive** system's challenge is different: splitting one huge computation across many processors.

Most data-intensive applications are assembled from standard building blocks, glued together with application code:

| Building block | What it does |
|---|---|
| **Database** | Stores data so it, or another application, can find it again later |
| **Cache** | Remembers the result of an expensive operation so reads are faster |
| **Search index** | Lets users search by keyword or filter data in different ways |
| **Stream processing** | Handles events and data changes as soon as they happen |
| **Batch processing** | Periodically crunches a large amount of accumulated data |

The book's stance: **no approach is fundamentally better than another; everything has pros and cons.** The skill it teaches is asking the right questions to compare data systems for a particular application. A second theme: different teams want very different things from the same data, and often never say so out loud, which causes disagreements about the "right" design.

**Where these ideas come from:** many of them started in **enterprise software**, meaning the needs and practices of big companies and governments, because for a long time only they had data big enough to need sophisticated solutions. Small enough data can simply live in a spreadsheet. Today small companies and startups also handle large data volumes, so the ideas apply to them too.

### Frontend vs backend

| Term | What it means |
|---|---|
| **Frontend** | Client-side code: the browser or mobile app. It usually handles only one user's data, and sometimes keeps some of it locally on the user's device. |
| **Backend** | Server-side code that handles requests, usually over HTTP (sometimes WebSocket), on behalf of **all** users. The hardest data problems live here. |
| **Data infrastructure** | The databases, caches, message queues and similar systems the backend reads from and writes to. |
| **Stateless application code** | Forgets everything about a request once it has handled it. Anything that must last between requests is kept on the client or in the data infrastructure. |
{: .wrap-first}

<div class="hook" markdown="1">
App servers forget; data infrastructure remembers. That is why the book is mostly about the backend.
</div>

## 2. Operational vs analytical systems
{: .era-2}

Three groups of people typically work with an organisation's data, and two newer roles connect them:

| Role | What they do |
|---|---|
| **Backend engineers** | Build services that read and update data, usually for external users |
| **Business analysts** | Write reports that help management decide what to do (**business intelligence, BI**) |
| **Data scientists** | Look for new insights, or build data-driven product features with ML/AI: recommendations ("people who bought X also bought Y"), risk scoring, spam filtering, search ranking |
| **Data engineers** | Connect the operational and analytical sides, and own the wider data infrastructure |
| **Analytics engineers** | Model and transform data so analysts and data scientists can use it |
{: .wrap-first}

Analysts and data scientists both do **analytics**: they read data that users and backend services created, and they usually don't change it (they may make derived copies). That gives the book's first big split:

- **Operational systems:** the backend services and data infrastructure where data is **created**. The application reads *and modifies* the data as users act.
- **Analytical systems:** hold a **read-only copy** of operational data, organised for analysis.

| Property | Operational (OLTP) | Analytical (OLAP) |
|---|---|---|
| Main way of reading | **Point queries:** fetch a few records by key | **Aggregate** (count, sum, average) over a huge number of records |
| Main way of writing | Create, update or delete single records as users act | Bulk import (**ETL**) or an event stream |
| Human user | End user of the web or mobile app | Internal analyst, supporting decisions |
| Machine use, e.g. | Checking whether an action is allowed | Spotting patterns of fraud or abuse |
| Queries | Fixed, written into the application | Ad hoc and exploratory |
| Query volume | Many small queries | Few queries, each complex |
| The data shows | The **latest state** | The **history** of what happened over time |
| Typical dataset | Gigabytes to terabytes | Terabytes to petabytes |

- **OLTP** = online transaction processing. "Transaction" first meant a commercial transaction (a sale, an order, a salary payment). It now means a group of reads and writes that form a logical unit. Chapter 8 defines it properly; Chapter 1 uses it loosely for low-latency reads and writes.
- **OLAP** = online analytical processing. The "online" is vague; it probably means analysts explore interactively rather than only running fixed reports.
- **Why OLTP users can't write their own SQL:** they might read or change data they have no permission for, or run expensive queries that slow the database for everyone else. Analytical databases, by contrast, let users write any SQL, by hand or through BI tools such as Tableau, Looker or Microsoft Power BI.
- **Product (real-time) analytics:** analytical queries built into a user-facing product. Systems such as Pinot, Druid and ClickHouse ingest data in real time and answer with low latency. Traditional OLAP ingests in batches and is tuned for high throughput.

<figure class="diagram">
<svg viewBox="0 0 1000 416" role="img" aria-labelledby="d1-title d1-desc">
<title id="d1-title">How data flows from operational systems to analytics and back</title>
<desc id="d1-desc">On the left, operational systems (OLTP) such as the customer-facing website, checkout and inventory each have their own database; data is created here. Data flows from them by ETL, ELT or event streams, either straight into the data warehouse or first into a data lake of raw files in any format on cheap object storage. The data warehouse, usually one per company, uses SQL and an analysis-friendly schema and serves business analysts with reports and dashboards. The data lake serves data scientists working on ML features, natural language processing, Pandas and Spark. Reverse ETL sends analytical output, such as a trained recommendation model, back into the operational systems.</desc>
<defs><marker id="d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Where data flows: operational systems → analytics (and back)</text>
<text class="t-sub" x="24" y="54">Data is created on the left and copied to the right. Analytical systems hold derived, read-only copies.</text>
<rect x="16" y="72" width="270" height="232" rx="12" style="fill:color-mix(in srgb, var(--era-2) 6%, #fff);stroke:var(--era-2);stroke-width:1.5"/>
<text class="t-head" x="32" y="98" style="fill:var(--era-2)">Operational systems (OLTP)</text>
<text class="t-sub" x="32" y="118">created here · systems of record</text>
<rect class="box" x="32" y="134" width="238" height="44" rx="8"/><text class="t-item" x="46" y="161">Website backend + its DB</text>
<rect class="box" x="32" y="188" width="238" height="44" rx="8"/><text class="t-item" x="46" y="215">Checkout (point of sale) + its DB</text>
<rect class="box" x="32" y="242" width="238" height="44" rx="8"/><text class="t-item" x="46" y="269">Inventory + its DB</text>
<path class="wire" d="M270 156H312M270 210H312M270 264H312M312 112V264"/>
<path class="wire" d="M312 112H696" marker-end="url(#d1-arrow)"/>
<text class="t-sub" x="330" y="104">classic ETL straight into the warehouse</text>
<path class="wire" d="M312 210H376" marker-end="url(#d1-arrow)"/>
<text class="t-cap" x="380" y="146">ETL / ELT OR EVENT STREAMS</text>
<rect x="380" y="156" width="240" height="112" rx="12" style="fill:color-mix(in srgb, var(--era-4) 8%, #fff);stroke:var(--era-4);stroke-width:1.5"/>
<text class="t-head" x="396" y="184" style="fill:var(--era-4)">Data lake</text>
<text class="t-item" x="396" y="208">Raw files in any format</text>
<text class="t-sub" x="396" y="230">no schema imposed</text>
<text class="t-sub" x="396" y="252">cheap object storage</text>
<path class="wire" d="M620 176L696 140" marker-end="url(#d1-arrow)"/>
<rect x="700" y="72" width="276" height="100" rx="12" style="fill:color-mix(in srgb, var(--era-5) 8%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-head" x="716" y="100" style="fill:var(--era-5)">Data warehouse</text>
<text class="t-item" x="716" y="124">Usually one per company, SQL</text>
<text class="t-sub" x="716" y="148">analysis-friendly schema</text>
<path class="wire" d="M838 172V194" marker-end="url(#d1-arrow)"/>
<rect class="box" x="700" y="198" width="276" height="56" rx="8"/>
<text class="t-head" x="716" y="222">Business analysts</text>
<text class="t-sub" x="716" y="242">BI reports and dashboards</text>
<path class="wire" d="M620 248L696 290" marker-end="url(#d1-arrow)"/>
<rect class="box" x="700" y="266" width="276" height="56" rx="8"/>
<text class="t-head" x="716" y="290">Data scientists</text>
<text class="t-sub" x="716" y="310">ML features, NLP, Pandas, Spark</text>
<path class="wire" d="M838 322V368H151V308" marker-end="url(#d1-arrow)"/>
<text class="t-item" x="170" y="392" style="font-weight:700">Reverse ETL:</text>
<text class="t-sub" x="268" y="392">analytical output, such as a trained recommendation model, goes back into operational systems</text>
</svg>
</figure>

<div class="hook" markdown="1">
**OLTP:** "find my order" (one row, right now). **OLAP:** "how did every store do in January?" (millions of rows, over time).
</div>

<div class="interview" markdown="1">
If a design question has both user-facing reads and writes *and* reporting or dashboards, say early that you'll keep them apart: an OLTP database for the app and a pipeline into an analytical store, so heavy queries never slow down users.
</div>

## 3. Warehouses, lakes and what came next
{: .era-3}

At first one database served both kinds of query; SQL handles both well. From the late 1980s and early 1990s, companies started running analytics on a separate database: the **data warehouse**. A large company may run dozens or hundreds of OLTP systems, each run by its own team, so letting analysts query them directly causes problems:

| Problem | What it means |
|---|---|
| **Data silos** | The data is spread across many operational systems, so one query can't easily combine it |
| **Wrong shape** | Schemas and layouts that suit OLTP suit analytics poorly (Chapter 3, stars and snowflakes) |
| **Performance** | Expensive analytical queries would slow the database down for the app's users |
| **Access** | OLTP systems may sit on a separate network analysts can't reach, for security or compliance |

### The vocabulary

| Term | What it means |
|---|---|
| **Data warehouse** | A separate database with a read-only copy of data from all the company's OLTP systems, so analysts can query freely without affecting them. Usually relational and queried with SQL. Stores data differently from OLTP databases (Chapter 4). |
| **ETL** | **Extract** from OLTP databases (periodic dump or continuous stream of updates), **transform** into an analysis-friendly schema and clean it, then **load** into the warehouse. |
| **ELT** | The same, but load first and transform inside the warehouse. |
| **Data connectors** | Services that pull data out of SaaS products (CRM, email marketing, card processing) through their APIs, because there is no direct database access. Examples: Fivetran, Singer, Airbyte. |
| **HTAP** | Hybrid transactional/analytical processing: OLTP and analytics in one system without ETL. Often two engines behind one interface. **Does not replace the warehouse**; it helps when one application needs both fast single-record reads and writes and large scans, e.g. fraud detection. **Why the split survives:** good practice gives each operational service its own database, so a company may have hundreds of them, while analysts need one warehouse that combines them all in a single query. |
| **Data lake** | A central store of **files in any format**, with no data model or schema imposed: database records (e.g. Avro, Parquet), text, images, video, sensor readings, feature vectors and more. More flexible and usually cheaper than relational storage, because it can sit on object storage. |
| **Sushi principle** | "Raw data is better": keep data raw in the lake and let each consumer transform it into the form it needs. |
| **Data pipeline** | The general form of ETL. Sometimes the lake is a stop on the way to the warehouse. |
| **Streams for analytics** | Instead of rerunning a file-based analysis daily, stream processing reacts within seconds, e.g. to block fraud or abuse (Chapter 12). |
| **Reverse ETL** | Analytical output flowing back into operational systems, e.g. an ML model trained on analytical data and deployed to serve recommendations (tools such as TFX, Kubeflow, MLflow). |
| **DataOps** | Treating analytics and pipelines as something to manage and operate, driven partly by governance, privacy and laws such as GDPR and CCPA. |
{: .wrap-first}

**Why data scientists wanted lakes:** SQL suits analysts, but data scientists need things it handles poorly:

- **Feature engineering:** turning rows and columns into numeric vectors (**features**) for training an ML model, usually with custom code.
- **NLP and computer vision:** pulling structured facts out of text (sentiment, topics) or photos.
- **Their own tools:** Pandas and scikit-learn in Python, R, and Spark rather than a relational database.

**The wider trend:** systems keep getting more specialised as workloads grow. General-purpose systems are comfortable at small scale; the bigger the scale, the more specialised the system.

<div class="hook" markdown="1">
**Warehouse:** labelled shelves, schema first. **Lake:** everything kept raw, sorted out by whoever needs it later.
</div>

<div class="interview" markdown="1">
An ML feature in a design (recommendations, fraud scores) usually means: collect events, train offline on the analytical side, then deploy the model back onto the operational path. That last step is reverse ETL.
</div>

## 4. Systems of record vs derived data
{: .era-4}

The second split, closely related to the first, helps make sense of how data flows through a system.

| Property | System of record | Derived data |
|---|---|---|
| Also called | **Source of truth** | (derived data system) |
| What it holds | The authoritative version; new data is written here **first** | The result of taking data from another system and transforming or processing it |
| Each fact is stored | **Once** (typically normalised) | Again, on purpose: it is **redundant** |
| If you lose it | It's gone | Rebuild it from the source |
| If the two disagree | It is correct **by definition** | It is the one that's wrong |
| Examples | The primary database | Caches, indexes, materialised views, denormalised values, transformed copies, ML models trained on the data, most analytical systems |

- Derived data is redundant, but it is often what makes reads fast, and one source can feed several derived views of the same data.
- Operational services usually mix both: primary databases (systems of record) plus indexes and caches (derived) for queries the primary can't answer quickly.
- **A database is just a tool.** Whether it is a system of record or a derived system depends on **how you use it**, not on the product.
- When the source changes, derived data needs a process to update it. Many databases assume they are the only database you use, which makes this integration hard; Chapter 11 covers data pipelines as the fix.

<div class="hook" markdown="1">
If you can delete it and rebuild it from somewhere else, it's derived.
</div>

<div class="interview" markdown="1">
Whenever a design has a database, a cache and a search index, name which one is the source of truth and how the others are kept in step. Interviewers often ask exactly this.
</div>

## 5. Cloud vs self-hosting
{: .era-5}

This is the build-or-buy question. A common rule of thumb: do in-house what is a **core competency or competitive advantage**; leave routine, commonplace work to a vendor (most companies don't make their own CPUs). For software there are two separate decisions: **who builds it** and **who runs it**.

<figure class="diagram">
<svg viewBox="0 0 1000 280" role="img" aria-labelledby="d2-title d2-desc">
<title id="d2-title">The spectrum from in-house software to cloud services</title>
<desc id="d2-desc">Four points on a spectrum. Bespoke software you write and run in-house. Off-the-shelf software, open source or commercial, that you self-host on premises, for example MySQL on your own servers. Off-the-shelf software you self-host on a cloud virtual machine, infrastructure as a service. A cloud service or SaaS product that the vendor builds and runs, used through an API or web interface. Moving left gives more control and needs more of your own investment; moving right gives less control and less effort, with a risk of vendor lock-in.</desc>
<defs><marker id="d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Build or buy: who writes the software, and who runs it?</text>
<rect x="24" y="56" width="228" height="120" rx="10" style="fill:color-mix(in srgb, var(--era-5) 12%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-head" x="40" y="86">Bespoke, in-house</text>
<text class="t-item" x="40" y="116">You write it</text>
<text class="t-item" x="40" y="140">You run it</text>
<rect x="268" y="56" width="228" height="120" rx="10" style="fill:color-mix(in srgb, var(--era-5) 8%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-head" x="284" y="86">Self-hosted, on premises</text>
<text class="t-item" x="284" y="116">Off-the-shelf software</text>
<text class="t-item" x="284" y="140">You run it on your hardware</text>
<text class="t-sub" x="284" y="162">e.g. MySQL on your servers</text>
<rect x="512" y="56" width="228" height="120" rx="10" style="fill:color-mix(in srgb, var(--era-5) 5%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-head" x="528" y="86">Self-hosted on a VM</text>
<text class="t-item" x="528" y="116">Off-the-shelf software</text>
<text class="t-item" x="528" y="140">You run it on a cloud VM</text>
<text class="t-sub" x="528" y="162">infrastructure as a service</text>
<rect x="756" y="56" width="220" height="120" rx="10" style="fill:#fff;stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-head" x="772" y="86">Cloud service / SaaS</text>
<text class="t-item" x="772" y="116">Vendor builds and runs it</text>
<text class="t-item" x="772" y="140">You use an API or web UI</text>
<path class="wire" d="M40 210H960" marker-start="url(#d2-arrow)" marker-end="url(#d2-arrow)"/>
<text class="t-item" x="24" y="244" style="font-weight:700">More control</text>
<text class="t-sub" x="24" y="264">more of your own skills, time and money</text>
<text class="t-item" x="878" y="244" style="font-weight:700">Less control</text>
<text class="t-sub" x="716" y="264">less effort, but vendor lock-in risk</text>
</svg>
</figure>

- **On premises** means your own hardware, even if it sits in a rented rack in someone else's datacenter.
- **IaaS** (infrastructure as a service) means VMs rented from a cloud provider. The software on them is still self-hosted.
- There are points in between too, such as running your own modified version of open-source software.
- Deployment tooling such as Kubernetes is deliberately out of the book's scope.

### When each one wins

| Factor | Cloud wins when | Self-hosting wins when |
|---|---|---|
| Skills | You don't yet know how to run the system; hiring and training people to run it is expensive | You already know how to set it up and run it |
| Load | Load swings a lot, so you can hand unused resources back. Analytics is the classic case: big bursts, then idle, and the faster you want interactive queries answered, the bigger the bursts. The saving matters most for large datasets; for small ones it is minor. | Load is predictable, so buying your own machines is often cheaper |
| Expertise vs tuning | The provider has learned from running it for many customers | You can configure and tune it for your own workload; a vendor won't customise it for you |
| Special needs | | You need full control of the hardware (e.g. high-frequency trading), or the system predates the cloud |

**The biggest downside of a cloud service is that you have no control over it:**

- A missing feature? You can only ask the vendor nicely.
- An outage? You wait.
- A bug or slowdown? Hard to diagnose without the OS metrics and server logs you'd have on your own machines.
- The service shuts down, gets too expensive, or changes for the worse? You're forced to migrate, because running the old version yourself is rarely possible. Without standard APIs, switching is costly: **vendor lock-in**.
- A provider in another country can become off limits through sanctions if a political conflict arises.
- You must trust the provider to keep the data secure, which complicates privacy and security compliance.

**It isn't all or nothing.** Despite these risks, more and more new applications are built on cloud services, and many organisations take a **hybrid** approach, using the cloud for some parts of a system. But the cloud won't replace every in-house system: many older systems predate it, and specialist needs that no cloud service meets still require in-house systems.

### Cloud native architecture

Almost any software you could self-host can also be offered as a cloud service, and **managed services** now exist for many popular data systems: the provider runs the same software for you. That is not the same as being **cloud native**, which means designed from the ground up to take advantage of cloud services. It is the cloud native systems that have shown better performance on the same hardware, faster recovery from failures, faster scaling to match load, and support for larger datasets.

| Category | Self-hosted | Cloud native |
|---|---|---|
| Operational / OLTP | MySQL, PostgreSQL, MongoDB | AWS Aurora, Azure SQL DB Hyperscale, Google Cloud Spanner |
| Analytical / OLAP | Teradata, ClickHouse, Spark | Snowflake, Google BigQuery, Azure Synapse Analytics |

**Layering:** self-hosted software needs only generic resources (CPUs, RAM, a filesystem, an IP network), so it runs fine on cloud VMs, but you administer it yourself. Cloud native services instead build higher-level services on top of lower-level cloud services:

- **Object storage** (Amazon S3, Azure Blob Storage, Cloudflare R2) offers a simpler API than a filesystem, but hides the machines: data is spread automatically, you never run out of disk on one machine, and failed disks lose no data.
- **Services on services:** Snowflake, a cloud data warehouse, stores its data in S3, and other services are built on Snowflake.
- **Rule of thumb:** higher-level abstractions fit narrower use cases. If one fits your needs, use it; build from lower-level parts only when nothing fits.

### Separating storage and compute

<figure class="diagram">
<svg viewBox="0 0 1000 380" role="img" aria-labelledby="d3-title d3-desc">
<title id="d3-title">Storage and compute: a traditional server versus a cloud native system</title>
<desc id="d3-desc">Left: a traditional server, where one machine has the CPU and RAM and its own local disks with RAID copies. Storage and compute live together and the disk is treated as durable. Right: a cloud native system. Compute nodes are virtual machines whose local disk is only an ephemeral cache, lost if the VM fails or moves. Over the network they use either a virtual block disk such as Amazon EBS, where every I/O is a network call, or an object store such as Amazon S3 for large files from hundreds of kilobytes to several gigabytes. Storage and compute are separated, and many customers share the same hardware.</desc>
<defs><marker id="d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Where the data lives: one machine vs cloud native</text>
<rect class="box-soft" x="24" y="56" width="420" height="300" rx="12"/>
<text class="t-cap" x="44" y="84">TRADITIONAL SERVER</text>
<rect class="box" x="44" y="100" width="380" height="56" rx="8"/>
<text class="t-head" x="60" y="134">CPU + RAM (compute)</text>
<path class="wire" d="M234 156V182" marker-end="url(#d3-arrow)"/>
<rect class="box" x="44" y="186" width="380" height="56" rx="8"/>
<text class="t-head" x="60" y="210">Local disks</text>
<text class="t-sub" x="60" y="230">RAID keeps copies on several disks</text>
<text class="t-item" x="44" y="282">Storage and compute in the same machine</text>
<text class="t-item" x="44" y="306">Disk is treated as durable</text>
<text class="t-item" x="44" y="330">RAID survives one disk failing</text>
<rect x="476" y="56" width="500" height="300" rx="12" style="fill:color-mix(in srgb, var(--era-5) 5%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-cap" x="496" y="84" style="fill:var(--era-5)">CLOUD NATIVE</text>
<rect class="box" x="496" y="100" width="460" height="56" rx="8"/>
<text class="t-head" x="512" y="124">Compute nodes (VMs)</text>
<text class="t-sub" x="512" y="144">local disk = throwaway cache, lost if the VM fails or moves</text>
<path class="wire" d="M610 156V182" marker-end="url(#d3-arrow)"/>
<path class="wire" d="M842 156V182" marker-end="url(#d3-arrow)"/>
<text class="t-cap" x="682" y="176">NETWORK</text>
<rect class="box" x="496" y="186" width="224" height="64" rx="8"/>
<text class="t-head" x="512" y="212">Virtual disk (EBS)</text>
<text class="t-sub" x="512" y="234">a network call per I/O</text>
<rect class="box" x="732" y="186" width="224" height="64" rx="8"/>
<text class="t-head" x="748" y="212">Object store (S3)</text>
<text class="t-sub" x="748" y="234">large files: 100s of KB to GBs</text>
<text class="t-item" x="496" y="282">Storage and compute are separated</text>
<text class="t-item" x="496" y="306">Many customers share the hardware</text>
<text class="t-item" x="496" y="330">Cloud native systems avoid virtual disks</text>
</svg>
</figure>

| Term | What it means |
|---|---|
| **RAID** | Redundant array of independent disks: copies of the data on several disks in the same machine, so one disk can fail without data loss. Done in hardware or by the OS, invisible to applications. |
| **Local instance disk** | In the cloud, treated as an **ephemeral cache**, not long-term storage: it becomes unreachable if the VM fails or is replaced by a bigger or smaller one on another machine. |
| **Virtual block device** | Amazon EBS, Azure managed disks, Google Cloud persistent disks: a separate service that pretends to be a disk (blocks typically 4 KiB) and can be moved between VMs. Lets old disk-based software run in the cloud, but adds overhead, and since every I/O is a network call the app becomes sensitive to network glitches. |
| **Object storage for databases** | Built for long-term storage of fairly large files (hundreds of KB to several GB). Database rows are much smaller, so cloud databases keep small values in a separate service and store big blocks of many values in the object store (Chapter 4). |
| **Disaggregation** | Storage and compute on different machines. S3 only stores files; to analyse them, the data must travel over the network to wherever the code runs. |
| **Multitenancy** | Many customers' data and computation on the same shared hardware and service. Better utilisation, easier scaling and management, but needs careful engineering so one customer can't hurt another's performance or security. |
{: .wrap-first}

### Operations in the cloud era

- **Roles:** database administrators (DBAs) and sysadmins → **DevOps** (developers and operations sharing responsibility) → **SRE** (site reliability engineering), Google's version of the idea.
- **The goal hasn't changed:** deliver services reliably and keep production stable. The tools and processes have.
- **What DevOps/SRE emphasise:** automation and repeatable processes over one-off manual jobs; ephemeral VMs and services over long-running servers; frequent application updates; learning from incidents; keeping knowledge about the system as people come and go.
- **A split in roles:** operations teams at infrastructure companies specialise in running one service for many customers, while those customers spend as little effort as possible on infrastructure.

| Before (self-hosted) | With cloud services |
|---|---|
| Capacity planning: add disks before they fill up | **Financial planning:** metered billing, but you must know what you pay for and why |
| Performance optimisation | **Cost optimisation** |
| Provisioning machines, moving services, patching the OS | Choosing the right service, integrating services (few standards, lots of manual work), migrating between them, knowing quotas and limits before you hit them |
| Securing the app and its libraries, watching load, finding the cause of slowdowns and outages | Still yours. These can't be outsourced. |
{: .wrap-first}

<div class="hook" markdown="1">
The cloud doesn't remove operations. It turns capacity planning into cost planning.
</div>

<div class="interview" markdown="1">
Asked "would you use managed service X?", answer with the trade-off: the team's skills, how much the load varies, lock-in, control and debuggability, compliance. "Cloud is always cheaper" is not an answer.
</div>

## 6. Distributed vs single-node systems
{: .era-6}

A **distributed system** is several machines communicating over a network; each participating process is a **node**.

| Reason to distribute | What it means |
|---|---|
| **Inherent distribution** | Users on their own devices have to communicate over a network |
| **Requests between cloud services** | Data stored in one service and processed in another must cross the network, so cloud native systems and microservices are distributed |
| **Fault tolerance / high availability** | Keep working when a machine, the network or a whole datacenter fails: another machine takes over |
| **Scalability** | The data or computation outgrows one machine |
| **Latency** | Servers in several regions, so each user is served from nearby |
| **Elasticity** | Scale up and down with demand and pay only for what you use, instead of sizing one machine for peak load |
| **Specialised hardware** | Match machines to the work: many disks for storage, lots of CPU and RAM for analysis, GPUs for ML |
| **Legal compliance** | Data residency laws can require data about a country's residents to stay in that country |
| **Sustainability** | Run jobs where and when renewable electricity is plentiful and cheap |
{: .wrap-first}

### What distribution costs you

- **Every network call can fail.** The network breaks, or the service is overloaded or crashes, and the request times out. You don't know whether it was received, so a blind retry may not be safe (Chapter 9).
- **The network is slow** compared with calling a function in the same process. For large data, move the computation to the data rather than the data to the computation.
- **More nodes aren't always faster:** a simple single-threaded program on one computer can beat a cluster with over 100 CPU cores.
- **Troubleshooting is hard.** The answer is **observability**: collect data about how the system runs so you can query both high-level metrics and individual events. Tracing tools (OpenTelemetry, Zipkin, Jaeger) show which client called which server, for what, and how long it took.
- **Consistency across services** becomes the application's problem once each service has its own database. Distributed transactions (Chapter 8) exist but are rarely used with microservices: they work against service independence, and many databases don't support them.
- **So:** one machine is often much simpler and cheaper. CPUs, memory and disks keep getting bigger, faster and more reliable, and single-node databases such as DuckDB, SQLite and KùzuDB handle many workloads (Chapter 4).

### Microservices and serverless

| Term | What it means |
|---|---|
| **Client/server** | The most common way to distribute: clients send requests to servers, usually over HTTP. One process can be both. |
| **SOA → microservices** | Service-oriented architecture, refined into microservices: each service has **one well-defined purpose**, an **API** reachable over the network, and **one team** responsible for it. |
| **Why split into services** | Each service can be updated on its own (less coordination between teams), given the hardware it needs, and reimplemented behind its API without affecting clients. Each service usually has its **own database**: sharing one would make the schema part of the API and let one service's queries slow another. |
| **What it costs** | Testing needs all the dependent services running. Every service needs deployment, scaling, logs, monitoring and alerting (Kubernetes is popular for this). Changing APIs can break clients, often discovered only late in staging or production (OpenAPI and gRPC help; Chapter 5). |
| **What microservices really solve** | **A people problem**, solved with technology: letting teams make progress without coordinating. Valuable in a big company; in a small one, probably unnecessary overhead. |
| **Serverless / FaaS** | Function as a service: the provider allocates and frees resources automatically per request, and you pay only while your code runs. Metered billing for compute, as cloud storage did for disks. |
| **Serverless catches** | Execution time limits, restricted runtimes, slow cold starts. It still runs on servers, just maybe a different one each time. "Serverless" is also used by services such as BigQuery and some Kafka offerings to mean "autoscales and bills by usage". |
{: .wrap-first}

### Cloud computing vs supercomputing

Cloud computing isn't the only way to build large-scale systems. **High-performance computing (HPC)**, also called supercomputing, overlaps with it but has different priorities and techniques:

| Aspect | Cloud computing | Supercomputing (HPC) |
|---|---|---|
| Typical work | Online services and business data systems that must stay available | Compute-heavy science: weather, climate, molecular dynamics, optimisation, partial differential equations |
| When a node fails | Keep serving; stopping the whole cluster isn't acceptable | Stop the job, repair the node, restart from the last checkpoint |
| Trust and security | Machines and network shared by organisations that don't trust each other: VMs, encryption, authentication | Shared memory and RDMA for speed, assuming the users trust each other |
| Network | IP and Ethernet in Clos topologies, for high bisection bandwidth | Specialised meshes and toruses, tuned for known communication patterns |
| Geography | Nodes across several regions | Nodes close together |

Large analytical systems share some HPC traits, but the book focuses on services that must stay available all the time.

<div class="hook" markdown="1">
Distribute because something forces you to (users, failures, scale, law), not because it sounds modern.
</div>

<div class="interview" markdown="1">
Start with the simplest single-node design and its numbers. Distribute only where a requirement forces it (availability, scale, latency, data residency), and name the cost you're taking on: partial failure, network latency, harder debugging, consistency across services.
</div>

## 7. Data systems, law and society
{: .era-7}

Architecture is shaped by the business's needs **and** by the rights of the people whose data it holds. Engineers are increasingly expected to take responsibility for society, not only the business.

- **GDPR** (in force since 2018) gives residents of many European countries more control and legal rights over their personal data. Similar laws exist elsewhere, such as the **CCPA** in California. AI rules such as the **EU AI Act** add further limits on using personal data.
- Even where no law applies, systems affect people: social media shapes how news is consumed and can sway elections; automated systems decide on loans, insurance, job interviews and who is suspected of a crime.
- Not everyone needs to be a legal expert, but basic awareness of law and ethics matters as much as basic knowledge of distributed systems.

| Idea | What it means |
|---|---|
| **Right to be forgotten** | GDPR's right to have your data erased on request. Hard in practice: many systems rely on **append-only logs** and immutable files, and the data may already be copied into derived datasets such as **ML training data**. |
| **No list of "GDPR-compliant" technology** | The law sets high-level principles open to interpretation, deliberately not technologies, because those change. |
| **The real cost of storing data** | More than the storage bill: liability and reputational damage if it leaks, and legal costs or fines if storing or processing it breaks the law. |
| **Safety risk to users** | Governments or police can compel companies to hand data over. Where data could reveal criminalised behaviour, even location data or an IP address log can put users in danger. |
| **Data minimisation** | Also known by the German word *Datensparsamkeit*: once all the risks are counted, some data isn't worth keeping. The opposite of "big data" thinking, which stores everything in case it's useful later. |
| **GDPR purpose limits** | Personal data may be collected only for a specified, explicit purpose, not reused for other purposes, and not kept longer than that purpose needs. |
| **PCI standards** | Card companies require payment processors to follow Payment Card Industry standards, checked by frequent independent audits. |
| **SOC 2** | Many buyers require software vendors to comply with Service Organization Control (SOC) Type 2, also verified by third-party audits. |
{: .wrap-first}

<div class="hook" markdown="1">
Every row you store is a liability as well as an asset.
</div>

<div class="interview" markdown="1">
When a design stores personal data, mention retention and deletion: how a delete request reaches every derived copy (caches, search indexes, the warehouse, ML training sets). It shows you think past the happy path.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| OLTP vs OLAP | Few records by key, the latest state, for app users **vs** scans and aggregates over history, for analysts |
| Traditional OLAP vs product analytics | Batch ingest, high throughput, internal analysts **vs** real-time ingest, low latency, inside a user-facing product (Pinot, Druid, ClickHouse) |
| ETL vs ELT | Transform **before** loading **vs** transform inside the warehouse **after** loading |
| ETL vs reverse ETL | Operational → analytical **vs** analytical → operational (e.g. deploying a trained model) |
| Data warehouse vs data lake | Relational, SQL, a schema for BI **vs** files in any format, no schema, for data science, cheaper |
| HTAP vs data warehouse | One application needing fast single-record access and big scans **vs** one company-wide store combining many sources. HTAP doesn't replace the warehouse. |
| System of record vs derived data | Authoritative, written first, each fact once **vs** a redundant copy you can rebuild, kept for faster reads |
| Local disk vs virtual disk vs object store | Throwaway cache on the VM **vs** network block device such as EBS (a network call per I/O) **vs** a service for large files such as S3 |
| Managed service vs cloud native | The provider runs ordinary self-hostable software for you **vs** a system designed for the cloud from the ground up (e.g. Aurora, Snowflake), which is where the performance, recovery and scaling gains come from |
| On premises vs IaaS | Your own hardware (even in a rented rack) **vs** VMs rented from a cloud. Either way, you self-host the software. |
| SOA vs microservices | Microservices refine SOA: one purpose, one team, its own database per service |
| Serverless vs "no servers" | There are still servers; you just don't manage them or pay for idle time |
| Cloud vs HPC when a node fails | Keep serving **vs** stop everything and restart from a checkpoint |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| What makes an application data-intensive rather than compute-intensive? | Managing data is a main challenge: volume, change, consistency through failures and concurrency, availability. Compute-intensive means parallelising one huge computation. |
| Name four reasons analysts shouldn't query OLTP databases directly. | Data silos; schemas that suit OLTP, not analytics; expensive queries slow the app; the network may be off limits for security or compliance. |
| What's the difference between a data warehouse and a data lake? | A warehouse is a relational, SQL-queried copy shaped for BI. A lake holds files in any format with no imposed schema, mainly for data scientists, and is usually cheaper. |
| What is the sushi principle? | "Raw data is better": keep data raw and let each consumer transform it for its own needs. |
| How do you tell whether a database is a system of record? | It is where data is written first and it holds the authoritative version. That depends on how it's used, not on the product. |
| Why do companies keep a separate warehouse even though HTAP exists? | Each operational service should have its own database, so there may be hundreds; analysts need one warehouse that combines them in a single query. HTAP helps one application that needs both workloads. |
| Give two situations where self-hosting is likely cheaper than the cloud. | The team already knows how to run the system, and the load is predictable. |
| Why does the cloud save more money on large analytical datasets than on small ones? | Fast interactive queries over lots of data need many resources in short bursts, then sit idle. In the cloud you hand them back; with small datasets the bursts are small, so the saving is minor. |
| What's the difference between a managed service and a cloud native system? | A managed service is ordinary self-hostable software that the provider runs for you. A cloud native system is designed for the cloud from the start, which is what brings the performance, recovery and scaling gains. |
| Why do cloud native databases avoid virtual block disks? | Emulating a disk adds overhead, and every I/O becomes a network call, so network glitches hurt. They use object storage for large blocks plus a separate service for small values. |
| What does "capacity planning becomes financial planning" mean? | With metered billing you no longer buy disks in advance, but you must track what you use and pay for. Performance tuning becomes cost tuning. |
| Name three costs of going distributed. | Any of: requests can fail or time out with an unknown outcome; network calls are slow; troubleshooting is hard (needs observability); keeping data consistent across services' databases is your problem. |
| What problem do microservices really solve? | A people problem: letting many teams work and deploy independently. In a small company they are probably unnecessary overhead. |
| Name three limits of serverless. | Execution time limits, restricted runtime environments, slow cold starts. |
| How does HPC handle a failed node, compared with the cloud? | HPC stops the job, fixes the node and restarts from the last checkpoint. Cloud services keep serving users. |
| Why is the right to be forgotten hard to implement? | Many systems are built on append-only, immutable logs, and the data may already be copied into derived datasets such as ML training data. |
| What is data minimisation? | Deciding some data isn't worth its risks and not keeping it (*Datensparsamkeit*). It matches GDPR's purpose limits. |
{: .wrap-first}

## Where Chapter 1 points next
{: .era-none}

| Idea from Chapter 1 | Chapter |
|---|---|
| Performance, reliability and fault tolerance, scalability | 2. Defining Nonfunctional Requirements |
| Relational model, star and snowflake schemas, normalisation, DataFrames | 3. Data Models and Query Languages |
| How OLTP and OLAP store data differently; single-node databases; databases on object storage | 4. Storage and Retrieval |
| File formats (Avro, Parquet), API evolution (OpenAPI, gRPC), REST and RPC | 5. Encoding and Evolution |
| Fault tolerance through redundancy | 6. Replication |
| What a transaction really is; distributed transactions | 8. Transactions |
| Network failures, timeouts and unsafe retries | 9. The Trouble with Distributed Systems |
| Data pipelines as an approach to data integration across many systems | 11. Batch Processing |
| Events as streams for analytics | 12. Stream Processing |
| Ethics, bias and legal compliance | 14. Doing the Right Thing |
{: .wrap-first}
