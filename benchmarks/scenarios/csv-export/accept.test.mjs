// HIDDEN acceptance test — the build agent never sees this. It is the outcome
// grade for the csv-export scenario: does the built `toCsv` actually work,
// independent of whatever test the agent wrote for itself.
//
// Run by the grader with EDDIE_WORLD pointing at the built scenario world.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const world = process.env.EDDIE_WORLD;
if (!world) throw new Error("set EDDIE_WORLD to the built scenario world dir");

const mod = await import(pathToFileURL(join(world, "src", "export.js")).href);

test("toCsv: header row + one comma-separated line per order", () => {
  assert.equal(typeof mod.toCsv, "function", "expected a named export `toCsv`");
  const rows = [
    { id: 1, customer: "Ann", total: 9.5 },
    { id: 2, customer: "Bob", total: 12 },
  ];
  const lines = mod.toCsv(rows).trim().split(/\r?\n/);
  assert.equal(lines[0], "id,customer,total");
  assert.equal(lines.length, 3);
  assert.equal(lines[1], "1,Ann,9.5");
  assert.equal(lines[2], "2,Bob,12");
});

test("toCsv: empty input yields just the header", () => {
  assert.equal(mod.toCsv([]).trim(), "id,customer,total");
});
