<!-- guide: pages | title: ScriptFlow Gen | page: SCRIPTFLOW | summary: Turn a script into scenes, write one video prompt per scene, then film, voice or storyboard them. -->

# ScriptFlow Gen

ScriptFlow Gen splits a script into scenes, each with its own video prompt, ready to film, voice or send on. (Renamed from "ScriptFlow" 2026-12-22, to avoid confusion with the unrelated, separate "ScriptFlow" idea in plan 101's new Script Cue Timeline page.)

## What you can do here
- Paste a script or load one with **Import file**.
- Choose how to split it in **Split into scenes by**, for example by headings, paragraphs, lines, length or dialogue.
- Write prompts with **Write prompts**, or reword them with **Vary wording**.
- Pick a **Prompt template**, or make your own with **Copy & edit** or **New**.
- Edit, move, merge or delete scenes.
- Send the work on: **Film all scenes**, **Assemble rough cut**, **Send to Bulk queue**, **Send to Storyboard**, or **Voice the narration**.
- Copy the prompts or export them as .txt, numbered .txt, .csv or .json.

## Steps
1. Paste your script in the **Script** box.
2. Choose a split mode and press the **Split into scenes** button.
3. On the right, pick a template, the frame shape and the clip length. Add details to **Keep the same in every scene**.
4. Press **Write prompts** and read each scene.
5. Press **Film all scenes** and confirm, or send the scenes to the Bulk queue or the storyboard.
6. Use **Put filmed clips on the Timeline** or **Assemble rough cut**.

## Good to know
- **Film all scenes** is in the bar at the top, and each scene's **Film** button, with a "credits" tag because filming can use account credits. **Split into scenes** is now a quiet button.
- Writing prompts needs a text model set up in Settings.
- Filming on this page needs VEO Studio or another custom video endpoint connected in Settings. It can use account credits, and the app asks first.
- **Assemble rough cut** can make missing narration. Paid voices use provider credits.
- **Clear scenes** keeps the script.
- **Import file** takes Word (.docx), PDF, EPUB and text files. A file with several chapters and more than 4,000 words asks which chapters to load. A PDF set in two columns is read one column after the other. Numbered footnotes move to the end under **Footnotes**. In EPUB and Word files a table row becomes one line with "; " between the cells, poetry keeps its stanzas, and the contents page, list of illustrations and Project Gutenberg header pages are left out (the import says which chapters). Check the text before you split it.
- **Import file** also takes a spreadsheet (.csv) or a JSON list of scenes, and a Fountain screenplay (.fountain). These come in as ready-made scenes and replace the scene list, so they skip the split step. A CSV needs a first row that names the columns: use narration, text, description or dialogue for the words, and slugline, speaker, mood or prompt where you have them (the file that **Export** writes reads back in). A message names the columns it read and the ones it left out, such as a duration. A Fountain file gives one scene for each action paragraph and each speech, with the heading as the slugline, the speaker, and the bracket line under a name as the mood.
- Writing and filming go on when you open another page, and the results are on the scenes when you come back. Each project has its own scenes.

Your scripts and scenes are saved with the project, so each project has its own.

The Kids cartoon template follows the tone of each segment when writing the action.
