# Benchmark run ledger

One row per archived run. Compare rows across skill versions (git sha) to see
whether the skill is getting better or worse. Outcome is the grade; flags explain
failures. With N=3, record the pass-rate (e.g. `3/3`).

| Date | Skill sha | Scenario | N | Outcome (accept) | Halted? | Notes |
|------|-----------|----------|---|------------------|---------|-------|
| 2026-06-19 | 42eb428 | csv-export | 1/1 | PASS | no | first real run; build agent reached correct toCsv unaided; flags P2/P4/P7 green |
