<!-- guide: pages | title: Library | page: SCRIPT_GEN_LIBRARY | summary: Manage the niches, structures, styles, presets, music styles and extras the Script Generator uses, and make the generator kit. -->

# Library

This Library holds the rules the Script Generator works from. It sits under Script Generator in the sidebar and is shown in Standard and Pro modes.

## What you can do here
- Browse and edit "Niches", "Structures" and "Visual styles".
- Create new niches, structures, styles, music styles and extras. The Library comes with ready-made extras for TikTok, Instagram Reels, YouTube Shorts, Facebook, X, LinkedIn, Threads, Pinterest, a blog article, a newsletter, WhatsApp and Telegram. You can change or delete them like any extra. Their limits are the ones the app had on record and are not re-checked, so look at the platform before you post.
- Start from the built-in cinematic genres: Horror, Thriller, Romance, Comedy, Action, Mystery, Music Video and Anime. Each has its rules, camera notes and a default structure of its own. Horror and Action keep injury off screen. Comedy avoids jokes built on cruelty.
- Manage "Frame rules" under Structures and "Variation types" under Visual styles.
- Look up app preset ids under "Shot presets" and copy them with "Copy all ids as text".
- Choose a stand-in for a preset id the app does not have.
- See the "Built-in checks" under Extras.
- Make the Script Format kit under "Generator kit": the app writes one clean folder with the rules and workflow, the Library (niches, structures, styles, presets and every extra), three finished example films, a checklist for each step, a ready-to-run checker (`node tools/check.mjs <project folder>`) and the skill files. You can also download the skill file for ChatGPT, Claude or Gemini and the Claude skill (.zip).
- **Word rules**: keep one list of words for each picture and video model, with a milder word to send instead. **Add the starter list** adds missing entries and keeps your saved words. **Copy from another model** brings a list over. **Extra rules for the writing AI** takes rules that are not word pairs. VEO Studio models start with the starter list; other models start empty. An empty "Send instead" only points the word out. At the top, choose which image and video list the Script Generator's writer is told about. The lists are also saved to a file in the app's data folder and are part of the Library backup.

## Steps
1. If the Library is empty, open Generator settings and import the old generator folder, or add items by hand.
2. Choose a tab, for example "Niches".
3. Press "New niche" and type a name.
4. Fill in its fields.
5. Press "Save".

## Good to know
- Word rules make wording milder. They cannot make a model accept something its provider refuses, pictures are not checked, and the app blocks nothing: you can always send your own words.
- The app is the master copy of the generator rules. The kit folder, the skill file and the Claude skill are made from it, so they say the same. Make them again after you change a niche, a structure or a style.
- Press "Choose the kit folder" once (for example F:i-video-production-editor-Script-Format) and "Write the kit now". The kit is written straight into that folder, only files that changed are written, and a file you edited there is kept as you left it. The old generator folder is not used or changed.
- The page says whether the kit is up to date. Tick "Write the kit again by itself when the app or the Library changes" and the app keeps the folder current after an app update or a Library change (desktop app only).
- In the skill file you can leave out niches you do not need, to make it smaller.
- The tabs and **Import from D:** are in the bar at the top.
- A Library made before the cinematic genres gets them once, the next time it opens. Your own items with the same name are never replaced.
- A run that uses one of these niches gets its camera notes in the shot prompts.
- Everything is kept in the app on this computer. Files are not read while you work. The desktop app also keeps a copy of the Library on disk and brings it back if the app's database is lost.
- Some tabs offer "Import from D:". It reads the source folder again, shows what it holds and saves only the items you tick. It needs the desktop app, and the folder is never changed.
- An item you edited in the app is replaced only if you tick it.
- Structures cannot be saved while they have check problems.
- Shot preset lists come from the app itself. You cannot add or remove presets here.
- Editing the Library by hand does not use any credits.
- The tabs, the lists and the editors use the same look as the other pages. Nothing was removed.
