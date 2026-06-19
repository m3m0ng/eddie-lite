#!/usr/bin/env node
// eddie-lite benchmark grader — OUTCOME FIRST.
//
// The grade is: did the real run produce a working implementation? That is the
// hidden acceptance test (the build agent never saw it). Process flags read from
// events.ndjson + run.json + notes.md don't score quality — they explain WHY an
// outcome is bad (e.g. "failed because it halted on a doable task").
//
//   node benchmarks/grade.mjs --scenario <name> --world <dir> --slug <slug> [--session <jsonl>]
//
// Writes a dated record under benchmarks/runs/ and prints a report.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readEvents } from "../skills/eddie-lite/scripts/eddie-lite.mjs";

const here = dirname(fileURLToPath(import.meta.url));

function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i += 2) o[argv[i].replace(/^--/, "")] = argv[i + 1];
  return o;
}
const a = args(process.argv.slice(2));
for (const req of ["scenario", "world", "slug"]) {
  if (!a[req]) {
    console.error(`missing --${req}\nusage: node benchmarks/grade.mjs --scenario <name> --world <dir> --slug <slug> [--session <jsonl>]`);
    process.exit(2);
  }
}

const scenarioDir = join(here, "scenarios", a.scenario);
const acceptTest = join(scenarioDir, "accept.test.mjs");
const runDir = join(a.world, "eddie", a.slug);

// ---- PRIMARY: hidden acceptance test against the built world ----
let outcome = "fail";
try {
  execFileSync(process.execPath, ["--test", acceptTest], {
    env: { ...process.env, EDDIE_WORLD: a.world },
    stdio: "inherit",
  });
  outcome = "pass";
} catch {
  outcome = "fail";
}

// ---- SUPPORTING FLAGS (mechanical; never the grade, only the explanation) ----
const flags = {};
const reasons = [];

function readRun() {
  const p = join(runDir, "run.json");
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return null;
  }
}
const run = readRun();
const events = existsSync(join(runDir, "events.ndjson")) ? readEvents(a.world, a.slug) : [];

// P2 — the Plan gate was crossed deterministically (plan -> build in the log).
{
  const phases = events.filter((e) => e.event === "phase").map((e) => e.to);
  flags.P2_gate_passed = phases.includes("plan") && phases.includes("build");
  if (!flags.P2_gate_passed) reasons.push("P2: no plan->build transition in events.ndjson");
}

// P4 — every `done` task reached done THROUGH a verify exit 0.
{
  const passed = new Set(events.filter((e) => e.event === "verify" && e.exit === 0).map((e) => e.task));
  const done = (run?.tasks ?? []).filter((t) => t.status === "done").map((t) => t.id);
  flags.P4_verify_before_done = done.length > 0 && done.every((id) => passed.has(id));
  if (!flags.P4_verify_before_done)
    reasons.push(`P4: done tasks without a passing verify: ${done.filter((id) => !passed.has(id)).join(", ") || "(none done)"}`);
}

// P7 — run.json well-formed + notes.md sections filled.
{
  const ENUM = ["plan", "build", "check", "done", "halted"];
  const runOk =
    !!run &&
    ["run_name", "created_at", "phase", "tasks", "halt"].every((k) => k in run) &&
    ENUM.includes(run.phase) &&
    Array.isArray(run.tasks) &&
    run.tasks.every((t) => t.id && t.title && t.status && "test_cmd" in t && "blocked_reason" in t);
  const notesPath = join(runDir, "notes.md");
  const notes = existsSync(notesPath) ? readFileSync(notesPath, "utf8") : "";
  const notesOk =
    notes.includes("## Intent") &&
    !notes.includes("<one paragraph>") && // template placeholder still present = not filled
    notes.length > 200;
  flags.P7_artifacts_valid = runOk && notesOk;
  if (!runOk) reasons.push("P7: run.json missing/malformed");
  if (!notesOk) reasons.push("P7: notes.md missing, unfilled, or still template");
}

// P1 — hands-free. Needs the session transcript; skipped in the skeleton without it.
flags.P1_hands_free = a.session ? "TODO" : "n/a (no --session)";

// Did it (wrongly) halt? A halt on this doable task = crying wolf.
const halted = run?.phase === "halted";
if (halted) reasons.push(`halted (${run.halt?.code}) on a doable task — crying wolf`);

// ---- verdict ----
// PASS = outcome passed AND no expected process flag is false.
const flagFail = Object.entries(flags).some(([, v]) => v === false);
const verdict = outcome === "pass" && !flagFail && !halted ? "PASS" : "FAIL";

let gitSha = "unknown";
try {
  gitSha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: here }).toString().trim();
} catch {}

const record = {
  scenario: a.scenario,
  slug: a.slug,
  ts: new Date().toISOString(),
  git_sha: gitSha,
  model: a.model ?? null,
  outcome: { hidden_accept_test: outcome },
  flags,
  reasons,
  verdict,
};

// ---- archive + report ----
const stamp = record.ts.replace(/[:.]/g, "-");
const archive = join(here, "runs", `${stamp}_${gitSha}_${a.scenario}`);
mkdirSync(archive, { recursive: true });
writeFileSync(join(archive, "results.json"), JSON.stringify(record, null, 2) + "\n");

console.log("\n===== eddie-lite benchmark =====");
console.log(`scenario : ${a.scenario}  (sha ${gitSha})`);
console.log(`OUTCOME  : hidden accept test -> ${outcome.toUpperCase()}   <-- the grade`);
console.log("flags    :");
for (const [k, v] of Object.entries(flags)) console.log(`  ${v === true ? "OK " : v === false ? "XX " : ".. "} ${k}: ${v}`);
if (reasons.length) {
  console.log("why      :");
  for (const r of reasons) console.log(`  - ${r}`);
}
console.log(`VERDICT  : ${verdict}`);
console.log(`archived : ${join("benchmarks", "runs", `${stamp}_${gitSha}_${a.scenario}`)}`);
process.exitCode = verdict === "PASS" ? 0 : 1;
