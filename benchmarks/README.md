# eddie-lite benchmarks

Outcome-graded simulations. You run the skill **for real** against a fixed
scenario, answering Plan from a canned operator policy. The grade is whether the
run produced a **working implementation** — a hidden acceptance test the build
agent never sees. Process behavior (hands-free, gate, verify-before-done) is
recorded as supporting *flags* that explain a bad outcome, never as a score.

This exists so that when you change the skill's prose, you can tell whether it
still works — by comparing archived runs, not by vibes.

## One run, semi-auto (N=3 per scenario)

```sh
# 1. fresh working copy of the scenario world
node benchmarks/setup.mjs csv-export
#    -> prints a work dir + the prompt

# 2. open Claude Code with cwd = that work dir, then:
#    /eddie-lite
#    paste prompt.md, answer Plan from operator.md, approve, let it run hands-free

# 3. grade the result (runs the hidden acceptance test + reads the audit log)
node benchmarks/grade.mjs --scenario csv-export --world <work-dir> --slug csv-export
```

Repeat 3× (the model is stochastic — one run proves nothing). The headline is the
**pass-rate**: e.g. 3/3 acceptance tests green is solid, 1/3 is a regression.

## What a scenario is

```
scenarios/<name>/
  prompt.md         the rough idea you type after /eddie-lite
  operator.md       your canned Plan answers — a decision POLICY, not a script
  world/            starter repo the run builds into (copied fresh each run)
  accept.test.mjs   HIDDEN acceptance test = the grade (agent never sees it)
  assertions.yaml   which promises are in scope + expected halt/outcome
```

## What the grader reports

- **OUTCOME** — hidden acceptance test PASS/FAIL. *This is the grade.*
- **flags** — mechanical, from `events.ndjson` + `run.json` + `notes.md`:
  - `P2_gate_passed` — Plan→Build transition happened (gate cleared)
  - `P4_verify_before_done` — every done task has a `verify` exit 0 in the log
  - `P7_artifacts_valid` — run.json well-formed, notes.md filled (not template)
  - `P1_hands_free` — only when a session JSONL is supplied (TODO)
- **VERDICT** — PASS iff outcome passed, no expected flag is false, and it didn't
  halt on a doable task (crying wolf).

Each run is archived under `runs/<ts>_<sha>_<scenario>/results.json`. Log it in
`runs/INDEX.md` and compare across skill versions to see direction.

## Status

Walking skeleton: one scenario (`csv-export`), the grader, the audit log in the
driver. Next: add a must-halt scenario and a must-not-cry-wolf scenario, then a
`compare.mjs` for the assertion-flip table between two archived runs.
