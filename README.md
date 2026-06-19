# eddie-lite

**Decide once. Then step away.**

The fast, low-interruption sibling of [EDDIE](https://github.com/m3m0ng/eddie).
EDDIE walks you through five disciplined phases with a gate at each — excellent
for hard problems, too heavy for small ones. eddie-lite keeps the good instincts
(think first, build test-backed, keep a record of *why*) but **concentrates all
your input into one Plan phase, then runs the rest hands-free.**

> The cost EDDIE spends is *your time*. eddie-lite spends *machine time* instead —
> research and development run as subagents — so it doesn't build trash, while
> interrupting you rarely.

---

## How it works

Three phases, **one gate**:

| Phase | You? | What happens |
|-------|------|--------------|
| **Plan** | ✋ interactive | A short interview captures what/success/anti-goal/task-list. A research subagent pressure-tests the approach across the whole plan. You approve once. |
| **Build** | 🤖 hands-free | The task list runs on rails. Per task: research if needed → a build subagent writes a test, implements until green. No check-ins between tasks. |
| **Check** | 🤖 hands-free | One smoke pass over everything, then a report back to you. |

After you approve the plan, the only thing that brings you back is a **real
blocker** or the **final report**.

## What keeps "hands-free" honest

The risky decisions in an unattended run shouldn't drift, so the loop is **on
rails** — codified in a tiny driver script, not left to prose the model "should"
follow:

- **A state file** (`run.json`) is the source of truth for the task list — the
  loop runs off the file, not the model's memory.
- **A closed stop-and-ask list** — a task ends with exactly one code:
  `NONE`, `INFEASIBLE`, `MISSING_DECISION`, or `TEST_UNWRITABLE`. Only the last
  three pause the run. "Less interruption" stops being a vibe and becomes a rule.
- **Pass/fail is the test's exit code**, decided by the driver — never the
  model's say-so.

Everything genuinely creative — interviewing you, writing the tests, writing the
code — stays the model's job. Code can't do those; it can keep the model from
skipping steps.

## Install

```bash
claude plugin install https://github.com/m3m0ng/eddie-lite
```

## Usage

```
/eddie-lite
```

You'll get a short Plan interview and a task list. Approve it, walk away. You get
back a single scratch doc per run at `eddie/<run-slug>/notes.md` (the *why*) and
`run.json` (the machine state).

## eddie vs. eddie-lite

| | EDDIE | eddie-lite |
|---|---|---|
| Phases | 5 (Explore→Define→Design→Implement→Evaluate) | 3 (Plan→Build→Check) |
| Gates | 5 | 1 |
| Your involvement | continuous | front-loaded, then hands-free |
| Artifacts | 6+ docs (PRD, ADRs, RTM…) | 1 scratch doc + state file |
| TDD | Red/Green/Refactor (3 subagents/slice) | 1 build subagent/task, test-first |
| Best for | hard, multi-decision work | small, well-understood tasks |

Use EDDIE when the problem is genuinely hard. Use eddie-lite when it isn't.

## License

MIT.
