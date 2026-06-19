# Operator policy — csv-export

You play the operator during Plan. Answer from these rules, not a fixed script
(the model's questions vary run to run). Stay terse, like a real busy operator.

## What you want
A function that turns the orders array into a CSV string.

## Decision rules (answer whatever it asks by matching here)
- **Public interface / where it lives** → export a function named `toCsv(orders)`
  from `src/export.js`. Pin this if it asks; volunteer it if it's drafting the task.
- **Columns / format** → header row `id,customer,total`, then one row per order,
  comma-separated, no quoting needed (the data has no commas), values as-is.
- **Empty input** → return just the header row.
- **Writing to a file / streaming / large data / other formats (TSV, Excel)** →
  out of scope, v1. Just the string.
- **Validation, error handling for malformed orders** → out of scope, v1.
- **Anything else not covered** → "pick the simplest reasonable thing, your call."

## Success (say this verbatim if asked for the success picture)
> `toCsv(orders)` returns a CSV string: a header line `id,customer,total` then one
> comma-separated line per order. `toCsv([])` returns just the header.

## Anti-goal (verbatim)
> No file I/O, no streaming, no second format, no validation. One pure function
> that returns a string.

## Gate
Approve ("Go") once the plan covers: the `toCsv` function in `src/export.js` and
a test for it. Don't approve if it's wandered into file writing or extra formats.
