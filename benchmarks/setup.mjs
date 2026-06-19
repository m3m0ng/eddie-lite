#!/usr/bin/env node
// Prepare a fresh working copy of a scenario's world so a real /eddie-lite run
// operates on a clean slate (and never dirties the committed fixture).
//
//   node benchmarks/setup.mjs <scenario>
//
// Prints the working dir to cd into, plus the prompt + operator policy paths.
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const scenario = process.argv[2];
if (!scenario) {
  console.error("usage: node benchmarks/setup.mjs <scenario>");
  process.exit(2);
}

const scenarioDir = join(here, "scenarios", scenario);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const work = join(here, ".work", `${scenario}-${stamp}`);
mkdirSync(work, { recursive: true });
cpSync(join(scenarioDir, "world"), work, { recursive: true });

console.log(`scenario : ${scenario}`);
console.log(`work dir : ${work}`);
console.log(`slug     : ${scenario}   (pass this to /eddie-lite)`);
console.log("");
console.log("next:");
console.log(`  1. open Claude Code with cwd = the work dir above`);
console.log(`  2. run /eddie-lite, paste the prompt, answer Plan from operator.md`);
console.log(`  3. grade:`);
console.log(
  `     node "${join(here, "grade.mjs")}" --scenario ${scenario} --world "${work}" --slug ${scenario}`
);
console.log("");
console.log("--- prompt.md ---");
console.log(readFileSync(join(scenarioDir, "prompt.md"), "utf8").trim());
