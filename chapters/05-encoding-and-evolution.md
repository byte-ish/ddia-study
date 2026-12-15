---
layout: default
title: "Chapter 5: Encoding and evolution"
description: "Cheat sheet for DDIA 2nd edition, Chapter 5: backward and forward compatibility, JSON, XML, CSV and JSON Schema, Protocol Buffers, Avro, the merits of schemas, and how data flows through databases, REST and RPC services, durable workflows and message brokers."
permalink: /encoding-and-evolution/
chapter: 5
nav_title: Encoding and evolution
---

# Chapter 5: Encoding and evolution

<p class="lead">Applications keep changing, but you can't upgrade every server, phone and stored record at the same moment. So old and new code, and old and new data, have to live side by side. This chapter is about encoding data so that works: compatibility in both directions, the formats that offer it (JSON, Protocol Buffers, Avro), and the paths data takes between processes.</p>

* TOC
{:toc}

## How to use this

- These notes follow Chapter 5 of *Designing Data-Intensive Applications*, **2nd edition** (Martin Kleppmann and Chris Riccomini, O'Reilly, 2026). It grew out of Chapter 4 of the 1st edition (2017). Thrift now gets only a mention, JSON Schema gets its own section, and load balancers, service discovery, service meshes and a whole section on **durable execution and workflow engines** are new.
- Everything is summarised in these notes' own words. The diagrams are drawn fresh, and the code samples and byte counts use their own example record rather than the book's. If these notes and the book ever disagree, the book wins.
- **Test yourself:** the bar under the contents blurs the answer columns of every table. Tap a blurred cell to reveal it.
- **Memory hook** boxes give a one-line way to remember each section. **Interview angle** boxes are study tips for system design interviews; they are not from the book.

## 1. Change, compatibility and encoding
{: .era-1}

New features usually mean new or reshaped data. Relational databases keep **exactly one schema** in force at a time (changed with `ALTER` migrations); schema-on-read databases can hold a **mix of old and new formats** (Chapter 3). Either way, the code that reads and writes the data has to change too, and in a large system **code can't all change at once**:

| Situation | Why old and new coexist |
|---|---|
| **Rolling upgrade** (staged rollout) on servers | Deploy the new version to a few nodes at a time, watch it, then continue. No downtime, so releases can be more frequent, which helps **evolvability** (Chapter 2). |
| **Client-side apps** | Users install updates when they feel like it, or never |
{: .wrap-first}

| Term | What it means |
|---|---|
| **Backward compatibility** | **Newer code can read data written by older code.** Usually easy: whoever writes the new code knows the old format and can handle it (even by keeping the old reading code). |
| **Forward compatibility** | **Older code can read data written by newer code.** Harder: the old code must cope with, and ignore, things that were added after it was written. |
| **Preserving unknown fields** | If old code reads a record containing a field it doesn't know, changes something and writes it back, the new field should **survive**. Decoding into a model class that drops unknown fields silently **loses data**. |
{: .wrap-first}

**For APIs**, think about the request and the response separately:

| Who is newer? | Request needs | Response needs |
|---|---|---|
| **Old client calls a new service** | Backward compatibility (new server reads an old request) | Forward compatibility (old client reads a new response) |
| **New client calls an old service** | Forward compatibility (old server reads a new request) | Backward compatibility (new client reads an old response) |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 420" role="img" aria-labelledby="c5d1-title c5d1-desc">
<title id="c5d1-title">Compatibility in both directions, and how an unknown field gets lost</title>
<desc id="c5d1-desc">Left: during a rolling upgrade, app version 1 (old code) and app version 2 (new code) share one database holding records written by both. Version 2 reading version 1's records needs backward compatibility, which is usually easy because the newer author knows the old format. Version 1 reading version 2's records needs forward compatibility, which is harder because the old code must ignore fields it has never seen. Right: the lost-field trap in three steps. Version 2 writes a user record with id 7, an email and an avatarUrl. Version 1 reads it into a User class that has no avatarUrl field, so it keeps only id and email. Version 1 then changes the email and writes the record back, and the avatarUrl is gone. The fix is to keep unknown fields when decoding and write them back unchanged.</desc>
<defs><marker id="c5d1-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Old and new code, side by side</text>
<rect class="box-soft" x="24" y="52" width="452" height="348" rx="12"/>
<text class="t-cap" x="44" y="80">ROLLING UPGRADE · BOTH VERSIONS LIVE</text>
<rect class="box" x="44" y="100" width="120" height="56" rx="8"/>
<text class="t-head" x="104" y="124" text-anchor="middle">App v1</text>
<text class="t-sub" x="104" y="144" text-anchor="middle">old code</text>
<rect x="190" y="100" width="120" height="56" rx="8" style="fill:color-mix(in srgb, var(--era-1) 12%, #fff);stroke:var(--era-1);stroke-width:1.5"/>
<text class="t-head" x="250" y="124" text-anchor="middle">Database</text>
<text class="t-sub" x="250" y="144" text-anchor="middle">v1 + v2 records</text>
<rect class="box" x="336" y="100" width="120" height="56" rx="8"/>
<text class="t-head" x="396" y="124" text-anchor="middle">App v2</text>
<text class="t-sub" x="396" y="144" text-anchor="middle">new code</text>
<path class="wire" d="M190 128H166" marker-end="url(#c5d1-arrow)"/>
<path class="wire" d="M310 128H334" marker-end="url(#c5d1-arrow)"/>
<text class="t-head" x="44" y="200" style="fill:var(--era-1)">Backward compatibility</text>
<text class="t-sub" x="44" y="222">v2 reads what v1 wrote: new code, old data.</text>
<text class="t-sub" x="44" y="242">Usually easy: v2's author knows v1's format.</text>
<text class="t-head" x="44" y="286" style="fill:var(--era-1)">Forward compatibility</text>
<text class="t-sub" x="44" y="308">v1 reads what v2 wrote: old code, new data.</text>
<text class="t-sub" x="44" y="328">Harder: v1 must skip fields it has never seen,</text>
<text class="t-sub" x="44" y="348">and ideally keep them (see right).</text>
<rect class="box-soft" x="508" y="52" width="468" height="348" rx="12"/>
<text class="t-cap" x="528" y="80">THE LOST-FIELD TRAP</text>
<rect class="box" x="528" y="94" width="428" height="62" rx="8"/>
<text class="t-cap" x="544" y="116">1 · V2 WRITES</text>
<text class="t-item" x="544" y="142">{ id: 7, email: "a@x.uk", avatarUrl: "/a7.png" }</text>
<path class="wire" d="M742 156V178" marker-end="url(#c5d1-arrow)"/>
<rect class="box" x="528" y="180" width="428" height="62" rx="8"/>
<text class="t-cap" x="544" y="202">2 · V1 DECODES INTO ITS USER CLASS (NO avatarUrl)</text>
<text class="t-item" x="544" y="228">{ id: 7, email: "a@x.uk" }</text>
<path class="wire" d="M742 242V264" marker-end="url(#c5d1-arrow)"/>
<rect x="528" y="266" width="428" height="62" rx="8" style="fill:color-mix(in srgb, var(--era-1) 10%, #fff);stroke:var(--era-1);stroke-width:1.5"/>
<text class="t-cap" x="544" y="288">3 · V1 CHANGES THE EMAIL, WRITES BACK</text>
<text class="t-item" x="544" y="314">{ id: 7, email: "b@x.uk" }  <tspan style="fill:var(--era-1);font-weight:700">avatarUrl lost</tspan></text>
<text class="t-sub" x="528" y="358">Fix: keep unknown fields while decoding and</text>
<text class="t-sub" x="528" y="378">write them back untouched.</text>
</svg>
</figure>

### Encoding

| Term | What it means |
|---|---|
| **In-memory representation** | Objects, structs, lists, hash tables, trees, linked by **pointers** and tuned for the CPU |
| **Encoded representation** | A **self-contained sequence of bytes** for a file or the network. Pointers mean nothing to another process, so it looks quite different. |
| **Encoding** (serialisation, marshalling) | Memory → bytes |
| **Decoding** (parsing, deserialisation, unmarshalling) | Bytes → memory |
| **Terminology clash** | *Serialisation* also means something unrelated in transactions (Chapter 8), so the book says *encoding* |
| **No encoding needed** | When a database works directly on compressed data from disk (Chapter 4), or with **zero-copy** formats such as **Cap'n Proto** and **FlatBuffers**, used as-is in memory, on disk and on the network |
{: .wrap-first}

### Language-specific formats

Java's `java.io.Serializable`, Python's `pickle`, Ruby's `Marshal`, and libraries like Kryo save and restore objects with almost no code. Their problems:

| Problem | Why |
|---|---|
| **Locked to one language** | Hard to read from another language, which ties you to it for years and blocks integration with other organisations |
| **Security holes** | Decoding must be able to create **arbitrary classes**; if an attacker can feed you bytes, that often leads to **remote code execution** |
| **Versioning is an afterthought** | Forward and backward compatibility are often neglected |
| **Efficiency is an afterthought** | Slow to encode and decode, and bloated (Java's built-in serialisation is notorious) |
{: .wrap-first}

So use them only for **very short-lived** purposes.

<div class="hook" markdown="1">
**Backward: new reads old. Forward: old reads new.** Rolling upgrades and slow-updating clients mean you need both, and old code should keep fields it doesn't understand.
</div>

## 2. JSON, XML, CSV and binary JSON
{: .era-2}

JSON and XML are the obvious language-independent choices: widely known and supported. **CSV** is too, but only for flat tables. All three are **text**, so somewhat human-readable. Beyond arguments about syntax:

| Problem | Detail |
|---|---|
| **XML is verbose** | Often criticised as unnecessarily complicated |
| **Numbers are vague** | XML and CSV can't tell a number from a string of digits without an external schema. JSON can, but **doesn't separate integers from floats** or specify precision. |
| **Big integers break** | Integers above **2<sup>53</sup>** can't be represented exactly as IEEE 754 doubles, so JavaScript gets them wrong. X's API therefore returns 64-bit post IDs **twice**: as a number and as a string. |
| **No binary strings** | JSON and XML handle Unicode text but not raw bytes. The workaround, **Base64**, works but is hacky and makes data about **a third bigger**. |
| **Schemas are complex** | XML Schema and JSON Schema are powerful but hard to learn. Without them, apps must hard-code how to interpret numbers and binary strings. |
| **CSV has no schema** | The app defines what each row and column means and must handle changes by hand. Values containing commas or newlines are a classic trap: escaping is specified, but not every parser follows it. |
{: .wrap-first}

Despite this, they're **good enough** for many purposes, especially **data interchange between organisations**, where getting everyone to agree on a format matters more than elegance or efficiency.

### JSON Schema

Widely used wherever JSON is exchanged or stored: inside **OpenAPI** service definitions, in schema registries (Confluent Schema Registry, Apicurio), and in databases (PostgreSQL's `pg_jsonschema`, MongoDB's `$jsonSchema`).

| Feature | What it means |
|---|---|
| **Types** | string, number, integer, object, array, boolean, null |
| **Validation** | Constraints on top of types, e.g. a rating between 1 and 5 |
| **Open content model** | Fields not in the schema are allowed, with any type. The **default** (`additionalProperties: true`), so a schema mostly says what *isn't* allowed. |
| **Closed content model** | Only the listed fields are allowed (`additionalProperties: false`) |
| **More** | Conditional if/else rules, named types, references to remote schemas |
| **The cost** | Unwieldy definitions; remote references and conditional rules are hard to reason about, and so is **evolving schemas compatibly**. XML Schema has the same issues. |
{: .wrap-first}

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "dish":   { "type": "string" },
    "rating": { "type": "integer", "minimum": 1, "maximum": 5 }
  },
  "required": ["dish", "rating"],
  "additionalProperties": false
}
```

(A closed review record: exactly `dish` and `rating`, and the rating must be 1–5. JSON object keys are always strings, so even a map keyed by numbers needs pattern rules like `patternProperties`.)

### Binary encodings of JSON and XML

- Many binary versions exist: for JSON **MessagePack, CBOR, BSON**, BJSON, UBJSON, BISON, Hessian, Smile; for XML WBXML and Fast Infoset. More compact and sometimes faster to parse, but **none is as widely used** as the text versions.
- Some add datatypes (integer vs float, binary strings) but keep the JSON/XML data model. Because there's **no schema**, every record must still **spell out every field name**.
- The saving is small. For this page's example record, JSON is **56 bytes** and MessagePack **42** (diagram in section 4). Hardly worth losing human readability.

<div class="hook" markdown="1">
**Text formats are everywhere and good enough, but vague about numbers and bytes. Binary JSON saves little, because it still repeats every field name.**
</div>

## 3. Protocol Buffers
{: .era-3}

**Protocol Buffers (protobuf)** is a binary encoding from Google, similar to **Apache Thrift** from Facebook. It **requires a schema**, written in its **interface definition language (IDL)**:

```protobuf
syntax = "proto3";

message Member {
  string name = 1;              // field tag 1
  int64 lucky = 2;              // field tag 2
  repeated string hobbies = 3;  // "repeated" = a list
}
```

| Term | What it means |
|---|---|
| **Code generation** | A tool turns the schema into classes in many languages; your code calls them to encode and decode |
| **Simple schema language** | Fields and their types only, with no validation rules like JSON Schema's |
| **Field tag** | The number after each field (1, 2, 3). The bytes contain **tags, not names**: a compact alias for the field. The tag and the field's type share **one byte**. |
| **Variable-length integer** | Small numbers take fewer bytes: the top bit of each byte says "more bytes follow". 300 takes 2 bytes. |
| **`repeated`** | There's no list type: a list is the **same tag repeated** in the record |
| **Size** | The example record is **24 bytes** (vs 56 as JSON) |
{: .wrap-first}

### Schema evolution with field tags

An encoded record is just its fields, each **identified by tag** and **annotated with a type**; unset fields are left out. So tags are what give the bytes meaning.

| Change | Safe? | Why |
|---|---|---|
| **Rename a field** | Yes | The bytes never contain names |
| **Change a field's tag** | **No** | All existing data would be misread |
| **Add a field with a new tag** | Yes | **Forward:** old code skips the unknown tag (the type annotation says how many bytes to skip) and can **keep** it. **Backward:** new code reading old data fills in a **default** (empty string, 0). |
| **Remove a field** | Yes, but **never reuse its tag** | Old data with that tag may still exist. Mark old tags **`reserved`** so nobody reuses them. |
| **Change a field's type** | Sometimes | Check the docs. Widening int32 → int64: new code reads old data fine, but **old code truncates** big values from new code. |
{: .wrap-first}

<div class="hook" markdown="1">
**Protobuf: the schema gives each field a number, and the number is forever.** Add fields with fresh tags, never reuse old ones, and renaming is free.
</div>

## 4. Avro
{: .era-4}

**Apache Avro** started in **2009** as part of Hadoop, because protobuf didn't fit Hadoop's needs. It also uses a schema, in two languages: **Avro IDL** for humans and a **JSON** form for machines. Again, fields and types only.

```
record Member {
  string name;
  union { null, long } lucky = null;   // nullable, default null
  array<string> hobbies;
}
```

- The schema has **no tag numbers**, and the bytes hold **nothing to identify fields or types**: just the values, one after another, in schema order. A string is a length followed by UTF-8 bytes; integers are variable-length.
- That makes it the most compact: **23 bytes** for the example record.
- The catch: to decode, you walk the fields **in schema order** and use the schema to know each type. Decoding is only correct if you know **exactly the schema the data was written with**.

<figure class="diagram">
<svg viewBox="0 0 1000 404" role="img" aria-labelledby="c5d2-title c5d2-desc">
<title id="c5d2-title">One record, four encodings</title>
<desc id="c5d2-desc">The record name Asha, lucky number 300, hobbies chess and baking, encoded four ways and drawn as bars one byte wide per cell. JSON text: 56 bytes, including the field names and punctuation. MessagePack, a binary JSON: 42 bytes, still spelling out the field names name, lucky and hobbies. Protocol Buffers: 24 bytes, with each field name replaced by a one-byte tag holding the field number (1, 2, 3, and 3 again for the second hobby) and type. Avro: 23 bytes, only the values plus a few length, union and list-count bytes, with no field names, tags or types at all.</desc>
<text class="t-title" x="24" y="32">One record, four encodings</text>
<text class="t-sub" x="24" y="56">{ name: "Asha", lucky: 300, hobbies: ["chess", "baking"] } · one cell = one byte</text>
<text class="t-head" x="24" y="106">JSON</text><text class="t-sub" x="24" y="124">text</text>
<rect x="200" y="86" width="96" height="40" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1"/>
<rect x="296" y="86" width="72" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<rect x="368" y="86" width="108" height="40" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1"/>
<rect x="476" y="86" width="36" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<rect x="512" y="86" width="132" height="40" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1"/>
<rect x="644" y="86" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<rect x="656" y="86" width="84" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<rect x="740" y="86" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<rect x="752" y="86" width="96" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<rect x="848" y="86" width="24" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<text x="206.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">{</text>
<text x="218.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="230.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">n</text>
<text x="242.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">a</text>
<text x="254.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">m</text>
<text x="266.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">e</text>
<text x="278.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="290.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">:</text>
<text x="302.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="314.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">A</text>
<text x="326.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">s</text>
<text x="338.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">h</text>
<text x="350.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">a</text>
<text x="362.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="374.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">,</text>
<text x="386.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="398.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">l</text>
<text x="410.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">u</text>
<text x="422.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">c</text>
<text x="434.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">k</text>
<text x="446.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">y</text>
<text x="458.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="470.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">:</text>
<text x="482.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">3</text>
<text x="494.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">0</text>
<text x="506.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">0</text>
<text x="518.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">,</text>
<text x="530.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="542.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">h</text>
<text x="554.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">o</text>
<text x="566.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">b</text>
<text x="578.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">b</text>
<text x="590.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">i</text>
<text x="602.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">e</text>
<text x="614.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">s</text>
<text x="626.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="638.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">:</text>
<text x="650.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">[</text>
<text x="662.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="674.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">c</text>
<text x="686.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">h</text>
<text x="698.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">e</text>
<text x="710.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">s</text>
<text x="722.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">s</text>
<text x="734.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="746.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">,</text>
<text x="758.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="770.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">b</text>
<text x="782.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">a</text>
<text x="794.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">k</text>
<text x="806.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">i</text>
<text x="818.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">n</text>
<text x="830.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">g</text>
<text x="842.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">&quot;</text>
<text x="854.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">]</text>
<text x="866.0" y="111" text-anchor="middle" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;fill:var(--text)">}</text>
<text class="t-head" x="886" y="112">56 bytes</text>
<text class="t-head" x="24" y="178">MessagePack</text><text class="t-sub" x="24" y="196">binary JSON</text>
<rect x="200" y="158" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<rect x="212" y="158" width="60" height="40" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1"/>
<text x="242.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">name</text>
<rect x="272" y="158" width="60" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="302.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">Asha</text>
<rect x="332" y="158" width="72" height="40" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1"/>
<text x="368.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">lucky</text>
<rect x="404" y="158" width="36" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="422.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">300</text>
<rect x="440" y="158" width="96" height="40" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2);stroke-width:1"/>
<text x="488.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">hobbies</text>
<rect x="536" y="158" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<rect x="548" y="158" width="72" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="584.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">chess</text>
<rect x="620" y="158" width="84" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="662.0" y="183" text-anchor="middle" style="font-size:12px;fill:var(--text)">baking</text>
<text class="t-head" x="718" y="184">42 bytes</text>
<text class="t-head" x="24" y="250">Protocol Buffers</text><text class="t-sub" x="24" y="268">tags</text>
<rect x="200" y="230" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<text x="206.0" y="255" text-anchor="middle" style="font-size:11px;fill:var(--text);font-weight:700">1</text>
<rect x="212" y="230" width="60" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="242.0" y="255" text-anchor="middle" style="font-size:12px;fill:var(--text)">Asha</text>
<rect x="272" y="230" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<text x="278.0" y="255" text-anchor="middle" style="font-size:11px;fill:var(--text);font-weight:700">2</text>
<rect x="284" y="230" width="24" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="296.0" y="255" text-anchor="middle" style="font-size:12px;fill:var(--text)">300</text>
<rect x="308" y="230" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<text x="314.0" y="255" text-anchor="middle" style="font-size:11px;fill:var(--text);font-weight:700">3</text>
<rect x="320" y="230" width="72" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="356.0" y="255" text-anchor="middle" style="font-size:12px;fill:var(--text)">chess</text>
<rect x="392" y="230" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<text x="398.0" y="255" text-anchor="middle" style="font-size:11px;fill:var(--text);font-weight:700">3</text>
<rect x="404" y="230" width="84" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="446.0" y="255" text-anchor="middle" style="font-size:12px;fill:var(--text)">baking</text>
<text class="t-head" x="502" y="256">24 bytes</text>
<text class="t-head" x="24" y="322">Avro</text><text class="t-sub" x="24" y="340">values only</text>
<rect x="200" y="302" width="60" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="230.0" y="327" text-anchor="middle" style="font-size:12px;fill:var(--text)">Asha</text>
<rect x="260" y="302" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<rect x="272" y="302" width="24" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="284.0" y="327" text-anchor="middle" style="font-size:12px;fill:var(--text)">300</text>
<rect x="296" y="302" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<rect x="308" y="302" width="72" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="344.0" y="327" text-anchor="middle" style="font-size:12px;fill:var(--text)">chess</text>
<rect x="380" y="302" width="84" height="40" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4);stroke-width:1"/>
<text x="422.0" y="327" text-anchor="middle" style="font-size:12px;fill:var(--text)">baking</text>
<rect x="464" y="302" width="12" height="40" style="fill:#eef0f3;stroke:#a3aab6;stroke-width:1"/>
<text class="t-head" x="490" y="328">23 bytes</text>
<g transform="translate(200,382)">
<rect x="0" y="-12" width="16" height="16" style="fill:color-mix(in srgb, var(--era-2) 16%, #fff);stroke:var(--era-2)"/><text class="t-sub" x="24" y="1">field names</text>
<rect x="150" y="-12" width="16" height="16" style="fill:color-mix(in srgb, var(--era-4) 16%, #fff);stroke:var(--era-4)"/><text class="t-sub" x="174" y="1">values (incl. length byte)</text>
<rect x="390" y="-12" width="16" height="16" style="fill:#eef0f3;stroke:#a3aab6"/><text class="t-sub" x="414" y="1">structure: tags, types, counts, punctuation</text>
</g>
</svg>
</figure>

### Writer's schema and reader's schema

| Term | What it means |
|---|---|
| **Writer's schema** | The schema version the encoding application used, e.g. the one compiled into it |
| **Reader's schema** | The schema the decoding application's code expects. It **may differ** from the writer's. |
| **Schema resolution** | Avro decodes with **both** schemas and translates writer → reader, matching fields **by name**. Different field order is fine; a field only in the writer's schema is **ignored**; a field only in the reader's schema gets the reader's **default value**. |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 340" role="img" aria-labelledby="c5d3-title c5d3-desc">
<title id="c5d3-title">Avro schema resolution</title>
<desc id="c5d3-desc">On the left, the writer's schema lists name, lucky, hobbies and city, in that order. On the right, the reader's schema lists hobbies, name, country with a default of "unknown", and lucky, in a different order. Lines match name to name, lucky to lucky and hobbies to hobbies by field name, regardless of position. City appears only in the writer's schema, so the reader ignores it. Country appears only in the reader's schema, so it is filled in with its default value.</desc>
<defs><marker id="c5d3-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Avro matches fields by name, not position</text>
<text class="t-cap" x="120" y="70">WRITER'S SCHEMA (USED TO ENCODE)</text>
<text class="t-cap" x="640" y="70">READER'S SCHEMA (WHAT THE CODE EXPECTS)</text>
<g>
<rect class="box" x="120" y="84" width="240" height="44" rx="8"/><text class="t-item" x="138" y="111">name : string</text>
<rect class="box" x="120" y="140" width="240" height="44" rx="8"/><text class="t-item" x="138" y="167">lucky : null | long</text>
<rect class="box" x="120" y="196" width="240" height="44" rx="8"/><text class="t-item" x="138" y="223">hobbies : array&lt;string&gt;</text>
<rect class="box" x="120" y="252" width="240" height="44" rx="8" style="stroke-dasharray:5 4"/><text class="t-item" x="138" y="279" style="fill:var(--muted)">city : string</text><text class="t-sub" x="350" y="279" text-anchor="end" style="fill:var(--era-4);font-weight:700">ignored</text>
</g>
<g>
<rect class="box" x="640" y="84" width="260" height="44" rx="8"/><text class="t-item" x="658" y="111">hobbies : array&lt;string&gt;</text>
<rect class="box" x="640" y="140" width="260" height="44" rx="8"/><text class="t-item" x="658" y="167">name : string</text>
<rect x="640" y="196" width="260" height="44" rx="8" style="fill:color-mix(in srgb, var(--era-4) 12%, #fff);stroke:var(--era-4);stroke-width:1.5"/><text class="t-item" x="658" y="223">country = "unknown"</text><text class="t-sub" x="890" y="223" text-anchor="end" style="fill:var(--era-4);font-weight:700">default used</text>
<rect class="box" x="640" y="252" width="260" height="44" rx="8"/><text class="t-item" x="658" y="279">lucky : null | long</text>
</g>
<path class="wire" d="M360 106C500 106 500 162 638 162" marker-end="url(#c5d3-arrow)"/>
<path class="wire" d="M360 162C500 162 500 274 638 274" marker-end="url(#c5d3-arrow)"/>
<path class="wire" d="M360 218C500 218 500 106 638 106" marker-end="url(#c5d3-arrow)"/>
<text class="t-sub" x="24" y="324">Different order is fine. Writer-only fields are ignored; reader-only fields get the reader's default.</text>
</svg>
</figure>

### Avro's evolution rules

- **Forward compatibility** = the writer has a **newer** schema than the reader. **Backward compatibility** = the writer has an **older** one.
- **Only add or remove fields that have a default value.**

| Change | Backward compatible? | Forward compatible? |
|---|---|---|
| **Add a field with a default** | Yes: new readers fill in the default | Yes: old readers ignore it |
| **Add a field without a default** | **No**: new readers can't read old data | Yes |
| **Remove a field without a default** | Yes | **No**: old readers can't read new data |
| **Rename a field** (reader's schema lists the old name as an **alias**) | Yes | No |
| **Add a branch to a union** | Yes | No |
| **Change a field's type** | If Avro can convert the type | If Avro can convert the type |
{: .wrap-first}

- **Null must be explicit.** A field may be null only if its type is a **union type** that includes null, e.g. `union { null, long, string }`, and null can be the default only if it's the **first** branch. More verbose, but it prevents bugs.

### How does the reader know the writer's schema?

Sending the whole schema with every record would cost more than the binary encoding saves. It depends on context:

| Context | How the reader gets the writer's schema |
|---|---|
| **A big file of records** (e.g. for batch jobs, Chapter 11) | All records share one schema, written **once at the start of the file**: Avro's **object container file** format |
| **A database of individually written records** | Records were written at different times with different schemas, so put a **schema version number** at the start of each record and keep the versions in a table. Confluent's schema registry for Kafka and LinkedIn's Espresso work this way. |
| **A network connection** | The two sides **agree a schema version when connecting** and use it for the whole connection (Avro RPC) |
{: .wrap-first}

A **database of schema versions** is worth having anyway: it documents the schemas and lets you **check compatibility**. The version can be an incrementing number or a **hash of the schema**.

### Dynamically generated schemas

Avro's lack of tag numbers matters when schemas are **generated automatically**:

- To dump a relational database to a binary file, generate an Avro schema from the tables: one record schema per table, one field per column, **column name = field name**. Encode the rows into an object container file.
- When the database schema changes (a column added, another dropped), just **generate a new schema** on the next export. Readers still match fields by name.
- With protobuf, someone would have to **assign tags by hand** and update the column → tag mapping on every change, never reusing old tags. Generated schemas weren't a design goal for protobuf; they were for Avro.

<div class="hook" markdown="1">
**Avro: no tags, no types in the bytes; the writer's and reader's schemas are matched by field name.** Only add or remove fields that have defaults.
</div>

<div class="interview" markdown="1">
Asked how two services or a producer and consumer evolve safely? Say: a schema registry, compatibility checks in CI before deploy, defaults on every new field, and never reusing tags or names. Then state which direction you need: servers first means backward-compatible requests and forward-compatible responses.
</div>

## 5. The merits of schemas
{: .era-5}

- Protobuf's and Avro's schema languages are **much simpler** than XML Schema or JSON Schema (no rules like "must match this regex" or "between 0 and 100"), which is why they're supported in so many languages.
- The idea is old: **ASN.1**, standardised in **1984**, defines network protocols, and its binary encoding (**DER**) still encodes **TLS/SSL certificates (X.509)**. It evolves with tag numbers like protobuf, but it's complex and badly documented, so it's a poor choice for new work.
- Many systems have their own binary protocol: relational databases talk to their clients in a vendor-specific network protocol, and the vendor's **driver** (via ODBC or JDBC) decodes it into in-memory structures.

| Benefit of schema-based binary formats | Why |
|---|---|
| **Compact** | Smaller than binary JSON, because field names are left out of the bytes |
| **Documentation that can't go stale** | The schema is needed to decode, so it must be up to date, unlike hand-written docs |
| **Compatibility checks before deploy** | A database of schemas lets you test forward and backward compatibility of a change in advance |
| **Generated code** | In statically typed languages, classes generated from the schema give compile-time type checking |
{: .wrap-first}

Schema evolution gives the same flexibility as schemaless (schema-on-read) databases, with **better guarantees and tooling**. Still, keep the number of schema formats in use small, to keep operations simple.

<div class="hook" markdown="1">
**A schema is compact encoding, living documentation, pre-deploy compatibility checks and typed code, all in one file.**
</div>

## 6. Dataflow through databases
{: .era-6}

Compatibility is a relationship between **the process that encodes** and **the process that decodes**. Data flows between processes in four main ways: databases, service calls, workflow engines and asynchronous messages.

In a database, the **writer encodes** and the **reader decodes**:

- If only one process uses the database, the reader is just a **later version of the same process**: storing data is like **sending a message to your future self**. That needs **backward** compatibility.
- Usually several processes share it (different services, or many instances of one), and during a rolling upgrade some run newer code than others. A value written by new code may be **read by old code**, so **forward** compatibility is needed too, including keeping unknown fields.

### Data outlives code

| Point | Detail |
|---|---|
| **Mixed ages** | One database holds values written five milliseconds ago and five years ago |
| **Data outlives code** | You can replace all the application code in minutes, but five-year-old data stays in its original encoding unless you rewrite it |
| **Migrations are deferred** | Rewriting a large dataset is expensive, so databases do it lazily: LSM engines rewrite data into the latest format during **compaction**; relational databases let you add a column with a null default **without rewriting rows**, filling in nulls when old rows are read |
| **The result** | The whole database **looks** as if it has one schema, though storage holds records in many historical versions |
| **Still hard** | Bigger changes (making a single value multi-valued, moving data to another table) still need rewriting, often in application code. Keeping compatibility through such migrations is an **open research problem**. |
{: .wrap-first}

### Archival storage

- Snapshots for **backups** or for loading a **data warehouse** are usually encoded with the **latest schema**: you're copying everything anyway, so make it consistent.
- A dump is written once and never changed, so **Avro object container files** fit well, and it's a good moment to use a column-oriented format such as **Parquet** (Chapter 4). More on archival data in Chapter 11.

<div class="hook" markdown="1">
**Writing to a database is sending a message to your future self, and to the old code still running next door.** Data outlives code.
</div>

## 7. Dataflow through services: REST and RPC
{: .era-7}

| Term | What it means |
|---|---|
| **Client and server** | Servers expose an API over the network; clients connect and make requests. The API is a **service**. |
| **The web** | Browsers make GET requests for HTML, CSS, JavaScript and images, and POST requests to submit data, using agreed standards (HTTP, URLs, TLS, HTML), so any browser works with any site |
| **Other clients** | Mobile and desktop apps, and JavaScript running in a browser, get **data** back (most often JSON), through an application-specific API on top of HTTP |
| **Services vs databases** | Databases accept arbitrary queries; services allow only the inputs and outputs their **business logic** defines. That **encapsulation** lets them tightly control what clients may do. |
| **Microservices goal** | Services that are **independently deployable and evolvable**, each owned by one team that releases without coordinating with others. So old and new clients and servers run at once, and **API encodings must stay compatible**. Then teams can change anything behind the API. |
{: .wrap-first}

### Web services

A **web service** is a service reached over **HTTP**. The name is a bit misleading, because it's used well beyond the web:

| Use | Example |
|---|---|
| **Device to service** | A phone app or browser app calling a backend over the public internet |
| **Service to service, same organisation** | Microservices calling each other inside a private network |
| **Service to service, across organisations** | Public APIs such as card payment processing, or OAuth for shared access to user data |
{: .wrap-first}

| Term | What it means |
|---|---|
| **REST** | The most popular design philosophy, built on HTTP's principles: simple data formats, **URLs to identify resources**, and HTTP features for caching, authentication and content-type negotiation. Such APIs are **RESTful**. |
| **IDL for services** | Defines and documents endpoints and data models so clients know how to call them. **OpenAPI** (Swagger) for JSON web services, written in JSON or YAML; **Protocol Buffers** for **gRPC**. |
| **Service framework** | **Spring Boot, FastAPI, gRPC**: you write each endpoint's business logic; the framework handles routing, metrics, caching, authentication |
| **Code first or definition first** | FastAPI generates the IDL from server code; gRPC generates server scaffolding from the definition. Either way you can generate **client libraries and SDKs**, docs, **compatibility checks** and a test UI. |
{: .wrap-first}

```python
# FastAPI: write the endpoint, and an OpenAPI definition is generated for you
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Library", version="1.2.0")

class Book(BaseModel):
    isbn: str
    title: str
    on_loan: bool = False      # new optional field: older clients just ignore it

@app.get("/books/{isbn}", response_model=Book)
async def get_book(isbn: str) -> Book:
    return Book(isbn=isbn, title="Wolf Hall")
```

### Why RPC is flawed

Web services are the latest in a long line: **EJB and Java RMI** (Java only), **DCOM** (Microsoft only), **CORBA** (very complex, no backward or forward compatibility), **SOAP and WS-\*** (complexity and compatibility problems). All are based on the **remote procedure call (RPC)** idea from the 1970s: make a network request look like a local function call (**location transparency**). That is **fundamentally flawed**:

| Local function call | Network request |
|---|---|
| Predictable: succeeds or fails depending on inputs you control | **Unpredictable**: requests or responses get lost, the remote machine is slow or down. You must plan for it, e.g. with retries. |
| Returns, throws, or never returns | Can also **time out**, and then you **don't know whether it happened** (Chapter 9) |
| Runs once | A retry may repeat an action whose *response* was lost, unless the protocol has **deduplication (idempotence)** (Chapter 12) |
| Takes about the same time every call | Much slower, and **wildly variable**: under a millisecond, or many seconds when congested |
| Can pass **pointers** to objects | Everything must be **encoded into bytes**: fine for small immutable values, painful for big or mutable objects |
| One language, one type system | Client and server may use **different languages**, so types must be translated (remember JavaScript and numbers above 2<sup>53</sup>) |
{: .wrap-first}

So don't pretend a remote service is a local object. Part of REST's appeal is that it treats **state transfer over a network** as clearly different from a function call.

### Load balancers, service discovery and service meshes

A client must know **where** the service is (**service discovery**). A hard-coded IP and port breaks when the server moves, fails or is overloaded. Services usually run as **many instances**, and spreading requests over them is **load balancing**.

| Option | How it works |
|---|---|
| **Hardware load balancer** | A device in the datacentre. Clients connect to one host and port, and connections are routed to a healthy server. |
| **Software load balancer** (NGINX, HAProxy) | The same idea as an application on an ordinary machine |
| **DNS** (Domain Name Service) | One domain name maps to **several IP addresses**; the client picks one. But DNS changes spread slowly and are **cached**, so clients may get stale addresses when servers change often. |
| **Service discovery system** (registry in **etcd** or **ZooKeeper**) | Each instance **registers** its host, port and metadata (shard ownership, datacentre) and sends **heartbeats**. Clients ask the registry for live endpoints and connect directly. Handles frequent change, and the extra metadata allows **smarter load balancing**. |
| **Service mesh** (Istio, Linkerd) | A load balancer next to **both** client and server, as a library or **sidecar** container. Client → its local proxy → server's proxy → server. Encryption (TLS and certificates) is handled by the proxies, and the mesh shows who calls whom, failures and load. |
{: .wrap-first}

Which to use depends on the organisation: busy Kubernetes environments often run a service mesh; databases and messaging systems may need their own purpose-built balancing; **simple deployments are best served by a software load balancer**.

### Evolving service APIs

- A useful simplification: assume **servers are upgraded first, clients second**. Then you need **backward compatibility on requests** and **forward compatibility on responses**.
- An RPC scheme's compatibility **comes from its encoding**: gRPC follows protobuf's rules, Avro RPC follows Avro's. RESTful JSON APIs usually treat **adding optional request parameters** and **adding response fields** as compatible changes.
- APIs used **across organisations** are harder: the provider can't force clients to upgrade, so compatibility may be needed **indefinitely**, and breaking changes mean **running several API versions side by side**.
- **No agreed way to version APIs.** Common options: a version number **in the URL**, in the HTTP **`Accept` header**, or, for clients identified by **API key**, a version stored on the server and changed through an admin interface.

<div class="hook" markdown="1">
**A network call is not a function call: it can be lost, time out, repeat, crawl, and needs everything encoded.** Upgrade servers first: requests backward-compatible, responses forward-compatible.
</div>

<div class="interview" markdown="1">
When a design has service-to-service calls, mention timeouts, retries with idempotency keys (so a retry never charges twice), and how clients find instances (load balancer or service discovery). For a public API, say how you'll version it and how long old versions live.
</div>

## 8. Durable execution and workflows
{: .era-8}

One business operation often spans several services. Paying an invoice might call a **fraud check**, then **charge a card**, then **deposit the money** at a bank.

| Term | What it means |
|---|---|
| **Workflow** | The sequence of steps, usually a **graph of tasks**, defined in a programming language, a DSL, or markup such as **BPEL**. **BPMN** is a graphical notation for them. |
| **Task** | One step. Temporal calls it an **activity**; others say **durable function**. Same idea. |
| **Workflow engine** | Decides when and on which machine each task runs, what happens when a task fails, and how many run in parallel |
| **Orchestrator** | The part that **schedules** tasks, and triggers time-based workflows (e.g. hourly) |
| **Executor** | The part that **runs** tasks. Workflows can also be triggered by a web service or a person. |
{: .wrap-first}

| Kind of engine | Examples |
|---|---|
| **Data and ETL orchestration** | Airflow, Dagster, Prefect |
| **Graphical, for non-engineers** (e.g. BPMN) | Camunda, Orkes |
| **Durable execution** | Temporal, Restate |
{: .wrap-first}

### Durable execution

- **The problem:** a crash mid-workflow could leave the card charged but the money never deposited. Across services you **can't wrap both steps in one database transaction**, and third-party payment gateways are outside your control.
- **The idea:** **exactly-once semantics** for workflows. The framework **logs every RPC and state change** to durable storage (like a write-ahead log). If a task fails, it is **re-run**, but calls that already succeeded are **not repeated**: the framework returns their **logged results** instead.

```python
# Temporal (Python SDK): each activity's result is logged, so a re-run skips finished steps
@workflow.defn
class FulfilOrder:
    @workflow.run
    async def run(self, order: Order) -> str:
        await workflow.execute_activity(
            reserve_stock, order, start_to_close_timeout=timedelta(seconds=30))
        await workflow.execute_activity(
            take_payment, order, start_to_close_timeout=timedelta(seconds=30))
        await workflow.execute_activity(
            book_courier, order, start_to_close_timeout=timedelta(seconds=30))
        return "fulfilled"
```

<figure class="diagram">
<svg viewBox="0 0 1000 380" role="img" aria-labelledby="c5d4-title c5d4-desc">
<title id="c5d4-title">Durable execution replays logged steps after a crash</title>
<desc id="c5d4-desc">First run of an order workflow: reserve stock succeeds and its result is logged; take payment succeeds and is logged; the machine crashes while booking the courier. Second run, after the crash: reserve stock and take payment are not called again; the framework returns their logged results, so the customer is not charged twice. Book courier runs for real this time and succeeds. On the right, the durable log holds the two logged results, then the third once it completes. Below, the conditions: external services still need idempotent APIs with unique IDs, the code must make the same calls in the same order on replay, and nondeterministic calls such as random numbers or the system clock must use the framework's deterministic versions.</desc>
<defs><marker id="c5d4-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Durable execution: crash, re-run, skip what's done</text>
<text class="t-cap" x="24" y="70">RUN 1</text>
<rect class="box" x="90" y="52" width="180" height="48" rx="8"/><text class="t-item" x="106" y="81">Reserve stock ✓</text>
<rect class="box" x="300" y="52" width="180" height="48" rx="8"/><text class="t-item" x="316" y="81">Take payment ✓</text>
<rect x="510" y="52" width="180" height="48" rx="8" style="fill:color-mix(in srgb, var(--era-8) 10%, #fff);stroke:var(--era-8);stroke-width:1.5;stroke-dasharray:5 4"/><text class="t-item" x="526" y="81">Book courier ✗ crash</text>
<path class="wire" d="M270 76H298" marker-end="url(#c5d4-arrow)"/>
<path class="wire" d="M480 76H508" marker-end="url(#c5d4-arrow)"/>
<text class="t-cap" x="24" y="164">RUN 2</text>
<rect class="box" x="90" y="146" width="180" height="48" rx="8" style="stroke-dasharray:5 4"/><text class="t-item" x="106" y="168" style="fill:var(--muted)">Reserve stock</text><text class="t-sub" x="106" y="186">logged: not called</text>
<rect class="box" x="300" y="146" width="180" height="48" rx="8" style="stroke-dasharray:5 4"/><text class="t-item" x="316" y="168" style="fill:var(--muted)">Take payment</text><text class="t-sub" x="316" y="186">logged: no 2nd charge</text>
<rect x="510" y="146" width="180" height="48" rx="8" style="fill:color-mix(in srgb, var(--era-8) 14%, #fff);stroke:var(--era-8);stroke-width:1.5"/><text class="t-item" x="526" y="168" style="font-weight:700">Book courier ✓</text><text class="t-sub" x="526" y="186">runs for real</text>
<path class="wire" d="M270 170H298" marker-end="url(#c5d4-arrow)"/>
<path class="wire" d="M480 170H508" marker-end="url(#c5d4-arrow)"/>
<text class="t-cap" x="748" y="44">DURABLE LOG</text>
<rect class="box-soft" x="740" y="52" width="236" height="160" rx="10"/>
<text class="t-sub" x="756" y="82">1 · reserve_stock → ok #R55</text>
<text class="t-sub" x="756" y="110">2 · take_payment → ok #P91</text>
<text class="t-sub" x="756" y="138" style="fill:var(--era-8);font-weight:700">3 · book_courier → ok #C17</text>
<text class="t-sub" x="756" y="170">(entry 3 added in run 2)</text>
<path class="wire" d="M24 238H976"/>
<text class="t-cap" x="24" y="266">WHAT IT STILL ASKS OF YOU</text>
<rect class="box" x="24" y="280" width="300" height="80" rx="8"/>
<text class="t-head" x="40" y="306">Idempotent outside calls</text>
<text class="t-sub" x="40" y="328">External services need unique</text>
<text class="t-sub" x="40" y="346">request IDs to avoid duplicates</text>
<rect class="box" x="350" y="280" width="300" height="80" rx="8"/>
<text class="t-head" x="366" y="306">Same calls, same order</text>
<text class="t-sub" x="366" y="328">Reordering code breaks replay: deploy</text>
<text class="t-sub" x="366" y="346">new versions for new runs only</text>
<rect class="box" x="676" y="280" width="300" height="80" rx="8"/>
<text class="t-head" x="692" y="306">Deterministic code</text>
<text class="t-sub" x="692" y="328">No raw random numbers or clock</text>
<text class="t-sub" x="692" y="346">reads: use the framework's versions</text>
</svg>
</figure>

| Challenge | Detail |
|---|---|
| **External services must be idempotent** | Durable execution can't stop a third-party gateway repeating a charge on its own; call it with **unique IDs** |
| **Code changes are brittle** | Replay expects the **same RPCs in the same order**; just reordering calls can cause undefined behaviour. **Deploy changed code as a new version**: in-flight workflows keep the old code, new ones use the new. |
| **Determinism** | Replay must give the same results for the same inputs, so **random numbers and system clocks** are a problem. Frameworks offer deterministic versions (you must remember to use them) and checkers such as Temporal's **Workflow Check**. More in Chapter 9. |
{: .wrap-first}

<div class="hook" markdown="1">
**Durable execution logs every step, so a re-run replays what's done and only does what's left.** The price: idempotent outside calls, same order on replay, deterministic code.
</div>

## 9. Event-driven architectures
{: .era-9}

Here a request is an **event** or **message**. The sender **doesn't wait** for it to be processed, and it travels through an intermediary, a **message broker** (event broker, message queue, message-oriented middleware), which stores it temporarily.

| Advantage of a broker over direct RPC | Why |
|---|---|
| **Buffer** | Holds messages while the recipient is down or overloaded |
| **Redelivery** | Resends to a process that crashed, so messages aren't lost |
| **No service discovery** | Senders don't need the recipient's address |
| **Fan-out** | One message can go to several recipients |
| **Decoupling** | The sender publishes and doesn't care who consumes |
{: .wrap-first}

- Communication is **asynchronous**: send and forget. An RPC-like request/response is possible by waiting for a reply on a **separate channel**.
- Brokers: once commercial (TIBCO, IBM WebSphere, webMethods), then open source (**RabbitMQ, ActiveMQ, HornetQ, NATS, Redpanda, Kafka**), now also cloud services (**Kinesis, Azure Service Bus, Google Cloud Pub/Sub**). Compared in Chapter 12.

| Pattern | Who gets each message |
|---|---|
| **Queue** | A message is added to a named queue; **one** of the consumers receives it |
| **Topic** (publish/subscribe) | A message is published to a named topic; **every** subscriber receives it |
{: .wrap-first}

<figure class="diagram">
<svg viewBox="0 0 1000 330" role="img" aria-labelledby="c5d5-title c5d5-desc">
<title id="c5d5-title">Queue versus topic</title>
<desc id="c5d5-desc">Left, a queue: a producer sends order messages 1, 2 and 3 into a named queue, and three worker consumers share them, each message going to exactly one worker: order 1 to worker A, order 2 to worker B, order 3 to worker C. Right, a topic: a publisher sends one "order placed" event to a named topic, and every subscriber, billing, email and analytics, receives its own copy.</desc>
<defs><marker id="c5d5-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a3aab6"/></marker></defs>
<text class="t-title" x="24" y="32">Queue: one consumer each. Topic: every subscriber.</text>
<rect class="box-soft" x="24" y="52" width="452" height="258" rx="12"/>
<text class="t-cap" x="44" y="80">QUEUE · WORK SHARED OUT</text>
<rect class="box" x="44" y="156" width="96" height="48" rx="8"/><text class="t-item" x="92" y="185" text-anchor="middle">Producer</text>
<rect x="176" y="150" width="120" height="60" rx="8" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<text class="t-head" x="236" y="176" text-anchor="middle">orders</text><text class="t-sub" x="236" y="196" text-anchor="middle">#3 #2 #1</text>
<path class="wire" d="M140 180H174" marker-end="url(#c5d5-arrow)"/>
<rect class="box" x="340" y="96" width="116" height="44" rx="8"/><text class="t-item" x="398" y="123" text-anchor="middle">Worker A · #1</text>
<rect class="box" x="340" y="158" width="116" height="44" rx="8"/><text class="t-item" x="398" y="185" text-anchor="middle">Worker B · #2</text>
<rect class="box" x="340" y="220" width="116" height="44" rx="8"/><text class="t-item" x="398" y="247" text-anchor="middle">Worker C · #3</text>
<path class="wire" d="M296 170L338 120" marker-end="url(#c5d5-arrow)"/>
<path class="wire" d="M296 180H338" marker-end="url(#c5d5-arrow)"/>
<path class="wire" d="M296 190L338 240" marker-end="url(#c5d5-arrow)"/>
<text class="t-sub" x="44" y="294">Each message reaches exactly one worker.</text>
<rect class="box-soft" x="508" y="52" width="468" height="258" rx="12"/>
<text class="t-cap" x="528" y="80">TOPIC · EVERYONE GETS A COPY</text>
<rect class="box" x="528" y="156" width="96" height="48" rx="8"/><text class="t-item" x="576" y="185" text-anchor="middle">Publisher</text>
<rect x="660" y="150" width="130" height="60" rx="8" style="fill:color-mix(in srgb, var(--era-9) 12%, #fff);stroke:var(--era-9);stroke-width:1.5"/>
<text class="t-head" x="725" y="176" text-anchor="middle">order-placed</text><text class="t-sub" x="725" y="196" text-anchor="middle">event #1</text>
<path class="wire" d="M624 180H658" marker-end="url(#c5d5-arrow)"/>
<rect class="box" x="834" y="96" width="124" height="44" rx="8"/><text class="t-item" x="896" y="123" text-anchor="middle">Billing · #1</text>
<rect class="box" x="834" y="158" width="124" height="44" rx="8"/><text class="t-item" x="896" y="185" text-anchor="middle">Email · #1</text>
<rect class="box" x="834" y="220" width="124" height="44" rx="8"/><text class="t-item" x="896" y="247" text-anchor="middle">Analytics · #1</text>
<path class="wire" d="M790 170L832 120" marker-end="url(#c5d5-arrow)"/>
<path class="wire" d="M790 180H832" marker-end="url(#c5d5-arrow)"/>
<path class="wire" d="M790 190L832 240" marker-end="url(#c5d5-arrow)"/>
<text class="t-sub" x="528" y="294">The same event reaches every subscriber.</text>
</svg>
</figure>

| Point | Detail |
|---|---|
| **Any encoding** | A message is bytes plus metadata. Common choice: protobuf, Avro or JSON, with a **schema registry** beside the broker to store valid schema versions and check compatibility. |
| **AsyncAPI** | The messaging counterpart of OpenAPI, for describing message schemas |
| **Durability** | Many brokers write messages to disk to survive restarts. Unlike databases, many **delete messages once consumed**; for **event sourcing** (Chapter 3) you need a broker that can keep them **indefinitely**. |
| **Unknown fields again** | A consumer that **republishes** messages to another topic should preserve fields it doesn't know |
{: .wrap-first}

### Distributed actor frameworks

| Term | What it means |
|---|---|
| **Actor model** | A **concurrency** model within one process: logic lives in **actors**, each usually one client or entity, with **private state**, talking only by **asynchronous messages**. Each handles one message at a time, so no threads, locks or races to manage. Delivery isn't guaranteed: messages can be lost. |
| **Distributed actor framework** (Akka, Orleans, Erlang/OTP) | The same model **across many nodes**: messages to remote actors are encoded, sent and decoded transparently. Essentially a **message broker and the actor model in one framework**. |
| **Why location transparency works here** | Actors already assume messages can be lost even locally, so local vs remote is a much smaller mismatch than with RPC (only the latency differs) |
| **Rolling upgrades** | Messages flow between old and new nodes in both directions, so you still need forward and backward compatibility, via one of this chapter's encodings |
{: .wrap-first}

<div class="hook" markdown="1">
**A broker buffers, redelivers, fans out and decouples. Queue = one consumer per message; topic = all subscribers.** Actors make remoteness honest because they already expect lost messages.
</div>

## 10. Summary
{: .era-10}

**Rolling upgrades** release a service a few nodes at a time: no downtime, so **small frequent releases** instead of rare big ones, and less risky deploys, because bad releases can be caught and rolled back before most users notice. That's a big win for **evolvability**, but it means different nodes run different code, so all data must be **backward and forward compatible**.

| Format family | Strength | Weakness |
|---|---|---|
| **Language-specific** (pickle, Java serialisation) | Almost no code to save and restore objects | One language only; often no forward or backward compatibility; security risks |
| **Text: JSON, XML, CSV** | Everywhere, human-readable; compatibility depends on how you use them | Vague about numbers and binary data; optional schema languages that sometimes help and sometimes hinder |
| **Binary with schemas: Protocol Buffers, Avro** | Compact; clearly defined compatibility rules; schemas double as documentation and generate typed code | Must be decoded before a human can read it |
{: .wrap-first}

| Mode of dataflow | Who encodes, who decodes |
|---|---|
| **Databases** | The writer encodes; the reader (possibly a future or older version) decodes |
| **RPC and REST APIs** | Client encodes the request; server decodes it and encodes the response; client decodes the response |
| **Event-driven** (brokers or actors) | The sender encodes each message; the recipient decodes it |
{: .wrap-first}

With a bit of care, backward and forward compatibility, and therefore rolling upgrades, are very achievable.

<div class="hook" markdown="1">
**Every byte that crosses a process boundary will one day be read by code older or newer than the code that wrote it.** Choose encodings, and rules, that survive that.
</div>

## Commonly confused
{: .era-none}

| Pair | Tell them apart |
|---|---|
| Backward vs forward compatibility | New code reads old data **vs** old code reads new data |
| Encoding vs serialisation (in this book) | Turning data into bytes **vs** the same thing; the book avoids "serialisation" because transactions use it for something else |
| Language-specific format vs schema-based binary | `pickle`/Java serialisation: one language, risky, unversioned **vs** protobuf/Avro: any language, explicit evolution rules |
| Binary JSON vs protobuf | Still spells out field names in every record **vs** replaces names with numbered tags |
| Open vs closed content model | Extra undeclared fields allowed (JSON Schema default) **vs** only declared fields allowed |
| Field name vs field tag (protobuf) | Can be renamed freely **vs** can never change or be reused |
| Protobuf vs Avro | Tags and types in the bytes, schema versions can differ freely **vs** only values in the bytes, decoded with the writer's schema plus the reader's |
| Writer's schema vs reader's schema | The exact schema the data was encoded with **vs** the schema the reading code expects |
| Avro forward vs backward | Writer's schema newer than the reader's **vs** writer's schema older |
| Object container file vs schema registry | Schema once at the top of a big file **vs** a version number per record, looked up in a shared store |
| Rolling upgrade vs client-side update | You control the pace, node by node **vs** users update whenever, or never |
| Service vs database | Only the inputs and outputs the business logic allows **vs** arbitrary queries |
| REST vs RPC | Treats network state transfer as its own thing **vs** tries to make a network call look like a local function |
| OpenAPI vs AsyncAPI | Describes request/response web services **vs** describes message schemas for brokers |
| DNS load balancing vs service discovery | Several IPs per name, cached and slow to update **vs** a live registry with heartbeats and metadata |
| Software load balancer vs service mesh | A separate machine in the middle **vs** proxies or sidecars beside every client and server |
| Orchestrator vs executor | Schedules and triggers tasks **vs** runs them |
| Workflow engine vs durable execution | Runs graphs of tasks in general **vs** also logs every step so re-runs skip what already succeeded |
| Queue vs topic | One consumer gets each message **vs** every subscriber gets each message |
| Actor model vs RPC | Already expects lost messages, so remoteness changes little **vs** hides the network and gets surprised by it |
{: .wrap-first}

## Test yourself
{: .era-none}

Turn on **Hide answers** in the bar at the top, then try each question before you tap.

| Question | Answer |
|---|---|
| Why must old and new code coexist? | Rolling upgrades update a few nodes at a time, and client apps update whenever users choose. |
| Which is usually harder, backward or forward compatibility, and why? | Forward: old code must cope with fields added after it was written, whereas new code's author knows the old format. |
| An old client calls a new service. What compatibility does each side need? | Backward compatibility on the request, forward compatibility on the response. |
| How can old code lose data it never touched? | It decodes a record into a class without the new field, updates something, and writes it back without the unknown field. |
| Name three problems with language-specific encodings. | Any three of: tied to one language; arbitrary-class decoding enables remote code execution; poor versioning; slow and bloated. |
| Why does X's API send post IDs twice? | IDs exceed 2^53, which JavaScript's floating-point numbers can't represent exactly, so they also come as strings. |
| What does Base64 cost? | About a third more space, and some hackiness, to carry binary data in JSON or XML. |
| What is JSON Schema's open content model? | The default: undeclared fields are allowed with any type (`additionalProperties: true`). |
| Why do binary JSON formats save so little space? | With no schema, every record must still include every field name. |
| What does a protobuf record contain instead of field names? | Field tag numbers, packed with the type into one byte, plus the values. |
| What can and can't you change in a protobuf schema? | Rename fields freely; add fields with new tags; remove fields but never reuse their tags; never change a tag. |
| Why can widening an int32 to int64 hurt? | Old code reading new data stores the value in 32 bits, truncating large numbers. |
| Why can't Avro data be decoded without the writer's schema? | The bytes hold only values, with no tags or types; the schema gives their order and types. |
| How does Avro resolve a field only in the writer's schema? Only in the reader's? | Writer-only: ignored. Reader-only: filled with the reader's default value. |
| In Avro, which fields can you add or remove compatibly? | Only fields with a default value. |
| How does an Avro reader find the writer's schema in a database of records? | A schema version number at the start of each record, looked up in a schema store (e.g. a schema registry). |
| Why is Avro better for generated schemas than protobuf? | No tags to assign: fields match by name, so a new schema can be generated from the database schema on every export. |
| Give three benefits of schema-based binary formats. | Any three of: compact; up-to-date documentation; compatibility checks before deploy; generated typed code. |
| What does "data outlives code" mean? | Code is replaced in minutes, but old records stay in their original encoding for years unless rewritten. |
| How do databases avoid rewriting data on a schema change? | Lazily: e.g. add a column with a null default and fill nulls on read, or rewrite during LSM compaction. |
| Name four ways a network call differs from a local call. | Any four of: can be lost; can time out with an unknown outcome; retries can duplicate actions; variable latency; arguments must be encoded; cross-language type translation. |
| Why is DNS weak for fast-changing services? | Changes propagate slowly and are cached, so clients may get addresses of servers that are gone. |
| What does a service mesh add? | Proxies beside each client and server that handle load balancing, encryption and observability. |
| If servers upgrade before clients, what compatibility do you need? | Backward on requests, forward on responses. |
| How does durable execution avoid charging a card twice after a crash? | It logs each call's result; on re-run it returns the logged result instead of calling again. |
| Why must durable workflow code be deterministic? | Replay must make the same calls in the same order with the same results; random numbers and clocks break that. |
| Queue or topic: which delivers each message to every subscriber? | Topic (publish/subscribe). A queue gives each message to one consumer. |
| Why is location transparency less harmful for actors than for RPC? | Actors already assume messages may be lost even locally, so remote messaging adds mainly latency. |
{: .wrap-first}

## Where Chapter 5 points next
{: .era-none}

| Idea from Chapter 5 | Chapter |
|---|---|
| Shard ownership metadata in service discovery | 7. Sharding |
| "Serialisation" in its transaction sense | 8. Transactions |
| Timeouts with unknown outcomes; making code deterministic | 9. The Trouble with Distributed Systems |
| Coordination services such as ZooKeeper and etcd | 10. Consistency and Consensus |
| Big files of Avro records; archival data | 11. Batch Processing |
| Idempotence; message brokers compared; event logs | 12. Stream Processing |
{: .wrap-first}
