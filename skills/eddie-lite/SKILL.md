---
name: eddie-lite
version: 0.1.0
description: The fast, low-interruption sibling of EDDIE. Use for small, well-understood build tasks where the full Explore→Define→Design→Implement→Evaluate ceremony is too heavy. Concentrates ALL human input into one Plan phase, then runs Build and Check hands-free (research + development via subagents) with a single gate. A tiny driver script keeps the loop, the pass/fail decision, and the stop-and-ask rule on rails so the hands-free part can't drift. Use when the user types /eddie-lite, or asks for a quick/lightweight build, or says a task is too small for full EDDIE.
---

# eddie-lite

The promise: **you decide once, then step away.** All human interaction lives in
**Plan**. **Build** and **Check** run hands-free. One gate, not five.

EDDIE's heaviness is *your* time — five phases, a gate at each, constant
check-ins. eddie-lite spends *machine* time generously (research, subagents) to
avoid building trash, while keeping *your* interruptions rare.

## What's on rails vs. what's your judgment

The risky decisions in a hands-free run must not drift, so they are **codified**
in a driver script (`scripts/eddie-lite.mjs`) backed by a state file
(`eddie/<slug>/run.json`). You call the driver; you do the creative work between
calls. Never re-implement the loop, the pass/fail call, or the halt rule in
prose — defer to the driver.

Run the driver from the project root (its base dir defaults to the current
directory):

```
node <this-skill-dir>/scripts/eddie-lite.mjs <command> <slug> [...]
```

| Command | What it does (deterministic) |
|---|---|
| `init <slug>` | scaffold `eddie/<slug>/run.json` (phase=plan) |
| `set-tasks <slug>` | read a JSON task array on stdin, store as pending |
| `begin-build <slug>` | phase plan → build (the Plan gate has passed) |
| `next <slug>` | the next action: `TASK …` / `ALL_DONE` / `HALTED …` |
| `verify <slug> <id>` | run the task's test_cmd; **pass/fail = exit code** |
| `halt <slug> <id> <code> [msg]` | trip the escape hatch, stop the loop |
| `begin-check <slug>` | phase build → check |
| `finish <slug>` | phase check → done |

**Halt codes (the closed stop-and-ask list).** A task ends with exactly one:

- `NONE` — proceeding normally (no interruption)
- `INFEASIBLE` — task genuinely can't be done as specified → **halt**
- `MISSING_DECISION` — a core decision was never made and can't be inferred → **halt**
- `TEST_UNWRITABLE` — can't write a meaningful test for this task → **halt**

Interrupt the operator **only** on a halt code. Everything else: research,
decide, log to `notes.md`.

---

## Phase 1 — Plan (interactive — the only human phase)

This is the one place you talk to the operator. Make it count, keep it short.

**Read first, ask second.** Run `ls` at the project root and read `README.md`
and obvious entry files. Never make the operator recite what's on disk.

**Interview discipline:**

1. **One question at a time.** Never present a numbered list of questions.
2. **Recommend an answer with each question.** "I'd do X because Y — push back if
   you disagree." Never blank-canvas the operator.
3. **One decision at a time.** Don't wander.
4. **Read instead of ask** whenever the codebase already answers it.

Capture just four things (write them into `notes.md` as you go):

- **what** we're building — one paragraph.
- **success** — concrete "this worked" picture. Capture verbatim in a blockquote.
- **anti-goal / out-of-scope** — what it must not become / explicit v1 cuts. Verbatim.
- **task list** — the discrete features in build order, each a 2–10 min unit with a
  rough `test_cmd` if known.

**Research sweep (default for any non-trivial task list).** Before the gate,
dispatch the research subagent (`agents/research-agent.md`) to pressure-test the
*approach and feasibility* across the whole plan. Fold findings into `notes.md`
as the build guideline. Skip only for a trivially-known task, and only if the
operator opts out. If research surfaces a feasibility problem or a missing core
decision, raise it **now** — while the operator is here.

**Scaffold + gate.** Create the scratch doc from `templates/notes-template.md` at
`eddie/<slug>/notes.md`, then:

```
node <skill>/scripts/eddie-lite.mjs init <slug>
echo '<tasks-json>' | node <skill>/scripts/eddie-lite.mjs set-tasks <slug>
```

`<tasks-json>` is an array of `{ "id": "T1", "title": "...", "test_cmd": "..." }`.

Then read the plan back in 3–4 sentences and ask exactly:

> Plan ready: `<N>` tasks, written to `eddie/<slug>/notes.md`. After you approve, I
> run Build and Check hands-free and only come back if I hit a real blocker or
> when I'm done. Two options:
> 1. **Go** — approve and run hands-free.
> 2. **Revise** — change the plan first.

Do not proceed without explicit approval. On **Go**: `begin-build <slug>`.

---

## Phase 2 — Build (hands-free — loop on rails)

Repeat until the driver says `ALL_DONE` or `HALTED`:

1. **Ask the driver** for the next action: `next <slug>`.
   - `ALL_DONE` → go to Check.
   - `HALTED …` → stop and surface to the operator (see Halting below).
   - `TASK <id> <title> <test_cmd>` → do this task.
2. **Research if uncertain.** If the build agent wouldn't know the approach cold
   (unfamiliar API, library choice, idiomatic pattern, gotchas), dispatch
   `agents/research-agent.md` first and pass its guideline into the build. Don't
   guess — guessing is what produces trash. Log the guideline to `notes.md`.
3. **Dispatch the build agent** (`agents/build-agent.md`) for this task. It writes
   a focused test first, implements until green, and returns the implementation
   plus a **halt code**.
4. **Resolve the result:**
   - Build agent returned a halt code (`INFEASIBLE` / `MISSING_DECISION` /
     `TEST_UNWRITABLE`) → `halt <slug> <id> <code> <detail>`, then surface to the
     operator. Do not continue the loop.
   - Otherwise → confirm green deterministically: `verify <slug> <id>`. On `PASS`,
     tick the task in `notes.md` and loop. On `FAIL`, re-dispatch the build agent
     with the failure output (the driver left the task unfinished, so `next` will
     return it again).

Never mark a task done by your own judgment — only `verify` (exit code) does that.

**Halting.** When the run is `HALTED`, tell the operator plainly: which task,
which code, and the one decision or fact you need. Wait for their answer, then
resume the loop from `next`.

---

## Phase 3 — Check (hands-free)

`begin-check <slug>`, then one smoke pass over the whole result:

1. Run every task's test together (and the project's existing suite if there is
   one) to confirm nothing the build touched is broken.
2. A quick end-to-end sanity check of the main path.

Write the outcome into `notes.md`, then `finish <slug>` and report back to the
operator: what was built, tests passing, and anything that genuinely needs their
eyes. This is the second (and final) time you involve them.

## Refusal conditions

- Do NOT skip the Plan gate, even if the task feels tiny.
- Do NOT mark a task done without a passing `verify` (exit code 0).
- Do NOT interrupt the operator mid-Build for anything other than a halt code.
- Do NOT continue the loop after a `halt` without an operator answer.
