<!-- guide: pages | title: Auteur Script Studio | page: AUTEUR_SCRIPT_STUDIO | summary: Write a script in simple text, change it in place, check a clip against it and export it. -->

# Auteur Script Studio

Auteur Script Studio is a script editor for a small text format called "Auteur Script". The script has sections like `[INTENT]` and `[EXECUTION]`, beats (`S1`, `S2` ...) and short tags for camera, speech, sound and music. The page shows the same text in several forms.

## The format, in short
- A line with only `[WORD]` or `[WORD WORD]`, like `[INTENT]` or `[CONTINUITY PROTOCOL]`, starts a new section.
- In `[EXECUTION]`, each line is a beat. A line that starts with `->` is a step inside the beat above it.
- Tags you can write in a beat or step: `[CAM 01]` for a camera, `Name says (tone) {the words}` for speech, `<a sound>` for a sound effect, `(music)` for music, and `[[on-screen: text]]` for text on the screen. Names can be in Hindi or any other script.

## The seven views
- **Live**: change the script in place. The sections are on the left, the beats on the right. What you change here is the same text that Source shows; nothing is stored twice.
  - **Enter** cuts a line and starts a new step. Typing `->` does the same. **Shift + Enter** starts a new beat.
  - **Backspace** at the start of a line joins it to the line before.
  - Move a beat or step with the arrows beside it, with **Alt + arrow up or down**, or drag it by the dots. A beat takes its steps with it.
  - **Undo** and **Redo** work for changes made in Live. **Esc** throws away the words you are typing.
  - A change that would break the format is not made, and the page tells you why.
- **Graph**: one box for each beat, with its cameras. Only for reading.
- **Timeline**: one coloured strip for each beat. Only for reading.
- **Source**: the whole script as plain text, with find and replace, a **Format** button, and lists of mistakes (Lint) and softer notes (Audit). Click a note to go to its line. The AI co-writer is at the bottom.
- **Export**: make a text to use somewhere else (see below).
- **Eval**: check a clip against the script (see below).
- **Branches**: keep more than one version of the script (see below).

## AI co-writer and change cards
Write what should change and press **Ask for changes**. The price and the text model are shown beside the button. The model may ask you up to three short questions first; it asks only once.

The answer comes as **change cards**. Each card shows the words before and after. Press **Accept** or **Refuse** on each one. Your script changes only when you accept a card. If you changed that part of the script yourself in the meantime, the card is not used and the page says so. Cards that wait are saved with the project. Before the first accepted card the page keeps a safety copy in Version History.

**Write a new script from a short text** works in the same way: the draft comes as cards too.

## Export and your own recipes
Three recipes are ready: **Shot list**, **Split by type** and **In order of time**. With **New recipe** you make your own: choose what goes in, the order, and if you want one text for each beat. Each text shows its number of words and an estimate of its tokens.

Choose a video model under **Rewrite for** and press **Make and rewrite** to let the text model write the text in the way that model likes. This costs one text question. It changes only the exported text, never your script.

**Save recipe** keeps the recipe in the project. **Save as a file** and **Open a recipe file** share a recipe with other people.

## Eval: check a clip
Load a clip from your computer or from an address, choose the beats it should show, and press **Check this clip**. A Gemini model watches it. This needs a Gemini key, and the price is shown beside the button.

The result is a grid: one row for each kind (action, camera, speech, sound effects, music, text on screen) and one column for each beat. A cell says **Done**, **Partly**, **Missing** or **Not checked**. Click a cell to read the note. The model can be wrong, so you can correct a cell yourself.

The last 20 results stay in the project. Choose a second one under **Compare with** to see what became better or worse.

## Branches
A branch is a second version of the script, for example a dark ending. **Copy to a new branch** makes one and opens it. **Open** changes to another branch; the text of each one is kept. Below the list you see two branches side by side. **Take changes as cards** brings the differences over as change cards, so you choose each one.

## Library and Version History
**Library** saves the script under a name, with a folder and tags if you like. Loading a saved script puts a copy of the present one in Version History first.

**Version History** keeps copies: automatic ones while you work (the newest 30), your own milestones, and safety copies before big changes. **Restore** brings one back, and **Diff vs current** counts the different lines.
