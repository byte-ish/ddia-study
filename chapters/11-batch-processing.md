---
layout: default
title: "Chapter 11: Batch Processing"
description: "Cheat sheet for DDIA 2nd edition, Chapter 11: why batch jobs treat input as immutable, Unix pipelines and sorting vs in-memory aggregation, distributed filesystems and object stores, job orchestrators and schedulers, workflows and fault handling, MapReduce and dataflow engines, the shuffle, sort-merge joins and grouping, SQL and DataFrames, and batch use cases from ETL to ML and serving derived data."
permalink: /batch-processing/
chapter: 11
nav_title: Batch processing
---

# Chapter 11: Batch Processing

<p class="lead">Not everything is a request waiting for a fast reply. Batch jobs chew through large, read-only inputs and write fresh outputs from scratch, which makes them cheap, easy to rerun and forgiving of bugs. This chapter starts with a Unix pipeline, scales the same ideas out to a cluster (a distributed filesystem, a scheduler and a shuffle), and ends with what batch jobs are used for today: ETL, analytics, machine learning and building the datasets that online systems serve.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 11 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 10 of the 1st edition (2017). **New or much expanded:** **object stores** as the storage layer, **job orchestration** (Kubernetes and YARN, resource allocation, preemption and spot instances), **workflow schedulers** such as Airflow, Dagster and Prefect, **batch processing and cloud warehouses converging**, **DataFrames**, and a whole section on **batch use cases** (ETL with data mesh and data contracts, the data lakehouse, machine learning and LLM data preparation, and serving derived data through streams or bulk loads). MapReduce is now treated mostly as history: the book calls it **largely obsolete**.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a recipe website's access log, Asha and Ben's page views joined with their home cities) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. What batch processing is, and why it's forgiving
{: .era-1}

| Style | How it works | Main performance measure |
|---|---|---|
| **Online systems** | A request or query arrives; answer as fast as possible (browsers, APIs, databases, caches, search indexes) | **Response time**; often need fault tolerance for **high availability** |
| **Batch processing** (**offline systems**) | A job reads a large, **read-only** input and writes output **generated from scratch** each run: training an AI model, bulk transformations, analytics over huge datasets. Runs for minutes to days, often on a schedule (e.g. daily) | **Throughput**: data processed per unit of time |
| **Stream processing** (Chapter 12) | Like batch, but the job never finishes: it keeps watching the input and processes changes **shortly after they happen** | Somewhere between the two |
{: .wrap-first}

The output is **derived data** (Chapter 1): don't like it? Delete it, fix the job, rerun. Treating inputs as **immutable** and avoiding **side effects** (like writing to external databases) gives:

| Benefit | Why |
|---|---|
| **Human fault tolerance** | Deploy a bug that corrupts the output? Roll back the code and rerun, or switch back to the **old output** kept in another directory. Object stores and **open table formats** call this **time travel**. A read/write database can't do this: rolling back code doesn't fix bad data it already wrote |
| **Faster feature development** | Mistakes aren't irreversible, so you can move quickly: the principle of **minimising irreversibility**, good for Agile |
| **Reuse of inputs** | The same files can feed many jobs, including **monitoring jobs** that check an output looks right (e.g. compare it with the previous run) |
| **Efficient use of resources** | Batch-processing through OLTP databases and application servers is possible but much more **expensive** |
{: .wrap-first}

- **Downsides:** with most frameworks, other jobs can use the output only **after the whole job finishes**; and changing **even one byte** of input means reprocessing the **entire** input.
- **Fault handling varies:** some systems abort and restart the whole job; others let a job finish despite crashing nodes.
- **Batch vs online is blurry:** a long database query looks a lot like a batch job. Batch is a key building block for **data integration** (combining systems to do what none does alone), e.g. **ETL**.

### A short history

| Era | What happened |
|---|---|
| **MapReduce (Google, 2004)** | Reimplemented in **Hadoop**, **CouchDB**, **MongoDB**. A **low-level** model, less sophisticated than warehouse query engines. A leap in scale on commodity hardware then; now **largely obsolete** and no longer used at Google |
| **Today** | **Spark**, **Flink** and data warehouse query engines: still sharding and parallelism, but far better caching and execution. Operations are largely solved, so focus moved to **usability**: dataflow APIs, query languages, DataFrames |
| **Workflow orchestration** | Hadoop-centric **Oozie** and **Azkaban** replaced by general tools: **Airflow**, **Dagster**, **Prefect** |
| **Storage** | From distributed filesystems (**HDFS**, **GlusterFS**, **CephFS**) towards **object storage** like **S3**; cloud warehouses (**BigQuery**, **Snowflake**) blur the line between warehouse and batch |
{: .wrap-first}

<div class="hook" markdown="1">
**Batch = read immutable input, write fresh output, measure throughput.** Bugs are fixed by rerunning, not by repairing data.
</div>

## 2. Batch processing with Unix tools
{: .era-2}

A web server appends a line per request to an access log. In the **NGINX** default format a line holds the client IP, the user (a hyphen if not logged in), the time, the request line, the status code, the response size, the **referrer** and the **user agent**. Log parsing sounds contrived but runs everything from ad pipelines to payments, and drove the rise of MapReduce and **"big data"**.

The five most popular pages on a recipe site, with a Unix pipeline (run on a made-up 2,000-line log to produce the output shown):

```bash
cat access.log |         # read the log (awk could read the file itself; cat shows the flow)
  awk '{print $7}' |     # 7th whitespace-separated field: the requested URL
  sort |                 # identical URLs now sit next to each other
  uniq -c |              # collapse adjacent duplicates, prefixing a count
  sort -r -n |           # numeric sort on that count, largest first
  head -n 5              # keep the top five
```

```text
 424 /recipes/dal-makhani
 408 /favicon.ico
 350 /
 290 /css/site.css
 281 /recipes/lemon-rice
```

- Obscure-looking but **very powerful**: it handles **gigabytes in seconds**, and is easy to change: skip CSS files with `awk '$7 !~ /\.css$/ {print $7}'`, or count top client IPs with `{print $1}`.
- `awk`, `sed`, `grep`, `sort`, `uniq` and `xargs` cover many analyses in minutes and perform surprisingly well.

The same job as a small Python program (run on the same log, same output):

```python
from collections import Counter

counts = Counter()
with open("access.log") as log:
    for line in log:
        counts[line.split()[6]] += 1      # 7th whitespace-separated field: the URL

for url, n in counts.most_common(5):
    print(n, url)
```

### Sorting vs in-memory aggregation

Less concise, a matter of taste, but the **execution** differs, and that matters on big inputs:

| | **In-memory hash table** (the Python script) | **Sorting** (the Unix pipeline) |
|---|---|---|
| **How it counts** | One counter per distinct URL | Repeats each URL, sorts so duplicates are adjacent, counts runs |
| **Memory** | The **working set** (memory needing random access) is the number of **distinct** URLs; a million hits on one URL is still one entry. Often fits in about 1 GB, even on a laptop | Sorts chunks in memory, writes them as sorted **segment files**, then **merges** them (like LSM storage, Chapter 4). **Mergesort** is sequential, which disks handle well |
| **Best when** | The working set fits in memory | The working set is **bigger than memory** |
{: .wrap-first}

- **GNU Coreutils `sort`** spills to disk automatically and **parallelises across CPU cores**, so the pipeline scales to large data without running out of memory; the bottleneck becomes **reading the input from disk**.
- The limit: Unix tools run on **one machine**. Data too big for its memory **and** disk needs a distributed framework.

<div class="hook" markdown="1">
**Hash table when the distinct keys fit in memory; sort and merge when they don't.** `sort | uniq -c` is a tiny MapReduce.
</div>

## 3. The distributed operating system, and distributed filesystems
{: .era-3}

The Unix example has three parts; distributed batch frameworks have the same three, like a **distributed operating system**:

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c11d1-title c11d1-desc">
<title id="c11d1-title">One machine vs a cluster: the same three parts</title>
<desc id="c11d1-desc">Two columns compare a single Unix machine with a distributed batch framework. Storage: the operating system's filesystem on local disks, versus a distributed filesystem such as HDFS or an object store such as S3. Scheduling: the kernel's scheduler giving processes CPU time, versus a job orchestrator such as Kubernetes or YARN deciding which tasks run on which nodes. Programs and data flow: Unix programs joined by pipes through stdin and stdout, versus tasks that pass data through files in the distributed filesystem or directly over the network.</desc>
<text class="t-title" x="24" y="32">A cluster is a distributed operating system</text>
<g class="t-cap"><text x="240" y="66">ONE UNIX MACHINE</text><text x="636" y="66">DISTRIBUTED BATCH FRAMEWORK</text></g>
<g class="t-head"><text x="24" y="112">Storage</text><text x="24" y="182">Scheduling</text><text x="24" y="252">Programs</text></g>
<g class="box"><rect x="240" y="82" width="340" height="56" rx="10"/><rect x="240" y="152" width="340" height="56" rx="10"/><rect x="240" y="222" width="340" height="56" rx="10"/>
<rect x="636" y="82" width="340" height="56" rx="10" style="stroke:var(--era-3)"/><rect x="636" y="152" width="340" height="56" rx="10" style="stroke:var(--era-3)"/><rect x="636" y="222" width="340" height="56" rx="10" style="stroke:var(--era-3)"/></g>
<g class="t-sub"><text x="256" y="106">The OS filesystem (ext4, XFS) over</text><text x="256" y="126">local disks, with a page cache</text>
<text x="256" y="176">The kernel's scheduler shares CPU</text><text x="256" y="196">time and memory between processes</text>
<text x="256" y="246">awk, sort, uniq joined by pipes</text><text x="256" y="266">(stdin → stdout)</text>
<text x="652" y="106">A distributed filesystem (HDFS) or</text><text x="652" y="126">an object store (S3)</text>
<text x="652" y="176">A job orchestrator (Kubernetes, YARN)</text><text x="652" y="196">places tasks on nodes</text>
<text x="652" y="246">Tasks pass data through files in</text><text x="652" y="266">shared storage, or over the network</text></g>
<g class="wire"><path d="M584 110H632M584 180H632M584 250H632"/></g>
</svg>
</figure>

### Distributed filesystems mirror local ones

| Local layer | What it does | Distributed equivalent |
|---|---|---|
| **Block device drivers** | Read and write raw blocks on disk | Files split into **blocks** spread across machines, each machine running a **data node** daemon that serves its blocks over the network (HDFS **DataNodes**, GlusterFS **glusterfsd**) |
| **Page cache** | Keeps recent blocks in memory | Blocks are files on data nodes, so each node's **OS page cache** helps; some add tiers (**JuiceFS** client-side and local-disk caches) |
| **Filesystem** (ext4, XFS) | Splits files into blocks; tracks metadata: inodes, directories, free space, permissions | A **metadata service**: Hadoop's **NameNode**; **DeepSeek's 3FS** keeps metadata in a key-value store such as **FoundationDB** |
| **Virtual filesystem (VFS)** | One API for applications whatever the filesystem | The DFS **protocol**, a pluggable interface: the **S3 API** is implemented by **MinIO**, **Cloudflare R2**, **Tigris**, **Backblaze B2** and others |
{: .wrap-first}

- **Block size:** HDFS defaults to **128 MB**; JuiceFS and many object stores use **4 MB**; ext4 uses **4,096 bytes**. Big blocks mean **less metadata** (matters at petabytes) and less **seek overhead** relative to reading.
- **No partial-block waste:** a DFS sits on top of an OS filesystem, so its last block can be short: a **900 MB** file in 128 MB blocks is **seven full blocks plus one 4 MB block**.
- **POSIX-compatible DFSs** plug into the OS's VFS via **FUSE** (Filesystem in Userspace) or **NFS** (Network File System, the best-known DFS protocol, originally many clients and **one server**). **Amazon EFS** and **Archil** offer far more scalable NFS-compatible systems: clients still see one endpoint, backed by distributed metadata and data nodes.

### Shared-nothing, replicated, often erasure-coded

- DFSs are **shared-nothing** (Chapter 2): ordinary computers on a normal datacentre network. Compare **shared-disk** **NAS** (network attached storage) and **SAN** (storage area network): a central appliance, often custom hardware and special networks like **Fibre Channel**.
- **Commodity hardware** is cheaper but fails more, so blocks are **replicated** across machines. That also lets the scheduler run a task on **any node holding a replica** of its input.
- Replication can be plain copies (Chapter 6) or **erasure coding** such as **Reed–Solomon codes**: recovers lost data with **less storage overhead** than full copies. Like **RAID**, but across machines over a normal network.

<div class="hook" markdown="1">
**A cluster has a filesystem, a scheduler and programs, like one OS.** A DFS is blocks on data nodes plus a metadata service, replicated or erasure-coded across cheap machines.
</div>

## 4. Object stores
{: .era-4}

**Amazon S3**, **Google Cloud Storage**, **Azure Blob Storage** and **OpenStack Swift** are now a popular alternative to DFSs. The line is blurry (**FUSE drivers** make S3 look like a filesystem; **JuiceFS** and **Ceph** offer both APIs), but APIs, performance and consistency **differ a lot**: check a system really behaves as you expect, not just that it implements the API.

- An object's URL like `s3://recipe-photos/2026/03/14/dal.jpg` names a **bucket** (`recipe-photos`, globally unique) and a **key** (`/2026/03/14/dal.jpg`, unique within the bucket).

| | **Distributed filesystem** | **Object store** |
|---|---|---|
| **Writes** | Files can be modified (file handles, `fopen`, `fseek`) | `get` and `put` only; objects are **immutable**: to change one, **rewrite it whole**, like a key-value store. **Azure Blob Storage** and **S3 Express One Zone** allow appends; most don't |
| **Directories** | Real directories | **No directories**: slashes are just part of the key. Listing by **prefix** acts like a recursive `ls -R`, and **empty directories can't exist** (people create a **zero-byte object** as a placeholder) |
| **Links, locks, renames** | Hard and symbolic links, file locking, **atomic renames** | No links or locks; a rename is a **copy then delete** (not atomic), and renaming a "directory" means renaming **every object** under it |
| **Object size** | Optimised for large files (MB to GB) and fewer, larger reads | The same, though **S3 Express One Zone** now offers **single-digit-millisecond** latency and key-value-like pricing for small, frequent access |
| **Compute placement** | HDFS can run a task **on the machine holding the file**, saving bandwidth when the code is smaller than the data | Storage and compute **separate**: more bandwidth, but modern datacentre networks are fast, and CPU and memory **scale independently** of storage |
{: .wrap-first}

By contrast, Chapter 4's **key-value stores** are tuned for **small values** (kilobytes) and frequent low-latency reads and writes.

<div class="hook" markdown="1">
**Object stores: immutable objects, keys that only look like paths, no atomic rename, compute kept apart from storage.**
</div>

<div class="interview" markdown="1">
When a pipeline writes to S3, say how readers avoid seeing half-written output: write to a fresh prefix and flip a pointer, or use a table format (Iceberg, Delta) that commits atomically. "Rename the folder when done" doesn't work on object stores: renames aren't atomic.
</div>

## 5. Job orchestration
{: .era-5}

On one machine the **kernel** starts the processes, connects pipes, allocates memory and schedules the CPU. In a cluster that's the **job orchestrator**'s role (**Kubernetes**, **Hadoop YARN**, "Yet Another Resource Negotiator").

A request to start a job carries: the **number of tasks**; **memory, CPU and disk per task**; a **job ID**; **access credentials**; **job parameters** (input and output data); **hardware needs** (GPUs, disk types); and where the **executable code** lives.

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c11d2-title c11d2-desc">
<title id="c11d2-title">Inside a job orchestrator</title>
<desc id="c11d2-desc">A batch framework sends a job request, for example 10 tasks on nodes with a certain GPU, to the orchestrator's scheduler. The scheduler checks the resource manager, which holds a global view of the cluster: each node's hardware, task statuses and node health, stored in ZooKeeper for YARN or etcd for Kubernetes. The scheduler then assigns tasks to task executors on the nodes: YARN's NodeManager or Kubernetes's kubelet. Each executor fetches the job's code, starts the task, isolates it with Linux cgroups, monitors it and sends heartbeats back. Application-specific schedulers, called ApplicationMasters in YARN and operators in Kubernetes, can work alongside the central scheduler.</desc>
<defs><marker id="c11d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Inside a job orchestrator</text>
<g class="box"><rect x="24" y="110" width="180" height="80" rx="10"/><rect x="290" y="60" width="240" height="90" rx="10" style="stroke:var(--era-5)"/><rect x="290" y="178" width="240" height="90" rx="10" style="stroke:var(--era-5)"/><rect x="640" y="56" width="336" height="64" rx="10"/><rect x="640" y="134" width="336" height="64" rx="10"/><rect x="640" y="212" width="336" height="64" rx="10"/></g>
<g class="t-head"><text x="40" y="140">Batch framework</text><text x="306" y="88" style="fill:var(--era-5)">Scheduler</text><text x="306" y="206" style="fill:var(--era-5)">Resource manager</text><text x="656" y="82">Node 1 · executor</text><text x="656" y="160">Node 2 · executor</text><text x="656" y="238">Node 3 · executor</text></g>
<g class="t-sub"><text x="40" y="164">"10 tasks, 1 GPU each,</text><text x="40" y="182">this image, this input"</text>
<text x="306" y="112">decides which task runs where;</text><text x="306" y="132">+ ApplicationMasters / operators</text>
<text x="306" y="230">global view: hardware, task and</text><text x="306" y="250">node status (ZooKeeper / etcd)</text>
<text x="656" y="104">YARN NodeManager or Kubernetes kubelet</text><text x="656" y="182">fetches the code, runs tasks in cgroups</text><text x="656" y="260">monitors them, sends heartbeats</text></g>
<g class="wire"><path d="M206 140L286 112" marker-end="url(#c11d2-arrow)"/><path d="M410 152V174" marker-end="url(#c11d2-arrow)"/><path d="M532 96L636 88" marker-end="url(#c11d2-arrow)"/><path d="M532 108L636 166" marker-end="url(#c11d2-arrow)"/><path d="M532 120L636 244" marker-end="url(#c11d2-arrow)"/></g>
</svg>
</figure>

| Component | What it does |
|---|---|
| **Task executors** | A daemon on every node (**YARN NodeManager**, **Kubernetes kubelet**): fetches the job's code, starts tasks, monitors them until they finish or fail, updates status, sends **heartbeats**. With the OS, provides **security and performance isolation**, e.g. Linux **cgroups** |
| **Resource manager** | Metadata on every node (CPUs, GPUs, memory, disks, task status, network location, health): a **global view** of the cluster. Being central, a possible **scalability and availability bottleneck**; YARN stores state in **ZooKeeper**, Kubernetes in **etcd** (Chapter 10) |
| **Scheduler** | Usually **central**: receives start/stop/status requests and, using the resource manager's state, decides **which tasks run on which nodes** |
| **Application-specific schedulers** | Work with the central one for special needs (e.g. autoscaling read replicas past a query threshold): YARN's **ApplicationMasters**, Kubernetes **operators** |
{: .wrap-first}

### Resource allocation is hard

A five-node cluster has **160 cores**; two jobs each want **100**. Options:

| Strategy | Trade-off |
|---|---|
| **Split it**: 80 tasks each, the remaining 20 as earlier ones finish | Fair, but both jobs take longer |
| **Gang scheduling**: run one job's tasks only once all 100 cores are free | Reserving cores while waiting leaves nodes **idle** (lower utilisation) and can **deadlock** if other jobs also reserve |
| **Just wait** for 100 cores without reserving | Others may keep grabbing cores: **starvation** |
| **Preempt**: kill some of the first job's tasks | Lowers efficiency: killed tasks must rerun later |
| **Arrivals at different times** | With incomplete information, give the first job everything, or hold some back for a job that may never come? |
{: .wrap-first}

At scale, optimal allocation is **NP-hard** (prohibitively slow for all but tiny cases), so schedulers use **heuristics**: **FIFO**, **dominant resource fairness (DRF)**, **priority queues**, **capacity or quota-based scheduling**, **bin-packing** algorithms.

<div class="hook" markdown="1">
**Executors run tasks, the resource manager knows the cluster, the scheduler matches them; optimal scheduling is NP-hard, so it's heuristics.**
</div>

## 6. Workflows and handling faults
{: .era-6}

Often one job's output feeds others: a **workflow**, or **directed acyclic graph (DAG)** of jobs. (Not the same "workflow" as Chapter 5's **durable execution** engines, which run steps that usually make **RPCs** and process less data per request; the line is fuzzy.)

| Why chain jobs | Example |
|---|---|
| **Several teams consume one output** | The first job writes somewhere everyone can read; consumers run when it updates, or on their own schedule |
| **Moving between tools** | A Spark job writes to HDFS, then a Python script triggers a **Trino** SQL query on those files that writes to S3 |
| **Multi-stage pipelines** | One stage shards by one key, the next by another; the first writes its output sharded the way the second needs |
{: .wrap-first}

| Passing data between steps | How | Trade-off |
|---|---|---|
| **Directly, like a pipe** | A Unix pipe has a **small in-memory buffer**; when full the producer waits (**backpressure**). **Spark** and **Flink** can pass a task's output straight to the next (over the network if needed) | Fast, but steps must run together |
| **Through storage** (more typical) | Each job writes to the DFS or object store; the next reads it. A job with several inputs waits until **all** producers succeed | **Decouples** jobs so they run at different times |
{: .wrap-first}

- Orchestrator schedulers (YARN's **ResourceManager**, Spark's built-in scheduler) work **per job**, not per workflow. **Workflow schedulers** (**Airflow**, **Dagster**, **Prefect**) manage dependencies and offer tools for large estates: **50 to 100 jobs** per workflow is common, with many teams reading each other's output.

### Handling faults

| Cause | Detail |
|---|---|
| **Hardware and network faults** | Long jobs with many parallel tasks are **likely** to see at least one failure, especially on commodity hardware |
| **Preemption** | The scheduler kills low-priority tasks when higher-priority work arrives. Cheap low-priority VMs: **spot instances** (Amazon EC2), **spot virtual machines** (Azure), **preemptible instances** (Google Cloud). Batch isn't time-sensitive, so it suits them and uses **spare capacity**, raising utilisation, but **preemptions are more frequent than hardware faults** |
{: .wrap-first}

- Output is rebuilt from scratch, so failure is easy: **delete the partial output and rerun the task** elsewhere. Rerunning the whole job would be wasteful, so MapReduce and successors keep parallel tasks **independent** and retry **per task**.
- **Between tasks it's harder:**

| System | Intermediate data | On failure |
|---|---|---|
| **MapReduce** | Always written **back to the DFS**; readers wait until the writer **completes** | Works even with frequent preemption, but **lots of DFS writes** |
| **Spark** | Kept **in memory** (spilled to local disk if too big); only the final result goes to the DFS | Tracks **how each piece was computed**, so lost data is **recomputed** |
| **Flink** | Passed between tasks rather than through the DFS | Periodically **checkpoints** a snapshot of task state |
{: .wrap-first}

<div class="hook" markdown="1">
**Jobs form DAGs, usually joined through shared storage; tasks fail or get preempted, so retry per task and keep intermediate data recoverable.**
</div>

<div class="interview" markdown="1">
For a nightly pipeline, mention: an orchestrator (Airflow or Dagster) for the DAG, idempotent tasks that overwrite their own output partition so retries are safe, spot instances for cost because batch tolerates preemption, and a check job that compares today's output with yesterday's before downstream jobs consume it.
</div>

## 7. MapReduce and dataflow engines
{: .era-7}

MapReduce follows the same pattern as the log pipeline:

| Step | MapReduce | In the Unix pipeline |
|---|---|---|
| **1. Read input, split into records** | The **input format parser**, from HDFS or S3, in formats like **Parquet** (columnar) or **Avro** (row-based) | `cat`, one line per record (`\n` separates records) |
| **2. Map** | Your **mapper** extracts a key and value from each record | `awk '{print $7}'`: URL as key, empty value |
| **3. Sort by key** | **Implicit**: mapper output is always sorted before the reducer sees it (see the shuffle, next section) | the first `sort` |
| **4. Reduce** | Your **reducer** iterates over all values for each key, now adjacent | `uniq -c` |
{: .wrap-first}

| Callback | What it does |
|---|---|
| **Mapper** | Called once **per input record**; emits **any number** of key-value pairs (even none). **Stateless** between records, so many mappers run in parallel on different parts of the input |
| **Reducer** | Called with a key and an **iterator over all its values**; emits output records. Different keys reduce in parallel |
{: .wrap-first}

- A **second sort** (ranking by count) needs a **second MapReduce job** reading the first's output. The mapper's role is to put data into a **sortable form**; the reducer processes **sorted** data.
- **Functional roots:** **Lisp** introduced `map` and `reduce` (**fold**) as higher-order functions, now in Python, Rust and Java. Avoiding **mutable state** is what lets the framework run calls in parallel on any node and **retry** a failed one with the same input. Many operations, including SQL's, can be built on MapReduce.
- **Drawbacks:** raw MapReduce is **laborious** (joins written from scratch) and **slow**: file-based I/O stops **pipelining** (a downstream job can't start before the upstream one finishes).

### Dataflow engines

**Spark** and **Flink** (built on research systems **Dryad** and **Nephele**) treat a **whole workflow as one job** and model the flow of data through stages: **dataflow engines**. They still call user functions per record, but add operators like **join** and **group by** (relational building blocks: join, group, filter, aggregate), shard inputs for parallelism, and send one task's output over the network to the next. Operators don't have to alternate map and reduce.

| Advantage over MapReduce | Why it helps |
|---|---|
| **Sort only where needed** | Not by default between every stage |
| **Fuse operators** | Consecutive operators that don't change sharding (map, filter) become **one task**, cutting copying |
| **Locality** | All joins and dependencies are declared, so the scheduler can place a consumer **on the producer's machine** and exchange data via **shared memory** |
| **Cheaper intermediate state** | In **memory or on local disk**, not replicated to a DFS on several machines (MapReduce did this only for mapper output) |
| **Pipelining** | Operators start **as soon as their input is ready** |
| **Process reuse** | Existing processes run new operators; MapReduce launches a **new JVM per task** |
{: .wrap-first}

The same computations as MapReduce workflows, usually **significantly faster**.

<div class="hook" markdown="1">
**MapReduce: map, implicit sort, reduce, write to the DFS, repeat.** Dataflow engines run the whole graph as one job, sort only when needed, and keep intermediate data close and in memory.
</div>

## 8. The shuffle, joins and grouping
{: .era-8}

Sorting petabytes needs a distributed sort whose input **and** output are sharded: the **shuffle**. (Unlike shuffling cards, it produces a **sorted** order, with **no randomness**.) It underpins joins and aggregations in **MapReduce**, **Spark**, **Flink**, **Daft**, **Dataflow** and **BigQuery**. Hadoop MapReduce's version:

<figure class="diagram">
<svg viewBox="0 0 1000 400" role="img" aria-labelledby="c11d3-title c11d3-desc">
<title id="c11d3-title">The shuffle in a MapReduce job</title>
<desc id="c11d3-desc">Three input shards, m1, m2 and m3, each feed one map task. Each mapper writes a separate sorted file on its local disk for every reducer, choosing the file by a hash of the key, so mapper 1 writes files for reducers 1, 2 and 3, and so on. When a mapper finishes, each reducer copies its own file from every mapper, so reducer 2 collects the reducer-2 files from mappers 1, 2 and 3. Each reducer merges its sorted files, keeping the sort order, so all values for a key end up adjacent even if they came from different mappers, then calls the reducer function once per key. Each reducer writes one output file, r1, r2 and r3, back to the distributed filesystem or object store.</desc>
<defs><marker id="c11d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--era-8)"/></marker></defs>
<text class="t-title" x="24" y="32">Every mapper writes a sorted file for every reducer</text>
<g class="t-cap"><text x="24" y="66">INPUT SHARDS</text><text x="200" y="66">MAP TASKS: LOCAL SORTED FILES</text><text x="590" y="66">REDUCE TASKS</text><text x="840" y="66">OUTPUT</text></g>
<g class="box">
<rect x="24" y="86" width="110" height="80" rx="10"/><rect x="24" y="186" width="110" height="80" rx="10"/><rect x="24" y="286" width="110" height="80" rx="10"/>
<rect x="590" y="86" width="190" height="80" rx="10" style="stroke:var(--era-8)"/><rect x="590" y="186" width="190" height="80" rx="10" style="stroke:var(--era-8)"/><rect x="590" y="286" width="190" height="80" rx="10" style="stroke:var(--era-8)"/>
<rect x="840" y="96" width="136" height="60" rx="10"/><rect x="840" y="196" width="136" height="60" rx="10"/><rect x="840" y="296" width="136" height="60" rx="10"/>
</g>
<g class="box-soft">
<rect x="200" y="86" width="300" height="80" rx="10"/><rect x="200" y="186" width="300" height="80" rx="10"/><rect x="200" y="286" width="300" height="80" rx="10"/>
</g>
<g class="t-head"><text x="44" y="132">m 1</text><text x="44" y="232">m 2</text><text x="44" y="332">m 3</text><text x="606" y="114" style="fill:var(--era-8)">reducer 1</text><text x="606" y="214" style="fill:var(--era-8)">reducer 2</text><text x="606" y="314" style="fill:var(--era-8)">reducer 3</text><text x="866" y="132">r 1</text><text x="866" y="232">r 2</text><text x="866" y="332">r 3</text></g>
<g class="t-head" style="font-size:13px">
<g><rect x="212" y="106" width="88" height="40" rx="6" class="box"/><text x="224" y="131">m1 → r1</text><rect x="306" y="106" width="88" height="40" rx="6" class="box"/><text x="318" y="131">m1 → r2</text><rect x="400" y="106" width="88" height="40" rx="6" class="box"/><text x="412" y="131">m1 → r3</text></g>
<g><rect x="212" y="206" width="88" height="40" rx="6" class="box"/><text x="224" y="231">m2 → r1</text><rect x="306" y="206" width="88" height="40" rx="6" class="box"/><text x="318" y="231">m2 → r2</text><rect x="400" y="206" width="88" height="40" rx="6" class="box"/><text x="412" y="231">m2 → r3</text></g>
<g><rect x="212" y="306" width="88" height="40" rx="6" class="box"/><text x="224" y="331">m3 → r1</text><rect x="306" y="306" width="88" height="40" rx="6" class="box"/><text x="318" y="331">m3 → r2</text><rect x="400" y="306" width="88" height="40" rx="6" class="box"/><text x="412" y="331">m3 → r3</text></g>
</g>
<g class="t-sub"><text x="606" y="136">merge sorted files,</text><text x="606" y="154">reduce once per key</text></g>
<g style="fill:none;stroke:var(--era-8);stroke-width:1.5;opacity:0.75"><path d="M350 148C430 200 520 212 584 222" marker-end="url(#c11d3-arrow)"/><path d="M350 246C370 264 520 240 584 228" marker-end="url(#c11d3-arrow)"/><path d="M350 304C430 262 520 246 584 234" marker-end="url(#c11d3-arrow)"/></g>
<g class="wire"><path d="M136 126H198M136 226H198M136 326H198M782 126H838M782 226H838M782 326H838"/></g>
<text class="t-sub" x="24" y="392">Shown for reducer 2: it copies the m1 → r2, m2 → r2 and m3 → r2 files once each mapper finishes. A hash of the key picks the file.</text>
</svg>
</figure>

1. One **map task per input shard** (an HDFS file or an object under a shared prefix). The number of **reduce tasks** is set by the job's author.
2. Each mapper writes a **separate local file for every reducer**; a **hash of the key** picks the file (like hash sharding, Chapter 7), so equal keys from any mapper reach the **same reducer**.
3. Each file is **sorted** as it's written, LSM-style: sort batches in memory, write sorted segments, merge them.
4. When a mapper finishes, reducers **copy** their file from it. With all its files, a reducer **merges** them preserving order, so a key's values are **consecutive**, then calls the reducer **once per key** with an iterator.
5. Each reducer writes **one output file** (a shard of the output dataset) back to the DFS or object store.

Modern engines do better: **BigQuery** keeps shuffle data in memory and writes to **external sorting services** that speed it up and **replicate** shuffled data for resilience.

### Sort-merge joins and grouping

Page-view events (**activity events**, **clickstream data**) form a **fact table**; user profiles are a **dimension** (a star schema, Chapter 3). Both are too big for one machine. To join them, key **both** inputs by **user ID**, and the shuffle brings each user's profile and views to the same reducer:

<figure class="diagram">
<svg viewBox="0 0 1000 340" role="img" aria-labelledby="c11d4-title c11d4-desc">
<title id="c11d4-title">A sort-merge join on user ID</title>
<desc id="c11d4-desc">Two inputs. Page views: Ben views lemon rice at 09:01, Asha views the home page at 09:02, Ben views masala chai at 09:05, Asha views lemon rice at 09:07. User profiles: Asha lives in Pune, Ben lives in Leeds. One mapper keys each page view by user ID; another keys each profile by user ID. The shuffle sends all of Asha's records to one reducer and all of Ben's to another, and a secondary sort puts the profile first, followed by that user's views in time order. Each reducer reads the city first, keeps it in a local variable, then streams the views past it, emitting each view with the viewer's city. It holds only one user's profile in memory at a time and makes no network requests. A second job could then shuffle by URL to count views per city.</desc>
<defs><marker id="c11d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Key both sides by user, sort, then merge</text>
<g class="box"><rect x="24" y="60" width="270" height="140" rx="10"/><rect x="24" y="220" width="270" height="90" rx="10"/><rect x="400" y="60" width="270" height="110" rx="10" style="stroke:var(--era-8)"/><rect x="400" y="190" width="270" height="120" rx="10" style="stroke:var(--era-8)"/><rect x="760" y="60" width="216" height="250" rx="10"/></g>
<g class="t-head"><text x="40" y="86">Page views (facts)</text><text x="40" y="246">User profiles</text><text x="416" y="86" style="fill:var(--era-8)">Reducer for asha</text><text x="416" y="216" style="fill:var(--era-8)">Reducer for ben</text><text x="776" y="86">Joined output</text></g>
<g class="t-sub" style="font-family:ui-monospace,Menlo,monospace;font-size:12.5px">
<text x="40" y="112">ben  09:01 /lemon-rice</text><text x="40" y="134">asha 09:02 /</text><text x="40" y="156">ben  09:05 /masala-chai</text><text x="40" y="178">asha 09:07 /lemon-rice</text>
<text x="40" y="272">asha  Pune</text><text x="40" y="294">ben   Leeds</text>
<text x="416" y="112" style="fill:var(--era-8);font-weight:700">asha  Pune  ← first</text><text x="416" y="134">asha  09:02 /</text><text x="416" y="156">asha  09:07 /lemon-rice</text>
<text x="416" y="242" style="fill:var(--era-8);font-weight:700">ben   Leeds ← first</text><text x="416" y="264">ben   09:01 /lemon-rice</text><text x="416" y="286">ben   09:05 /masala-chai</text>
<text x="776" y="112">/             Pune</text><text x="776" y="134">/lemon-rice   Pune</text><text x="776" y="156">/lemon-rice   Leeds</text><text x="776" y="178">/masala-chai  Leeds</text>
</g>
<g class="t-sub"><text x="776" y="222">Next job: shuffle by</text><text x="776" y="242">URL and count views</text><text x="776" y="262">per city (group by)</text></g>
<g class="wire"><path d="M296 130L396 112" marker-end="url(#c11d4-arrow)"/><path d="M296 150L396 240" marker-end="url(#c11d4-arrow)"/><path d="M296 262L396 124" marker-end="url(#c11d4-arrow)"/><path d="M296 280L396 252" marker-end="url(#c11d4-arrow)"/><path d="M672 116H756" marker-end="url(#c11d4-arrow)"/><path d="M672 250L756 170" marker-end="url(#c11d4-arrow)"/></g>
<text class="t-sub" x="24" y="334">Map: key by user ID · shuffle: same user, same reducer · secondary sort: profile first, then views by time</text>
</svg>
</figure>

| Term | What it means |
|---|---|
| **Secondary sort** | Arranging values within a key so the reducer sees the **profile record first**, then the events **in timestamp order** |
| **Sort-merge join** | Mapper output is **sorted by key**; reducers **merge** the sorted records from both sides. A reducer keeps **one user's record** in memory at a time and makes **no network requests** |
| **Group by and aggregate** | A follow-on job shuffles by **URL**; each reducer walks one URL's views and keeps a counter per group (here, per city) |
{: .wrap-first}

The same join as a tiny in-process simulation of map, shuffle and reduce, run to produce the output shown:

```python
from itertools import groupby
from zlib import crc32

# Two inputs: page views (the fact table) and user profiles (a dimension)
views = [("ben", "09:01", "/recipes/lemon-rice"), ("asha", "09:02", "/"),
         ("ben", "09:05", "/recipes/masala-chai"), ("asha", "09:07", "/recipes/lemon-rice")]
users = [("asha", "Pune"), ("ben", "Leeds")]

# Map: key every record by user ID. The tag 0/1 is a secondary sort: profile first, then views by time
mapped = [(uid, (0, city)) for uid, city in users] + \
         [(uid, (1, time, url)) for uid, time, url in views]

# Shuffle: hash each key to one of 2 reducers, then sort each reducer's input by key
reducers = {r: [] for r in range(2)}
for key, value in mapped:
    reducers[crc32(key.encode()) % 2].append((key, value))

# Reduce: per user, remember the city, then stream that user's views past it
for r, pairs in reducers.items():
    for uid, group in groupby(sorted(pairs), key=lambda kv: kv[0]):
        values = [v for _, v in group]
        city = values[0][1]                     # thanks to the sort, the profile comes first
        for _, time, url in values[1:]:
            print(f"reducer {r}: {uid} ({city}) viewed {url} at {time}")
```

```text
reducer 0: asha (Pune) viewed / at 09:02
reducer 0: asha (Pune) viewed /recipes/lemon-rice at 09:07
reducer 1: ben (Leeds) viewed /recipes/lemon-rice at 09:01
reducer 1: ben (Leeds) viewed /recipes/masala-chai at 09:05
```

<div class="hook" markdown="1">
**The shuffle is a distributed sort: hash to pick the reducer, sort on the way out, merge on the way in.** A join is just "key both sides the same way and let the shuffle bring them together".
</div>

<div class="interview" markdown="1">
"Join two huge tables" in an interview: co-partition both by the join key (the shuffle), sort within each partition, merge. Mention that a hot key (one user with millions of events) lands on one reducer and becomes the straggler (Chapter 7's skew). Engines like Spark can also broadcast a small table instead; that part is general knowledge, not this chapter.
</div>

## 9. Query languages, warehouses and DataFrames
{: .era-9}

Clusters of **over 10,000 machines** now process many **petabytes**; operating at that scale is roughly solved, so attention moved to the **programming model**. MapReduce, dataflow engines and cloud warehouses all adopted **SQL** as the lingua franca: legacy warehouses used it, analytics and ETL tools support it, and everyone knows it.

| SQL's benefit | Detail |
|---|---|
| **Less code** | Than handwritten MapReduce |
| **Interactive use** | Analysts, product managers, sales and finance can explore data from a terminal or GUI; batch systems become fit for **exploratory queries** |
| **Faster execution** | The engine turns SQL into a syntax tree, then physical operators, and **optimises** on the way. **Hive**, **Trino**, **Spark** and **Flink** have **cost-based optimisers** that pick join algorithms and can **reorder joins** to minimise intermediate state |
{: .wrap-first}

Other languages for niches: **Apache Pig** (a pipeline of relational operators, step by step; **Morel** is a modern descendant), JSON query languages (**jq**, **JMESPath**, **JSONPath**), and graph languages such as **Apache TinkerPop's Gremlin** for batch graph computation.

### Batch processing and cloud warehouses converge

| | Started as | Became |
|---|---|---|
| **Data warehouses** | Specialised hardware appliances running SQL over relational data | **Cloud** warehouses using the same scheduling, fault tolerance and shuffle techniques as batch frameworks, often on DFSs; now also non-SQL models: **BigQuery DataFrames**, **Snowflake's Snowpark** (Pandas integration); orchestrated by Airflow, Prefect, Dagster |
| **Batch frameworks** | General-purpose code over arbitrary formats, for scale and flexibility | **SQL** support with good relational performance via columnar formats like **Parquet** and optimised (compiled, vectorised) execution |
{: .wrap-first}

| SQL or a warehouse struggles with | Better option |
|---|---|
| **Iterative graph algorithms** like **PageRank**, complex ML, multimodal **AI data** (images, video, audio) | A batch framework's general-purpose APIs |
| **Row-by-row computation** over column-oriented storage | Alternative warehouse APIs or a batch system |
| **Cost**: warehouses tend to be **more expensive** | Large jobs on **Spark** or **Flink** can be cheaper |
{: .wrap-first}

The choice usually comes down to **cost, convenience, ease of implementation and availability**. Large enterprises run many systems; smaller companies often manage with one.

### DataFrames

A **DataFrame** (from **R** and **Pandas**, Chapter 3) is like a relational table: rows, with one type per column. Instead of one big SQL query you call functions for filters, joins, sorts and aggregations. Originally **local and in memory**, so limited to one machine; **Spark**, **Flink** and **Daft** now offer distributed DataFrame APIs.

| Difference | Detail |
|---|---|
| **Indexing and order** | Local DataFrames are usually **indexed and ordered**; distributed ones generally **aren't**: a source of **performance surprises** when migrating |
| **Eager vs planned** | **Pandas** runs each method **immediately**; **Spark** turns all the calls into a **query plan**, optimises it, then runs it on its dataflow engine |
| **Client and server** | **Daft** runs small in-memory operations on the **client** and big ones on a **server**; **Apache Arrow**'s columnar format gives both a shared data model |
{: .wrap-first}

<div class="hook" markdown="1">
**SQL won as the batch language because it's familiar, interactive and optimisable; warehouses and batch frameworks now look alike, and DataFrames bring Pandas habits to clusters.**
</div>

## 10. Batch use cases
{: .era-10}

Batch is great for **bulk** work and bad at **low latency**, so it's everywhere there's lots of data and **freshness isn't critical**: accounting and **inventory reconciliation**, **demand forecasting** in manufacturing, training **recommendation models**, and much of finance (the **US banking network** runs almost entirely on batch jobs).

### Extract–transform–load (ETL)

- **ETL and ELT** (Chapter 1; here "ETL" covers both): extract from production databases, transform, load into a downstream system, typically a **warehouse**. Most transformations (filtering, projecting fields) are **embarrassingly parallel**.
- **Workflow schedulers** retry transient failures and mark repeatedly failing jobs as **failed**, so you see which step broke. **Airflow** has built-in source, sink and query operators for **MySQL**, **PostgreSQL**, **Snowflake**, **Spark**, **Flink** and dozens more.
- **Easy debugging:** inspect the failed files (e.g. a missing field), fix the transform or the upstream job, **rerun**.
- **Ownership is spreading:** pipelines used to belong to one data engineering team; better tools and metadata now let teams own their own. **Data mesh**, **data contracts** and **data fabric** practices help teams publish data safely for anyone to use.
- **Shared engines:** ETL and the analytical queries reading its output often run on the same engine (**SparkSQL**, **Trino**, **DuckDB**), blurring application, data and analytics engineering and business analysis.

### Analytics

Analysts' SQL runs on a query engine over a DFS or object store, with tables managed by **table formats** (**Apache Iceberg**) and **catalogs** (**Unity**): a **data lakehouse**.

| Style | What it is |
|---|---|
| **Pre-aggregation queries** | Roll data up into **OLAP cubes** or **data marts** on a schedule (managed by workflow schedulers); query them in the warehouse or push them to real-time OLAP systems like **Apache Druid** or **Apache Pinot** |
| **Ad hoc queries** | Answer specific business questions, investigate behaviour, debug operations; analysts iterate, so **response time matters** |
{: .wrap-first}

SQL support connects batch systems to spreadsheets and BI tools: **Tableau** (SparkSQL and Presto connectors), **Power BI**, **Looker**, **Apache Superset** (Trino, Hive, Spark SQL, Presto and more).

### Machine learning

| Use | What it means |
|---|---|
| **Feature engineering** | Filter and transform raw data into a trainable form; models often need **numbers**, so text and discrete values get converted |
| **Model training** | Training data in, **model weights** out |
| **Batch inference** | Bulk predictions when real-time isn't needed, including **evaluating** a model on a test set |
{: .wrap-first}

- **Spark MLlib** and **Flink FlinkML** ship feature tools, statistics and classifiers.
- **Graph processing** for recommendations and ranking: propagate information along edges, one hop at a time, until nothing changes or a metric **converges**. The **bulk synchronous parallel (BSP)** model, also called the **Pregel** model after Google's paper, is implemented by **Apache Giraph**, **Spark GraphX** and **Flink Gelly**.
- **LLM data preparation:** raw web text in a DFS or object store gets batch-processed: **extract plain text from HTML** and fix malformed text; **remove low-quality, irrelevant and duplicate documents**; **tokenise** and convert to **embeddings**. **Kubeflow**, **Flyte** and **Ray** are built for this (OpenAI uses **Ray** in ChatGPT training), integrating with **PyTorch**, **TensorFlow**, **XGBoost** and supporting **fine-tuning**.
- **Notebooks** (**Jupyter**, **Hex**): sequences of **cells** (Markdown, Python or SQL) that often call batch systems through DataFrames or SQL.

### Serving derived data

Batch jobs build **recommendations**, user-facing **reports** and **ML features** that live systems serve from a database, key-value store or search engine. Getting them there:

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c11d5-title c11d5-desc">
<title id="c11d5-title">Getting batch output into production</title>
<desc id="c11d5-desc">Three ways to move a batch job's output into a production database. Option 1, avoid: every parallel batch task writes records one at a time straight into the production database. It is orders of magnitude slower than batch throughput, can overwhelm the database and hurt live queries, and exposes partial or duplicated output when tasks fail and retry. Option 2: the job writes to a stream such as a Kafka topic, which buffers the bulk sequential writes, lets downstream systems such as Elasticsearch, Pinot, Druid, Venice or ClickHouse ingest at their own pace, feeds several consumers, and can sit in a DMZ network as a security boundary; the job sends a "done" notification so consumers keep the new data invisible until then. Option 3: build brand-new database files inside the batch job, such as RocksDB SST files, and bulk-load them, then atomically switch versions; fast, but awkward for incremental updates.</desc>
<defs><marker id="c11d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Three ways from batch output to production</text>
<rect class="box-soft" x="24" y="52" width="300" height="250" rx="12"/>
<rect class="box-soft" x="350" y="52" width="300" height="250" rx="12" style="stroke:var(--era-3)"/>
<rect class="box-soft" x="676" y="52" width="300" height="250" rx="12" style="stroke:var(--era-3)"/>
<text class="t-head" x="40" y="80" style="fill:var(--era-2)">1 · Write directly ✗</text>
<text class="t-head" x="366" y="80" style="fill:var(--era-3)">2 · Through a stream</text>
<text class="t-head" x="692" y="80" style="fill:var(--era-3)">3 · Build files, bulk-load</text>
<g class="box"><rect x="40" y="98" width="268" height="36" rx="8"/><rect x="40" y="168" width="268" height="36" rx="8"/>
<rect x="366" y="98" width="268" height="36" rx="8"/><rect x="366" y="152" width="268" height="36" rx="8"/><rect x="366" y="206" width="268" height="36" rx="8"/>
<rect x="692" y="98" width="268" height="36" rx="8"/><rect x="692" y="152" width="268" height="36" rx="8"/><rect x="692" y="206" width="268" height="36" rx="8"/></g>
<g class="t-item"><text x="54" y="121">100s of tasks, a record each</text><text x="54" y="191">Production database</text>
<text x="380" y="121">Batch job</text><text x="380" y="175">Kafka topic (buffer, DMZ)</text><text x="380" y="229">Search, OLAP, key-value</text>
<text x="706" y="121">Batch job builds DB files</text><text x="706" y="175">e.g. RocksDB SST files</text><text x="706" y="229">Bulk import, atomic swap</text></g>
<g class="wire"><path d="M174 136V164" marker-end="url(#c11d5-arrow)"/><path d="M500 136V148" marker-end="url(#c11d5-arrow)"/><path d="M500 190V202" marker-end="url(#c11d5-arrow)"/><path d="M826 136V148" marker-end="url(#c11d5-arrow)"/><path d="M826 190V202" marker-end="url(#c11d5-arrow)"/></g>
<g class="t-sub"><text x="40" y="228">Slow per-record requests;</text><text x="40" y="248">overloads live queries;</text><text x="40" y="268">partial or duplicate output</text><text x="40" y="288">visible when tasks retry</text>
<text x="366" y="262">Sequential writes, throttled reads,</text><text x="366" y="282">many consumers; send a "done" signal</text>
<text x="692" y="262">Very fast, easy version switch;</text><text x="692" y="282">hard to update incrementally</text></g>
</svg>
</figure>

| Writing record by record from the job | Why it's a bad idea |
|---|---|
| **Speed** | A network request per record is **orders of magnitude slower** than a batch task's throughput, even with client batching |
| **Overload** | Many parallel tasks writing at batch rates can **overwhelm** the database, hurting its queries and causing knock-on problems |
| **All-or-nothing lost** | A batch job normally shows **either** the output of every task run exactly once **or** nothing. External writes are **visible side effects**: partial results show, and a retried task can **duplicate** output |
{: .wrap-first}

| Better option | How it works | Catch |
|---|---|---|
| **Push to a stream** (Kafka topics, Chapter 12) | **Elasticsearch**, **Apache Pinot**, **Apache Druid**, **Venice**, **ClickHouse** ingest from Kafka. Streams suit **sequential bulk writes**, **buffer** so consumers throttle their reads, feed **many** consumers, and can sit in a **demilitarized zone (DMZ)** network between batch and production as a security boundary | Doesn't give all-or-nothing by itself: the job must **notify** consumers when done, and they must keep new data **invisible** until then, like an uncommitted transaction under **read committed** |
| **Build and bulk-load** (common for bootstrapping) | Build a **brand-new database inside the job** and bulk-import its files: **TiDB Lightning**, **Apache Pinot**'s Hadoop import jobs, **RocksDB**'s **SST** file import | Very fast, easy **atomic switch** between versions, but hard to update **incrementally**; **hybrid** approaches exist (Venice's hybrid stores combine batch row updates with full swaps) |
{: .wrap-first}

### Summary

| Idea | What to remember |
|---|---|
| **Unix roots** | `awk`, `sort`, `uniq`: sorting and counting are the core batch primitives |
| **The model** | **Immutable, bounded** input in, output out: rerun and debug without side effects |
| **Three layers** | **Orchestration** (where and when jobs run), **storage** (DFS or object store: blocks, replication, caching, metadata, pluggable APIs), **computation** |
| **Orchestrators vs workflow schedulers** | Schedule tasks, allocate resources and handle faults in one job **vs** manage the lifecycle of a DAG of jobs |
| **Processing models** | MapReduce's map and reduce, then **dataflow engines** (Spark, Flink) with easier APIs and better performance; the **shuffle** enables grouping, joining and aggregation |
| **Usability** | SQL and DataFrames make batch accessible and easier to optimise automatically |
| **Use cases** | ETL, analytics (pre-aggregated and ad hoc), machine learning, and feeding production systems via **streams or bulk loads** |
| **Next** | Stream processing: **unbounded** input, jobs that never finish |
{: .wrap-first}

<div class="hook" markdown="1">
**Batch shines for ETL, analytics and ML; to publish its results, don't write row by row into production: go through a stream with a "done" signal, or build files and swap them in.**
</div>

<div class="interview" markdown="1">
"Nightly recommendations for 50 million users": a batch job (Spark) computes them from the event log in object storage, then either bulk-loads fresh key-value files and swaps them in atomically, or streams them through Kafka into the serving store. Say why you wouldn't have 500 Spark tasks hammer the production database directly.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Online vs batch vs stream | Answer each request fast **vs** process a bounded input in bulk and finish **vs** process an unbounded input continuously |
| Response time vs throughput | How long one request takes **vs** how much data per unit of time |
| Hash-table aggregation vs sort-based aggregation | Counters in memory, needs the distinct keys to fit **vs** sort and merge on disk, scales past memory |
| Working set vs dataset | The memory a job needs random access to **vs** all the data it reads |
| Distributed filesystem vs object store | Mutable files, directories, atomic renames, compute near data **vs** immutable objects, prefix keys, copy-and-delete renames, separate compute |
| DFS vs NAS/SAN | Shared-nothing commodity machines **vs** a shared-disk central appliance |
| Replication vs erasure coding | Full copies **vs** coded fragments that recover data with less overhead |
| NameNode vs DataNode | Holds HDFS metadata **vs** stores and serves blocks |
| Job orchestrator vs workflow scheduler | Places one job's tasks on nodes (YARN, Kubernetes) **vs** runs a DAG of jobs in dependency order (Airflow, Dagster) |
| Batch "workflow" vs durable-execution workflow | A chain of data-processing jobs **vs** a sequence of steps making RPCs (Chapter 5) |
| Gang scheduling vs preemption | Wait until all a job's resources are free at once **vs** kill running tasks to make room |
| Starvation vs deadlock | A job keeps losing the race for resources **vs** jobs each hold some and wait for the rest |
| Mapper vs reducer | Per record: extract keys and values **vs** per key: process all its values |
| MapReduce vs dataflow engine | Fixed map/sort/reduce stages written to the DFS **vs** a whole graph of flexible operators, intermediate data kept local |
| Shuffle vs card shuffle | A distributed sort, deterministic **vs** a random order |
| Sort-merge join vs secondary sort | Join by bringing both sides together sorted on the key **vs** ordering values within a key (profile first, then events) |
| Spark lineage vs Flink checkpoints | Recompute lost data from how it was derived **vs** restore from periodic snapshots |
| Pandas DataFrame vs Spark DataFrame | Eager, indexed and ordered, in memory **vs** planned and optimised, unordered, distributed |
| Pre-aggregation vs ad hoc queries | Scheduled roll-ups into cubes or marts **vs** iterative questions where response time matters |
| Data lake vs data lakehouse | Files in object storage **vs** the same plus table formats and catalogs for warehouse-style SQL |
| Spot instance vs on-demand | Cheap spare capacity that can be preempted **vs** full price, not preempted |
| Streaming to production vs bulk loading | Incremental via Kafka with a done signal **vs** build whole new files and swap them in |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| What's the main performance measure for batch jobs? | Throughput: data processed per unit of time. |
| Why are batch jobs tolerant of bugs? | Input is immutable and output is rebuilt from scratch, so you fix the code and rerun (or switch back to old output). |
| What is human fault tolerance? | Being able to recover from buggy code, e.g. by rolling back and rerunning. |
| What does time travel mean for object stores and table formats? | Keeping old versions of output so you can switch back to them. |
| Two downsides of batch processing? | Output is usable only after the whole job finishes; any input change means reprocessing everything. |
| Is MapReduce still used at Google? | No; it's largely obsolete, replaced by engines like Spark, Flink and warehouse query engines. |
| What does `uniq -c` need from its input? | Duplicates must be adjacent, which is why the pipeline sorts first. |
| When does the in-memory hash table approach work? | When the working set, the distinct keys and their counters, fits in memory. |
| How does sorting cope with data bigger than memory? | Sort chunks in memory, write sorted segments to disk, then merge them sequentially. |
| What does GNU sort do automatically? | Spills to disk and parallelises across CPU cores. |
| What are the three parts shared by Unix and batch frameworks? | Storage (filesystem), a scheduler, and programs passing data along. |
| Why are DFS blocks so large? | Less metadata to track at petabyte scale, and less seek overhead relative to reading. |
| How many blocks does a 900 MB file take in 128 MB blocks? | Eight: seven full 128 MB blocks and one of 4 MB. |
| What does the HDFS NameNode do? | Maintains the cluster's filesystem metadata. |
| What plays the role of the VFS for batch systems? | The DFS protocol, e.g. the S3 API, implemented by MinIO, R2, B2 and others. |
| How do DFSs differ from NAS and SAN? | Shared-nothing on commodity machines vs shared-disk appliances with special hardware and networks. |
| What is erasure coding? | Coding data (e.g. Reed–Solomon) so lost pieces can be rebuilt, with less overhead than full replicas. |
| How do you update an object in S3? | Rewrite it entirely with a put; objects are immutable (a few stores allow appends). |
| Why can't an object store have an empty directory? | Directories don't exist: slashes are part of keys, so with no objects under a prefix there's nothing to list. |
| How is a rename done on an object store? | Copy to the new key, delete the old one: not atomic, and per object. |
| Why do object stores keep compute separate from storage? | Datacentre networks are fast, and CPU and memory can scale independently of storage. |
| What does a task executor do? | Runs tasks on its node, monitors them, sends heartbeats and isolates them (e.g. with cgroups). |
| Where do YARN and Kubernetes keep cluster state? | ZooKeeper and etcd respectively. |
| What are ApplicationMasters and operators? | Application-specific schedulers in YARN and Kubernetes. |
| What is gang scheduling? | Starting a job only when all the resources it needs are available at once. |
| Why do schedulers use heuristics? | Optimal resource allocation is NP-hard. |
| Name three scheduling heuristics. | Any three of: FIFO, dominant resource fairness, priority queues, capacity or quota scheduling, bin-packing. |
| Why do batch jobs suit spot instances? | They aren't time-sensitive, so they can use cheap spare capacity and tolerate preemption. |
| Which is more frequent for batch tasks: preemption or hardware faults? | Preemption. |
| Why retry per task, not per job? | Rerunning a whole long job for one failed task would be wasteful; tasks are kept independent. |
| How does MapReduce make intermediate data fault-tolerant? | Writes it to the DFS and lets readers start only after the writer completes. |
| How does Spark recover lost intermediate data? | It tracks how the data was computed and recomputes it. |
| What do workflow schedulers like Airflow add? | Dependency management across a DAG of jobs, retries and visibility of failures. |
| What is the mapper's job? | Extract key-value pairs from each record, statelessly. |
| What is the reducer's job? | Process all the values for one key, which the sort has made adjacent. |
| Why does avoiding mutable state help MapReduce? | Calls can run in parallel on any node and be retried with the same input. |
| What stops MapReduce pipelining? | File-based I/O: a downstream job can't start until the upstream one finishes. |
| Name three advantages of dataflow engines. | Any three of: sort only where needed, fuse operators, locality-aware placement, intermediate data in memory or local disk, start operators early, reuse processes. |
| What is the shuffle? | A distributed sort with sharded input and output, used for joins and aggregations. |
| How does a mapper decide which reducer gets a pair? | A hash of the key picks the reducer's file. |
| How does a reducer get all values for a key adjacent? | It copies its file from every mapper and merges them, preserving sort order. |
| What is a secondary sort? | Ordering the values within a key, e.g. the profile record first, then events by time. |
| Why is a sort-merge join memory-friendly? | A reducer holds only one key's record at a time and makes no network requests. |
| How do you do a group-by in MapReduce? | Shuffle by the grouping key and aggregate in the reducer. |
| Why did SQL win for batch? | Legacy warehouses used it, tools support it, people know it, and engines can optimise it. |
| What do cost-based optimisers decide? | Which join algorithm to use, and the join order that minimises intermediate state. |
| Name two workloads that don't fit SQL well. | Iterative graph algorithms like PageRank, complex ML, multimodal AI data (any two). |
| Why might you run a job in Spark rather than a cloud warehouse? | Cost: warehouses tend to be more expensive. |
| What surprises people moving from Pandas to distributed DataFrames? | Distributed DataFrames generally aren't indexed or ordered. |
| How does Spark execute DataFrame calls differently from Pandas? | It builds and optimises a query plan first instead of running each call immediately. |
| What is a data lakehouse? | SQL engines over files in a DFS or object store, with table formats (Iceberg) and catalogs (Unity). |
| Name two styles of analytical query. | Pre-aggregation (cubes, data marts) and ad hoc queries. |
| What are data mesh and data contracts for? | Letting teams safely own and publish data for others in the organisation. |
| Three ML uses of batch processing? | Feature engineering, model training, batch inference. |
| What is the BSP or Pregel model? | Iterative graph processing that propagates information along edges in rounds until convergence. |
| Name three LLM data-prep steps suited to batch. | Extract text from HTML, remove low-quality or duplicate documents, tokenise and embed. |
| Why not write batch output straight into the production database? | Slow per-record requests, overload of live queries, and partial or duplicate output visible on failure. |
| What does pushing output through Kafka gain? | Sequential bulk writes, buffering and throttled consumption, multiple consumers, a DMZ security boundary. |
| What doesn't streaming solve by itself? | All-or-nothing output: the job must signal completion and consumers keep data hidden until then. |
| What's the bulk-load alternative? | Build new database files (e.g. RocksDB SSTs) in the job and import them, switching versions atomically. |
| What's the weakness of bulk loading? | Hard to update incrementally; hybrids exist. |
{: .wrap-first}

## Where Chapter 11 points next
{: .era-none}

| Idea from Chapter 11 | Chapter |
|---|---|
| Unbounded input, Kafka topics, feeding derived stores from streams | 12. Stream Processing |
| Batch and stream for derived data, reprocessing for application evolution, unifying them | 13. A Philosophy of Streaming Systems |
| Predictive analytics and ML built on this data, and their effect on people | 14. Doing the Right Thing |
| Systems of record vs derived data, ETL and warehouses (look back) | 1. Trade-offs in Data Systems Architecture |
| SSTables and LSM merging, columnar storage, vectorised execution (look back) | 4. Storage and Retrieval |
{: .wrap-first}
