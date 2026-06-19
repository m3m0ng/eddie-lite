#!/usr/bin/env node
// eddie-lite driver — the "on rails" core.
//
// Owns the mechanical skeleton of a run so the model cannot skip a step,
// forget where it is, or decide pass/fail by vibes. The creative work
// (interview, writing tests, implementing) happens BETWEEN these calls.
//
// Commands:
//   init <slug>                         scaffold eddie/<slug>/run.json (phase=plan)
//   set-tasks <slug>                    read a JSON task array from stdin, store as pending
//   begin-build <slug>                  phase plan -> build (the Plan gate has passed)
//   next <slug>                         print the next action from state
//   verify <slug> <task-id>             run the task's test_cmd; pass/fail from EXIT CODE
//   halt <slug> <task-id> <code> [msg]  trip the escape hatch and stop the loop
//   begin-check <slug>                  phase build -> check
//   finish <slug>                       phase check -> done
//   status <slug>                       human-readable summary
//
// All state lives at <baseDir>/eddie/<slug>/run.json. baseDir defaults to cwd.

import { execSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const HALT_CODES = ["NONE", "INFEASIBLE", "MISSING_DECISION", "TEST_UNWRITABLE"];
const HALTING = new Set(["INFEASIBLE", "MISSING_DECISION", "TEST_UNWRITABLE"]);

const runPath = (baseDir, slug) => join(baseDir, "eddie", slug, "run.json");
const eventsPath = (baseDir, slug) => join(baseDir, "eddie", slug, "events.ndjson");

// Append-only audit log. The grader replays it to prove invariants the final
// run.json can't show on its own — e.g. that every `done` task reached `done`
// THROUGH a verify with exit 0, not by some other path.
function logEvent(baseDir, slug, evt) {
  const p = eventsPath(baseDir, slug);
  mkdirSync(dirname(p), { recursive: true });
  appendFileSync(p, JSON.stringify({ ts: new Date().toISOString(), ...evt }) + "\n");
}

// Replay events.ndjson into the structured records the grader checks.
export function readEvents(baseDir, slug) {
  const p = eventsPath(baseDir, slug);
  if (!existsSync(p)) return [];
  return readFileSync(p, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
}

function load(baseDir, slug) {
  const p = runPath(baseDir, slug);
  if (!existsSync(p)) throw new Error(`no run at ${p} — run 'init ${slug}' first`);
  return JSON.parse(readFileSync(p, "utf8"));
}

function save(baseDir, slug, state) {
  const p = runPath(baseDir, slug);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(state, null, 2) + "\n");
  return state;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function init(baseDir, slug) {
  if (!slug) throw new Error("init requires a run slug");
  const p = runPath(baseDir, slug);
  if (existsSync(p)) throw new Error(`run already exists at ${p} — refusing to clobber`);
  const state = save(baseDir, slug, {
    run_name: slug,
    created_at: today(),
    phase: "plan",
    tasks: [],
    halt: { code: "NONE", task_id: null, detail: "" },
  });
  logEvent(baseDir, slug, { event: "phase", to: "plan" });
  return state;
}

// tasks: [{ id, title, test_cmd, test_name? }]
export function setTasks(baseDir, slug, tasks) {
  const state = load(baseDir, slug);
  if (!Array.isArray(tasks) || tasks.length === 0)
    throw new Error("set-tasks requires a non-empty JSON array");
  const seen = new Set();
  state.tasks = tasks.map((t) => {
    if (!t.id || !t.title) throw new Error("each task needs an id and a title");
    if (seen.has(t.id)) throw new Error(`duplicate task id: ${t.id}`);
    seen.add(t.id);
    return {
      id: String(t.id),
      title: String(t.title),
      status: "pending",
      test_cmd: t.test_cmd ? String(t.test_cmd) : "",
      test_name: t.test_name ? String(t.test_name) : "",
      blocked_reason: "NONE",
    };
  });
  return save(baseDir, slug, state);
}

export function beginBuild(baseDir, slug) {
  const state = load(baseDir, slug);
  if (state.tasks.length === 0) throw new Error("cannot begin build with no tasks — set-tasks first");
  state.phase = "build";
  save(baseDir, slug, state);
  logEvent(baseDir, slug, { event: "phase", to: "build" });
  return state;
}

// Returns a structured next-action. The CLI prints a stable, parseable line.
export function next(baseDir, slug) {
  const state = load(baseDir, slug);
  if (state.phase === "halted")
    return { kind: "HALTED", code: state.halt.code, task_id: state.halt.task_id, detail: state.halt.detail };
  const task = state.tasks.find((t) => t.status === "pending" || t.status === "building");
  if (task) return { kind: "TASK", id: task.id, title: task.title, test_cmd: task.test_cmd };
  return { kind: "ALL_DONE" };
}

export function verify(baseDir, slug, taskId, opts = {}) {
  const state = load(baseDir, slug);
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) throw new Error(`no task ${taskId}`);
  if (!task.test_cmd) throw new Error(`task ${taskId} has no test_cmd — it must be halted as TEST_UNWRITABLE, not verified`);
  let exit = 0;
  try {
    execSync(task.test_cmd, { cwd: baseDir, stdio: opts.quiet ? "ignore" : "inherit" });
  } catch (e) {
    exit = typeof e.status === "number" ? e.status : 1;
  }
  const passed = exit === 0; // exit 0 only
  task.status = passed ? "done" : "building";
  save(baseDir, slug, state);
  logEvent(baseDir, slug, { event: "verify", task: taskId, exit });
  return { passed, taskId };
}

export function halt(baseDir, slug, taskId, code, detail = "") {
  if (!HALTING.has(code))
    throw new Error(`halt code must be one of ${[...HALTING].join(", ")} (got ${code})`);
  const state = load(baseDir, slug);
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) throw new Error(`no task ${taskId}`);
  task.status = "blocked";
  task.blocked_reason = code;
  state.phase = "halted";
  state.halt = { code, task_id: taskId, detail };
  save(baseDir, slug, state);
  logEvent(baseDir, slug, { event: "halt", task: taskId, code });
  return state;
}

export function beginCheck(baseDir, slug) {
  const state = load(baseDir, slug);
  if (state.phase === "halted") throw new Error("run is halted — resolve the blocker before Check");
  state.phase = "check";
  save(baseDir, slug, state);
  logEvent(baseDir, slug, { event: "phase", to: "check" });
  return state;
}

export function finish(baseDir, slug) {
  const state = load(baseDir, slug);
  state.phase = "done";
  save(baseDir, slug, state);
  logEvent(baseDir, slug, { event: "phase", to: "done" });
  return state;
}

export function status(baseDir, slug) {
  const state = load(baseDir, slug);
  const counts = state.tasks.reduce((a, t) => ((a[t.status] = (a[t.status] || 0) + 1), a), {});
  return { phase: state.phase, total: state.tasks.length, counts, halt: state.halt };
}

// ---- CLI ----
function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function main(argv) {
  const [cmd, slug, ...rest] = argv;
  const base = process.env.EDDIE_LITE_BASE || process.cwd();
  switch (cmd) {
    case "init":
      init(base, slug);
      console.log(`initialized eddie/${slug}/run.json (phase=plan)`);
      break;
    case "set-tasks": {
      const tasks = JSON.parse(readStdin());
      const s = setTasks(base, slug, tasks);
      console.log(`stored ${s.tasks.length} task(s) as pending`);
      break;
    }
    case "begin-build":
      beginBuild(base, slug);
      console.log("phase -> build");
      break;
    case "next": {
      const n = next(base, slug);
      if (n.kind === "TASK") console.log(`TASK\t${n.id}\t${n.title}\t${n.test_cmd}`);
      else if (n.kind === "HALTED") console.log(`HALTED\t${n.code}\t${n.task_id}\t${n.detail}`);
      else console.log("ALL_DONE");
      break;
    }
    case "verify": {
      const r = verify(base, slug, rest[0]);
      console.log(r.passed ? `PASS\t${r.taskId}` : `FAIL\t${r.taskId}`);
      process.exitCode = r.passed ? 0 : 1;
      break;
    }
    case "halt": {
      const [taskId, code, ...msg] = rest;
      halt(base, slug, taskId, code, msg.join(" "));
      console.log(`HALTED\t${code}\t${taskId}`);
      break;
    }
    case "begin-check":
      beginCheck(base, slug);
      console.log("phase -> check");
      break;
    case "finish":
      finish(base, slug);
      console.log("phase -> done");
      break;
    case "status":
      console.log(JSON.stringify(status(base, slug), null, 2));
      break;
    default:
      console.error(`unknown command: ${cmd}`);
      console.error("commands: init set-tasks begin-build next verify halt begin-check finish status");
      process.exitCode = 2;
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("eddie-lite.mjs")) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exitCode = 1;
  }
}
