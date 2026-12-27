---
layout: default
title: "Chapter 14: Doing the Right Thing"
description: "Cheat sheet for DDIA 2nd edition, Chapter 14: the ethics of data systems. Predictive analytics and algorithmic prison, bias through proxy variables, responsibility and accountability, feedback loops and systems thinking, tracking vs surveillance, consent and freedom of choice under the GDPR, privacy as a decision right, data as a toxic asset and as power, the Industrial Revolution analogy, data minimisation, and self-regulation."
permalink: /doing-the-right-thing/
chapter: 14
nav_title: Doing the right thing
---

# Chapter 14: Doing the Right Thing

<p class="lead">The last chapter steps back from architecture to ask what our systems do to people. Many datasets are about people, so engineers share responsibility for the consequences: predictions that lock people out with no appeal, bias learned from history, feedback loops, and tracking that turns into surveillance. The chapter argues for treating users as humans rather than metrics, for meaningful consent, and for collecting less data and deleting it sooner.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 14 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It was the **last section of the 1st edition's Chapter 12** and is now a chapter of its own, with the same structure (predictive analytics, then privacy and tracking). **New or updated:** framing around **AI** as well as big data; ethics as a **participatory, iterative process** rather than a checklist; the **GDPR** (the 1st edition cited the older EU Data Protection Directive) with its rules on **consent**, other **lawful bases** such as **legitimate interest**, **data minimisation**, and its **weak enforcement**; **algorithmic price collusion**; cars tracking driving **without consent**; engagement tactics borrowed from **gambling**; and data as "the new **uranium**".
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the examples (a "group-blind" loan rule, minimising stored events, a sleep-tracking app, a recipe site's personalisation) are these notes' own, not the book's. Short quotations are marked as such. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Why ethics belongs in a book about data systems
{: .era-1}

The chapter opens with an epigraph from AI researchers (Prabhu and Birhane): training AI on everything in the world's data and expecting it to reflect only the good parts is a fantasy. The book has covered architectures and techniques for **reliable, scalable, maintainable** applications. The missing part: **every system has a purpose**, and every action has **intended and unintended consequences**. The purpose may just be making money; the consequences can reach much further. Engineers are **responsible** for considering them and avoiding harm.

| Principle | What it means |
|---|---|
| **Data is often about people** | Their behaviour, interests and identity. Treat it with **humanity and respect**: users are humans, and **human dignity is paramount** |
| **Codes exist but are rarely used** | Guidelines like the **ACM Code of Ethics and Professional Conduct** exist but are rarely discussed, applied or enforced, so engineers and product managers can be **cavalier** about privacy and harm |
| **Technology is judged by its use** | Not good or bad in itself; what matters is how it's used and how it affects people, for a **search engine** as much as a **weapon**. Engineers can't focus only on the technology and ignore its consequences |
| **Ethics isn't precise** | Unlike much of computing, its core concepts need **interpretation**, which may be subjective, and serious discussion among computing professionals is lacking |
| **Ethics isn't a checklist** | It's a **participatory, iterative process** of reflection, **in dialogue with the people affected**, with **accountability** for the results |
{: .wrap-first}

<div class="hook" markdown="1">
**Every system has consequences beyond its purpose, and much data is about people.** Ethics is an ongoing conversation with those affected, not a compliance checklist.
</div>

## 2. Predictive analytics and "algorithmic prison"
{: .era-2}

**Predictive analytics** is a big part of the excitement about big data and AI, and full of ethical dilemmas. Predicting **weather** or the **spread of disease** is one thing; predicting whether someone will **reoffend**, **default on a loan** or make **expensive insurance claims** directly affects individual lives.

- Organisations naturally want to avoid **fraud**, **bad loans**, **hijackings** and **bad hires**. To them a missed opportunity is cheap and a bad loan or employee is expensive, so **if in doubt, say no**.
- But as algorithmic decisions spread, someone labelled **risky** (accurately or not) may receive **many** of those "no"s at once:

<figure class="diagram">
<svg viewBox="0 0 1000 290" role="img" aria-labelledby="c14d1-title c14d1-desc">
<title id="c14d1-title">One label, many refusals</title>
<desc id="c14d1-desc">A person on the left is labelled "risky" by a scoring algorithm, correctly or not. Because many organisations use the same kinds of data and scores, that one label leads to refusals across many areas of life: a job application, air travel, insurance cover, renting a flat, and financial services such as a bank account or loan. Each organisation only made one cautious decision, but together they exclude the person from society, which has been called algorithmic prison. Unlike a court, there was no presumption of innocence, no proof, and little chance of appeal.</desc>
<defs><marker id="c14d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Each "no" is cautious; together they are a prison</text>
<g class="box"><rect x="24" y="110" width="150" height="64" rx="10"/><rect x="230" y="104" width="200" height="76" rx="10" style="stroke:var(--era-2);stroke-width:2"/></g>
<g class="t-item"><text x="38" y="138">A person</text><text x="244" y="132">Scoring algorithm</text></g>
<g class="t-sub"><text x="38" y="158">applies for things</text><text x="244" y="154">labels them "risky"</text><text x="244" y="172">(rightly or wrongly)</text></g>
<g class="box"><rect x="560" y="50" width="200" height="38" rx="8"/><rect x="560" y="96" width="200" height="38" rx="8"/><rect x="560" y="142" width="200" height="38" rx="8"/><rect x="560" y="188" width="200" height="38" rx="8"/><rect x="560" y="234" width="200" height="38" rx="8"/></g>
<g class="t-item"><text x="574" y="74">Job application</text><text x="574" y="120">Air travel</text><text x="574" y="166">Insurance cover</text><text x="574" y="212">Renting a flat</text><text x="574" y="258">Bank account, loan</text></g>
<g style="fill:var(--era-2);font-weight:700;font-size:15px"><text x="780" y="74">no</text><text x="780" y="120">no</text><text x="780" y="166">no</text><text x="780" y="212">no</text><text x="780" y="258">no</text></g>
<g class="wire"><path d="M176 142H226" marker-end="url(#c14d1-arrow)"/><path d="M432 130L556 70" marker-end="url(#c14d1-arrow)"/><path d="M432 136L556 114" marker-end="url(#c14d1-arrow)"/><path d="M432 142H556" marker-end="url(#c14d1-arrow)"/><path d="M432 148L556 206" marker-end="url(#c14d1-arrow)"/><path d="M432 154L556 250" marker-end="url(#c14d1-arrow)"/></g>
<g class="t-sub"><text x="820" y="140">No presumption</text><text x="820" y="160">of innocence, no</text><text x="820" y="180">proof, little appeal</text></g>
</svg>
</figure>

- **Algorithmic prison:** systematic exclusion from **jobs, air travel, insurance, renting, financial services** and other key parts of society is such a constraint on freedom that it has been given this name.
- **Contrast with justice:** where human rights are respected, courts **presume innocence until proven guilty**; automated systems can exclude someone **systematically and arbitrarily**, with **no proof** of guilt and **little chance of appeal**.

<div class="hook" markdown="1">
**"If in doubt, say no" is rational for one company and devastating when every company uses the same score.** Algorithmic prison: excluded without proof or appeal.
</div>

## 3. Bias and discrimination
{: .era-3}

Algorithms aren't automatically better or worse than people. Humans have biases even when they try not to, and discrimination can become **institutionalised**. The hope is that data-based decisions could be **fairer** and help people the traditional system overlooks. But:

- With predictive analytics and AI we're not just encoding a human's rules in software; we let the **rules themselves be inferred from data**. Those learned patterns are **opaque**: we may see a correlation without knowing **why**. If the input carries **systematic bias**, the system will most likely **learn and amplify** it.
- **Anti-discrimination laws** forbid treating people differently by **protected traits** (ethnicity, age, gender, sexuality, disability, beliefs). Other features may be used, but what if they **correlate** with protected traits? In segregated neighbourhoods, a **postal code**, even an **IP address**, strongly predicts race.

<figure class="diagram">
<svg viewBox="0 0 1000 270" role="img" aria-labelledby="c14d2-title c14d2-desc">
<title id="c14d2-title">Removing a protected trait doesn't remove the bias</title>
<desc id="c14d2-desc">A protected trait such as ethnicity is deliberately left out of the model's inputs, shown crossed out. But it is strongly correlated with where people live, so the postcode or IP address the model does use acts as a proxy for it. The model learns from historical decisions, which were themselves biased, and so its outputs differ by group even though the trait was never an input: in the example run on this page, approval rates of 64 percent for group A and 40 percent for group B.</desc>
<defs><marker id="c14d2-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">A proxy variable carries the bias in anyway</text>
<g class="box"><rect x="24" y="64" width="210" height="64" rx="10" style="stroke-dasharray:5 4"/><rect x="24" y="168" width="210" height="64" rx="10"/><rect x="330" y="116" width="220" height="64" rx="10"/><rect x="330" y="200" width="220" height="50" rx="10"/><rect x="650" y="116" width="326" height="64" rx="10" style="stroke:var(--era-3);stroke-width:2"/></g>
<g class="t-item"><text x="38" y="92">Protected trait</text><text x="38" y="196">Postcode / IP address</text><text x="344" y="144">"Group-blind" model</text><text x="344" y="230">Past (biased) decisions</text><text x="664" y="144">Outcomes still differ by group</text></g>
<g class="t-sub"><text x="38" y="114">left out of the inputs</text><text x="38" y="218">an input; tracks the trait</text><text x="344" y="166">learns from history</text><text x="664" y="166">example below: 64% vs 40% approved</text></g>
<path d="M30 70L228 122M228 70L30 122" style="stroke:var(--era-2);stroke-width:1.5;opacity:.6"/>
<path d="M129 130V164" style="fill:none;stroke:var(--era-3);stroke-width:2;stroke-dasharray:4 3" marker-end="url(#c14d2-arrow)"/>
<text class="t-sub" x="138" y="152" style="fill:var(--era-3);font-weight:700">strongly correlated</text>
<g class="wire"><path d="M236 196L326 160" marker-end="url(#c14d2-arrow)"/><path d="M440 198V184" marker-end="url(#c14d2-arrow)"/><path d="M552 148H646" marker-end="url(#c14d2-arrow)"/></g>
</svg>
</figure>

- Believing an algorithm could take **biased data** in and produce **fair output** is absurd, yet proponents often imply it, satirised as "machine learning is like **money laundering for bias**".
- **Predictive systems only extrapolate from the past**; if the past was discriminatory, they **codify and amplify** it. A better future needs **moral imagination**, which only humans provide. Data and models should be **tools, not masters**.

A made-up demonstration: the rule never sees the group, only the district, yet approval rates split by group. Run to produce the output shown:

```python
import random
random.seed(7)

# Made-up applicants. The scoring rule never sees "group", but where people live
# is strongly correlated with group (as with segregated neighbourhoods).
people = []
for _ in range(10_000):
    group = random.choice(["A", "B"])
    district = ("north" if random.random() < 0.85 else "south") if group == "A" else \
               ("south" if random.random() < 0.85 else "north")
    people.append((group, district))

# Historical approval rates per district (shaped by past decisions), turned into a "neutral" rule
past_approval = {"north": 0.70, "south": 0.35}
def approve(district): return random.random() < past_approval[district]

for g in ("A", "B"):
    members = [d for grp, d in people if grp == g]
    rate = sum(approve(d) for d in members) / len(members)
    print(f"group {g}: {len(members)} applicants, approval rate {rate:.0%}")
```

```text
group A: 5064 applicants, approval rate 64%
group B: 4936 applicants, approval rate 40%
```

<div class="hook" markdown="1">
**Bias in, bias out, amplified.** Dropping the protected column doesn't help when postcode or IP address stands in for it; models extrapolate the past, so a fairer future takes human judgement.
</div>

<div class="interview" markdown="1">
In ML system design rounds, raise fairness unprompted: check outcomes per group (not just whether the protected field is an input), look for proxy features, keep a human appeal path, and log the inputs behind each decision so it can be explained later.
</div>

## 4. Responsibility and accountability
{: .era-4}

A human who errs can be **held accountable**, and the person affected can **appeal**. Algorithms err too, but **who is accountable**? If a **self-driving car** causes an accident? If **credit scoring** systematically discriminates by race or religion, is there **recourse**? Under **judicial review**, can you **explain** how your ML system decided? People must not **evade responsibility by blaming an algorithm**.

| | **Traditional credit score** | **ML-based scoring / predictive analytics** |
|---|---|---|
| **Question it answers** | "How did **you** behave in the past?" | "Who is **similar** to you, and how did **people like you** behave?" |
| **Inputs** | Relevant facts: your actual **borrowing history** | A much **wider range** of inputs |
| **Transparency** | Errors **can be corrected** (though agencies don't make it easy) | **Opaque**: hard to see how a decision came about or whether it's unfair |
| **Risk** | A bad score makes life hard | **Stereotyping**, e.g. by where you live (a proxy for race and class); people put in the **wrong bucket**; with erroneous data, recourse is **almost impossible** |
{: .wrap-first}

- **Statistics describe groups, not individuals.** If average life expectancy is 80, nobody expects you to die on your 80th birthday: the distribution says little about **one person**. Prediction outputs are likewise **probabilistic** and may be **wrong for individuals**.
- **Blind faith in data** is delusional and **dangerous**. We need to avoid **reinforcing biases**, make algorithms **accountable and transparent**, and **fix them** when they inevitably err.
- **Same power, two uses:** analytics revealing people's financial and social situation could **target aid** to those who need it, or let **predatory businesses** find vulnerable people to sell **high-cost loans** or **worthless degrees**.

<div class="hook" markdown="1">
**A credit score asks what you did; predictive analytics asks what people like you did.** Predictions are probabilities wrong for some individuals, so someone must stay accountable and errors must be fixable.
</div>

## 5. Feedback loops
{: .era-5}

Even milder systems like **recommenders** raise hard issues: once good at predicting what you want to see, they may show only opinions you **already agree with**, creating **echo chambers** where **stereotypes, misinformation and polarisation** breed, with visible effects on **election campaigns**.

<figure class="diagram">
<svg viewBox="0 0 1000 300" role="img" aria-labelledby="c14d3-title c14d3-desc">
<title id="c14d3-title">A self-reinforcing loop</title>
<desc id="c14d3-desc">A cycle of four stages, started by a misfortune outside the person's control, such as a sudden illness or redundancy, which leads to missed bill payments. Missed payments lower the credit score. Employers who screen candidates by credit score turn the person down, so they stay out of work. Less income means more missed payments, which lowers the score further, and the cycle repeats as a downward spiral. The assumptions are hidden behind the apparent rigour of the numbers.</desc>
<defs><marker id="c14d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--era-5)"/></marker></defs>
<text class="t-title" x="24" y="32">When the prediction causes what it predicts</text>
<g class="box"><rect x="24" y="126" width="190" height="64" rx="10" style="stroke-dasharray:5 4"/>
<rect x="400" y="56" width="220" height="56" rx="10"/><rect x="700" y="132" width="250" height="56" rx="10"/><rect x="400" y="212" width="220" height="56" rx="10"/><rect x="250" y="132" width="110" height="56" rx="10" style="stroke:var(--era-5);stroke-width:2"/></g>
<g class="t-item"><text x="38" y="152">Misfortune</text><text x="414" y="80">Lower credit score</text><text x="714" y="156">Employers check credit</text><text x="414" y="236">Less income</text><text x="264" y="158">Missed</text></g>
<g class="t-sub"><text x="38" y="174">illness, redundancy</text><text x="414" y="100">each missed bill counts</text><text x="714" y="176">and turn them down</text><text x="414" y="256">still out of work</text><text x="264" y="178">payments</text></g>
<g style="fill:none;stroke:var(--era-5);stroke-width:2">
<path d="M216 158H244" marker-end="url(#c14d3-arrow)" style="stroke:#a3aab6"/>
<path d="M300 130C310 96 350 84 396 84" marker-end="url(#c14d3-arrow)"/>
<path d="M622 84C700 84 790 96 820 128" marker-end="url(#c14d3-arrow)"/>
<path d="M820 190C790 226 700 240 624 240" marker-end="url(#c14d3-arrow)"/>
<path d="M398 240C350 240 310 226 300 194" marker-end="url(#c14d3-arrow)"/></g>
<text class="t-sub" x="24" y="290">A downward spiral of poisonous assumptions, hidden behind the camouflage of mathematical rigour.</text>
</svg>
</figure>

- **Self-reinforcing loops** are especially pernicious when predictions affect lives. Employers using **credit scores** to screen hires: a good worker hits **misfortune**, misses payments, their score drops, they can't find work, poverty worsens the score, and so on: a **downward spiral**.
- **Algorithmic pricing:** economists found that when **fuel stations in Germany** adopted **algorithmic prices**, competition **fell** and prices **rose**, because the algorithms **learned to collude**.
- **Systems thinking:** feedback loops can't always be predicted, but many consequences can, by considering the **whole system**, including the **people** interacting with it, not just the software. Does it **amplify** existing differences (rich get richer, poor get poorer) or **combat injustice**? Even with good intentions, watch for **unintended consequences**.

<div class="hook" markdown="1">
**When a prediction feeds back into the world it measures, it can make itself true.** Think about the whole system, people included, and ask whether it widens or narrows existing gaps.
</div>

## 6. Tracking, surveillance and who the customer is
{: .era-6}

Beyond decisions **about** people, **collecting** data raises its own questions: what's the relationship between the collector and the people whose data it is?

<figure class="diagram">
<svg viewBox="0 0 1000 302" role="img" aria-labelledby="c14d4-title c14d4-desc">
<title id="c14d4-title">Service or surveillance: it depends on who pays</title>
<desc id="c14d4-desc">Left panel: the user explicitly enters data because they want the system to store and process it, as in a sleep-tracking app the user pays for. The user is the customer and the system performs a service for them. Middle panel: some tracking as a side effect directly improves features users benefit from, such as search ranking from clicks, recommendations, A/B tests and user-flow analysis. Right panel: in an ad-funded service the advertisers are the real customers. Tracking becomes more detailed, analysis goes further, and data is kept for a long time to build profiles for marketing. The user gets a free service, is coaxed to engage as much as possible, and the tracking mainly serves the advertisers: a relationship better described as surveillance.</desc>
<text class="t-title" x="24" y="32">Who is the system really working for?</text>
<rect x="24" y="52" width="300" height="200" rx="12" style="fill:color-mix(in srgb, var(--era-3) 14%, #fff);stroke:var(--era-3);stroke-width:1.5"/>
<rect x="350" y="52" width="300" height="200" rx="12" class="box-soft"/>
<rect x="676" y="52" width="300" height="200" rx="12" style="fill:color-mix(in srgb, var(--era-2) 12%, #fff);stroke:var(--era-2);stroke-width:1.5"/>
<g class="t-head"><text x="40" y="82" style="fill:var(--era-3)">A service for the user</text><text x="366" y="82">Tracking that helps users</text><text x="692" y="82" style="fill:var(--era-2)">Surveillance</text></g>
<g class="t-sub"><text x="40" y="108">User enters data on purpose,</text><text x="40" y="128">wanting it stored and processed</text><text x="40" y="148">(e.g. a sleep app they pay for).</text><text x="40" y="180" style="font-weight:700">The user is the customer.</text>
<text x="366" y="108">Side-effect tracking that improves</text><text x="366" y="128">features: search ranking from clicks,</text><text x="366" y="148">"people who liked X also liked Y",</text><text x="366" y="168">A/B tests, user-flow analysis.</text><text x="366" y="200" style="font-weight:700">Users benefit.</text>
<text x="692" y="108">Ad-funded: advertisers are the</text><text x="692" y="128">customers. Finer tracking, deeper</text><text x="692" y="148">analysis, long retention, profiles</text><text x="692" y="168">for marketing; users coaxed to</text><text x="692" y="188">engage as much as possible.</text><text x="692" y="220" style="font-weight:700">Users' interests come second.</text></g>
<path d="M40 266H960" style="stroke:#a3aab6;stroke-width:1.5"/>
<text class="t-sub" x="40" y="290">the service takes on interests of its own, which may conflict with the user's →</text>
</svg>
</figure>

| Relationship | Detail |
|---|---|
| **User-entered data** | Stored because the user **wants** it processed a certain way: the system performs a **service**, the user is the **customer** |
| **Tracking as a side effect** | Less clear: the service no longer just does what it's told; it gains **interests of its own** that may conflict with the user's |
| **Useful tracking** | Clicks improve **search ranking**; "people who liked X also liked Y" **recommendations**; **A/B tests** and **user-flow analysis** improve the UI. Users benefit |
| **Ad-funded tracking** | **Advertisers are the actual customers**; tracking gets more detailed, analysis goes further, data is kept long to build **profiles**. The user gets a free service and is **coaxed to engage** as much as possible. A word with darker connotations fits: **surveillance** |
{: .wrap-first}

### Surveillance

- **Thought experiment:** replace *data* with *surveillance* in familiar phrases ("our surveillance-driven organisation", "surveillance warehouse", "surveillance scientists") and see if they still sound good. The authors admit this is polemic for a book they jokingly retitle *Designing Surveillance-Intensive Applications*, but they think strong words are needed.
- In making software "eat the world" we've built **the greatest mass surveillance infrastructure ever seen**. Nearly every inhabited space will have an **internet-connected microphone** (phones, smart TVs, voice assistants, **baby monitors**, even **toys** with cloud speech recognition), many with **terrible security**.
- **What's new** is that digitisation makes collecting large amounts of data about people **easy**: location and movements, relationships and communications, purchases, **health**. A surveillance organisation can know more about you than **you do** (spotting illness or money trouble first).
- Even the most repressive regimes could only **dream** of a microphone in every room and a tracking device in every pocket. We accept it **voluntarily** because the benefits are great; the difference is that **corporations** collect it to provide services rather than governments seeking control.
- **Why accept it?** "Nothing to hide" means you fit existing power structures, aren't a **marginalised minority** and needn't fear **persecution**: not everyone is so lucky. Or the purpose seems benign (better recommendations, personalised ads), but combined with predictive analytics that line blurs.
- **Less benign already:** **car driving data**, tracked **without drivers' consent**, affecting **insurance premiums**; **health insurance** tied to wearing a **fitness tracker**. Analysis can be startlingly intrusive: a smartwatch's **movement sensor** can reveal what you **type** (including **passwords**) fairly accurately, and sensors and algorithms keep improving.

<div class="hook" markdown="1">
**If users don't pay, ask who does: ad-funded tracking serves advertisers, and "data" starts to mean "surveillance".** Try swapping the words and see if the sentence still sounds fine.
</div>

## 7. Consent and freedom of choice
{: .era-7}

"Users chose the service, accepted the terms and privacy policy, and get value in return." Online services are valuable, but the argument has problems:

| Problem | Detail |
|---|---|
| **Is the tracking necessary?** | Some directly improves features (search click-through for ranking, products bought together for suggestions). Tracking for **content recommendations** or **ad profiles** is less clearly in the user's interest: is it needed only because **ads pay**? |
| **Users can't meaningfully consent** | Few know what data they provide or how it's kept and processed; **privacy policies obscure more than they illuminate**. Data about one user often reveals things about **non-users** who agreed to nothing. **Derived datasets** combining the whole user base with tracking and external sources are exactly what users **can't understand** |
| **No reciprocity** | Extraction is **one-way**, not a fair exchange: no dialogue, no negotiating how much data for what service. The **service sets the terms**: asymmetric and one-sided |
{: .wrap-first}

### What the GDPR requires

| Rule | Detail |
|---|---|
| **Consent must be real** | In the **European Union**'s **General Data Protection Regulation (GDPR)**, consent must be "freely given, specific, informed, and unambiguous", and users must be able to **refuse or withdraw it without detriment** (otherwise it isn't freely given) |
| **Clear requests** | Requests must be intelligible, easily accessible, in **clear and plain language**; silence, **pre-ticked boxes** or inactivity are **not consent** |
| **Other lawful bases** | Consent isn't the only one: also **complying with other laws**, **protecting someone's life**, and **legitimate interest** (e.g. **fraud prevention**, which fraudsters would presumably not consent to). Still, consent is the **most used basis** for internet services |
{: .wrap-first}

### Not using the service isn't a free choice either

- A service "regarded by most people as essential for basic social participation" is effectively **mandatory**: in many Western communities, carrying a **smartphone**, socialising via **social networks** and using **Google** to find things is the norm. With **network effects**, opting out has a **social cost**.
- Platforms are **designed to engage**, many using **game mechanics** and tactics from **gambling** to bring users back.
- Declining is possible only for the **privileged** few with the time and knowledge to understand privacy policies and who can afford to miss **social participation or professional opportunities**. For the less privileged there's **no meaningful choice**: surveillance becomes **inescapable**.

<div class="hook" markdown="1">
**Consent means nothing if users can't understand it, can't negotiate it, and can't realistically say no.** The GDPR demands freely given, specific, informed, unambiguous consent, withdrawable without penalty.
</div>

<div class="interview" markdown="1">
In designs that handle personal data, mention consent as data: store what each user agreed to, when and under which policy version, check it in the pipeline before using data for a purpose (e.g. ads), and make withdrawal propagate downstream. It's the same derived-data problem as Chapter 13, applied to permissions.
</div>

## 8. Privacy and the use of data
{: .era-8}

"Privacy is dead", because some people post everything online? **False**: it misunderstands *privacy*.

- **Privacy isn't secrecy;** it's the **freedom to choose** what to reveal to whom, what to make public and what to keep secret. It's a **decision right**: each person decides where to sit between **secrecy and transparency** in each situation. Part of **freedom and autonomy**.
- **Example (own version):** someone with a rare condition may gladly share medical data with **researchers** working on treatments, but must control **who** sees it and **for what**. If it could affect their **insurance** or **job**, they'd be far more careful.

<figure class="diagram">
<svg viewBox="0 0 1000 250" role="img" aria-labelledby="c14d5-title c14d5-desc">
<title id="c14d5-title">Privacy is a decision right, and surveillance transfers it</title>
<desc id="c14d5-desc">Top: a spectrum from secrecy on the left to transparency on the right. A person chooses a different point on it for each situation: share medical data with researchers, keep it from an insurer, post holiday photos publicly. That choice is the right to privacy. Bottom: with surveillance infrastructure, the right is not destroyed but transferred to the company that collects the data. The company decides what is revealed and to whom, for example by letting advertisers target people with a particular illness, while keeping the extent of its knowledge secret to avoid seeming creepy.</desc>
<defs><marker id="c14d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Who decides what is revealed, and to whom?</text>
<path d="M60 92H940" style="stroke:var(--era-8);stroke-width:3"/>
<g class="t-head"><text x="40" y="70">Secrecy</text><text x="960" y="70" text-anchor="end">Transparency</text></g>
<g style="fill:var(--era-8)"><circle cx="230" cy="92" r="7"/><circle cx="520" cy="92" r="7"/><circle cx="820" cy="92" r="7"/></g>
<g class="t-sub" text-anchor="middle"><text x="230" y="118">medical data: not</text><text x="230" y="136">for the insurer</text><text x="520" y="118">medical data: yes,</text><text x="520" y="136">for researchers</text><text x="820" y="118">holiday photos:</text><text x="820" y="136">public</text></g>
<text class="t-sub" x="40" y="162" style="font-weight:700">The person chooses, situation by situation.</text>
<g class="box"><rect x="40" y="182" width="260" height="50" rx="8"/><rect x="420" y="182" width="540" height="50" rx="8" style="stroke:var(--era-2);stroke-width:2"/></g>
<g class="t-item"><text x="54" y="212">With surveillance…</text><text x="434" y="204">…the company decides instead</text></g>
<text class="t-sub" x="434" y="222">e.g. ads targeted at people with an illness; the extent kept quiet</text>
<path class="wire" d="M302 207H416" marker-end="url(#c14d5-arrow)"/>
<text class="t-sub" x="314" y="198">right transferred</text>
</svg>
</figure>

| Point | Detail |
|---|---|
| **Rights are transferred, not erased** | Surveillance **moves** the privacy right to the collector: "trust us to do the right thing with your data" means **the company** decides what to reveal |
| **Kept quiet** | Companies hide much of what they learn (revealing it would seem **creepy** and hurt a business built on knowing more than rivals). Intimate facts surface **indirectly**, e.g. ad targeting by **illness** |
| **Lost agency** | Even if no one is reidentified from an ad's audience, users lose control over disclosing intimate information; the company exercises the right to **maximise profit** |
| **Managing perception, not intrusion** | Firms avoid *seeming* creepy rather than asking how intrusive they are, and even that is done poorly: a correct fact can still bring back **painful memories**. Expect data to be **wrong, undesirable or inappropriate**, build ways to handle it, and be **humble**: algorithms don't know what's inappropriate unless we program them to respect human needs |
| **Privacy settings are only a start** | They control what **other users** see; the **service** keeps unfettered access and, even if it never sells data, usually grants itself broad rights to analyse it internally |
| **Historically unprecedented** | Surveillance used to be **expensive and manual**; trust relationships (doctor–patient, lawyer–client) were bound by ethical, legal and regulatory rules. Internet services gather sensitive data at massive scale **without meaningful consent** |
{: .wrap-first}

<div class="hook" markdown="1">
**Privacy is the right to decide what you reveal to whom; surveillance hands that decision to the company.** Settings for what other users see don't limit what the service itself does.
</div>

## 9. Data as an asset, and as power
{: .era-9}

- **"Data exhaust"** calls behavioural data worthless waste that analytics "recycles". Better to see it the other way round: if ads pay for the service, user activity is a form of **labour**, and the app may be just a lure to feed more personal data into the **surveillance infrastructure**, exploiting human creativity and relationships.
- **Personal data is a valuable asset:** **data brokers** secretly buy, aggregate, analyse and resell it (mostly for marketing); startups are valued by users or "**eyeballs**", i.e. their **surveillance capabilities**.

| Who else wants it | How |
|---|---|
| **Governments** | Secret deals, coercion, legal compulsion, or **theft** |
| **Buyers in bankruptcy** | Personal data is one of the **assets sold** when a company fails |
| **Attackers** | Data is hard to secure, so **breaches** happen disconcertingly often |
{: .wrap-first}

- Critics call data a **"toxic asset"** or **"hazardous material"**; maybe not the new gold or oil but **the new uranium**. Whenever you collect it, weigh the benefits against it **falling into the wrong hands**: **criminals**, **hostile intelligence services**, **insiders**, **unscrupulous future management**, or a **regime** that compels you to hand it over.
- **Consider all future governments**, not just today's: none is guaranteed to respect human rights. **Bruce Schneier** calls installing technology that could someday enable a police state poor **civic hygiene**.
- **Knowledge is power**, and scrutinising others while avoiding scrutiny yourself is a key form of it; that's why **totalitarian governments** want surveillance. Tech companies aren't overtly seeking political power, but the knowledge they've gathered, much of it **outside public oversight**, gives them great **power over our lives**.

<div class="hook" markdown="1">
**Treat personal data like uranium: valuable, hazardous, and dangerous in the wrong hands, including future owners and future governments.** Behavioural data isn't exhaust; it's users' labour.
</div>

## 10. Lessons from the Industrial Revolution, and what to do
{: .era-10}

Data defines the information age, and its impact invites comparison with the **Industrial Revolution**: long-run growth and better living standards, but also dreadful **air and water pollution**, owners in splendour while workers lived in **cramped, unsanitary housing** with long hours, and **child labour** in mines. Safeguards came slowly: **environmental regulation**, **workplace safety**, **child labour laws**, **food inspection**. Business costs rose, but society **benefited hugely**, and few would go back.

- The information age has its own dark side to manage, and **data collection is one of those problems**. Schneier's analogy: **data is the pollution problem of the information age, and protecting privacy is the environmental challenge**. Future generations will judge how we handled data collection and misuse, as we judge our ancestors on pollution. "We should try to make them proud."

### Legislation and self-regulation

| Lever | Detail |
|---|---|
| **GDPR purpose limitation** | Personal data must be collected for **specified, explicit and legitimate purposes** and not processed incompatibly, and be **adequate, relevant and limited** to what's necessary |
| **Data minimisation vs big data** | This principle (*data minimization* in the regulation's spelling) runs **directly counter** to big data's philosophy: maximise collection, combine datasets, **explore** for new insights. Exploration means **unforeseen purposes**, the opposite of "specified and explicit" |
| **Effect so far** | Some effect on **online advertising**, but **weakly enforced**, with little change in culture across the wider industry |
| **Industry pushback** | Data-heavy companies call regulation a burden on **innovation**, partly justifiably: sharing **medical data** risks privacy but could improve **diagnostics and treatments** and save lives. **Overregulation** may block breakthroughs; balancing opportunity and risk is hard |
{: .wrap-first}

### A culture shift

- Stop treating users as **metrics to be optimised**: they're humans who deserve **respect, dignity and agency**. **Self-regulate** collection and processing to keep the trust of people who depend on your software, and **educate users** about how their data is used instead of keeping them in the dark.
- Let people keep **control of their own data**; don't take it through surveillance. Individual data control is like a **national park**: unprotected, it's destroyed, a **tragedy of the commons** that leaves everyone worse off. **Ubiquitous surveillance isn't inevitable**: it can still be stopped.
- **First step:** **don't keep data forever**: **purge** it once it's no longer needed, and **minimise** what you collect. **Data you don't have can't be leaked, stolen, or compelled** by governments.
- If people in technology don't consider the **societal impact** of their work, they're **not doing their job**.

Minimising at collection and purging on a schedule, in a few lines (an illustration, not legal advice). Run to produce the output shown:

```python
from datetime import date, timedelta

TODAY, KEEP_FOR = date(2026, 12, 27), timedelta(days=30)

def minimise(event):
    """Keep only what the feature needs: coarse area, truncated IP, no exact position."""
    return {"day": event["day"], "action": event["action"],
            "area": event["postcode"].split()[0],              # "LS6 2AB" -> "LS6"
            "ip": ".".join(event["ip"].split(".")[:3]) + ".0"}  # drop the last octet

raw = [
    {"day": date(2026, 12, 20), "action": "search", "postcode": "LS6 2AB",
     "ip": "203.0.113.57", "lat": 53.8191, "lon": -1.5763},
    {"day": date(2026, 10, 2), "action": "order", "postcode": "M14 5RX",
     "ip": "198.51.100.23", "lat": 53.4472, "lon": -2.2214},
]

show = lambda rows: [{**e, "day": str(e["day"])} for e in rows]
stored = [minimise(e) for e in raw]
print("stored:", show(stored))
stored = [e for e in stored if TODAY - e["day"] <= KEEP_FOR]   # nightly retention purge
print("after purge:", show(stored))
```

```text
stored: [{'day': '2026-12-20', 'action': 'search', 'area': 'LS6', 'ip': '203.0.113.0'}, {'day': '2026-10-02', 'action': 'order', 'area': 'M14', 'ip': '198.51.100.0'}]
after purge: [{'day': '2026-12-20', 'action': 'search', 'area': 'LS6', 'ip': '203.0.113.0'}]
```

(Deleting from every derived copy, log and backup is the hard part: see Chapter 12's limits of immutability and crypto-shredding.)

### The whole book in one table

| Chapter | What it covered |
|---|---|
| **1** | Analytical vs operational systems, cloud vs self-hosting, distributed vs single-node, business needs vs user needs |
| **2** | Nonfunctional requirements: performance, reliability, scalability, maintainability |
| **3** | Data models (relational, document, graph, event sourcing, DataFrames) and query languages (SQL, Cypher, SPARQL, Datalog, GraphQL) |
| **4** | Storage engines for OLTP (LSM-trees, B-trees) and analytics (column storage), plus full-text and vector search |
| **5** | Encoding and evolution; dataflow via databases, services, workflow engines and events |
| **6** | Single-leader, multi-leader and leaderless replication; read-after-write consistency; sync engines for offline clients |
| **7** | Sharding: rebalancing, request routing, secondary indexes |
| **8** | Transactions: durability, isolation levels (read committed, snapshot, serializable), distributed atomicity |
| **9** | Distributed-systems trouble: network faults, clocks, pauses, crashes, and why even a lock is hard |
| **10** | Consensus and the linearizability it enables |
| **11** | Batch processing from Unix tools to distributed processors on DFSs and object stores |
| **12** | Stream processing: brokers, CDC, fault tolerance, stream joins |
| **13** | A streaming philosophy for integrating, evolving and scaling systems |
| **14** | Ethics: data can do good but also harm, through hard-to-appeal decisions, discrimination, exploitation, normalised surveillance, exposed intimate information, breaches and unintended consequences |
{: .wrap-first}

The closing message: software and data have a large impact on the world, so engineers carry responsibility to build a world that **treats people with humanity and respect**.

<div class="hook" markdown="1">
**Data is the pollution of the information age: collect less, keep it for less time, and remember users are people, not metrics.** Data you don't have can't be leaked, stolen or seized.
</div>

<div class="interview" markdown="1">
Privacy by design is an easy way to stand out in system design: classify PII fields, collect the minimum, set retention TTLs per dataset, encrypt per user so deletion can be crypto-shredding, restrict and audit access, and build a deletion pipeline that reaches derived stores (search, warehouse, caches, ML features) through the same event log.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Predicting weather vs predicting people | Affects no one directly **vs** directly decides individuals' loans, jobs, sentences |
| Algorithmic prison vs a single refusal | Many systems excluding one person, without proof or appeal **vs** one cautious "no" |
| Protected trait vs proxy variable | Legally off-limits (ethnicity, age, …) **vs** an allowed input that correlates with one (postcode, IP) |
| Human bias vs algorithmic bias | Individual and inconsistent **vs** learned from data, opaque, applied at scale and amplified |
| Credit score vs predictive scoring | Your own past behaviour, correctable **vs** people like you, wider inputs, opaque |
| Population statistics vs individual prediction | Right on average **vs** possibly wrong for any one person |
| Echo chamber vs feedback loop | Seeing only what you already agree with **vs** a prediction that changes the world to confirm itself |
| Systems thinking vs software thinking | The whole system, people included **vs** just the computerised parts |
| Service vs surveillance | Data processed for the user, who is the customer **vs** tracking that serves someone else (e.g. advertisers) |
| Tracking that helps users vs tracking for ads | Improves ranking, recommendations, UI **vs** builds marketing profiles |
| Consent vs legitimate interest | The user agrees freely **vs** a lawful basis without consent (e.g. fraud prevention) |
| Informed consent vs clicking "accept" | Understood, specific, withdrawable without penalty **vs** a pre-ticked box or unread policy |
| Privacy vs secrecy | Choosing what to reveal to whom **vs** hiding everything |
| Privacy settings vs privacy | Control over what other users see **vs** control over what the service does |
| Being creepy vs appearing creepy | How intrusive collection actually is **vs** how users perceive it |
| Data exhaust vs data as labour | Worthless by-product **vs** valuable work users do for advertisers |
| Data as asset vs toxic asset | Valuable to own **vs** a liability if leaked, seized or misused |
| Data protection law vs self-regulation | External rules like the GDPR **vs** an industry culture of restraint |
| Purpose limitation vs data minimisation | Use data only for stated purposes **vs** collect only what's necessary |
| Big data philosophy vs data minimisation | Collect everything and explore **vs** collect little and keep it briefly |
| Deleting data vs not collecting it | Hard to guarantee everywhere **vs** nothing to leak in the first place |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why does a data systems book end with ethics? | Every system has consequences, many datasets are about people, and engineers share responsibility for harm. |
| Name a professional ethics code mentioned. | The ACM Code of Ethics and Professional Conduct. |
| Is technology good or bad in itself? | Neither; what matters is how it's used and how it affects people. |
| What is ethics, if not a checklist? | A participatory, iterative process of reflection with the people affected, with accountability. |
| Which predictions raise the hardest ethical questions? | Ones about individuals: reoffending, loan default, insurance claims. |
| Why do organisations lean towards "no"? | A missed opportunity costs them little; a bad loan or hire costs a lot. |
| What is algorithmic prison? | Being systematically excluded from jobs, travel, insurance, housing and finance by algorithms. |
| How does it differ from criminal justice? | No presumption of innocence, no proof required, little chance of appeal. |
| Why can learned rules be worse than written ones? | They're inferred from data and opaque, and they learn and amplify any bias in it. |
| What is a proxy variable? | An allowed input, like postcode or IP address, that correlates with a protected trait. |
| Does removing the protected column make a model fair? | No; proxies carry the bias in anyway. |
| What does "money laundering for bias" satirise? | The belief that biased data can go in and fair output come out. |
| Why can't predictive systems create a fairer future alone? | They extrapolate the past; a better future needs human moral imagination. |
| What accountability questions do algorithms raise? | Who's responsible for errors, what recourse exists, and whether decisions can be explained. |
| How does a credit score differ from predictive scoring? | It's based on your own history and correctable; predictive scoring uses people like you and is opaque. |
| What's the life-expectancy point? | Statistics can be right overall but say little about one person. |
| Give a positive and a predatory use of the same analytics. | Targeting aid to people in need vs selling vulnerable people high-cost loans. |
| What's an echo chamber? | Being shown only opinions you already agree with, letting misinformation and polarisation breed. |
| Describe the credit-score feedback loop. | Misfortune → missed payments → lower score → no job → poverty → lower score. |
| What happened with German fuel stations? | Algorithmic pricing reduced competition and raised prices: the algorithms learned to collude. |
| What is systems thinking? | Considering the whole system, including people, to foresee consequences. |
| When is the user the customer? | When they explicitly provide data for the system to process for them. |
| Who is the real customer of an ad-funded service? | The advertisers. |
| What's the data/surveillance thought experiment? | Replace "data" with "surveillance" in common phrases and see if they still sound good. |
| What has software "eating the world" built? | The greatest mass surveillance infrastructure ever seen. |
| What's new about today's surveillance? | Digitisation makes large-scale collection easy and cheap. |
| Why is "nothing to hide" flawed? | It assumes you fit existing power structures and needn't fear persecution; many people don't. |
| Give an example of surveillance affecting life decisions. | Car driving data raising insurance premiums, or health cover tied to a fitness tracker. |
| What can a smartwatch's movement sensor reveal? | What you type, including passwords, with fair accuracy. |
| Three problems with "users consented"? | Tracking may not be necessary, users can't meaningfully understand it, and there's no reciprocity. |
| Why do privacy policies fail consent? | They obscure more than they explain. |
| How does data about one user affect others? | It can reveal things about non-users who agreed to nothing. |
| What must GDPR consent be? | Freely given, specific, informed and unambiguous, withdrawable without detriment. |
| Do pre-ticked boxes count as consent? | No; nor do silence or inactivity. |
| Name a lawful basis other than consent. | Legitimate interest (e.g. fraud prevention), complying with other laws, or protecting someone's life. |
| Why isn't "just don't use it" a free choice? | Essential services and network effects make opting out socially costly; only the privileged can. |
| What engagement tactics do platforms borrow? | Game mechanics and gambling techniques. |
| What does privacy actually mean? | The freedom to decide what to reveal, to whom, in each situation: a decision right. |
| What happens to privacy rights under surveillance? | They're transferred to the company, which decides what's revealed. |
| Why do companies hide what they know? | Revealing it would seem creepy and harm their business model. |
| What's wrong with focusing on not seeming creepy? | It manages perception instead of reducing actual intrusiveness. |
| Why aren't privacy settings enough? | They limit other users, not what the service itself does with the data. |
| Why is today's transfer of privacy rights unprecedented? | Surveillance used to be manual and costly; trust relationships were regulated. |
| What's the problem with calling data "exhaust"? | It implies waste; behavioural data is more like users' labour. |
| What are data brokers? | Firms that secretly buy, aggregate, analyse and resell personal data. |
| Who else wants your users' data? | Governments, buyers in bankruptcy, and attackers. |
| What's the uranium comparison? | Data is valuable but hazardous, like a toxic asset. |
| Why consider future governments? | Data collected now could be compelled by a regime that doesn't respect rights. |
| What is Schneier's civic hygiene point? | Installing technology that could someday enable a police state is unwise. |
| Why does surveillance mean power? | Knowledge is power, especially scrutinising others while avoiding scrutiny. |
| What's the Industrial Revolution lesson? | Its harms needed regulation that cost business but benefited society; data needs the same. |
| What is data the "pollution" of? | The information age, with privacy as the environmental challenge. |
| What does GDPR purpose limitation require? | Collection for specified, explicit, legitimate purposes and no incompatible further processing. |
| Why does data minimisation clash with big data? | Big data collects everything and explores for unforeseen purposes. |
| How effective has the GDPR been? | Some effect on advertising, but weakly enforced, with little cultural change. |
| What's the case against overregulation? | It may block benefits like medical breakthroughs from shared data. |
| What's the national park analogy? | Data control is like a protected park: without care it's destroyed, a tragedy of the commons. |
| What's the first practical step? | Collect less and purge data once it's no longer needed. |
| Why is uncollected data safest? | It can't be leaked, stolen or compelled. |
{: .wrap-first}

## Where Chapter 14 points back
{: .era-none}

| Idea from Chapter 14 | Chapter |
|---|---|
| Deleting data from immutable logs: excision, crypto-shredding | 12. Stream Processing |
| Derived datasets that users can't understand, and auditability | 13. A Philosophy of Streaming Systems |
| Balancing the needs of the business with the needs of users, and data protection law | 1. Trade-offs in Data Systems Architecture |
| Behavioural data and event logs as the raw material for analytics and ML | 11. Batch Processing |
{: .wrap-first}
