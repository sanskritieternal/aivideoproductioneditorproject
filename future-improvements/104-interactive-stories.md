# Plan 104: interactive stories (ADD-15)

Status: Later. The owner decided on 2026-12-23 to work on this in the future. The plan and mockup are ready; nothing is built. Ask for a go-ahead before starting.

A film where the viewer chooses what happens next, with several endings. One story can be exported for YouTube, for a website and for a client.
Source: ADD-15 of [the full app audit](../qa-reports/full-app-audit-2026-12-22.md). The idea was seen in DramaClaw; no code or text of it is used.
Mockup: [104-interactive-story.html](mockups/104-interactive-story.html) (clickable).

## Where it lives

One new page, **Interactive Story**, in the Projects group of the sidebar under Microdrama. No new sidebar group. One story is one project: every scene of the story is a scene of that project, with the same cast, places and film look.

| Step on the page | What the user does |
| --- | --- |
| 1. Story map | Draw scenes and choices, or let the text model draft them. Problems and the price are shown at once. |
| 2. Test | Click through the story with text, storyboard pictures or finished clips. |
| 3. Scenes | See what each scene still needs. "Open in Project work" goes to its shots. |
| 4. Export | YouTube, website or client. |

## What was checked before planning

| Question | Answer |
| --- | --- |
| A map with boxes and lines | The app already has `reactflow` (Nodes page). No new package. |
| Linking shots to a scene | Shots already have `sceneNumber`. No new shot field is needed. |
| One video per scene | Export already renders a chosen part of the timeline (`range` with in and out points). |
| YouTube upload | `src/publishing` uploads one private video after a confirmation. It must be extended to a list. |
| Client look | The Brand Kit has logo, colours and fonts. |

### YouTube rules (read 2026-12-23)

| Rule | Source | What it means here |
| --- | --- | --- |
| An end screen needs a video of at least 25 s and shows in the last 5 to 20 s | [End screens](https://support.google.com/youtube/answer/6388789) | Every scene with a choice must be 25 s or longer. The app adds a "choice picture" of 10 s (5 to 20) at the end. |
| At most 4 elements on a 16:9 video; other shapes may have fewer | same page | At most 4 choices, and we advise 2. 9:16 is not offered for the YouTube export at first. |
| A linked video may be public or unlisted; private is not named | same page | All scenes must be uploaded and made unlisted or public before the links are made. |
| **No end screens or cards on videos "made for kids"** | same page, [Cards](https://support.google.com/youtube/answer/6140493) | **The YouTube version does not work for children's films.** The page says so before anything is made and offers the website export. |
| Not shown in a phone's web browser | same page | The guide says to watch in the YouTube app. |
| The YouTube API has no field for end screens or cards | [videos resource](https://developers.google.com/youtube/v3/docs/videos) (long page, partly read as a summary) | The app cannot set the links. It makes an exact checklist for YouTube Studio. |

Not stated on these pages: how many of the four elements may be a chosen video, and whether end screens show on TV. Both are tried on the owner's account before the export is called finished.

## What is saved

A new optional field `interactiveStory` on the story bible:

- **Scenes:** id, scene number, title, what happens, place on the map, and whether it is an ending (good, bad, open).
- **Choices:** from, to, the words on the button, and which one is taken when time runs out.
- **Question:** the words shown at a choice, and an optional time limit. Off by default, so nobody has to hurry.
- **Export settings:** the button at the end and its web address, the Brand Kit, and the YouTube video ids.

Old projects open unchanged. The field gets its entry in `src/scriptgen/fieldGuide.ts` as `skipped` at first, because the Script Generator writes straight stories.

## Stages

### Stage 1. Map, checks and test
- `src/interactive/storyGraph.ts` (pure): add, join and remove scenes and choices, and find problems: a dead end, a scene nobody can reach, a loop with no way out, a choice that leads nowhere, two buttons with the same words, more than four choices.
- Counts: scenes to make, minutes to make, shortest and longest way through, number of endings. The price comes from the existing cost helper and the chosen video model.
- The text model drafts a map from an idea. The draft is checked by the same rules and shown before it replaces anything.
- Test mode with back, restart, and "which scenes have I not seen yet".
- "Make the shots" sends the scenes to Project work. It never deletes shots that exist; a removed scene asks first.
- **Done when:** a map of 12 scenes can be made, tested and sent to Project work, a dead end cannot be missed, and saving and opening the project gives the same map.

### Stage 2. One video per scene, and the website version
- Render every scene as its own file, only the ones that changed. Long runs can be stopped and continued.
- A folder with `index.html`, one small script, the videos and posters. No outside service, no tracking, no account.
- The player works with mouse, touch and keyboard, has captions, says the choices to screen readers, keeps the next clips ready so there is no gap, and works when a phone blocks sound until the first tap.
- Text from the story is always put in as text, never as page code, and only `https` addresses are allowed on the end button.
- Client version: logo, colours and font from the Brand Kit, and one button at each ending.
- "Try it" opens the finished folder through a small server on this computer only.
- **Done when:** the exported folder plays every way through in Chrome, Edge and at phone size with the network off, and changing one scene renders one file.

### Stage 3. YouTube version
- Checks first: 16:9, 25 s, at most 4 choices, not made for kids.
- The choice picture: question and boxes drawn where the end screen goes, over a still or a quiet end of the clip.
- A list upload: one confirmation that shows every title, then private uploads one after the other. Stop and Resume work for each. The daily limit of the API is read on the day of building and shown.
- The checklist: for each video, which video goes in which box. It opens the right page of YouTube Studio and remembers what is ticked.
- **Done when:** all this works against the fake server. The real links are tried by the owner on a private test channel or with unlisted videos.

### Stage 4. Finish
- Page guide `docs/pages/PAGE_INTERACTIVE_STORY.md`, agent tools (read the map, add scenes and choices, check, export), the sample story "The Old Radio", tracker rows, full tests, one build.

## Not in this plan
Scores and conditions, saved progress, viewer statistics, hosting by the app, payment, 9:16 choices on YouTube, 360 video.

## Decisions to approve (my choice is first)

1. **Website hosting:** the app gives a folder and you or the client put it online. (Other: uploading to a host from the app, which needs an account.)
2. **Made for kids:** warn and offer the website version. (Other: also make a version with links in the video description. Not checked whether those work well for children's videos.)
3. **YouTube visibility:** the app uploads private, as today, and you change it in YouTube Studio. (Other: let the app upload as unlisted.)
4. **Testing:** VEO Studio for one short sample story. No paid services. The VEO Studio plan ends on 5 January 2027, so stage 2 comes early enough for it.
5. **Merging:** as in plan 103, each stage is merged when its tests pass. The new build is installed only after you say yes.
