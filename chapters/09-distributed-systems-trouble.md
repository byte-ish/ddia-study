---
layout: default
title: "Chapter 9: The Trouble with Distributed Systems"
description: "Cheat sheet for DDIA 2nd edition, Chapter 9: partial failures, unreliable networks and TCP's limits, timeouts and queueing, unreliable clocks, ordering by timestamps, process pauses, majority decisions, leases and fencing tokens, Byzantine faults, system models, safety and liveness, and testing with fault injection and deterministic simulation."
permalink: /distributed-systems-trouble/
chapter: 9
nav_title: Distributed trouble
---

# Chapter 9: The Trouble with Distributed Systems

<p class="lead">Once a system spans several machines, things go wrong that never happen on one computer: messages vanish or arrive late, clocks disagree, and a process can freeze mid-thought and wake up believing nothing happened. This chapter turns pessimism up to the maximum, so you know exactly what you can and can't rely on, and how to reason about a system you can only observe through unreliable messages.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 9 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It matches Chapter 8 of the 1st edition (2017). **New or much expanded:** the **limitations of TCP**, **zombies and delayed requests**, **fencing across replicas** and with object-storage **conditional writes**, clock-bound APIs such as **Amazon ClockBound**, **gray failure**, and a whole new part on **formal methods and testing** (model checking, **fault injection**, **deterministic simulation testing**) plus **the power of determinism**. The 1st edition's "cloud computing vs supercomputing" discussion has moved to Chapter 1.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a coffee chain's tills and stock service, Asha and Ben, a shared rota file) are these notes' own, not the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Faults and partial failures
{: .era-1}

Developers like the happy path, but in a large enough system **one-in-a-million events happen every day**: anything that can go wrong will. Distributed systems add many new ways to go wrong.

| Single computer | Distributed system |
|---|---|
| **Deterministic**: the same operation gives the same result when hardware works | **Nondeterministic**: anything involving several nodes and the network may work or unpredictably fail |
| A hardware fault usually means **total failure** (kernel panic, won't boot), by design: crashing beats returning a wrong answer | **Partial failure**: some parts broken in unpredictable ways while others work fine |
| Presents an idealised, mathematically perfect model (silent corruption does happen, but rarely enough to ignore) | Faults are frequent enough that you **must** confront the messy physical world: power, switches, whole-datacentre outages, even a truck hitting the cooling plant |
| You know whether something succeeded | **You may not even know whether something succeeded** |
{: .wrap-first}

- **The upside:** a system that tolerates partial failure can do a **rolling upgrade** (restart one node at a time) and can be **more reliable than any single node**: a reliable system from unreliable parts.
- **The attitude:** consider even unlikely faults, and **deliberately create them in testing** (section 10). In distributed systems, **suspicion, pessimism and paranoia pay off**.

<div class="hook" markdown="1">
**One computer either works or doesn't; a distributed system half-works, nondeterministically, and may not tell you which half.**
</div>

## 2. Unreliable networks
{: .era-2}

The systems in this book are mostly **shared-nothing**: machines with their own memory and disk, talking **only over the network** (even shared storage such as object storage is reached over the network). Mainframes got reliability from redundant parts inside one box (e.g. RAID); shared-nothing systems replicate **across machines** instead.

The internet and most datacentre networks (often Ethernet) are **asynchronous packet networks**: no guarantee **when** a packet arrives, or **whether** it arrives at all. Send a request and you may lose it, queue it, hit a dead or paused node, or lose or delay the reply:

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c9d1-title c9d1-desc">
<title id="c9d1-title">No reply: three different failures that look the same</title>
<desc id="c9d1-desc">Three panels, each with a till sending a record-sale request to a stock service. In panel A the request is lost in the network before it arrives. In panel B the request arrives but the service has crashed or is paused, for example by garbage collection, and may wake up later. In panel C the service processes the sale, but its reply is lost or delayed. In all three the till sees the same thing: no reply, then a timeout. It cannot tell whether the sale was recorded.</desc>
<defs><marker id="c9d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">No reply: which failure was it?</text>
<rect class="box-soft" x="24" y="52" width="302" height="236" rx="12"/>
<rect class="box-soft" x="349" y="52" width="302" height="236" rx="12"/>
<rect class="box-soft" x="674" y="52" width="302" height="236" rx="12"/>
<text class="t-head" x="40" y="80">A · Request lost</text>
<text class="t-head" x="365" y="80">B · Service down</text>
<text class="t-head" x="690" y="80">C · Reply lost</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M110 120H310M110 200H310M435 120H635M435 200H635M760 120H960"/><path d="M760 200H960"/></g>
<g class="t-sub" style="fill:#1f2430;font-weight:600"><text x="40" y="125">Till</text><text x="40" y="205">Service</text><text x="365" y="125">Till</text><text x="365" y="205">Service</text><text x="690" y="125">Till</text><text x="690" y="205">Service</text></g>
<path class="wire" d="M140 124L170 162"/>
<text x="176" y="172" style="font-size:18px;font-weight:700;fill:var(--era-2)">✗</text>
<path class="wire" d="M465 124L515 194" marker-end="url(#c9d1-arrow)"/>
<rect x="505" y="192" width="44" height="16" rx="4" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1.5"/>
<text class="t-sub" x="527" y="228" text-anchor="middle">crashed, or paused</text>
<path class="wire" d="M790 124L830 194" marker-end="url(#c9d1-arrow)"/>
<circle cx="834" cy="200" r="6" style="fill:var(--era-2)"/>
<text class="t-sub" x="834" y="228" text-anchor="middle">sale recorded ✓</text>
<path class="wire" d="M840 196L862 160"/>
<text x="864" y="156" style="font-size:18px;font-weight:700;fill:var(--era-2)">✗</text>
<g class="t-sub" text-anchor="end" style="fill:var(--era-2);font-weight:700"><text x="310" y="110">times out</text><text x="635" y="110">times out</text><text x="960" y="110">times out</text></g>
<g class="t-sub"><text x="40" y="256">Lost in the network, or still</text><text x="40" y="276">queued and delivered later</text>
<text x="365" y="256">Crashed, or paused by GC and</text><text x="365" y="276">about to carry on as if nothing</text>
<text x="690" y="256">Done, but the reply was lost</text><text x="690" y="276">or is merely delayed</text></g>
<text class="t-sub" x="24" y="318">From the till's side all three look identical: no reply, then a timeout. It can't tell whether the sale was recorded.</text>
</svg>
</figure>

- The sender can't tell whether a packet was delivered; the only evidence is a **reply**, which can also be lost.
- The usual answer is a **timeout**, but after it fires you **still don't know** whether the request arrived (it may even still be queued and get delivered later).

### The limitations of TCP

Packets are only a few kilobytes, so applications use **TCP** to split large messages into packets and reassemble them. (Most of this also applies to **QUIC**, **SCTP** in WebRTC, BitTorrent's **uTP** and similar protocols.)

| What TCP does | What it can't do |
|---|---|
| Detects and **retransmits** dropped packets, **reorders** them, catches corruption with a simple **checksum** | Tell whether it was the packet or the **acknowledgement** that was lost |
| **Congestion control / flow control / backpressure**: sends as fast as possible without overloading network or receiver | Get a packet through an unplugged cable; after a configurable timeout it just reports an error |
| Writes go into an **OS buffer** and leave when congestion control allows; the receiver's OS acknowledges, then notifies the app | Deduplicate across connections: if the app **reconnects and resends**, data can be **duplicated** |
| Carries many length-prefixed messages over one connection (how **HTTP** and many **RPC** protocols work) | Tell you how much data the remote **application** processed if the connection breaks; an ack only means the remote **kernel** got it. For certainty you need a **reply from the application**. |
{: .wrap-first}

### Network faults in practice

Decades in, networks are still unreliable, even inside one company's datacentre:

| Evidence | Detail |
|---|---|
| **Medium-sized datacentre** | About **12 network faults a month**: half cut off one machine, half a whole rack |
| **Redundant gear** | Helps less than hoped, because it doesn't stop **human error** (misconfigured switches), a major cause |
| **Wide-area links** | Cut by **cows, beavers and sharks** (bites rarer with better cable shielding), and by people: misconfiguration, scavenging, sabotage |
| **Extreme delays** | Round trips of **several minutes** across cloud regions at high percentiles; **over a minute** inside one datacentre during a switch reconfiguration. Assume messages can be **delayed arbitrarily**. |
| **Partial reachability** | A can talk to B and B to C, but **A can't reach C**; a NIC that **drops all inbound** packets but sends fine, so one direction working proves nothing about the other |
| **Long tails** | A brief interruption can have effects lasting **much longer** than the fault |
{: .wrap-first}

- **Network partition** (**netsplit**): one part of the network cut off from the rest; not fundamentally different from other interruptions. **Unrelated to partitioning** in the sharding sense (Chapter 7).
- Untested network-fault handling can do **arbitrarily bad** things: a cluster **deadlocked forever** even after the network heals, or **deleting all your data**.
- **Handling** faults needn't mean **tolerating** them: if your network is usually fine, showing users an error during problems can be valid, but you must know how the software reacts and make sure it **recovers**. Deliberately trigger faults to find out.

<div class="hook" markdown="1">
**No reply tells you nothing: lost request, dead node, lost reply and slow reply all look the same.** TCP's "reliability" stops at one connection and the remote kernel.
</div>

<div class="interview" markdown="1">
Whenever a design has service A call service B, say what happens on a timeout: B may or may not have done the work. Then make the call **idempotent** (a request ID B can deduplicate) so A can retry safely. This is the network half of Chapter 8's "retries can run twice".
</div>

## 3. Detecting faults and choosing timeouts
{: .era-3}

Systems need to detect dead nodes: a **load balancer** takes them out of rotation; a **single-leader database** promotes a follower when the leader dies (Chapter 6).

**Sometimes you get explicit feedback**, but you can't count on it:

| Signal | Limit |
|---|---|
| The machine is reachable but nothing listens on the port: the OS replies with **RST or FIN** | Only if the machine and OS are up |
| The process crashed but the OS runs: a **script notifies** other nodes so they skip the timeout (**HBase** does this) | Only if the OS survives the crash |
| Query your datacentre **switches' management interface** for link failures | Not over the internet, not in shared datacentres, not if the network problem blocks it |
| A router replies **ICMP Destination Unreachable** | Routers have no magic detection either |
{: .wrap-first}

In general, **assume no response at all**: retry a few times, wait out a **timeout**, then declare the node dead.

### How long should the timeout be?

| Timeout | Upside | Downside |
|---|---|---|
| **Long** | Fewer false alarms | Users wait or see errors for longer before failover |
| **Short** | Faults detected fast | **Live but slow** nodes declared dead (a load spike): an action like sending an email may run **twice** when another node takes over; moving the "dead" node's load can overload others and cause a **cascading failure**, in the extreme every node declaring every other dead |
{: .wrap-first}

- **If** the network delivered every packet within **d** or lost it, and every working node answered within **r**, then **2d + r** would be a perfect timeout.
- Real systems have **neither** guarantee: asynchronous networks have **unbounded delays**, and servers can't promise a maximum handling time. Being fast **most** of the time isn't enough: one transient spike trips a low timeout.

### Where the variable delay comes from: queueing

<figure class="diagram">
<svg viewBox="0 0 1000 250" role="img" aria-labelledby="c9d2-title c9d2-desc">
<title id="c9d2-title">Where network delay comes from: a queue at every step</title>
<desc id="c9d2-desc">A request passes five stages, each of which can make it wait. The sender's TCP congestion control limits the send rate, so data waits in the operating system buffer. At the network switch, packets for one busy port queue up, and a full queue drops them. At the receiving machine, if all cores are busy the request waits in the operating system queue for a thread. In a virtual machine, the hypervisor may pause the VM while another VM uses the core. Finally the application handles it, and if a packet was lost, TCP's retransmission adds a timeout's worth of delay. Queues stay short with spare capacity but grow fast near full utilisation, and in shared clouds noisy neighbours add traffic you cannot see.</desc>
<defs><marker id="c9d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">A queue at every step</text>
<g class="box"><rect x="24" y="60" width="172" height="116" rx="10"/><rect x="218" y="60" width="172" height="116" rx="10"/><rect x="412" y="60" width="172" height="116" rx="10"/><rect x="606" y="60" width="172" height="116" rx="10"/><rect x="800" y="60" width="176" height="116" rx="10"/></g>
<g class="t-head" style="fill:var(--era-3)"><text x="40" y="88">Sender</text><text x="234" y="88">Network switch</text><text x="428" y="88">Receiving OS</text><text x="622" y="88">Hypervisor</text><text x="816" y="88">Application</text></g>
<g class="t-sub">
<text x="40" y="114">TCP limits its send</text><text x="40" y="134">rate, so data waits</text><text x="40" y="154">in the OS buffer</text>
<text x="234" y="114">Packets for one port</text><text x="234" y="134">queue up; a full</text><text x="234" y="154">queue drops them</text>
<text x="428" y="114">All cores busy: the</text><text x="428" y="134">request waits for</text><text x="428" y="154">a free thread</text>
<text x="622" y="114">The VM is paused</text><text x="622" y="134">for tens of ms while</text><text x="622" y="154">another VM runs</text>
<text x="816" y="114">Handles it at last.</text><text x="816" y="134">A lost packet? TCP</text><text x="816" y="154">resends: more delay</text>
</g>
<g class="wire"><path d="M198 118H216" marker-end="url(#c9d2-arrow)"/><path d="M392 118H410" marker-end="url(#c9d2-arrow)"/><path d="M586 118H604" marker-end="url(#c9d2-arrow)"/><path d="M780 118H798" marker-end="url(#c9d2-arrow)"/></g>
<text class="t-sub" x="24" y="210">Queues drain easily with spare capacity but grow fast near full utilisation, so delay has no upper bound.</text>
<text class="t-sub" x="24" y="232">In shared clouds, noisy neighbours fill the same links and switches with traffic you can't see or control.</text>
</svg>
</figure>

- **Network congestion**: several senders to one destination fill the switch queue; a full queue **drops** packets, which must be resent **even though the network works**.
- Application code never sees TCP's packet loss, only the **delay** (timeout, then retransmission).
- **Noisy neighbours** in public clouds and multitenant datacentres share links, switches, NICs and CPUs; a big job can **saturate** a link.

**TCP vs UDP:** videoconferencing and **VoIP** use **UDP**, trading reliability for **less variable delay** (no flow control, no retransmission, though switch queues and scheduling still apply). Good when **late data is worthless**: a lost voice packet is replaced by a moment of silence, and the retry happens at the **human layer** ("Sorry, you cut out").

**Choosing timeouts in practice:** measure round-trip times over a long period and many machines, then pick the trade-off; better still, **adapt automatically** to observed response times and their **jitter**. The **Phi Accrual failure detector** (used by **Akka** and **Cassandra**) does this; TCP's retransmission timeouts work similarly.

A simple adaptive timeout (an illustration, not Phi Accrual itself), run to produce the output shown:

```python
import statistics

def adaptive_timeout(rtts_ms, k=4, floor_ms=50):
    """Timeout = mean + k standard deviations of recent round trips (never below a floor)."""
    mean = statistics.fmean(rtts_ms)
    jitter = statistics.pstdev(rtts_ms)
    return max(floor_ms, mean + k * jitter)

quiet = [11, 12, 10, 13, 12, 11, 14, 12, 11, 12]
busy  = [11, 40, 12, 95, 13, 60, 12, 140, 14, 70]       # a noisy neighbour shares the link
print(f"quiet network: timeout {adaptive_timeout(quiet):.0f} ms")
print(f"busy network:  timeout {adaptive_timeout(busy):.0f} ms")
```

```text
quiet network: timeout 50 ms
busy network:  timeout 215 ms
```

### Why not make the network predictable?

| | Telephone network (circuit-switched) | Datacentres and the internet (packet-switched) |
|---|---|---|
| **How** | A call reserves a **circuit**: fixed bandwidth along the whole route (ISDN: 4,000 frames/s, 16 bits per call per frame, i.e. 16 bits every 250 µs) | Ethernet and IP have **no circuits**: packets **opportunistically** use whatever bandwidth is free |
| **Delay** | **Synchronous**: no queueing, so a **bounded delay** | Queueing, so **unbounded delays** |
| **Built for** | A constant bit rate for the call's length | **Bursty traffic**: a page, an email or a file should just finish **as fast as possible** |
| **Idle cost** | The slot stays reserved even when unused | An idle TCP connection uses nothing (bar keepalives) |
{: .wrap-first}

TCP shares bandwidth **dynamically**; a circuit for a file transfer would force you to **guess the bandwidth**: too low wastes capacity, too high and the circuit can't be set up. TCP adapts instead.

**Latency vs utilisation:** variable delay is the price of **dynamic resource partitioning**. A wire carrying 10,000 calls statically gives each call one slot even if 9,999 are empty; the internet lets senders **jostle** for the wire, which means queueing but **maximum utilisation**, so each byte is cheaper. CPUs are the same (threads wait in the run queue), and it's why clouds pack many customers' VMs onto one machine. Static partitioning (dedicated hardware, reserved bandwidth) can give latency guarantees, **at higher cost**. Variable delay is **not a law of nature but a cost/benefit trade-off**.

| Hybrid attempt | Status |
|---|---|
| **ATM** (Asynchronous Transfer Mode) | Competed with Ethernet in the 1980s; little adoption outside telephone core switches |
| **InfiniBand** | Link-layer end-to-end flow control reduces queueing, but link congestion still delays |
| **QoS** (**quality of service**: prioritisation, scheduling, admission control), **L4S** (Low Latency, Low Loss, and Scalable Throughput), **Linux traffic control (TC)** | Can emulate circuits or give **statistically** bounded delay, but **not enabled** in multitenant datacentres, public clouds or over the internet |
| **BGP and peering agreements** | Closer to circuit switching: you can buy dedicated bandwidth, but between **networks**, not individual hosts, over long timescales |
{: .wrap-first}

So with today's technology there's **no "correct" timeout**: determine it **experimentally**.

<div class="hook" markdown="1">
**A timeout is a guess: too short kills live nodes and cascades, too long leaves users waiting.** Delays are unbounded because networks queue to stay cheap and fully used.
</div>

## 4. Unreliable clocks
{: .era-4}

Applications ask clocks two kinds of question:

| Question type | Examples |
|---|---|
| **Durations** | Has this request timed out? What's the p99 response time? Queries per second over five minutes? How long was the user on the site? |
| **Points in time** | When was this article published? When should the reminder go out? When does this cache entry expire? What's this log line's timestamp? |
{: .wrap-first}

Messages take an unknown time to travel, so ordering events across machines is hard. Each machine has its own clock, usually a **quartz crystal oscillator**, slightly fast or slow. **NTP** (Network Time Protocol) adjusts it from a group of servers, which in turn get time from a more accurate source such as **GPS**.

| | **Time-of-day clock** | **Monotonic clock** |
|---|---|---|
| **What it returns** | The current date and time (**wall-clock time**): seconds or ms since the **epoch**, midnight UTC on 1 January 1970, **not counting leap seconds** | An arbitrary counter, e.g. nanoseconds since boot; **only differences mean anything** |
| **Examples** | `clock_gettime(CLOCK_REALTIME)` on Linux, `System.currentTimeMillis` in Java, `time.time()` in Python | `clock_gettime(CLOCK_MONOTONIC)` or `CLOCK_BOOTTIME`, `System.nanoTime` in Java, `time.monotonic()` in Python |
| **Can it jump?** | **Yes**: forcibly reset **backwards** if too far ahead of NTP, leap seconds, and daylight saving time (avoid DST by using UTC). Older systems were coarse (10 ms steps on old Windows). | **Never backwards**. NTP may **slew** its rate (by default up to **0.05%**) but can't make it jump. Resolution usually microseconds or better. |
| **Across machines** | Comparable, roughly, if synchronised | **Meaningless** to compare between computers |
| **Use for** | Points in time | **Durations and timeouts**: fine in distributed systems, needs no synchronisation |
{: .wrap-first}

- "Real-time" in `CLOCK_REALTIME` has nothing to do with real-time operating systems (section 6).
- Multi-socket servers may have a **timer per CPU**; the OS tries to present a monotonic view across them, but take that guarantee with a **pinch of salt**.

```python
import time

start = time.monotonic()            # stopwatch: safe for durations, can't go backwards
do_the_work()
elapsed = time.monotonic() - start

published_at = time.time()          # wall clock: a point in time, but NTP may jump it
```

### Clock synchronisation is less accurate than you'd hope

| Problem | Detail |
|---|---|
| **Quartz drift** | Varies with temperature. Google assumes up to **200 ppm**: **6 ms** if resynced every 30 s, **about 17 s** if resynced once a day. That's the best case even when everything works. |
| **Forced resets** | Too far from NTP: the client may **refuse to sync** or **reset**, so apps see time jump back or forward |
| **Firewalled off NTP** | Can go unnoticed while drift piles up (it does happen) |
| **Network-limited** | NTP is only as good as the network delay: about **35 ms** minimum error over the internet in one experiment, spikes near **a second**; large delays can make the client give up |
| **Bad servers** | Some report time **off by hours**; clients query several and drop outliers, but you're trusting **a stranger on the internet** |
| **Leap seconds** | A 59- or 61-second minute has **crashed many large systems**. **Smearing** (spreading the adjustment over a day) helps, though server behaviour varies. Leap seconds stop from **2035**. |
| **VMs** | Virtualised clocks; a paused VM sees the clock **jump forward**; NTP inside the VM may misreport accuracy |
| **Devices you don't control** | Phones and embedded devices: users set wrong times on purpose (e.g. to cheat in games) |
{: .wrap-first}

- **Very good accuracy is possible at a price.** **MiFID II** requires high-frequency trading firms to sync within **100 µs of UTC** (to debug flash crashes and detect manipulation), using **GPS receivers, atomic clocks, PTP (Precision Time Protocol)** and careful monitoring.
- **GPS can be jammed**, often near military sites. Some **cloud providers** now offer high-accuracy clock sync for VMs, but misconfigured NTP or a firewall still makes drift grow fast.

<div class="hook" markdown="1">
**Monotonic clocks for durations, time-of-day clocks for dates; neither is as accurate as its digits suggest.** Quartz drifts, NTP is limited by the network, and resets jump time backwards.
</div>

## 5. Relying on synchronised clocks
{: .era-5}

Clocks look simple but a day may not have 86,400 seconds, wall clocks go **backwards**, and nodes disagree. Like network faults, clock faults are rare but must be handled. Worse, they go **unnoticed**: a bad CPU or network fails loudly, but a drifting clock lets everything **seem fine** while causing **silent, subtle data loss**. So if software needs synchronised clocks, **monitor clock offsets** and **remove any node** that drifts too far.

### Timestamps for ordering events

Who wrote last? Using time-of-day timestamps across nodes is tempting and dangerous. Here node B's clock is 5 ms behind node A's:

<figure class="diagram">
<svg viewBox="0 0 1000 380" role="img" aria-labelledby="c9d3-title c9d3-desc">
<title id="c9d3-title">Last write wins with skewed clocks drops a later write</title>
<desc id="c9d3-desc">Three nodes in a multi-leader database. Node A's clock is correct; node B's clock is 5 milliseconds behind; node C resolves conflicts with last write wins. Asha writes stock equals 10 on node A, stamped 10:00:00.050 by A's clock. The write replicates to node B. Ben reads 10 there and writes stock equals 11, which really happened later, but B's slow clock stamps it 10:00:00.048. Both writes reach node C, which keeps the higher timestamp, stock equals 10, and silently drops Ben's increment. The causally later write got the earlier timestamp because the clock error was larger than the real gap between the writes.</desc>
<defs><marker id="c9d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">A later write with an earlier timestamp</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M190 110H760"/><path d="M190 200H760"/><path d="M190 290H760"/></g>
<text class="t-head" x="24" y="108">Node A</text><text class="t-sub" x="24" y="127">clock correct</text>
<text class="t-head" x="24" y="198">Node B</text><text class="t-sub" x="24" y="217">clock 5 ms behind</text>
<text class="t-head" x="24" y="288">Node C</text><text class="t-sub" x="24" y="307">last write wins</text>
<circle cx="250" cy="110" r="6" style="fill:var(--era-5)"/>
<text class="t-sub" x="250" y="78" text-anchor="middle" style="fill:#1f2430;font-weight:700">Asha: stock = 10</text>
<text class="t-sub" x="250" y="96" text-anchor="middle">stamped …00.050</text>
<path class="wire" d="M256 116L364 194" marker-end="url(#c9d3-arrow)"/>
<circle cx="400" cy="200" r="6" style="fill:var(--era-5)"/>
<text class="t-sub" x="392" y="226" text-anchor="end" style="fill:#1f2430;font-weight:700">Ben reads 10, writes 11</text>
<text class="t-sub" x="392" y="244" text-anchor="end">stamped …00.048</text>
<path class="wire" d="M262 116L612 284" marker-end="url(#c9d3-arrow)"/>
<path class="wire" d="M406 206L578 284" marker-end="url(#c9d3-arrow)"/>
<circle cx="640" cy="290" r="6" style="fill:var(--era-5)"/>
<text class="t-sub" x="640" y="318" text-anchor="middle" style="fill:#1f2430">keeps stock = 10 (.050 beats .048)</text>
<text class="t-sub" x="640" y="338" text-anchor="middle" style="fill:var(--era-5);font-weight:700">Ben's increment is silently lost</text>
<rect class="box-soft" x="790" y="70" width="186" height="236" rx="12"/>
<text class="t-head" x="808" y="98">Why</text>
<g class="t-sub"><text x="808" y="124">B's clock error (5 ms)</text><text x="808" y="144">is bigger than the</text><text x="808" y="164">real gap between</text><text x="808" y="184">the two writes.</text>
<text x="808" y="218">Causally later,</text><text x="808" y="238">yet stamped earlier.</text>
<text x="808" y="272" style="fill:#1f2430;font-weight:700">Fix: logical clocks</text><text x="808" y="292" style="fill:#1f2430;font-weight:700">or version vectors</text></g>
</svg>
</figure>

**Last write wins (LWW)** (Chapter 6) keeps the greatest timestamp and discards the rest. Making each overwrite take a **higher timestamp than the value it replaces** fixes this case, but costs an **extra read**; **Cassandra and ScyllaDB** skip that and use the **client's clock** with LWW, which brings real problems:

| Problem | Detail |
|---|---|
| **Writes mysteriously disappear** | A node with a lagging clock **can't overwrite** values from a faster clock until the skew has passed; arbitrary data silently dropped, no error |
| **Sequential vs concurrent** | LWW can't tell writes in quick succession from truly concurrent ones; you need causality tracking such as **version vectors** (Chapter 6) |
| **Identical timestamps** | Likely with millisecond resolution; a **random tiebreaker** resolves them but can also violate causality |
{: .wrap-first}

- Even with tight NTP you can send a packet at 100 ms (sender's clock) and receive it at 99 ms (receiver's): **it arrives before it was sent**.
- NTP can't be made accurate enough: ordering correctly would need clock error **well below the network delay**, but NTP's accuracy is itself **limited by the network round trip**.
- **Logical clocks** (incrementing counters, not quartz) are the safe way to order events: they track **relative order** only. Time-of-day and monotonic clocks are **physical clocks**. (More in Chapter 10.)

### Clock readings with a confidence interval

- A clock may read to the **microsecond or nanosecond**, but that's **resolution, not accuracy**: drift can be several ms even with a local NTP server every minute; over the public internet, tens of ms, spiking past **100 ms**. A reading is really a **range**: "95% sure it's between 10.3 and 10.5 seconds past the minute".
- **Uncertainty** = expected quartz drift since the last sync + the NTP server's uncertainty + the round trip to it (or the GPS/atomic device's own error).
- Most APIs (e.g. `clock_gettime`) **don't expose it**: you can't tell 5 ms from 5 years. Exceptions: **Google Spanner's TrueTime** and **Amazon ClockBound** return **[earliest, latest]**: the earliest possible and latest possible timestamp; the width grows with time since the last sync.

### Synchronised clocks for global snapshots

- **MVCC** (**multiversion concurrency control**) snapshot isolation (Chapter 8) needs monotonically increasing transaction IDs that **reflect causality** (if B reads or overwrites A's write, B's ID must be higher). One node: a counter. Many nodes in many datacentres: a **global counter needs coordination** and becomes a bottleneck with lots of small transactions.
- Could synchronised timestamps serve as transaction IDs? Only if we handle the **uncertainty**. **Spanner** does, across datacentres:

<figure class="diagram">
<svg viewBox="0 0 1000 290" role="img" aria-labelledby="c9d4-title c9d4-desc">
<title id="c9d4-title">Confidence intervals and Spanner's commit wait</title>
<desc id="c9d4-desc">Each clock reading is an interval from earliest to latest. Top row: transaction A's interval and transaction B's interval overlap, so it is unknown which happened first. Bottom row: Spanner waits out the length of A's interval before committing, a commit wait, so any later transaction B gets an interval that starts after A's ends. Non-overlapping intervals mean B definitely happened after A. A side note explains that TrueTime and Amazon ClockBound return earliest and latest, that Google keeps the uncertainty to about 7 milliseconds with GPS receivers or atomic clocks in each datacentre, and that accurate clocks only shorten the wait: the interval is what matters.</desc>
<defs><marker id="c9d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Ordering with uncertain clocks</text>
<text class="t-head" x="24" y="96">Overlap</text><text class="t-sub" x="24" y="115">order unknown</text>
<text class="t-head" x="24" y="186">No overlap</text><text class="t-sub" x="24" y="205">B definitely after A</text>
<g style="fill:color-mix(in srgb, var(--era-5) 14%, #fff);stroke:var(--era-5);stroke-width:1.5">
<rect x="180" y="74" width="220" height="24" rx="5"/><rect x="320" y="106" width="220" height="24" rx="5"/>
<rect x="180" y="164" width="220" height="24" rx="5"/><rect x="460" y="196" width="220" height="24" rx="5"/></g>
<g class="t-sub" style="fill:#1f2430"><text x="190" y="91">A: [earliest, latest]</text><text x="330" y="123">B: [earliest, latest]</text>
<text x="190" y="181">A: [earliest, latest]</text><text x="470" y="213">B: [earliest, latest]</text></g>
<rect x="320" y="74" width="80" height="56" style="fill:var(--era-5);opacity:0.12"/>
<path class="wire" d="M402 176H456" marker-end="url(#c9d4-arrow)"/>
<text class="t-sub" x="430" y="160" text-anchor="middle" style="fill:var(--era-5);font-weight:700">commit wait</text>
<path class="wire" d="M180 250H690" marker-end="url(#c9d4-arrow)"/>
<text class="t-sub" x="694" y="255">time</text>
<rect class="box-soft" x="730" y="60" width="246" height="204" rx="12"/>
<g class="t-sub"><text x="748" y="88" style="fill:#1f2430;font-weight:700">TrueTime, ClockBound:</text><text x="748" y="108">the clock returns</text><text x="748" y="128">[earliest, latest].</text>
<text x="748" y="160">Spanner waits out the</text><text x="748" y="180">interval before commit.</text>
<text x="748" y="212">GPS or atomic clocks keep</text><text x="748" y="232">it near 7 ms: they shorten</text><text x="748" y="252">the wait, nothing more.</text></g>
</svg>
</figure>

- If intervals **don't overlap**, the order is certain; only overlapping intervals are ambiguous. Spanner **waits for the length of the confidence interval** before committing a read-write transaction, so any later reader's interval can't overlap.
- To keep that wait short, Google puts a **GPS receiver or atomic clock** in each datacentre (about **7 ms**). They aren't strictly needed: **having an interval** is what matters.
- Others follow: **YugabyteDB** can use **ClockBound** on AWS, and several systems now rely on clock sync to some degree.

<div class="hook" markdown="1">
**A timestamp is a range, not a point.** Ordering writes by wall clocks silently loses data; use logical clocks, or (like Spanner) know the uncertainty and wait it out.
</div>

<div class="interview" markdown="1">
If a design uses "latest timestamp wins" across servers or devices, flag it: clock skew silently drops writes. Offer version numbers or vectors, a single sequencer per key, or a database that handles it. Phone clocks especially can't be trusted for ordering.
</div>

## 6. Process pauses
{: .era-6}

A single leader per shard must know it's **still** the leader. One way is a **lease**: a lock with a timeout, held by one node at a time, renewed before it expires. If the node dies, the lease runs out and another takes over. A naive request loop (our Python version of the idea):

```python
while True:
    request = get_incoming_request()
    # keep at least 10 seconds left on the lease
    if lease.expiry_time - time.time() < 10:
        lease = lease.renew()
    if lease.is_valid():
        process(request)       # what if the thread froze for 15 s just before this line?
```

| Bug | Why |
|---|---|
| **Synchronised clocks** | The expiry was set by **another machine's** clock and compared with the **local** one; a few seconds of skew breaks it |
| **Assumes no pause** | Even with a monotonic clock, it assumes little time passes between checking and processing. Pause **15 s** before `process()` and the lease has expired, another node leads, and this one carries on regardless until the next loop. |
{: .wrap-first}

**Why a thread really can pause that long:**

| Cause | Detail |
|---|---|
| **Contention** | Threads waiting on a shared lock or queue; worse with more cores, hard to diagnose |
| **Garbage collection** | "**Stop-the-world**" garbage collection pauses once lasted **minutes** in the JVM; much better now but still noticeable |
| **VM suspend and resume** | Suspended and later **resumed**: memory saved to disk and restored at any moment, for any length, e.g. **live migration** (pause length depends on how fast processes write to memory) |
| **Laptops and phones** | Suspended when the lid closes |
| **Context switches** | The thread can be **preempted** at any line: the OS switches threads, hypervisor switches VMs (**steal time**); a busy machine may take a while to come back |
| **Synchronous disk I/O** | Even hidden I/O, like Java's lazy **class loading**; I/O and GC pauses can combine; network block devices (**Amazon EBS**) add network variability |
| **Swapping (paging)** | With **swapping to disk** allowed, a memory access can fault to disk; at worst **thrashing**. Servers often **disable paging** and prefer killing a process. |
| **SIGSTOP** | Ctrl-Z stops a process until **SIGCONT**, perhaps sent by mistake by an operator |
{: .wrap-first}

- Like multithreaded code, you can't assume anything about timing. But single-machine tools (**mutexes, semaphores, atomic counters, lock-free structures, blocking queues**) don't carry over: a distributed system has **no shared memory**, only messages over an unreliable network.
- A node must assume it can pause **at any point, even mid-function**, be declared dead, and **wake up unaware** until it next checks a clock.

### Response time guarantees

| Term | What it means |
|---|---|
| **Hard real-time systems** | Must respond by a **deadline** or the whole system fails: aircraft, rockets, robots, cars (no airbag delayed by a GC pause) |
| **Real-time (embedded)** | Designed and tested to meet timing guarantees in **all** circumstances, unlike the web's vague "real-time" (push updates, stream processing, Chapter 12) |
| **What it takes** | A **real-time operating system (RTOS)** with guaranteed CPU time, libraries documenting **worst-case execution times**, little or no dynamic memory allocation (**real-time garbage collectors** exist), and a huge amount of testing |
| **Cost** | Very expensive and limits languages and tools, so mostly **safety-critical embedded** devices. Real-time isn't high-performance: throughput may be **lower**. |
| **Servers** | Not economical, so they live with pauses and clock instability |
{: .wrap-first}

### Limiting the impact of garbage collection

- GC used to be a top cause of pauses; a well-tuned collector now usually pauses for **a few ms**. Java offers **CMS, G1, ZGC, Epsilon, Shenandoah**, each for a different memory profile; **Go** has a simpler self-tuning concurrent mark-and-sweep.
- **No GC at all:** **Swift** uses automatic reference counting; **Rust** and **Mojo** track lifetimes in the type system.
- **Keep GC but soften it:** reuse objects from **pools**, allocate **off-heap**.
- **Treat GC as a planned outage:** if the runtime warns a pause is coming, stop sending that node requests, drain it, collect, resume; this hides pauses and improves **high percentiles**.
- **Restart instead of full GC:** collect only short-lived objects and **restart processes periodically**, one at a time with traffic shifted away, like a **rolling upgrade**.

<div class="hook" markdown="1">
**Any thread can freeze for seconds at any line, then carry on as if no time passed.** A lease checked before the pause may be invalid after it.
</div>

## 7. Truth by majority, leases and fencing
{: .era-7}

A node can't know anything for sure about another; it can only guess from the **messages it gets (or doesn't)**, and it can't tell a network problem from a node problem. The way out of philosophy: state the **system model** (section 9) and prove algorithms correct within it.

**A node can't trust its own judgement:**

| Scenario | What happens |
|---|---|
| **Asymmetric fault** | The node receives everything but its replies are dropped: others declare it dead while it shouts "I'm not dead!" unheard |
| **It notices** | It sees its messages go unacknowledged and realises the network is faulty, but is still declared dead and can do nothing about it |
| **Long pause** | Frozen for a minute, declared dead, then it wakes and **cheerfully carries on**, unaware a minute passed |
{: .wrap-first}

- So decisions use a **quorum**: votes from several nodes, including the decision that a node is **dead**; the node must **accept the verdict and step down**.
- Usually a **majority** (more than half): 3 nodes tolerate 1 fault, 5 tolerate 2. It's safe because **there can only be one majority** at a time. (Consensus in Chapter 10.)

### Distributed locks and leases

Locks and leases are a **common source of bugs**. You use them when there must be **only one** of something:

| Need | If two nodes think they hold it |
|---|---|
| One **leader** per shard (avoid **split brain**) | Lost or corrupted data |
| One client updating a resource or object | Lost or corrupted data |
| One node processing each input file of a big job | Just wasted work |
{: .wrap-first}

- **Paused client:** client 1's lease expires during a pause; client 2 gets the lease and writes; client 1 wakes believing it still holds the lease and writes too: **split brain, corrupted file**. (Not theoretical: **HBase** had this bug.)
- **Delayed request:** no pause, client 1 just **crashes** after sending a write that sits in the network for a minute; it arrives after client 2 took over. Same corruption.
- **Zombie:** a former leaseholder that hasn't realised it lost the lease. You can't prevent zombies, so you **fence them off**.
- **STONITH** ("shoot the other node in the head"): disconnect it, kill its VM or cut its power. Not very effective: it doesn't stop **delayed requests**, nodes can **shut each other down**, and by the time it acts the damage may be done.

### Fencing tokens

<figure class="diagram">
<svg viewBox="0 0 1000 440" role="img" aria-labelledby="c9d5-title c9d5-desc">
<title id="c9d5-title">Fencing tokens stop a zombie from overwriting newer data</title>
<desc id="c9d5-desc">Four lanes: client 1, the lock service, client 2 and storage. Client 1 gets the lease with fencing token 33, then is paused by garbage collection. While it is paused its lease expires and the lock service gives the lease to client 2 with token 34. Client 2 writes to storage with token 34, which is accepted. Client 1 wakes up still believing it holds the lease and writes with token 33. Storage remembers it has already accepted token 34, so it rejects the write with token 33. A side note lists other names for fencing tokens: sequencers in Chubby, epoch numbers in Kafka, terms in Raft, ballot numbers in Paxos, zxid or cversion in ZooKeeper and the revision in etcd, and notes that object stores can do the same check with conditional writes.</desc>
<defs><marker id="c9d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Fencing off a zombie</text>
<g style="stroke:#d5d9e0;stroke-width:1.5"><path d="M160 100H750"/><path d="M160 190H750"/><path d="M160 280H750"/><path d="M160 370H750"/></g>
<text class="t-head" x="24" y="105">Client 1</text><text class="t-head" x="24" y="195">Lock service</text><text class="t-head" x="24" y="285">Client 2</text><text class="t-head" x="24" y="375">Storage</text>
<path class="wire" d="M190 186L226 106" marker-end="url(#c9d5-arrow)"/>
<text class="t-sub" x="214" y="146">token 33</text>
<rect x="260" y="90" width="300" height="20" rx="5" style="fill:color-mix(in srgb, var(--era-7) 14%, #fff);stroke:var(--era-7);stroke-width:1.5"/>
<text class="t-sub" x="410" y="105" text-anchor="middle" style="fill:var(--era-7);font-weight:700">paused (GC): doesn't know</text>
<circle cx="360" cy="190" r="6" style="fill:#8a93a3"/>
<text class="t-sub" x="360" y="178" text-anchor="middle">lease 33 expires</text>
<path class="wire" d="M420 194L456 274" marker-end="url(#c9d5-arrow)"/>
<text class="t-sub" x="446" y="232">token 34</text>
<path class="wire" d="M470 284L520 364" marker-end="url(#c9d5-arrow)"/>
<text class="t-sub" x="500" y="318">write, token 34</text>
<circle cx="524" cy="370" r="6" style="fill:var(--era-7)"/>
<text class="t-sub" x="524" y="396" text-anchor="middle">accepted ✓</text>
<path class="wire" d="M580 104L690 364" marker-end="url(#c9d5-arrow)"/>
<text class="t-sub" x="644" y="160">write, token 33</text>
<circle cx="694" cy="370" r="6" style="fill:var(--era-7)"/>
<text class="t-sub" x="694" y="396" text-anchor="middle" style="fill:var(--era-7);font-weight:700">rejected: 33 &lt; 34</text>
<rect class="box-soft" x="780" y="60" width="196" height="340" rx="12"/>
<text class="t-head" x="798" y="88">Other names</text>
<g class="t-sub"><text x="798" y="116">Chubby: sequencer</text><text x="798" y="138">Kafka: epoch number</text><text x="798" y="160">Raft: term number</text><text x="798" y="182">Paxos: ballot number</text><text x="798" y="204">ZooKeeper: zxid or</text><text x="798" y="224">cversion</text><text x="798" y="246">etcd: revision + lease</text><text x="798" y="268">Hazelcast: FencedLock</text>
<text x="798" y="304" style="fill:#1f2430;font-weight:700">Object stores:</text><text x="798" y="324">conditional writes do</text><text x="798" y="344">the same check (S3,</text><text x="798" y="364">Azure, Google Cloud)</text></g>
</svg>
</figure>

- Every time the lock service grants a lease it returns a **fencing token**, a number that **always increases**. Every write to storage carries the token; storage **rejects tokens lower than one it has already processed**.
- A new leaseholder should **write immediately**; once that write lands, zombies are fenced off. It's like **optimistic concurrency control**, except fencing is **permanent**, not retried.
- The storage must check tokens, **or** support a write that succeeds only if nobody else wrote since you read (CAS): **S3 conditional writes**, **Azure Blob conditional headers**, **Google Cloud Storage request preconditions**.

The storage-side check, run to produce the output shown:

```python
class Storage:
    """Accepts a write only if its fencing token is at least the highest seen so far."""
    def __init__(self):
        self.highest_token = 0
        self.data = {}

    def write(self, key, value, token):
        if token < self.highest_token:
            return f"rejected {value!r} (token {token} < {self.highest_token})"
        self.highest_token = token
        self.data[key] = value
        return f"stored {value!r} with token {token}"

store = Storage()
print(store.write("rota.csv", "Asha's version", token=33))   # client 1 holds the lease
# client 1 pauses; its lease expires; the lock service grants token 34 to client 2
print(store.write("rota.csv", "Ben's version", token=34))
print(store.write("rota.csv", "Asha's late write", token=33)) # the zombie wakes up
print(store.data)
```

```text
stored "Asha's version" with token 33
stored "Ben's version" with token 34
rejected "Asha's late write" (token 33 < 34)
{'rota.csv': "Ben's version"}
```

### Fencing with multiple replicas

- With **one** storage service that supports conditional writes, the lock service is **somewhat redundant**: the lease could live in that storage. Tokens shine when you write to **several** services or replicas.
- **Leaderless replicas with LWW:** put the fencing token in the **most significant digits of the timestamp** (e.g. `34…` always beats `33…`), so the new leaseholder's writes win **even if the zombie writes later**.
- If client 2 reached only a **quorum** and client 1's late write lands on the replica client 2 missed, that's fine: **quorum reads** prefer the higher timestamp and **read repair** or **anti-entropy** eventually overwrite it.

<div class="hook" markdown="1">
**Never assume only one node holds the lease.** A majority decides who's dead; a rising fencing token, checked by storage, stops zombies and delayed requests.
</div>

<div class="interview" markdown="1">
"We use a distributed lock (Redis, ZooKeeper) so only one worker writes" is incomplete. Add: the lock hands out a **fencing token**, and the database or object store rejects stale tokens (or use a conditional write directly). Mention GC pauses and network delay as why the lock alone isn't enough.
</div>

## 8. Byzantine faults
{: .era-8}

Fencing tokens stop nodes that are **wrong by accident**. A node that **deliberately lies** could just send a fake token.

| Term | What it means |
|---|---|
| **The book's assumption** | Nodes are **unreliable but honest**: slow, silent or out of date, but if they answer, they play by the protocol |
| **Byzantine fault** | A node "lies": arbitrary faulty or corrupted responses, e.g. **contradictory votes** in one election |
| **Byzantine Generals Problem** | Reaching consensus when some participants may lie (Lamport). A generalisation of the **two generals problem** (two generals agreeing a plan via messengers who may be lost; Chapter 10) to *n* generals with unknown **traitors** |
| **The name** | "Byzantine" as in excessively complicated and devious; Lamport was advised against calling it **the Albanian Generals Problem** |
| **Byzantine fault-tolerant** | Keeps working correctly even if some nodes malfunction or disobey the protocol, or attackers interfere with the network |
{: .wrap-first}

| Where BFT matters | Where it doesn't help |
|---|---|
| **Aerospace**: radiation corrupts memory or registers; flight control must tolerate it | **Your own datacentre**: you control the nodes, radiation is low (though **datacentres in orbit** are being considered) |
| **Mutually untrusting parties**: cryptocurrencies like **Bitcoin** and blockchains agree without a central authority | **Multitenant systems**: tenants are isolated with firewalls, virtualisation and access control instead |
| **Peer-to-peer networks** with no central authority | **Web clients**: treat browsers as untrusted, but make the **server the authority** and validate input (SQL injection, XSS), no BFT protocol needed |
|  | **Software bugs**: same code on every node means the same bug everywhere; you'd need **4 independent implementations** with the bug in only one |
|  | **Attackers**: compromise one node and you can likely compromise all; rely on **authentication, access control, encryption, firewalls** |
{: .wrap-first}

- BFT protocols are **expensive**; embedded BFT relies on **hardware support**. Most need a **supermajority of more than two-thirds** working (4 nodes: at most 1 bad). For server-side data systems they're usually **impractical**.

**Weak forms of lying** are still worth guarding against (not full BFT, but cheap):

| Risk | Pragmatic guard |
|---|---|
| **Corrupted packets** that slip past TCP and UDP checksums (hardware, OS, driver or router bugs) | **Application-level checksums**; **TLS** also catches corruption |
| **Bad user input** | **Sanitise**: escape for SQL, check ranges, **limit string sizes** (memory denial of service); even internal services should do basic parser checks |
| **A wrong NTP server** | Configure **several servers**: the client checks that a majority agree and drops outliers |
{: .wrap-first}

<div class="hook" markdown="1">
**Crash faults: nodes fail silently. Byzantine faults: nodes lie.** Inside one organisation, assume honest nodes, and use checksums, input validation and multiple NTP servers for the small lies.
</div>

## 9. System models, safety and liveness
{: .era-9}

Algorithms must not depend on specific hardware, so we write down a **system model**: an abstraction of what the algorithm **assumes** can go wrong.

<figure class="diagram">
<svg viewBox="0 0 1000 370" role="img" aria-labelledby="c9d6-title c9d6-desc">
<title id="c9d6-title">System models: timing assumptions and node faults</title>
<desc id="c9d6-desc">Two panels. Timing models: synchronous, where delays, pauses and clock error are bounded, which is unrealistic; partially synchronous, bounded most of the time but sometimes not, which is highlighted as realistic; and asynchronous, with no timing assumptions and no clock at all. Node fault models: crash-stop, where a node stops and never comes back; crash-recovery, where a node may restart and its disk survives but memory is lost, highlighted; degraded or limping nodes, slow or half working, also called gray failure; and Byzantine, where a node may do anything, even lie. The most useful combination for real systems is partially synchronous timing with crash-recovery nodes.</desc>
<text class="t-title" x="24" y="32">System models: what an algorithm may assume</text>
<rect class="box-soft" x="24" y="52" width="466" height="256" rx="12"/>
<rect class="box-soft" x="510" y="52" width="466" height="256" rx="12"/>
<text class="t-cap" x="44" y="78">TIMING</text><text class="t-cap" x="530" y="78">NODE FAULTS</text>
<g class="box"><rect x="40" y="92" width="434" height="44" rx="8"/><rect x="40" y="196" width="434" height="44" rx="8"/>
<rect x="526" y="92" width="434" height="44" rx="8"/><rect x="526" y="196" width="434" height="44" rx="8"/><rect x="526" y="248" width="434" height="44" rx="8"/></g>
<rect x="40" y="144" width="434" height="44" rx="8" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<rect x="526" y="144" width="434" height="44" rx="8" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<g class="t-head"><text x="56" y="119">Synchronous</text><text x="56" y="171" style="fill:var(--era-9)">Partially synchronous</text><text x="56" y="223">Asynchronous</text>
<text x="542" y="119">Crash-stop</text><text x="542" y="171" style="fill:var(--era-9)">Crash-recovery</text><text x="542" y="223">Degraded</text><text x="542" y="275">Byzantine</text></g>
<g class="t-sub"><text x="248" y="119">bounded delays: unrealistic</text><text x="248" y="171">bounded, except sometimes</text><text x="248" y="223">no timing, not even a clock</text>
<text x="690" y="119">stops, never comes back</text><text x="690" y="171">restarts; disk kept, RAM lost</text><text x="690" y="223">limping: slow or half working</text><text x="690" y="275">may do anything, even lie</text></g>
<text class="t-sub" x="24" y="336" style="fill:#1f2430;font-weight:700">The useful default for real systems: partially synchronous timing with crash-recovery nodes.</text>
<text class="t-sub" x="24" y="356">Safety must hold in every situation the model allows; liveness may wait until the network recovers.</text>
</svg>
</figure>

| Timing model | Assumes | Realistic? |
|---|---|---|
| **Synchronous** | **Bounded** network delay, process pauses and clock error (known upper bounds, not zero) | **No**: unbounded delays and pauses happen |
| **Partially synchronous** | Behaves synchronously **most of the time**, but sometimes exceeds the bounds arbitrarily | **Yes**, for many systems |
| **Asynchronous** | **No timing assumptions**, not even a clock (so no timeouts) | Possible for some algorithms, but very restrictive |
{: .wrap-first}

| Node model | Assumes |
|---|---|
| **Crash-stop** (fail-stop) | A node fails only by **crashing**, and never comes back |
| **Crash-recovery** | Nodes crash and may **restart** after an unknown time; **stable storage** (disk) survives, memory is lost |
| **Degraded performance and partial functionality** | Alive but too slow to be useful, e.g. a Gigabit NIC dropping to **1 Kb/s** from a driver bug, a process stuck in GC under memory pressure, worn SSDs, heat, loose connectors, vibration, power or firmware problems. Called a **limping node**, **gray failure** or **fail-slow**; harder than a clean failure. Also: a process that half-works because a **background thread** crashed or deadlocked. |
| **Byzantine (arbitrary)** | Nodes may do **anything**, including deceive |
{: .wrap-first}

**Most useful for real systems: partially synchronous + crash-recovery.**

### Correctness: safety and liveness

An algorithm is defined by **properties**, like a sorted list's invariant. For fencing tokens:

| Property | Statement | Safety or liveness? |
|---|---|---|
| **Uniqueness** | No two requests get the same token | Safety |
| **Monotonic sequence** | If request *x* finished before *y* began, token *x* < token *y* | Safety |
| **Availability** | A node that asks and doesn't crash **eventually** gets a token | Liveness |
{: .wrap-first}

An algorithm is **correct in a system model** if it satisfies its properties in every situation that model allows.

| | **Safety** | **Liveness** |
|---|---|---|
| **Informally** | Nothing bad happens | Something good **eventually** happens (look for the word "eventually"; **eventual consistency** is a liveness property) |
| **Precisely** | If violated, you can point to **the moment** it broke, and the damage **can't be undone** | May not hold now, but **there's always hope** it will later |
| **Requirement** | Must hold in **all** situations of the model, even if every node crashes or the whole network fails | May come with **caveats**: e.g. only if a majority is up and the network **eventually recovers** (partial synchrony promises interruptions are finite) |
{: .wrap-first}

### Models vs the real world

- Crash-recovery assumes **disk survives**, but disks get corrupted or wiped, and firmware bugs can make a server **not see its drives** after a reboot.
- **Quorums** assume nodes remember what they stored; a node with **amnesia** breaks the quorum and the algorithm. A model where storage "mostly" survives is more realistic but harder to reason about.
- Real code must still handle "impossible" cases, even if only with the book's tongue-in-cheek `printf("Sucks to be you")` and `exit(666)`, leaving a human to clean up. That's one difference between **computer science and software engineering**.
- Abstract models remain **invaluable**: they reduce real complexity to a set of faults you can reason about systematically.

<div class="hook" markdown="1">
**Assume partial synchrony and crash-recovery. Safety always holds (nothing bad ever); liveness holds eventually (something good, once the network heals).**
</div>

## 10. Testing, determinism, and the big picture
{: .era-10}

With concurrency, partial failures and delays there's a **huge** number of states, so how do you know an algorithm holds its properties?

- **Formal verification:** describe the algorithm mathematically and **prove** it correct in all situations the model allows. A proof doesn't guarantee the implementation, but it finds problems that might hide for years until an unusual timing exposes them.
- **Empirical testing** with randomisation: **property-based testing, fuzzing, deterministic simulation testing**. **AWS, FoundationDB and TigerBeetle** combine these with good results.

| Technique | How it works | Trade-off |
|---|---|---|
| **Model checking** | Write a specification in **TLA+, Gallina or FizzBee**; **model checkers** try all the things that could happen and checks invariants in every state | Real state spaces are infinite, so it can't cover every state (only a **formal proof** can, and that's much harder): you **shrink the model** or **bound** the run (e.g. max messages), and bugs needing longer runs are missed. Still a good balance of ease and power for finding non-obvious bugs. Checks a **model, not your code**, so spec and implementation can drift apart (checking equivalence needs instrumentation). Used by **CockroachDB, TiDB, Kafka**; TLA+ exposed possible **data loss in viewstamped replication** from ambiguous prose. |
| **Fault injection** | Inject network failures, crashes, disk corruption, paused processes into a running system: coordinators pick faults, scripts apply them (`kill`, `umount`, firewall rules) | Tests the real implementation, usually in a production-like environment, but cumbersome to write; frameworks like **Jepsen** help and have found **critical bugs in many widely used systems**. In production it's **chaos engineering** (Netflix's **Chaos Monkey**). Not precisely controllable or replayable. |
| **Deterministic simulation testing (DST)** | The same state-space search as a model checker, but over **your actual code**: runs it through huge numbers of randomised executions, with network, I/O and clocks replaced by mocks the simulator controls | A failure can be **replayed exactly**; explores far more cases than handwritten tests. Needs **every** source of nondeterminism under control. |
{: .wrap-first}

| DST strategy | Example |
|---|---|
| **Application-level**: built for determinism from day one | **FoundationDB**'s **Flow** async library lets a simulated network be injected; **TigerBeetle** (an OLTP database) is a state machine on one event loop with mocked clocks |
| **Runtime-level**: make the async runtime run tasks sequentially | **FrostDB** patches Go's runtime to run goroutines one at a time; Rust's **MadSim** offers deterministic versions of **Tokio**, the S3 library, Kafka's Rust library and more |
| **Machine-level**: make the whole machine deterministic | **Antithesis** uses a custom **hypervisor** that answers every nondeterministic call deterministically, so a whole containerised system becomes reproducible |
{: .wrap-first}

Extra DST benefits: Antithesis **branches** executions when it finds rare behaviour; mocked time runs **faster than wall-clock time** (TigerBeetle simulates timeouts without waiting for them).

### The power of determinism

**Nondeterminism** (concurrency, network delay, pauses, clock jumps, crashes) is at the root of every problem in this chapter; making things **deterministic** simplifies them, and the idea keeps returning:

| Idea | How determinism helps |
|---|---|
| **Event sourcing** (Chapter 3) | Replay the event log to rebuild materialised views |
| **Workflow engines** (Chapter 5) | Deterministic workflow definitions give **durable execution** |
| **State machine replication** (Chapter 10) | Run the same deterministic transactions on every replica; seen already as **statement-based replication** (Chapter 6) and **serial execution with stored procedures** (Chapter 8) |
| **DST** | Reproducible test runs |
{: .wrap-first}

Full determinism takes care: even after removing concurrency and mocking I/O, network, clocks and random numbers, **hash-table iteration order** may vary by language, and hitting a **resource limit** (allocation failure, stack overflow) is nondeterministic.

### Summary

| Problem | What to remember |
|---|---|
| **Network** | A packet may be **lost or delayed arbitrarily**, and so may the reply: no reply tells you nothing |
| **Clocks** | Can be badly out of sync, **jump** forward or back, and you rarely know their confidence interval |
| **Pauses** | A process can stop at any point, be declared dead, and **resume unaware** |
| **Detection** | Mostly **timeouts**, which can't tell network from node failures and sometimes suspect live nodes; **limping** nodes are harder still |
| **Decisions** | No shared memory or common knowledge, so major decisions need a **quorum**, not one node |
{: .wrap-first}

- **Partial failure** is the defining characteristic of distributed systems; we build **tolerance** into software so the whole keeps working while parts are broken.
- Distributed-systems engineers call a problem **trivial if one computer can solve it**, and one computer can do a lot. If you can avoid opening **Pandora's box** (e.g. use an **embedded storage engine**), do.
- But **fault tolerance** and **low latency** (data near users) need multiple nodes, and in principle a distributed system can **run forever**, with faults and maintenance handled per node (though a bad config pushed to every node still takes it down).
- Unreliability is **not a law of nature**: hard real-time and bounded delays are possible but **expensive** with lower utilisation. Most non-safety-critical systems choose **cheap and unreliable**.
- This chapter was all problems; Chapter 10 covers the algorithms production systems use to cope.

<div class="hook" markdown="1">
**Networks lose and delay, clocks lie, processes pause, so trust majorities and fencing tokens, not any single node's view.** Test with fault injection and deterministic simulation, and stay on one machine if you can.
</div>

<div class="interview" markdown="1">
A strong "failure modes" section names: timeouts and retries with idempotency keys, what happens during a partition (which side keeps serving), leader election via a quorum, fencing for anything "only one may write", and how you'd test it (fault injection or chaos testing). Saying "and we'd keep it on one node until we can't" earns credit too.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Partial failure vs total failure | Some parts broken, nondeterministically, others fine **vs** a single computer that either works or crashes |
| Network partition vs sharding partition | Part of the network cut off **vs** splitting data across nodes (Chapter 7) |
| Request lost vs reply lost | The work never happened **vs** it happened but you weren't told; you can't tell them apart |
| TCP ack vs application reply | The remote kernel got the bytes **vs** the remote program actually processed them |
| Congestion control vs timeout | TCP pacing its send rate to avoid overload **vs** giving up waiting for a reply |
| Network congestion vs noisy neighbour | Queues filling at a busy switch **vs** another customer's load on shared cloud resources |
| TCP vs UDP | Retransmits for reliability, at the cost of variable delay **vs** no retransmission, for when late data is worthless |
| Circuit switching vs packet switching | Reserved bandwidth and bounded delay **vs** opportunistic sharing, queueing and unbounded delay |
| Synchronous vs asynchronous network | Bounded delay **vs** no upper limit on delay |
| Time-of-day vs monotonic clock | A date and time that can jump **vs** a stopwatch that only moves forward and only means something as a difference |
| Clock resolution vs accuracy | How fine the reading is **vs** how close it is to true time |
| Drift vs skew | One clock running fast or slow **vs** two clocks disagreeing |
| Slewing vs stepping a clock | Gradually speeding up or slowing down **vs** jumping it to a new value |
| Leap-second smearing vs stepping | Spreading the extra second over a day **vs** a 61-second minute |
| Physical vs logical clock | Measures elapsed time with an oscillator **vs** counts events to order them |
| Lease vs lock | A lock that **expires** so others can take over **vs** a lock held until released |
| Zombie vs delayed request | An ex-leaseholder still acting as leader **vs** an old write still travelling through the network; fencing stops both |
| Fencing token vs STONITH | Storage rejects stale writes **vs** forcibly shutting the old node down (doesn't stop delayed requests) |
| Fencing vs optimistic concurrency control | A permanent rejection of the stale writer **vs** a conflict you retry |
| Quorum vs supermajority | More than half the nodes (crash faults) **vs** more than two-thirds (Byzantine faults) |
| Byzantine fault vs crash fault | A node that lies **vs** a node that stops |
| Two generals vs Byzantine generals | Agreeing over a lossy channel **vs** agreeing when some participants are traitors |
| Hard real-time vs high performance | Guaranteed deadlines, possibly lower throughput **vs** fast on average |
| Synchronous vs partially synchronous model | Bounds always hold **vs** bounds usually hold but can break |
| Crash-stop vs crash-recovery | Gone forever **vs** may return with disk contents |
| Limping node vs dead node | Responds to health checks but too slow to work **vs** doesn't respond at all |
| Safety vs liveness | Nothing bad ever happens (violation is permanent) **vs** something good eventually happens (always hope) |
| Model checking vs deterministic simulation testing | Exhaustively explores a **model** of the algorithm **vs** randomly explores your **real code** with controlled nondeterminism |
| Fault injection vs chaos engineering | Injecting faults in a test environment **vs** doing it in production |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why do single computers fail totally rather than partially? | By design: crashing is better than returning wrong results, so they present an idealised, deterministic model. |
| What makes partial failures hard? | They're nondeterministic: something may work or fail unpredictably, and you may not know whether it succeeded. |
| What does tolerating partial failure make possible? | Rolling upgrades, and a system more reliable than any single node. |
| Name four things that can happen to a request with no reply. | Request lost or queued; remote node crashed; node paused; reply lost or delayed. |
| What does a TCP acknowledgement actually prove? | Only that the remote OS kernel received the data, not that the application processed it. |
| Why can TCP retries still duplicate data? | Its deduplication works within one connection; if the app reconnects and resends, data can repeat. |
| How often did one medium datacentre see network faults? | About 12 a month, half cutting off a machine, half a rack. |
| Why doesn't redundant network gear prevent most outages? | Human error such as misconfigured switches is a major cause. |
| Give an example of partial reachability. | A can reach B and B can reach C, but A can't reach C; or a NIC that drops inbound but sends outbound. |
| When would 2d + r be the right timeout? | Only if the network bounded delay at d and nodes always answered within r, which real systems don't. |
| Why are short timeouts risky? | Live but slow nodes get declared dead, actions can run twice, and moving their load can cause cascading failure. |
| Where does variable network delay mostly come from? | Queueing: sender buffers, switch queues, receiver OS queues, VM pauses and TCP retransmission. |
| Why do VoIP and video calls use UDP? | Late data is worthless, so they'd rather drop it than wait for retransmission. |
| What does the Phi Accrual failure detector do? | Adapts the timeout to observed response times and jitter (used by Akka and Cassandra). |
| Why don't datacentres use circuits like phone networks? | They're optimised for bursty traffic; circuits waste reserved bandwidth and need a guessed rate. |
| Why are network delays variable, in one phrase? | A cost/benefit trade-off: dynamic sharing gives better utilisation but queueing. |
| Which clock should you use for a timeout? | A monotonic clock. |
| Why can't you compare monotonic clocks across machines? | Their absolute values are arbitrary (e.g. time since boot). |
| How much does 200 ppm drift add up to? | About 6 ms in 30 seconds, about 17 seconds in a day. |
| Name three ways NTP sync goes wrong. | Any three of: forced resets, firewalled from servers, network delay limits accuracy, wrong servers, leap seconds, VM pauses. |
| What does MiFID II require? | High-frequency traders sync clocks to within 100 µs of UTC. |
| Why are faulty clocks especially dangerous? | Everything seems to work while data is silently lost, so monitor offsets and remove drifting nodes. |
| How can LWW lose a later write? | A node with a lagging clock stamps it earlier, so a causally later write loses. |
| Why can't NTP be made good enough for ordering? | Its accuracy is limited by the network round trip, but ordering would need error well below network delay. |
| What does TrueTime return? | An interval [earliest, latest] that contains the true current time. |
| Why does Spanner wait before committing? | To wait out its clock uncertainty, so later transactions' intervals can't overlap. |
| What two flaws does the naive lease loop have? | It compares another machine's clock with the local one, and assumes no pause between checking and acting. |
| Name four causes of long process pauses. | Any four of: GC, VM suspend or migration, context switches/steal time, disk I/O, swapping, SIGSTOP, lock contention, laptop sleep. |
| Why don't mutexes and semaphores solve this in distributed systems? | There's no shared memory, only messages over an unreliable network. |
| What does hard real-time require? | An RTOS, documented worst-case times, restricted memory allocation and extensive testing. |
| Name two ways to reduce GC impact. | Any two of: object pools or off-heap memory, draining a node before planned GC, periodic restarts, a non-GC language. |
| Why must a node accept the majority's verdict that it's dead? | It can't trust its own view; there can only be one majority, so the quorum decision is safe. |
| How many faults do 3 and 5 nodes tolerate with a majority quorum? | One and two. |
| What is a zombie? | A former leaseholder that hasn't noticed it lost the lease and keeps acting as leader. |
| Why isn't STONITH enough? | It doesn't stop delayed requests, nodes can shut each other down, and it may act too late. |
| How do fencing tokens work? | The lock service hands out increasing tokens; storage rejects writes with a token lower than one already seen. |
| How can you fence leaderless LWW replicas? | Put the token in the most significant digits of the write timestamp. |
| Why don't most data systems use Byzantine fault tolerance? | Nodes are trusted, BFT is expensive, and it can't stop identical bugs or attackers who compromise all nodes. |
| What fraction of nodes must be honest for most BFT algorithms? | More than two-thirds. |
| Name three weak-lying defences. | Application checksums or TLS; input sanitisation and size limits; multiple NTP servers. |
| Which system model fits most real systems? | Partially synchronous timing with crash-recovery nodes. |
| What is a gray failure? | A limping node: responding (even to health checks) but too slow or partly broken to do real work. |
| Is eventual consistency safety or liveness? | Liveness. |
| What distinguishes a safety violation? | You can point to when it happened, and it can't be undone. |
| What's the weakness of model checking? | It checks a bounded model, not your code, so spec and implementation can diverge. |
| What makes deterministic simulation testing powerful? | It runs real code under controlled nondeterminism, so any failure can be replayed exactly. |
| Name the three DST strategies. | Application-level (FoundationDB, TigerBeetle), runtime-level (FrostDB, MadSim), machine-level (Antithesis). |
{: .wrap-first}

## Where Chapter 9 points next
{: .era-none}

| Idea from Chapter 9 | Chapter |
|---|---|
| Consensus, quorums for leader election, logical clocks and ID generators, linearizable locks, the two generals problem | 10. Consistency and Consensus |
| Duplicate actions after a false failure detection; web "real-time" stream processing | 12. Stream Processing |
| Distributed transactions blocking on coordinator failure (Chapter 8), now explained by unbounded delays | 8. Transactions (look back) |
{: .wrap-first}
