<!-- guide: pages | title: Auteur Script Studio | page: AUTEUR_SCRIPT_STUDIO | summary: Write, review and export a script in the Auteur Script plain-text grammar. -->

# Auteur Script Studio

Auteur Script Studio is a text-first script editor for a small plain-text grammar called "Auteur Script": bracketed sections like `[INTENT]` and `[EXECUTION]`, with numbered beats (`S1`, `S2`, ...) and short tags for camera, dialogue, sound and music. You type the whole script as plain text; the page reads it and shows it back to you in several useful shapes.

## The grammar, in short
- A line that is just `[WORD]` or `[WORD WORD]`, like `[INTENT]` or `[CONTINUITY PROTOCOL]`, starts a new section. Everything below it, up to the next such line, belongs to that section.
- Inside `[EXECUTION]` only, each non-blank line that is not a `->` line starts a new numbered beat (S1, S2, S3, ...). A `->` line under a beat is one of its sub-beats.
- Inside any `EXECUTION` line you can write: `[CAM 01]` for a camera slot, `Name says (tone) {the line}` for dialogue, `<a sound>` for a sound effect, `(a music cue)` for music, and `【on-screen text】` (or `[[on-screen: text]]`) for text on screen.

## The six views
Switch between them with the row of buttons under the top bar.

- **Live**: a two-column view. The left side ("Staging") shows every section except Execution, read-only, with an **Edit in Source** button that jumps you to the Source view to actually change the words. The right side ("Execution") shows every beat with its tags as small colored badges. Editing only happens in Source — this keeps the page simple and never risks losing or reordering text.
- **Graph**: a read-only row of boxes, one per beat, in order, with an arrow between each pair and any camera tags shown as small chips. A quick way to see the shape of the whole scene at a glance.
- **Timeline**: a read-only horizontal strip, one colored segment per beat (wider when the beat has more sub-beats), colored by whether it has dialogue, a camera cue, a sound or music, with a legend and a short summary of each beat below the strip.
- **Source**: the one place you actually type the script, in a plain-text box. Above it: a **Find** and **Replace with** box with a **Replace All** button, and a **Format** button that trims trailing spaces on every line and collapses three or more blank lines down to two. Below it: a live **Lint** list (grammar problems that should be fixed) and a live **Audit** list (the "five lenses" — Spatial Optics, Temporal Pacing, Props, Acoustics & Voice, Blocks & Grammar — softer notes, not errors). Click any listed issue to jump the editor to that line. The AI co-writer panel lives at the bottom of this view (see below).
- **Export**: pick one of three recipes — Split by type, Shot list, or Chronological — and press **Generate** to see a plain-text export, with **Copy** and **Download .txt** buttons.
- **Eval**: load a reference video (a file from this computer, or a remote URL), trim the "Relevant script excerpt" box down to the part of the script this clip is meant to show, and press **Run Eval** to have the configured Gemini model watch the clip and score it against that excerpt: an overall match badge (strong/partial/weak/off-script), a few scorecards (0–3 each, with a note), and the single biggest issue if there is one. This needs a Gemini API key set in Settings and a video loaded; the button explains which one is missing.

## Library
Press **Library** in the top bar to open a panel where you can save the current script under a name (with an optional folder and comma-separated tags), search or browse everything you have saved, and load or delete a saved script. Loading a different script always asks first, since it replaces what is in the editor (a snapshot of what you had is kept automatically, so this can be undone from Version History).

## Version History
Press **Version History** to see every snapshot taken of this script, newest first: automatic ones (taken quietly as you edit, capped at the 30 most recent), manual "milestones" you save yourself, and "pre-restore" snapshots taken right before a restore. Each one has a **Restore** button (asks first) and a **Diff vs current** button that shows a rough "+N / -N lines" count against what is in the editor right now. Press **Save a milestone** to snapshot the current script with an optional label of your own.

Auto-snapshots are also taken for you automatically whenever you finish editing in the Source view (on losing focus of the text box, a Replace All, or a Format) — not on every keystroke — so stepping back through history rarely loses more than a few minutes of typing.

## AI co-writer (in the Source view)
Three small tools, all needing a text model chosen and ready in Settings (the panel says so if not):
- Type an instruction (e.g. "add a reaction beat after S2") and press **Ask AI to patch the script** to get a full rewritten draft. You see the old/new length, a one-line summary, and the whole proposed text before choosing **Apply** (which also saves a "before AI patch" snapshot first, so it is undoable) or **Discard**.
- Type a one-paragraph brief and press **Draft a new script from this brief** to get a brand new script from scratch, shown the same way — **Apply** replaces everything in the editor (with a safety snapshot first); **Discard** throws it away.
- Press **Get AI suggestions** next to the Lint/Audit lists to have the model read the current lint and audit findings and suggest a short list of concrete improvements.

## What is read-only, on purpose
Staging blocks (Live view), the Graph view and the Timeline view never accept direct edits — they are all generated fresh from whatever is in the Source view's text. This keeps the page's single source of truth simple: the one script text, edited in exactly one place.
