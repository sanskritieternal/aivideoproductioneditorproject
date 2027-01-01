# SCRIPT_GEN_TOPICS

## What it is for

Channels: saved choices (look, language, voice, music, characters, things to avoid) that every new film of a channel starts with.

A list of film ideas for each niche and type, from which a film is started.

Keep lists of film ideas by niche and type, keep channel presets, and turn a chosen topic into one run or a series of runs with most of the brief filled in.

The trend sources behind the Topics page: eight places to search for what people talk about now.

Channels and ready topics that start a film (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SCRIPT_GEN_TOPICS-01 | Make a channel from a ready start and use it for new films | Partially implemented | IMPROVE | Characters, language, music, voice and pictures reach the film, but the look is replaced when the brief is filled by AI. | src/scriptgen/channels.ts:205, src/scriptgen/channels.ts:237, src/scriptgen/channels.ts:328, src/workspaces/script-generator/TopicsWorkspace.tsx:133 |
| FT-SCRIPT_GEN_TOPICS-02 | Mark topics as used or hidden and see the next ones | Fully implemented | KEEP | The marks are saved in the settings and used by the topic list. | src/scriptgen/channels.ts:142, src/scriptgen/channels.ts:158 |
| FT-SCRIPT_GEN_TOPICS-03 | Browse 34 niches with about 30 types each and 3 topics per type, search, filter by film state | Fully implemented | KEEP | The built-in list is good text and the filters work on it. | src/scriptgen/topicSeed.ts:1, src/scriptgen/topics.ts:89, src/scriptgen/topics.ts:94, src/scriptgen/topics.ts:226 |
| FT-SCRIPT_GEN_TOPICS-04 | Add, edit or delete a topic; add, rename or delete a type; reset a niche | Partially implemented | IMPROVE | They save, but a change made while the model writes topics is lost, and an edited topic loses its films. | src/scriptgen/topics.ts:115, src/scriptgen/topics.ts:149, src/scriptgen/topics.ts:167, src/scriptgen/topics.ts:182, src/workspaces/script-generator/TopicsWorkspace.tsx:85 |
| FT-SCRIPT_GEN_TOPICS-05 | Get ideas from AI, trending topics and upcoming events from the trend sources | Fully implemented | IMPROVE | Results come with a source link and are saved; only the first 20 existing topics are sent to the model, so repeats are asked for and thrown away. | src/scriptgen/topics.ts:327, src/scriptgen/topics.ts:371, src/workspaces/script-generator/TopicsWorkspace.tsx:144 |
| FT-SCRIPT_GEN_TOPICS-06 | Refill a type by itself when fewer than 3 topics are unused | Partially implemented | IMPROVE | It works, but it is on at the start, runs unseen and is what most often loses a hand-made change. | src/scriptgen/topics.ts:235, src/workspaces/script-generator/TopicsWorkspace.tsx:277 |
| FT-SCRIPT_GEN_TOPICS-07 | Find topics about any words, and get 15 more types | Fully implemented | KEEP | The user chooses which results are saved. | src/scriptgen/topicsAbout.ts:57, src/scriptgen/topicsAbout.ts:101 |
| FT-SCRIPT_GEN_TOPICS-08 | Set the default choices of a niche | Fully implemented | KEEP | The choices are saved and used in the brief of each new film. | src/scriptgen/topics.ts:210, src/scriptgen/topics.ts:216, src/workspaces/script-generator/TopicsWorkspace.tsx:90 |
| FT-SCRIPT_GEN_TOPICS-09 | Start one film, or one film for each episode, from a topic | Fully implemented | IMPROVE | The runs are made, but each episode makes its own characters unless a channel is used. | src/scriptgen/topics.ts:258, src/scriptgen/topics.ts:287 |
| FT-SCRIPT_GEN_TOPICS-10 | Browse, search and filter topics by niche, type and film state | Fully implemented | KEEP | The table reads the saved list and the runs, and shows unused, in progress and done. | src/workspaces/script-generator/TopicsWorkspace.tsx:73-78, src/scriptgen/topics.ts:98 |
| FT-SCRIPT_GEN_TOPICS-11 | Add, edit and delete a topic or a topic type by hand | Fully implemented | IMPROVE | It saves, but deleting a topic has no question or undo, and an AI refill running at the same time can undo the change. | src/workspaces/script-generator/TopicsWorkspace.tsx:85-89, src/workspaces/script-generator/TopicsWorkspace.tsx:369, src/workspaces/script-generator/TopicsWorkspace.tsx:435, src/workspaces/script-generator/TopicsWorkspace.tsx:492-497 |
| FT-SCRIPT_GEN_TOPICS-12 | Ask the model for new topics, or find trending and upcoming topics from web sources | Partially implemented | IMPROVE | Trending topics must point to a real page, which is good, but the answer is saved on an old copy of the list. | src/workspaces/script-generator/TopicsWorkspace.tsx:144-172, src/workspaces/script-generator/TopicsWorkspace.tsx:174-210, src/scriptgen/topics.ts:385-430 |
| FT-SCRIPT_GEN_TOPICS-13 | Refill a type by itself when it runs low | Partially implemented | IMPROVE | It works and can be switched off, but it starts model calls without a click, also when the MCP agent route is chosen. | src/workspaces/script-generator/TopicsWorkspace.tsx:79, src/workspaces/script-generator/TopicsWorkspace.tsx:273-279, src/workspaces/script-generator/TopicsWorkspace.tsx:461 |
| FT-SCRIPT_GEN_TOPICS-14 | Open a topic, check the proposed characters, moral and lists, and start a film or a series | Partially implemented | IMPROVE | The run is made and saved correctly, but text typed while the model fills the boxes is replaced. | src/workspaces/script-generator/TopicStartPage.tsx:52-81, src/workspaces/script-generator/TopicStartPage.tsx:144-166, src/workspaces/script-generator/TopicsWorkspace.tsx:131-142, src/scriptgen/topics.ts:293-345 |
| FT-SCRIPT_GEN_TOPICS-15 | Set the default film choices of a niche | Fully implemented | KEEP | Saved for each niche and used by every new run from a topic. | src/workspaces/script-generator/TopicsWorkspace.tsx:90-97, src/workspaces/script-generator/TopicsWorkspace.tsx:329, src/scriptgen/topics.ts:249 |
| FT-SCRIPT_GEN_TOPICS-16 | Make and edit channel presets and use their next topics | Fully implemented | KEEP | Channel changes start from the newest saved settings, and the page asks before it drops unsaved text. | src/workspaces/script-generator/ChannelPage.tsx:130-166, src/workspaces/script-generator/ChannelStrip.tsx:42-70, src/scriptgen/channels.ts:134, src/scriptgen/channels.ts:226 |
| FT-SCRIPT_GEN_TOPICS-17 | Switch sources on or off, enter keys and test each one | Fully implemented | KEEP | Settings are used by the Topics page, and requests go only to a fixed list of hosts. | src/services/trendRuntime.ts, src/services/trendSources.ts, electron/trend-fetch.js |
| FT-SCRIPT_GEN_TOPICS-18 | Search all chosen sources and mix the results | Broken | IMPROVE | Results from YouTube and Google Trends are cut down to one each; the other sources work. | src/services/trendSources.ts:234-252, src/workspaces/script-generator/TopicsWorkspace.tsx:155-184 |
| FT-SCRIPT_GEN_TOPICS-19 | Channels, topic table, add/edit topics, AI ideas, Use opens a filled setup | Unable to verify | KEEP | Button names exist in the source; saving was not traced. | docs/pages/PAGE_SCRIPT_GEN_TOPICS.md |

## How data moves

- In: the channel form and the Library styles, music and caption looks. Out: channels saved in the generator settings; their choices go into a new run, into the shots prompt (music), into the project at import (narrator voice, character pictures) and into Reel Maker.
- In: the built-in list, the text model and the trend sources. Out: the topic list in the generator settings and new runs that open in the wizard.
- In: the built-in topic list, the saved settings (topicTypes, nicheSetups, channels), the runs, web trend sources and the text model. Out: new runs in the Script Generator database and the chosen run id for the Wizard. Saved in the Script Generator settings record (browser database plus the copy on disk).
- In: a search question and the user's keys (kept on this computer). Out: up to 12 pages with a line per source, given to the Topics page and its text model.
- Topics and channel defaults fill a new run.

## Works well, keep

- One place for the choices that make a channel look the same from film to film.
- The same channel also sets up Reel Maker (src/reel/reelChannel.ts).
- AI buttons work only on the chosen type, so topics do not land in the wrong place.
- Found topics keep their source link.
- The settings are read again before each save, so channels are not lost.
- A trending topic is kept only when it names one of the found pages.
- Topic state comes from real runs and project imports, not from a hand-set mark.
- A channel keeps voice, look, characters, music and captions and passes them to the brief and later to the project.
- One source (GDELT) needs no key
- Each source reports its own count or error in words
- Requests are limited in size and host
- Explains the Unused, In progress and Done states.

## In use

- The caption look of a channel is used by Reel Maker by itself; for a full film the page tells you to choose it again on Export.
- The page tells the user to choose a type before the AI buttons work.
- The background refill shows only as 'Asking…' on the buttons.
- Opening a topic asks the model once for missing details; a status line says it is working.
- Buttons that ask the model are off while one request runs; Add, Edit and Delete stay on.
- When a search finds nothing, a button offers to find topics about the typed words.
- The Test button uses one real search of the user's plan

## Overlaps

- **SCRIPT_GEN_RUNS**: Both pages start a new run with niche, research and approval choices. Suggestion: Keep both entry points but share one start form, so the choices and defaults stay the same. (src/workspaces/script-generator/RunsWorkspace.tsx:39-66, src/workspaces/script-generator/TopicsWorkspace.tsx:131-142)
- **REEL_MAKER**: Reel Maker reads the channels kept here. Suggestion: Keep one channel store, as now. (src/reel/ReelChannelPicker.tsx:5, src/reel/ReelMakerWorkspace.tsx:36)
- **NOTEBOOKLM**: Brave search written twice Suggestion: Share one part. (src/services/braveSearchService.ts)

## Missing

- A preview of what a film of this channel will look like.
- Undo or a question when a topic is deleted.
- A planned date for a topic (a simple calendar).
- Undo after deleting a topic.
- Moving a topic to another type.
- Import of a topic list from a text or CSV file.
- A publishing calendar: which topic goes out on which day.
- The number of results kept, not only found
- Region choice beside the search

## Improvements, best first

- Treat the channel look as decided in every AI step, and show it as locked in the brief.
- Add new topics to the newest saved list, not to the list from before the question.
- Link films to a topic by an id, not by its exact words.
- Send all existing topics of the type, or at least the newest ones, to the model.
- Save AI topics by adding them to the newest saved list, the way saveChannels works.
- Fill only boxes that are empty at the moment the answer arrives on the Start this film page.
- Give Delete an Undo notice, and show a clear line when the page asks the model by itself.
- Follow the AI route setting on this page too.
- Compare addresses with the important part after the question mark
- Show found and kept numbers

## Tests

- src/scriptgen/channels.test.ts (12 tests, all pass). The test named as if it proves that AI filling leaves the choices alone checks only the default marks, not a real AI answer.
- topics.test.ts and topicsAbout.test.ts cover the list functions and the reading of answers. Nothing covers a change during an AI answer or the film link after an edit.
- src/scriptgen/topics.test.ts, topicsAbout.test.ts and channels.test.ts cover the list functions, reading of model answers and runs from topics. Nothing tests the page: saving while a refill runs, or typing while details are filled.
- trendSources and trend-fetch are tested, but only with addresses that have no question mark.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0329 | P2 | YouTube and Google Trends give only one topic per search | partly right | src/services/trendSources.ts:234 |
| F-0330 | P2 | What you type on the Start this film page is replaced when the model's proposal arrives | confirmed | src/workspaces/script-generator/TopicStartPage.tsx:54 |
| F-0331 | P2 | New topics from the AI overwrite topics you added, edited or deleted in the meantime | confirmed | src/workspaces/script-generator/TopicsWorkspace.tsx:148 |
| F-0602 | P3 | Correcting a topic's wording cuts its link to the film made from it | one reader only | src/scriptgen/topics.ts:223 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
