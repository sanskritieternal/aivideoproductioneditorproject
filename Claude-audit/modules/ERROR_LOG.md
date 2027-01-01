# ERROR_LOG

## What it is for

Keeps failed generations on this computer and decides what an uncaught error does.

List recorded problems.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-ERROR_LOG-01 | Record failures with secrets removed, merge repeats, clear the list | Unable to verify | KEEP | Store read; the page and callers not traced. | src/services/errorLog.ts:25 |
| FT-ERROR_LOG-02 | After start, show errors as notices instead of wiping the page | Unable to verify | KEEP | Decision logic read; handler not traced. | src/services/fatalErrorPolicy.ts:25 |
| FT-ERROR_LOG-03 | Search, filter, copy and clear the log | Fully implemented | KEEP | Clear needs two presses. | src/workspaces/ErrorLogWorkspace.tsx |

## How data moves

- Errors in, localStorage (at most 300 entries) out.
- Error log service to screen and clipboard.

## Works well, keep

- Keys and tokens are redacted
- A full drive gets a plain-language message
- Plain search and paging

## Improvements, best first

- None needed from this read

## Tests

- errorLog and fatalErrorPolicy tests exist.
