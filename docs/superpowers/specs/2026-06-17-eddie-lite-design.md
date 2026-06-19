# eddie-lite — design

**Date:** 2026-06-17
**Status:** Approved (design), pending implementation plan
**Repo:** this folder (a duplicate of EDDIE that becomes the standalone `eddie-lite` plugin)

---

## Problem

EDDIE (Explore → Define → Design → Implement → Evaluate) is excellent for hard
problems but too slow for small ones. The cost is not compute — it is **the
operator's time**. EDDIE spends it across five phases, a hard gate at each, a
two-pass interrogation in Explore, and constant approval checkpoints. For a
small task, answering all of that and clicking through every gate is more work
than the task itself.

## Goal

A standalone, much lighter plugin — `eddie-lite` — that keeps EDDIE's good
instincts (front-loaded thinking, test-backed building, a durable record of
*why*) but **concentrates all human interaction into one phase and runs the
rest hands-free.**

Non-goal: replacing EDDIE. EDDIE stays the right tool for genuinely hard,
multi-decision work. eddie-lite is the fast path for small, well-understood
tasks.

## Core principle — decide once, then hands-free

The weight of EDDIE is interruption. eddie-lite inverts the human/machine split:

- **You decide once, up front (Plan).** All human input is concentrated here.
- **The machine executes hands-free (Build → Check).** Research and development
  run as subagents with no approval gates until the very end.

**One gate total** (after Plan), versus EDDIE's five.

## The three phases

### 1. Plan — interactive (the only human phase)

- Read project context first (`ls`, `README.md`, top-level folders) so the
  operator never has to recite what is already on disk.
- Lightweight intent capture, **one question at a time**, keeping EDDIE's
  "recommend-an-answer, invite pushback" discipline but trimmed. Slots:
  - **what** we are building (one-paragraph synthesis)
  - **success criterion** — concrete "this worked" picture (captured verbatim)
  - **anti-goal / out-of-scope** — what it must not become / explicit v1 cuts
    (captured verbatim)
  - **task list** — the discrete features to build, in build order
- **Research sweep (by default for any non-trivial task list).** Before the
  gate, spawn the research subagent to pressure-test the *approach and
  feasibility* across the plan — not only tasks the operator flagged. Findings
  shape the task list and are written into `notes.md` as the build guideline.
  Any feasibility problem or missing core decision surfaces **here**, while the
  operator is still present. Skip the sweep only for a trivially-known task
  (the operator may opt out explicitly).
- **Cut from EDDIE:** EARS / Given-When-Then acceptance criteria, RTM, ADR
  decision blocks, project-type classification (6 types), two-pass
  interrogation, market-research-as-a-gate.
- Output: the scratch doc (below) populated with intent + task list + approach.
- **This is the gate.** Read the plan back, ask for approval. On approval, the
  operator can step away — everything after this is hands-free.

### 2. Build — hands-free (subagent-driven, loop on rails)

- The loop is driven by the **driver script** (`scripts/eddie-lite.mjs`), not the
  model's memory: `next` returns the next `pending` task (or `ALL_DONE`/`HALTED`),
  the model does the creative work, then `verify`/`halt` advances state.
- Per task, dispatch a **build subagent** (`agents/build-agent.md`) that:
  1. writes a focused **test for that feature** (test-first),
  2. implements until the test passes,
  3. returns the implementation + a **halt code** (`NONE` on success, or one of
     the three halt codes — see Codified layer).
- Pass/fail is decided by `verify <task-id>` from the **test command's exit
  code**, never the model's say-so. A returned halt code stops the loop and
  surfaces that one item to the operator.
- **Research first, don't guess.** When a task is even mildly uncertain (an
  unfamiliar API, library choice, idiomatic pattern, gotchas), the default is to
  dispatch the **research subagent** (`agents/research-agent.md`) *before*
  implementing, feed its guideline to the build agent, and log it to `notes.md`.
  Guessing is what produces trash; research is cheap and silent. Skip research
  only when the build agent already knows the approach cold.
- After each task, the main session runs the test to confirm green and updates
  the scratch doc's checklist (task ✓, test name).
- **Cut from EDDIE:** the 3-subagent Red/Green/Refactor isolation cycle, the
  walking-skeleton requirement, vertical-slice bucketing ceremony, per-slice
  integration tests, re-grounding self-check subagents, model-assignment matrix.
  Build keeps test-first discipline; it drops the isolation overhead.

### 3. Check — hands-free

- One **smoke pass** over the whole result:
  - run all accumulated tests,
  - a quick end-to-end sanity check that nothing the build touched is broken.
- Report back to the operator: what was built, tests passing, and anything that
  genuinely needs human eyes.
- **Cut from EDDIE:** E2E suite authoring, LLM-judge rubric, project-wide
  cross-run regression matrix, RTM aggregation.

## Research policy — generous machine time, rare human interruption

The operator's stated cost is *their time*, not compute. So eddie-lite spends
machine time on research **generously** to avoid building trash, while keeping
human interruptions **rare**. Research has three trigger points:

| When | Trigger | Human involved? |
|---|---|---|
| **Plan** | Default sweep on any non-trivial task list | Yes — already present; approach + any blocker surface before the gate |
| **Build** | A task is even mildly uncertain | No — research → guideline → implement, logged to `notes.md` |
| **Build** | A *genuine* blocker (infeasible / missing core decision) | Halt + surface that one thing (escape hatch, not a routine gate) |

**The escape hatch.** Hands-free must never mean "silently build something
broken." If a research or build step hits a genuine feasibility-killer, or a
core decision that was never made and cannot be inferred, the run **halts and
surfaces that one item** instead of guessing. The bar is deliberately high: the
failure mode to avoid is the agent crying wolf and turning hands-free back into
babysitting. Research informs the build silently; it interrupts the operator
**only** for a feasibility-killer or a truly missing core decision. Everything
else: research, decide, log. The build agent reuses EDDIE's `BLOCKED` return
convention for this.

## Artifacts — one scratch doc

A single `eddie/<run-slug>/notes.md` (reusing EDDIE's already-gitignored `eddie/`
folder), from `templates/notes-template.md`. It holds:

- intent (what / success / anti-goal),
- the approved task list,
- key decisions made during the run,
- a live task + test checklist updated as Build progresses,
- the final Check summary.

It survives multi-week gaps without EDDIE's six-file ceremony. No
`.eddie-config.json`, no `index.md`, no `rtm.md`, no separate `interview.md` /
`prd.md` / `architecture-design.md` / `tasks.md`.

## Codified layer — what's "on rails" vs. prose

Prose instructions have wiggle room, and the riskiest decisions in a hands-free
run are exactly the ones that must not drift. So eddie-lite splits into three
layers: the few high-stakes control/decision points are **codified** (a state
file + a closed enum + a tiny driver script); everything creative stays prose.

**Principle:** codify control flow and decision gates only. Never try to codify
the creative work (interviewing, writing tests, implementing). Over-reaching
rebuilds the heaviness we are fleeing.

### 1. The task checklist — a state file (`run.json`)

Source of truth for the loop, so the model works off the file, not its memory.

```json
{
  "run_name": "add-csv-export",
  "created_at": "2026-06-17",
  "phase": "build",                  // plan | build | check | done | halted
  "tasks": [
    {
      "id": "T1",
      "title": "CSV serializer",
      "status": "done",              // pending | researching | building | done | blocked
      "test_cmd": "npm test -- serializer",
      "test_name": "serializer.test.js",
      "blocked_reason": "NONE"
    }
  ],
  "halt": { "code": "NONE", "task_id": null, "detail": "" }
}
```

### 2. The stop-and-ask rule — a closed halt-code enum

The build agent MUST return exactly one code. This is what makes "less
interruption" *precise* — interrupt-the-human is an enum lookup, not judgment.

| Code | Meaning | Interrupts operator? |
|---|---|---|
| `NONE` | proceeding normally | no |
| `INFEASIBLE` | task genuinely can't be done as specified | **yes — halt** |
| `MISSING_DECISION` | a core decision was never made and can't be inferred | **yes — halt** |
| `TEST_UNWRITABLE` | cannot write a meaningful test for this task | **yes — halt** |

Only the three halt codes pause the run. Everything else: research, decide, log.

### 3. The build loop — a tiny driver script

A single dependency-free **Node** script (`scripts/eddie-lite.mjs`; Node is the
portable choice for a Claude Code plugin) owns the mechanical skeleton so the
model can't skip a step or wander:

- `init <run-name> <notes-path>` — scaffold the run folder + `run.json`.
- `next` — print the next action from state: first `pending` task, or
  `ALL_DONE` → Check, or `HALTED` → surface to operator.
- `verify <task-id>` — run that task's `test_cmd`, set status from the **exit
  code** (green only if exit 0), write back to `run.json`. Pass/fail is never the
  model's say-so.
- `halt <task-id> <code> <detail>` — record a halt code and stop the loop.

The `SKILL.md` prose calls these commands; the *creative* work (the interview,
writing the test, the implementation) happens between calls. The loop, the gate,
and the interrupt rule are enforced by the script, not suggested by prose.

### What stays prose

The Plan interview, designing each test, and writing each implementation. No
schema or script can do these — they are the model's actual job.

## Structure — one skill, not a meta-skill

eddie-lite is **a single skill**, not an orchestrator + three sub-skills.

Rationale:

- EDDIE's orchestrator earns its keep because it has real routing decisions
  (6 project types, stop/resume across 5 gates, run switching). eddie-lite is
  **linear with exactly one gate** — Plan → approve → Build → Check, always in
  that order, usually in one sitting. An orchestrator there is machinery with no
  job.
- The context-economy benefit of splitting (lazy-loading per phase) is already
  achieved a different way: the heavy instruction text lives in the **subagents**
  (`build-agent.md`, `research-agent.md`), which are separate files loaded only
  when spawned. The always-loaded `SKILL.md` stays small — full Plan logic plus
  a thin "dispatch and collect" loop for Build/Check.
- Splitting would re-import EDDIE's worst maintenance cost — the
  `SHARED-CANONICAL` interview block kept byte-identical across four skill files.

### File layout

```
skills/eddie-lite/
  SKILL.md                  Plan (full interactive) + thin Build loop + Check, linear
  agents/
    build-agent.md          writes test + implements one task; returns a halt code
    research-agent.md       on-demand market/technical lookup
  scripts/
    eddie-lite.mjs          driver: init | next | verify | halt (owns the loop)
  schemas/
    run.schema.json         shape of run.json (the task checklist state file)
  templates/
    notes-template.md       the single human-readable scratch doc
```

`run.json` lives per run at `eddie/<run-slug>/run.json` (machine state);
`notes.md` is its human-readable companion (intent, decisions, narrative).

Plugin manifest changes:

- `.claude-plugin/plugin.json` — name/description → `eddie-lite`.
- `.claude-plugin/marketplace.json` — plugin entry → `eddie-lite`.
- `README.md` — rewritten for the lite story (decide once, then hands-free).

The existing `skills/eddie*`, `docs/0*-*.md`, `eddie/`, and EDDIE templates are
removed or replaced as part of the cutover (this folder is a throwaway duplicate,
so deletion is safe).

### When this decision would reverse

If the operator later wants to run Build standalone on a hand-written plan, or
if Plan grows large enough to deserve its own file, split it out then. Going
from one skill to three is a clean refactor; collapsing an over-engineered
meta-skill is the painful direction — which is the whole reason this project
exists.

## What is kept vs. cut (summary)

| EDDIE | eddie-lite |
|---|---|
| 5 phases | 3 phases (Plan / Build / Check) |
| 5 hard gates | 1 gate (after Plan) |
| Two-pass interview + slot ceremony | One lightweight interactive intent capture |
| EARS / GWT, RTM, ADR blocks | Dropped — folded into plain scratch notes |
| 6 project-type classification | Dropped |
| 6+ markdown artifacts | 1 scratch doc (`notes.md`) |
| Red/Green/Refactor (3 subagents/slice) | 1 build subagent/task, test-first |
| Market research as a mid-Explore gate | Research generous + silent; interrupts only on a real blocker |
| Walking skeleton + vertical-slice buckets | Plain ordered task list |
| Per-slice integration + E2E + LLM-judge + cross-run regression | One final smoke pass |
| Orchestrator + 5 phase skills | One skill + 2 on-demand agent files |

## Open questions

None blocking. Implementation plan will sequence: (1) `run.schema.json` +
`eddie-lite.mjs` driver (the on-rails core, testable on its own), (2) manifest +
README, (3) `SKILL.md` wiring the driver into the Plan/Build/Check prose, (4)
`build-agent.md` (returns a halt code) + `research-agent.md`, (5)
`notes-template.md`, (6) remove dead EDDIE files.

The driver script is itself small enough to unit-test, which is fitting: the
piece we rely on to keep the model honest should not itself be unverified prose.
