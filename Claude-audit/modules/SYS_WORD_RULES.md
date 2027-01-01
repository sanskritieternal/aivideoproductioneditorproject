# SYS_WORD_RULES

## What it is for

Per-model lists of words to soften, with a review window before sending and writing rules for the script writer.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_WORD_RULES-01 | Review and approve word changes before a picture or clip is sent, one or a whole batch | Fully implemented | KEEP | Nothing is changed without approval and unattended jobs stop. | src/services/wordRulesGate.ts:47-89, src/components/WordReviewHost.tsx:28-89 |
| FT-SYS_WORD_RULES-02 | Give the lists to the writing AI and back them up to a file | Fully implemented | KEEP | Atomic file write and restore when the browser store is empty. | src/services/wordRulesStore.ts:44-92, electron/word-rules.js:18-38 |

## How data moves

- Lists in localStorage and userData/word-rules.json; the film's mode is on the project with a local copy; the gated prompt goes to the model.

## Works well, keep

- Whole-word Unicode matching works with Hindi
- One window at a time

## Missing

- Escape key and focus handling in the review window (read only, not tried)

## Improvements, best first

- Forget Kling part approvals together with the shot approval (wordRulesGate.ts:39 removes only the shot key)
- Say which paid routes are not checked: the gate is called only for storyboard, filming, concept pictures and the two Make pages

## Tests

- wordRules.test.ts covers matching, longest phrase, approval and unattended stop.
