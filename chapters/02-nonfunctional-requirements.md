---
layout: default
title: "Chapter 2: Defining nonfunctional requirements"
description: "Cheat sheet for DDIA 2nd edition, Chapter 2: the home timeline case study, response time and percentiles, reliability and fault tolerance, scalability, and maintainability."
permalink: /nonfunctional-requirements/
chapter: 2
nav_title: Requirements
---

# Chapter 2: Defining nonfunctional requirements

<p class="lead">How to say precisely what "fast", "reliable", "scalable" and "maintainable" mean for a system, worked through a social network's home timeline. The vocabulary here (percentiles, SLOs, faults vs failures, shared-nothing) runs through the rest of the book.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 2 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). Much of this material was in Chapter 1 of the 1st edition (2017).
- Everything is summarised in these notes' own words, and the diagrams are drawn fresh. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Functional vs nonfunctional
{: .era-1}

| Term | What it means |
|---|---|
| **Functional requirements** | What the application must *do*: its screens, buttons and operations. Usually at the top of the list. |
| **Nonfunctional requirements** | *How well* it must do it: fast, reliable, secure, legally compliant, easy to maintain. Often never written down because they seem obvious, yet just as important: an app that is unbearably slow or unreliable might as well not exist. |
{: .wrap-first}

The chapter covers four of them (security and others are out of the book's scope):

| Requirement | What it means |
|---|---|
| **Performance** | How to define and measure how fast the system is |
| **Reliability** | The service keeps working correctly, even when things go wrong |
| **Scalability** | There are efficient ways to add computing capacity as load grows |
| **Maintainability** | The system stays easy to run and change over the long term |

<div class="hook" markdown="1">
Functional says *what* it does; nonfunctional says *how well*. Nobody writes the second list down, and that's the problem.
</div>

## 2. Case study: social network home timelines
{: .era-2}

A deliberately simplified social network in the style of X (formerly Twitter): users post messages and follow other users. The main read is the **home timeline**: recent posts by everyone the user follows. Posts should reach followers within **five seconds**.

| Quantity | Value |
|---|---|
| Posts per day | **500 million** |
| Average posts per second | **≈ 5,800** |
| Peak posts per second | Up to **150,000** |
| People followed / followers, average user | **200** each (but a few celebrities have over 100 million followers) |
| Users online at once | **10 million** |
| Timeline queries if every online user polls every 5 seconds | **2 million per second** |
| Post lookups for those queries (× 200 followed accounts) | **400 million per second** |
| Timeline writes with fan-out on posting (5,800 × 200) | **Just over 1 million per second** |

### Two ways to build the timeline

| Approach | On each read | On each post |
|---|---|---|
| **Query on read** (relational tables for users, posts and follows; the client **polls**) | Find everyone the user follows, fetch their recent posts, merge and sort by time, return the latest 1,000. Very expensive for someone following tens of thousands of accounts. | Cheap: insert one row |
| **Materialised timeline** (precompute; the server **pushes** new posts to online followers, whose clients **subscribe** to the stream of posts being added to their home timeline) | Cheap: serve the precomputed timeline from a cache | Look up every follower and add the post to each one's timeline, like delivering letters to mailboxes |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="d1-title d1-desc">
<title id="d1-title">Building home timelines: query on read versus fan-out on write</title>
<desc id="d1-desc">Left: query on read. Ten million online users each poll every five seconds, which is two million timeline queries per second. Each query looks up recent posts by the 200 accounts the user follows and merges them, giving 400 million lookups per second. Right: fan-out on write. Each new post, about 5,800 per second on average, is written into the timeline of each of the poster's 200 followers, giving just over a million timeline writes per second, and reads are served from a cache. Below: celebrities with millions of followers are handled separately: their posts are stored apart and merged into the timeline when it is read.</desc>
<defs><marker id="c2d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Home timelines: pay when reading, or pay when posting?</text>
<rect class="box-soft" x="24" y="52" width="460" height="270" rx="12"/>
<text class="t-cap" x="44" y="80">QUERY ON READ (POLLING)</text>
<rect class="box" x="44" y="94" width="420" height="52" rx="8"/>
<text class="t-head" x="60" y="117">10M online users poll every 5 s</text>
<text class="t-sub" x="60" y="136">= 2 million timeline queries per second</text>
<path class="wire" d="M254 146V170" marker-end="url(#c2d1-arrow)"/>
<rect class="box" x="44" y="174" width="420" height="52" rx="8"/>
<text class="t-head" x="60" y="197">Each query: 200 followees' recent posts</text>
<text class="t-sub" x="60" y="216">fetch, merge, sort by time, keep the latest</text>
<text class="t-item" x="44" y="262" style="font-weight:700;fill:var(--era-2)">≈ 400 million lookups per second</text>
<text class="t-sub" x="44" y="286">Writes are cheap; every read does the heavy work.</text>
<text class="t-sub" x="44" y="306">Worst for users who follow tens of thousands.</text>
<rect x="516" y="52" width="460" height="270" rx="12" style="fill:color-mix(in srgb, var(--era-2) 6%, #fff);stroke:var(--era-2);stroke-width:1.5"/>
<text class="t-cap" x="536" y="80" style="fill:var(--era-2)">FAN-OUT ON WRITE (MATERIALISED)</text>
<rect class="box" x="536" y="94" width="420" height="52" rx="8"/>
<text class="t-head" x="552" y="117">New post</text>
<text class="t-sub" x="552" y="136">≈ 5,800 per second on average</text>
<path class="wire" d="M600 146L580 178" marker-end="url(#c2d1-arrow)"/><path class="wire" d="M746 146V178" marker-end="url(#c2d1-arrow)"/><path class="wire" d="M892 146L912 178" marker-end="url(#c2d1-arrow)"/>
<rect class="box" x="536" y="182" width="128" height="44" rx="8"/><text class="t-sub" x="552" y="209">follower 1</text>
<rect class="box" x="682" y="182" width="128" height="44" rx="8"/><text class="t-sub" x="698" y="209">follower 2</text>
<rect class="box" x="828" y="182" width="128" height="44" rx="8"/><text class="t-sub" x="844" y="209">… follower 200</text>
<text class="t-item" x="536" y="262" style="font-weight:700;fill:var(--era-2)">Just over 1 million timeline writes/s</text>
<text class="t-sub" x="536" y="286">Reads come straight from a cache.</text>
<text class="t-sub" x="536" y="306">Spikes can be queued: posts just arrive a bit later.</text>
<rect class="box" x="24" y="340" width="952" height="60" rx="10"/>
<text class="t-head" x="44" y="366">Celebrities (millions of followers)</text>
<text class="t-sub" x="44" y="388">Don't fan out their posts. Store them separately and merge them in when a timeline is read.</text>
</svg>
</figure>

| Term | What it means |
|---|---|
| **Polling** | The client repeats the same query on a timer (here every 5 seconds) to check for anything new |
| **Fan-out** | One incoming request causes many downstream requests; the **fan-out factor** is how much the number grows (here 200: one post, 200 timeline writes) |
| **Materialisation** | Precomputing a query's result and keeping it up to date as the data changes |
| **Materialised view** | The stored, precomputed result. The timeline cache is one, and it is derived data. It makes reads fast at the price of more work on writes. |
{: .wrap-first}

**The extreme cases:**

- **Someone follows a huge number of busy accounts:** their timeline receives a flood of writes, but they can't read it all anyway, so it is fine to drop some writes and show them a sample.
- **A celebrity posts:** inserting into millions of timelines is a lot of work, and here dropping writes is *not* fine. Store celebrity posts separately and merge them into the timeline at read time. Even so, celebrities can need a lot of infrastructure.
- **A posting spike:** the fan-out can be queued, so posts appear a bit late, but timelines still load fast because they are served from the cache.

<div class="hook" markdown="1">
Materialising means paying at write time so reads are cheap. Celebrities break that deal, so they get merged at read time instead.
</div>

<div class="interview" markdown="1">
This is the classic "design Twitter" question. Lead with the numbers (posts per second, average and peak, fan-out factor), compare query-on-read with fan-out-on-write, then give the hybrid answer for celebrities.
</div>

## 3. Describing performance
{: .era-3}

| Term | What it means |
|---|---|
| **Response time** | Time from the user making a request until the answer arrives. Measured in seconds, milliseconds or microseconds. *"How long does the home timeline take to load?"* and *"How long until a new post reaches followers?"* (the 5-second requirement). |
| **Throughput** | Requests or data volume processed per second ("somethings per second"). For given hardware there is a maximum. *"Posts per second", "timeline writes per second".* |
| **Scalable** | A system whose maximum throughput can be raised significantly by adding computing resources |
{: .wrap-first}

- **Users care most about response time; throughput sets the cost** (how many servers you need).
- **The two are linked through queueing.** At low load, requests are answered quickly. As throughput approaches what the hardware can handle, a new request increasingly finds the CPU busy with an earlier one and has to wait, so response time shoots up.

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="d2-title d2-desc">
<title id="d2-title">Response time rises sharply as throughput nears capacity</title>
<desc id="d2-desc">A sketch with throughput on the horizontal axis and response time on the vertical axis. The curve stays low and flat at low throughput, then bends upward and rises steeply as throughput approaches the maximum capacity of the hardware, marked by a dashed vertical line. Near capacity, queueing delay dominates. Past that point an overloaded system can fall into a retry storm.</desc>
<text class="t-title" x="24" y="32">Why a busy service suddenly gets slow</text>
<text class="t-sub" x="24" y="54">A sketch, not real data: the shape is what matters.</text>
<path d="M120 280H900" style="stroke:#5b6270;stroke-width:1.5"/>
<path d="M120 280V80" style="stroke:#5b6270;stroke-width:1.5"/>
<text class="t-sub" x="900" y="306" text-anchor="end">Throughput (requests per second) →</text>
<text class="t-sub" x="104" y="180" text-anchor="middle" transform="rotate(-90 104 180)">Response time →</text>
<path d="M760 280V72" style="stroke:var(--era-3);stroke-width:1.5;stroke-dasharray:6 5"/>
<text class="t-head" x="772" y="92" style="fill:var(--era-3)">Hardware's maximum</text>
<text class="t-sub" x="772" y="112">throughput (capacity)</text>
<path d="M130 262C330 260 520 254 620 236C690 222 728 180 748 84" style="fill:none;stroke:var(--era-3);stroke-width:3"/>
<text class="t-item" x="150" y="244">Low load: requests rarely wait</text>
<text class="t-item" x="470" y="150">Near capacity: queueing</text>
<text class="t-item" x="470" y="172">delay explodes</text>
<path class="wire" d="M640 170L716 170"/>
</svg>
</figure>

### When an overloaded system won't recover

Near its limit, a system can enter a **vicious cycle**. Queues grow, responses slow, clients time out and **resend**, which adds even more load: a **retry storm**. Even after the original load drops, the system may stay overloaded until it is rebooted or reset. This is a **metastable failure**, and it causes serious production outages.

| Technique | What it does |
|---|---|
| **Exponential backoff** | The client waits longer, and a randomised amount, between each retry |
| **Circuit breaker / token bucket** | The client temporarily stops calling a service that recently errored or timed out |
| **Load shedding** | The server notices it is nearly overloaded and rejects requests early |
| **Backpressure** | The server tells clients to slow down |
| **Queueing and load-balancing choices** | The algorithms used can also make a difference |
{: .wrap-first}

### Latency and response time

The book uses these words precisely:

| Term | What it means |
|---|---|
| **Response time** | What the **client** sees: every delay anywhere in the system |
| **Service time** | How long the service is *actively processing* the request |
| **Queueing delay** | Waiting in a queue: for a free CPU after arriving, or in a buffer before a response can go out over a busy network interface |
| **Latency** | Catch-all for time when the request is *not* being processed (it is **latent**). **Network latency** (network delay) is the time spent travelling through the network. |
| **Jitter** | Variation in network delay |
| **Head-of-line blocking** | A server can only do a few things in parallel (e.g. one per CPU core), so a few slow requests hold up fast ones queued behind them |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 250" role="img" aria-labelledby="d3-title d3-desc">
<title id="d3-title">What makes up a response time</title>
<desc id="d3-desc">A horizontal bar showing one request from start to finish. In order: network latency for the request, queueing delay while waiting for a CPU, service time while the request is actively processed, queueing delay before the response is sent, and network latency for the response. A bracket over the whole bar is labelled response time, what the client sees. The two network segments and the two queueing segments are latency: time when the request is not being processed. Only the middle segment is service time.</desc>
<text class="t-title" x="24" y="32">Anatomy of a response time</text>
<path d="M40 70V60H960V70" style="fill:none;stroke:var(--era-3);stroke-width:2"/>
<text class="t-head" x="500" y="52" text-anchor="middle" style="fill:var(--era-3)">Response time: what the client sees (measure it here)</text>
<rect x="40" y="82" width="170" height="64" style="fill:#f7f8fa;stroke:#c3c8d1"/>
<rect x="210" y="82" width="170" height="64" style="fill:#fff7ed;stroke:#c3c8d1"/>
<rect x="380" y="82" width="240" height="64" style="fill:color-mix(in srgb, var(--era-3) 14%, #fff);stroke:var(--era-3)"/>
<rect x="620" y="82" width="170" height="64" style="fill:#fff7ed;stroke:#c3c8d1"/>
<rect x="790" y="82" width="170" height="64" style="fill:#f7f8fa;stroke:#c3c8d1"/>
<text class="t-item" x="125" y="110" text-anchor="middle">Network</text><text class="t-sub" x="125" y="130" text-anchor="middle">request travels</text>
<text class="t-item" x="295" y="110" text-anchor="middle">Queueing</text><text class="t-sub" x="295" y="130" text-anchor="middle">waits for a CPU</text>
<text class="t-head" x="500" y="110" text-anchor="middle">Service time</text><text class="t-sub" x="500" y="130" text-anchor="middle">actively processed</text>
<text class="t-item" x="705" y="110" text-anchor="middle">Queueing</text><text class="t-sub" x="705" y="130" text-anchor="middle">waits to be sent</text>
<text class="t-item" x="875" y="110" text-anchor="middle">Network</text><text class="t-sub" x="875" y="130" text-anchor="middle">response travels</text>
<path d="M40 158V168H380V158M620 158V168H960V158" style="fill:none;stroke:#a3aab6;stroke-width:1.5"/>
<text class="t-sub" x="210" y="188" text-anchor="middle">latency: not being processed</text>
<text class="t-sub" x="790" y="188" text-anchor="middle">latency: not being processed</text>
<text class="t-sub" x="24" y="230">The server only sees the middle. Queueing doesn't count as service time, so measure response time on the client side.</text>
</svg>
</figure>

**Reading the book's diagrams:** the book's own version of this picture introduces a style it uses throughout. **Time flows left to right, each communicating node is a horizontal line, and each request or response is a thick diagonal arrow** from one node to another. Expect many of these in the chapters on replication and distributed systems.

**Why the same request takes different times:** a context switch to a background process, a lost network packet and TCP retransmission, a garbage collection pause, a page fault that forces a disk read, even mechanical vibration in the server rack. **Queueing causes much of the variation** (Chapter 9 covers timeouts and unbounded delays).

### Average, median and percentiles

Response time is a **distribution**, not a single number.

| Measure | What it means |
|---|---|
| **Mean (average, arithmetic mean)** | Sum of all response times ÷ number of requests. Useful for estimating throughput limits, but it doesn't tell you how many users actually waited that long. |
| **Median (p50, the 50th percentile)** | Sort response times from fastest to slowest and take the halfway point. A median of 200 ms means half of requests take under 200 ms and half take longer. A good "typical wait". |
| **p95, p99, p999** | The 95th, 99th and 99.9th percentiles show how bad the outliers are. A p95 of 1.5 s means 95 in 100 requests take under 1.5 s and 5 in 100 take 1.5 s or more. |
| **Tail latencies** | The high percentiles. They matter because they shape how users experience the service. |
{: .wrap-first}

- **Amazon** sets internal service targets at **p99.9** even though that's only 1 request in 1,000, because the slowest requests often belong to customers with the most data on their accounts, the ones who buy the most.
- Amazon found **p99.99** (1 in 10,000) too expensive to optimise for the benefit. Very high percentiles are pushed around by random events you can't control, and the returns diminish.

### How response time affects users

Faster is obviously better, but reliable numbers on *how much* are surprisingly hard to find, and some popular statistics don't hold up:

| Study | Claim |
|---|---|
| Google, 2006 | Slowing search from 400 ms to 900 ms went with a 20% drop in traffic and revenue |
| Google, 2009 | 400 ms extra latency meant only 0.6% fewer searches per day |
| Bing, 2009 | 2 seconds extra load time cut ad revenue by 4.3% |
| Akamai | 100 ms slower cut ecommerce conversion by up to 7%, but very fast pages *also* converted worse, because the fastest pages are often empty (e.g. 404s). It doesn't separate content from speed, so it is probably not meaningful. |
| Yahoo | Controlling for result quality: 20–30% more clicks on fast searches when fast and slow differ by 1.25 seconds or more |
{: .wrap-first}

Newer data from these companies doesn't appear to be public.

### Using response time metrics

- **Tail latency amplification:** when one user request calls several backend services, even in parallel, it waits for the *slowest* one. The more backend calls per request, the more likely one is slow, so a bigger share of user requests end up slow.
- **SLO (service level objective):** a target, e.g. median under 200 ms, p99 under 1 s, and at least 99.9% of valid requests answered without an error.
- **SLA (service level agreement):** a contract saying what happens if the SLO is missed, e.g. customers get a refund. In practice, defining good availability metrics for SLOs and SLAs is hard.

### Computing percentiles

- A typical dashboard keeps a **rolling window** (say the last 10 minutes) and recalculates the median and percentiles every minute.
- Simplest way: keep every response time in the window and sort the list each minute. Cheaper approximations: **HdrHistogram, t-digest, OpenHistogram, DDSketch**.
- **Never average percentiles** (across time or across machines): it is mathematically meaningless. **Add the histograms** instead.

<div class="hook" markdown="1">
The average hides the pain. The tail is where your busiest customers live, and one slow backend call makes the whole page slow.
</div>

<div class="interview" markdown="1">
State latency targets as percentiles ("p99 under 200 ms"), not averages. When a design has retries, add exponential backoff with jitter and a circuit breaker, and mention load shedding, so a slowdown can't turn into a retry storm.
</div>

## 4. Reliability and fault tolerance
{: .era-4}

Roughly, **reliability** means *continuing to work correctly, even when things go wrong*. "Working correctly" usually means: the app does what the user expected, tolerates user mistakes and unexpected use, performs well enough for the expected load and data, and prevents unauthorised access and abuse.

| Term | What it means |
|---|---|
| **Fault** | One *part* of the system stops working correctly: a disk, a machine, an external service it depends on |
| **Failure** | The system *as a whole* stops providing the required service to the user, i.e. it misses its SLO |
| **Fault-tolerant** | Keeps providing the required service despite certain faults |
| **Single point of failure (SPOF)** | A part whose fault the system can't tolerate, so its fault becomes a failure of the whole system |
| **Fault injection** | Deliberately triggering faults, e.g. randomly killing processes, so the fault-tolerance machinery is constantly exercised. Many critical bugs come from poor error handling. |
| **Chaos engineering** | A discipline of experiments such as fault injection, to build confidence in fault-tolerance mechanisms |
{: .wrap-first}

- **Fault vs failure is a matter of level.** A disk that stops working has failed; in a system with only that disk, the system has failed too. In a system with copies on other disks, the same broken disk is just a fault the system tolerates.
- **Tolerance always has limits:** a certain number of certain kinds of fault (e.g. two disks at once, or one node in three). If every node crashes, nothing can be done.
- **Example from the case study:** if a machine doing the timeline fan-out crashes, another must take over without missing *or duplicating* any post. That's **exactly-once semantics** (Chapter 12).
- **Prevent rather than tolerate** when there's no cure, e.g. security: leaked data can't be un-leaked. The book mostly deals with faults that can be cured.

### Hardware faults

| Component | How often it fails |
|---|---|
| **Magnetic hard drives** | About **2–5% per year**, so a cluster of 10,000 disks loses about **one disk a day**. Getting more reliable, but still significant. |
| **SSDs** | About **0.5–1% per year**. Small bit errors are corrected, but **uncorrectable errors happen about once a year per drive**, even in fairly new drives, a higher rate than magnetic disks. |
| **Other parts** | Power supplies, RAID controllers and memory modules fail too, less often than drives |
| **CPUs** | About **1 machine in 1,000** has a core that sometimes computes the wrong answer (probably a manufacturing defect). Sometimes it crashes; sometimes it silently returns a wrong result. |
| **RAM** | Corrupted by random events such as cosmic rays, or by physical defects. Even with error-correcting (ECC) memory, **over 1% of machines** hit an uncorrectable error each year, usually crashing. Certain unusual memory access patterns can flip bits with high probability. |
| **Whole datacenters** | Can go offline (power cut, network misconfiguration) or be destroyed (fire, flood, earthquake). A solar storm could damage power grids and undersea cables. |
{: .wrap-first}

On a small system these are rare: replace the broken part. **At large scale, hardware faults are part of normal operation.**

**Tolerating hardware faults with redundancy:**

- **In one machine:** RAID disks, dual power supplies, hot-swappable CPUs; in the datacenter, batteries and diesel generators. This can keep a machine running for years.
- **Redundancy works best when faults are independent**, but in practice component failures are significantly correlated, and whole racks or datacenters go down more often than anyone would like.
- **So cloud systems care less about any single machine** and stay available by tolerating lost nodes **in software**. **Availability zones** tell you which resources are physically together, and so likely to fail together.
- The book's fault-tolerance techniques survive losing whole machines, racks or zones, usually by letting a machine elsewhere take over (Chapters 6 and 10).
- **Bonus:** a multi-node system can be patched one node at a time with no downtime, a **rolling upgrade** (Chapter 5). A single server needs planned downtime to reboot.

### Software faults

Hardware faults are mostly independent. **Software faults are often highly correlated**, because many nodes run the same software with the same bugs. They are harder to anticipate and cause many more failures.

| Example | What happened |
|---|---|
| **Bug that hits every node at once** | On 30 June 2012 a leap second made many Java applications hang at the same moment, through a Linux kernel bug, taking down several internet services |
| **Firmware time bomb** | Certain SSD models fail after exactly 32,768 hours of use (under four years), and the data on them can't be recovered |
| **Runaway process** | Uses up a shared resource (CPU, memory, disk, bandwidth, threads), e.g. a process killed for using too much memory on a big request, or a client library bug sending far more requests than expected |
| **Sick dependency** | A service the system relies on slows down, stops responding or returns corrupted responses |
| **Emergent behaviour** | Systems that work fine when tested alone misbehave when they interact |
| **Cascading failure** | One overloaded component slows down, which overloads the next, which takes down another |
{: .wrap-first}

- These bugs often lie dormant until unusual circumstances reveal an **assumption about the environment** that was usually true and then stopped being true.
- **No quick fix, but many small helps:** think about assumptions and interactions; test thoroughly; isolate processes; let processes crash and restart; avoid feedback loops such as retry storms; measure, monitor and analyse behaviour in production.

### Humans and reliability

- People are creative and adaptive, which also makes them unpredictable. One study of large internet services found **operator configuration changes were the leading cause of outages**; hardware (servers or network) played a part in only **10–25%**.
- **"Human error" is a symptom, not a cause:** it points to a problem in the **sociotechnical system** people work in. Blaming people is counterproductive.
- **Technical measures that help:** thorough testing (hand-written tests and **property testing** on many random inputs), fast rollback of configuration changes, gradual rollouts of new code, clear monitoring, observability tools, and interfaces that make the right thing easy and the wrong thing hard.
- These cost time and money, and businesses often choose features over resilience. When a preventable mistake then happens, the problem is **the organisation's priorities**, not the person.
- **Blameless postmortems:** after an incident, people share full details without fear of punishment so everyone learns. This may reveal a need to change priorities, invest in neglected areas or change incentives.
- **Be suspicious of simple answers.** "They should have been more careful" doesn't help, and neither does "we must rewrite the backend in another language". Learn how the system works for the people using it every day.

### How important is reliability?

- **Not just for nuclear plants and air traffic control.** Business-app bugs cost productivity (and legal risk if figures are reported wrongly); ecommerce outages cost revenue and reputation.
- **Outages vs data loss:** for many apps a few minutes or even hours of outage is tolerable, but **permanent data loss or corruption is catastrophic**. Think of a parent whose photos of their children are all in your app.
- **The Post Office Horizon scandal:** between 1999 and 2019, hundreds of people running Post Office branches in Britain were convicted of theft or fraud because the accounting software showed shortfalls. Many shortfalls turned out to be software bugs, and many convictions were overturned. English law presumes computers work correctly unless there is evidence otherwise. It is probably the largest miscarriage of justice in British history.
- Cutting reliability can be a fair choice, e.g. a prototype for an unproven market, but **do it consciously** and keep the consequences in mind.

<div class="hook" markdown="1">
A **fault** is a part breaking; a **failure** is the user noticing. Fault tolerance is everything you do in between.
</div>

<div class="interview" markdown="1">
Name the single points of failure in your design and how each is removed: replicas across availability zones, no single coordinator. Mention correlated failures (one bad deploy hits every node) and how you'd limit them: gradual rollouts and fast rollback.
</div>

## 5. Scalability
{: .era-5}

**Scalability** is a system's ability to cope with **increased load**, e.g. growing from 10,000 to 100,000 concurrent users, or processing far more data. A system that is reliable today may not be under tomorrow's load.

- **"You're not Google; just use a relational database"** may or may not apply; it depends on what you're building.
- **For a new product with few users**, the priority is staying simple and flexible while you learn what customers need. Building for hypothetical scale is at best wasted, premature optimisation, and at worst locks you into an inflexible design.
- **"X is scalable" means nothing.** Scalability isn't a label. Ask instead: *if the system grows in this particular way, what are our options? How do we add resources? When will the current architecture hit its limits?*
- Once the product grows, you'll learn where the bottlenecks are and which dimensions need to scale. That's the time for scalability techniques.

### Understanding load

- **Describe the current load first**, usually as throughput: requests per second, GB of new data per day, checkouts per hour. Sometimes the **peak** matters, such as users online at once.
- **Other statistics shape access patterns:** read/write ratio, cache hit rate, data items per user (followers, in the case study). Sometimes the average matters; sometimes a few extreme cases dominate.
- **Two ways to look at growth:**
  1. Load goes up and resources stay the same: what happens to performance?
  2. Load goes up: how much must resources grow to keep performance the same?
- **The goal:** stay within the SLA while keeping cost down.
- **Linear scalability:** double the resources, handle double the load at the same performance. Good. Occasionally you do better (economies of scale, better spreading of peaks), but **cost usually grows faster than linearly**, e.g. with more data, the same write can mean more work.

### Shared-memory, shared-disk and shared-nothing

<figure class="diagram">
<svg viewBox="0 0 1000 360" role="img" aria-labelledby="d4-title d4-desc">
<title id="d4-title">Three ways to add hardware</title>
<desc id="d4-desc">Shared-memory, or vertical scaling: one bigger machine with many CPU cores sharing the same RAM and disks; cost grows faster than linearly and bottlenecks stop it doubling. Shared-disk: several machines with their own CPUs and RAM share one disk array over a fast network, NAS or SAN, traditional for on-premises data warehouses; contention and locking limit it. Shared-nothing, or horizontal scaling: several nodes, each with its own CPU, RAM and disk, coordinating in software over an ordinary network; it can scale linearly but needs sharding and brings the complexity of distributed systems.</desc>
<text class="t-title" x="24" y="32">Three ways to add hardware</text>
<rect class="box-soft" x="24" y="52" width="300" height="290" rx="12"/>
<text class="t-head" x="40" y="80">Shared-memory</text>
<text class="t-sub" x="40" y="100">vertical scaling, "scaling up"</text>
<rect class="box" x="44" y="116" width="260" height="120" rx="10"/>
<text class="t-item" x="60" y="144">One bigger machine</text>
<rect x="60" y="156" width="52" height="28" rx="5" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5)"/><text class="t-sub" x="86" y="175" text-anchor="middle">CPU</text>
<rect x="120" y="156" width="52" height="28" rx="5" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5)"/><text class="t-sub" x="146" y="175" text-anchor="middle">CPU</text>
<rect x="180" y="156" width="52" height="28" rx="5" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5)"/><text class="t-sub" x="206" y="175" text-anchor="middle">CPU</text>
<rect x="240" y="156" width="52" height="28" rx="5" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5)"/><text class="t-sub" x="266" y="175" text-anchor="middle">CPU</text>
<rect x="60" y="194" width="232" height="28" rx="5" style="fill:#fff;stroke:#a3aab6"/><text class="t-sub" x="176" y="213" text-anchor="middle">shared RAM and disks</text>
<text class="t-sub" x="40" y="270">Cost grows faster than linearly;</text>
<text class="t-sub" x="40" y="290">bottlenecks mean 2× hardware</text>
<text class="t-sub" x="40" y="310">rarely handles 2× load.</text>
<rect class="box-soft" x="350" y="52" width="300" height="290" rx="12"/>
<text class="t-head" x="366" y="80">Shared-disk</text>
<text class="t-sub" x="366" y="100">NAS or SAN</text>
<rect class="box" x="370" y="116" width="80" height="50" rx="8"/><text class="t-sub" x="410" y="137" text-anchor="middle">CPU</text><text class="t-sub" x="410" y="155" text-anchor="middle">RAM</text>
<rect class="box" x="460" y="116" width="80" height="50" rx="8"/><text class="t-sub" x="500" y="137" text-anchor="middle">CPU</text><text class="t-sub" x="500" y="155" text-anchor="middle">RAM</text>
<rect class="box" x="550" y="116" width="80" height="50" rx="8"/><text class="t-sub" x="590" y="137" text-anchor="middle">CPU</text><text class="t-sub" x="590" y="155" text-anchor="middle">RAM</text>
<path class="wire" d="M410 166V188M500 166V188M590 166V188"/>
<rect x="370" y="188" width="260" height="44" rx="8" style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5)"/>
<text class="t-sub" x="500" y="215" text-anchor="middle">one shared disk array</text>
<text class="t-sub" x="366" y="270">Traditional for on-premises</text>
<text class="t-sub" x="366" y="290">warehouses; contention and</text>
<text class="t-sub" x="366" y="310">locking limit scaling.</text>
<rect x="676" y="52" width="300" height="290" rx="12" style="fill:color-mix(in srgb, var(--era-5) 5%, #fff);stroke:var(--era-5);stroke-width:1.5"/>
<text class="t-head" x="692" y="80" style="fill:var(--era-5)">Shared-nothing</text>
<text class="t-sub" x="692" y="100">horizontal scaling, "scaling out"</text>
<rect class="box" x="696" y="116" width="80" height="68" rx="8"/><text class="t-sub" x="736" y="137" text-anchor="middle">CPU</text><text class="t-sub" x="736" y="155" text-anchor="middle">RAM</text><text class="t-sub" x="736" y="173" text-anchor="middle">disk</text>
<rect class="box" x="786" y="116" width="80" height="68" rx="8"/><text class="t-sub" x="826" y="137" text-anchor="middle">CPU</text><text class="t-sub" x="826" y="155" text-anchor="middle">RAM</text><text class="t-sub" x="826" y="173" text-anchor="middle">disk</text>
<rect class="box" x="876" y="116" width="80" height="68" rx="8"/><text class="t-sub" x="916" y="137" text-anchor="middle">CPU</text><text class="t-sub" x="916" y="155" text-anchor="middle">RAM</text><text class="t-sub" x="916" y="173" text-anchor="middle">disk</text>
<path class="wire" d="M736 184V206H916V184M826 184V206"/>
<text class="t-sub" x="826" y="226" text-anchor="middle">ordinary network</text>
<text class="t-sub" x="692" y="270">Can scale linearly, but needs</text>
<text class="t-sub" x="692" y="290">sharding and brings all the</text>
<text class="t-sub" x="692" y="310">complexity of distribution.</text>
</svg>
</figure>

| Architecture | How it works | Limits |
|---|---|---|
| **Shared-memory** (vertical scaling, scaling up) | Move to a more powerful machine: more cores, RAM and disk. Single cores aren't getting much faster, so you get parallelism from threads or processes sharing the same RAM. | Cost grows faster than linearly: twice the hardware costs much more than twice as much, and bottlenecks mean it rarely handles twice the load |
| **Shared-disk** | Several machines with their own CPUs and RAM share one disk array over a fast network (**NAS**, network-attached storage, or **SAN**, storage area network). Traditional for on-premises data warehouses. | Contention and locking overhead |
| **Shared-nothing** (horizontal scaling, scaling out) | A distributed system of nodes, each with its own CPUs, RAM and disks, coordinating in software over an ordinary network. Increasingly popular. | Needs explicit **sharding** (Chapter 7) and brings all the complexity of distributed systems (Chapter 9) |
| **Cloud native, storage separated** | Several compute nodes share a storage service that offers an API built for the database, rather than a filesystem (NAS) or block device (SAN) | Looks like shared-disk, but avoids the old shared-disk scaling problems |
{: .wrap-first}

**Why shared-nothing is popular:** it can potentially scale linearly, can use whatever hardware has the best price/performance (especially in the cloud), adjusts its hardware more easily as load changes, and can tolerate more faults by spreading across datacenters and regions.

### Principles for scalability

- **There is no "magic scaling sauce":** large-scale architectures are specific to the application. 100,000 requests per second of 1 kB each and 3 requests per minute of 2 GB each are both 100 MB/s, yet need very different systems.
- **Expect to rethink at every order of magnitude.** An architecture that suits one load rarely copes with 10×. Since needs change anyway, it's rarely worth planning more than one order of magnitude ahead.
- **Break the system into parts that can work largely independently.** It's the idea behind microservices, sharding (Chapter 7), stream processing (Chapter 12) and shared-nothing. The hard part is deciding what belongs together and what apart.
- **Don't make it more complicated than necessary.** If one machine's database will do, prefer it to a complicated distributed setup. Autoscaling is cool, but with predictable load, manual scaling may bring fewer surprises (Chapter 7). Five services are simpler than fifty. Good architectures are usually a pragmatic mix.

<div class="hook" markdown="1">
Plan for the next 10×, not the next 1,000×. "Scalable" only means something once you say *which* load grows and *how*.
</div>

<div class="interview" markdown="1">
Do the back-of-envelope maths like the case study: average and peak rates, read/write ratio, fan-out factor, data per user. Then pick the simplest architecture that fits, and say at what load you'd revisit it.
</div>

## 6. Maintainability
{: .era-6}

Software doesn't wear out, but requirements change, the platform and dependencies change, and bugs need fixing. **Most of software's cost is maintenance, not initial development:** fixing bugs, keeping it running, investigating failures, adapting to new platforms and use cases, repaying technical debt, adding features.

- **Legacy systems are hard:** outdated technology few people understand (mainframes, COBOL), and lost knowledge of why things were built that way. Maintenance is as much a **people problem** as a technical one.
- **Every valuable system becomes legacy one day**, so design for the people who'll maintain it.

| Principle | What it means |
|---|---|
| **Operability** | Make it easy for the organisation to keep the system running smoothly |
| **Simplicity** | Make it easy for new engineers to understand: well-understood, consistent patterns and no unnecessary complexity |
| **Evolvability** | Make it easy to change the system later, including for use cases nobody anticipated |
{: .wrap-first}

### Operability: making life easy for operations

- **Human processes matter at least as much as tools.** The book cites the view that good operations can often work around bad or incomplete software, but good software can't run reliably with bad operations.
- **Automation is essential at scale, but double-edged.** Rare edge cases still need people, and the cases automation can't handle are the hardest, so more automation needs a *more* skilled operations team. An automated system that goes wrong is also harder to troubleshoot. The sweet spot depends on the application and the organisation.
- **Data systems help operations by:**
  - exposing key metrics to monitoring tools and supporting observability;
  - not depending on any single machine, so machines can be taken down for maintenance;
  - good documentation and an easy operational model ("if I do X, Y will happen");
  - good defaults that administrators can override;
  - healing themselves where appropriate, while still allowing manual control;
  - behaving predictably, with few surprises.

### Simplicity: managing complexity

- A project sunk in complexity is a **big ball of mud**. Complexity slows everyone down, overruns budgets and schedules, and makes changes riskier, because hidden assumptions, side effects and unexpected interactions get missed.
- **Simplicity is subjective.** Is it simpler to hide a complex implementation behind a simple interface, or to have a simple implementation that exposes more detail?
- **Essential vs accidental complexity:** essential complexity is inherent in the problem; accidental complexity comes only from the limits of our tools. The split is flawed, because the boundary moves as tools improve.
- **Abstraction is one of the best tools:** a clean façade that hides detail, can be reused widely, and spreads every quality improvement to all its users. High-level languages hide machine code, registers and system calls; SQL hides on-disk and in-memory data structures, concurrent clients and inconsistencies after crashes.
- Design patterns and **domain-driven design (DDD)** build abstractions for application code. This book is about the general-purpose abstractions underneath (transactions, indexes, event logs), on which you can build DDD if you like.

### Evolvability: making change easy

- Requirements are always moving: new facts, new use cases, changed priorities, feature requests, new platforms, new laws, growth forcing architecture changes.
- **Agile**, test-driven development (TDD) and refactoring help within an application. **Evolvability** is the book's word for that agility at the level of a whole data system made of several services.
- Ease of change follows from simplicity and good abstractions: **loosely coupled, simple systems are easier to change** than tightly coupled, complex ones.
- **Irreversibility makes change risky.** A database migration you can roll back is low-stakes; one you can't is high-stakes. **Minimise irreversibility** and take irreversible steps very carefully.

<div class="hook" markdown="1">
You build it once and maintain it for years: **run it** (operability), **read it** (simplicity), **change it** (evolvability).
</div>

<div class="interview" markdown="1">
When choosing between two designs, ask which is easier to operate and to reverse. "We can roll this migration back" and "this runs on boring, well-understood components" are strong arguments in a design review.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Functional vs nonfunctional | What the app does **vs** how well it does it (fast, reliable, secure, compliant, maintainable) |
| Response time vs throughput | How long one request takes, as the user sees it **vs** how many requests (or how much data) per second, which sets cost |
| Response time vs service time | Everything the client waits for **vs** only the time the service actively works on the request |
| Latency vs jitter | Time a request spends waiting, e.g. in the network **vs** how much that delay varies |
| Mean vs median | Sum ÷ count, good for throughput limits **vs** the halfway point, good for the typical wait |
| p99 vs p99.9 | Slowest 1 request in 100 **vs** slowest 1 in 1,000 (Amazon's target for internal services) |
| SLO vs SLA | The target **vs** the contract saying what happens if the target is missed |
| Fault vs failure | One part stops working **vs** the whole system stops serving users (misses its SLO) |
| Fault injection vs chaos engineering | The technique (trigger faults on purpose) **vs** the discipline built around experiments like it |
| Hardware vs software faults | Mostly independent **vs** often highly correlated (same bug on every node) |
| Exponential backoff vs circuit breaker | Retry with growing, random gaps **vs** stop calling a failing service for a while |
| Load shedding vs backpressure | The server rejects requests **vs** the server asks clients to slow down |
| Polling vs push | The client asks repeatedly **vs** the server sends new data when it arrives |
| Vertical vs horizontal scaling | A bigger machine, shared memory **vs** more machines, shared nothing |
| Shared-disk vs cloud-native shared storage | NAS/SAN filesystem or block device, with contention **vs** a storage service with an API built for the database |
| Essential vs accidental complexity | Inherent in the problem **vs** caused by tool limits (but the line moves as tools improve) |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why is fan-out on write cheaper than query on read in the case study? | Query on read needs about 400 million lookups per second (2M polls × 200 followees). Fan-out needs just over 1 million timeline writes per second (5,800 posts × 200 followers), and reads come from a cache. |
| How are celebrity posts handled? | Not fanned out: stored separately and merged into each timeline when it is read. |
| When is it fine to drop timeline writes? | For a user following a huge number of busy accounts: they can't read everything, so showing a sample is fine. Not for celebrity posts. |
| Why does response time shoot up near capacity? | Queueing: new requests find the CPU busy with earlier ones and must wait. |
| What is a metastable failure? | An overloaded system that stays overloaded even after load drops, e.g. because a retry storm keeps it saturated, until it is reset. |
| Name four defences against retry storms. | Exponential backoff with randomness; circuit breaker or token bucket; load shedding; backpressure. |
| Why measure response time on the client side? | Queueing delay isn't part of service time, so the server's own measurements miss it. |
| What is head-of-line blocking? | A few slow requests hold up fast ones queued behind them, because the server can only handle a few at a time. |
| Why use percentiles rather than the mean? | The mean doesn't show how many users actually waited that long. The median gives the typical wait; high percentiles show the outliers. |
| Why does Amazon target p99.9 but not p99.99? | The slowest requests often belong to the most valuable customers (the most data). p99.99 was too costly for the benefit and is dominated by random events. |
| What is tail latency amplification? | When a request needs several backend calls, it waits for the slowest, so more user requests end up slow than backend calls. |
| How do you combine percentiles from several machines? | Add the histograms. Averaging percentiles is mathematically meaningless. |
| Fault or failure: one disk dies in a replicated system? | A fault, tolerated by the other copies. It would be a failure only if users lost service. |
| Why are software faults more dangerous than hardware faults? | They are correlated: every node runs the same code with the same bug, so they can fail together. |
| What was the leading cause of outages in the study of large internet services? | Configuration changes by operators. Hardware played a part in only 10–25%. |
| What does a blameless postmortem aim for? | Full, honest details without fear of punishment, so the organisation learns and fixes systemic causes. |
| Shared-memory vs shared-disk vs shared-nothing? | One big machine **vs** many machines sharing one disk array (NAS/SAN) **vs** many nodes each with their own CPU, RAM and disk, coordinating in software. |
| How far ahead should you plan for scale? | About one order of magnitude; expect to rethink the architecture at each 10× growth. |
| What are the three parts of maintainability? | Operability, simplicity, evolvability. |
| Why is irreversibility a problem? | Changes you can't undo (e.g. a database migration with no way back) raise the stakes. Minimise irreversibility. |
{: .wrap-first}

## Where Chapter 2 points next
{: .era-none}

| Idea from Chapter 2 | Chapter |
|---|---|
| Materialised views | 4. Storage and Retrieval (and 12) |
| Rolling upgrades | 5. Encoding and Evolution |
| Fault-tolerance techniques: another machine takes over | 6. Replication and 10. Consistency and Consensus |
| Sharding for shared-nothing systems; automatic vs manual rebalancing | 7. Sharding |
| Timeouts and unbounded delays; the complexity of distributed systems | 9. The Trouble with Distributed Systems |
| Exactly-once semantics; stream processing | 12. Stream Processing |
{: .wrap-first}
