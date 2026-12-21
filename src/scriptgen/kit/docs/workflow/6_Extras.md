# Step 6 — Extras (optional)

Goal: turn a finished project into the material needed to publish it,
without touching the project itself.

Steps 1 to 5 are the main work and always come first. Step 6 runs only
when the brief says `extras:` with something other than `none`, or when
the user asks for an extra by name.

## Rules

1. **Only after a clean check.** Do not start until
   `node tools/check.mjs Projects/<NN_Short_Title>` reports 0 errors for the project.
2. **Read, never write, files 1 to 5.** An extra is built from the
   brief, research, bible, script and shots. If an extra shows that one
   of those is wrong, stop, fix it through its own step, run the checker
   again, then rebuild the extra.
3. **No new facts.** Anything stated in an extra must already be in
   `2_Research.md` as a verified fact, said the way the script says it.
   Nothing from the "Do not claim" list. Disputed points keep their
   wording.
4. **Only sources from the bible.** Any link in an extra must be a row
   in bible §14.
5. **Its own folder.** Extras are written to
   `Projects/<NN_Short_Title>/Extras/`, so the project folder still
   holds exactly the files the app's importer reads.
6. **Timings are calculated.** Any timestamp comes from the shot count
   and `secondsPerShot`, not from a guess. They describe the plan; if
   the edited film runs differently, the timestamps must be redone.
7. **The checker covers extras too.** It checks each extra it finds.
   0 errors is required before an extra is handed over.

## Extras available

| Name in `extras:` | Rules and form | Output file |
|---|---|---|
| `youtube` | `Extras/YouTube_Metadata.md` | `Extras/YouTube_Metadata.md` in the project |
| `instagram` | `Extras/Instagram_caption.md` (rules: the file of that name) | `Extras/Instagram_caption.md` in the project |

## How to do it

1. Read the extra's rules file in `Extras/`.
2. Fill its form from the project files.
3. Run the checker; fix every error.
4. Add a line to `6_Push_Report.md` under "Extras": which were made and
   anything the user must decide by hand.
5. Show the file to the user.

## Adding another extra

Write `Extras/<Name>.md` with the same parts as the YouTube one: what it
is for, the limits it must respect and where they come from, the form,
and what the checker should test. Add a row to the table above. In the app,
the extra is added in Library, Extras, and its check is built from its sections.
