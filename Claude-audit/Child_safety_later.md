# Character age detection in the December 2026 audit

This note records the original audit finding and proposed fix. The owner removed the follow-up task.

## The gap (F-0084, P1, tested on the real function)

If a child's age is typed only in the Age field, the app can ask for that child to be drawn in underwear or swimwear. The check reads words in the description and ignores the Age field. It happens with the picture mode on Auto.

Code: `src/workspaces/project-hub/referencePrompts.ts`, near line 123.

Until it is fixed, also write the child's age in words in the character's description, and look at the picture mode before you make pictures. (This has not been tried.)

## Original proposal (WP-01)

1. Read the Age field first. Ignore ages found in the backstory.
2. When the age is unknown or unclear, use the clothed outfit mode.
3. Take "kind" off the child word list, or use it only for German text.
4. Check that the single button, batches and agent all reach this rule (see F-0407).

Proposed tests, in a new `referencePrompts.test.ts`: age only in the Age field; Hindi and English cases; "a kind baker in his fifties".

The proposed acceptance criterion was that no route can send the base-layer wording for a character who is a child or of unknown age.

Full text: [11_Work_packages.md](11_Work_packages.md) and [data/backlog.json](data/backlog.json).
