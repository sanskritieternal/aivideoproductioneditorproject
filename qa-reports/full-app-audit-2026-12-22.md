# Full app audit and feature report

22 December 2026. For the Claude Code agents working on `sanskritieternal/aivideoproductioneditorproject`, checked at commit `229b440`.

## Summary

- **Fix the provider layer first.** 20 of the 28 Replicate functions simulated created between 2 and 7 paid jobs from one click when a job was slow. Several default AI models have also been shut down.
- **The app is broad and most of it is well built.** The type check passes. Of 6,923 tests, 6,863 passed, 60 were skipped and none failed. The tests do not catch the faults in Part 1.
- **Micro drama is the weakest page.** Voice, Timeline, Color and Project work are the strongest.
- **The best ideas to add** are lip sync on existing video, character swap, AI clipping, prompt-made motion graphics, a real series builder and a UGC ad studio.
- **Part 5 covers all 17 references in depth.** It shows how each feature works, what the app has now, what to add, and why some things are left out.

## Rules for agents

1. Read `CLAUDE.md`, `AGENTS.md` and `tasks.md` first. `CLAUDE.md` wins if this report disagrees with it.
2. Take one task at a time. Search `tracker/APP.md` for it before you start, then add or update its row.
3. Reproduce the fault with a failing test before you fix it. Line numbers are from commit `229b440` and may move.
4. Use fake providers in tests. Ask the owner before any paid call.
5. Check each model name and its input fields on the provider's own page on the day you build. Names and prices here can change.
6. Put new pages in their own files. Register them in `workspaceNav.ts`, `uiModes.ts`, `pageHues.ts` and `App.tsx`, and add `docs/pages/PAGE_<ID>.md`.
7. Commit, push or open a pull request only when the owner asks.

**Evidence labels:** *Reproduced* means it was seen in a simulation with a fake network. *Code* means it was read in the source. *Notice* means a provider page says so, and no live request was made.

---

# Part 1. Repairs

## Priority 0: money, data loss and broken defaults

### FIX-01. One click can create several paid jobs
- **Evidence:** Reproduced. The fake job stayed in "processing" and each function was called once.

| Function in `src/services/replicateService.ts` | Paid jobs created |
| --- | --- |
| `generateImageWithGemini3ProReplicate` | 7 |
| `generateSpeechWithMinimax`, `upscaleImageWithTopaz` | 6 each |
| `generateMusicWithLyria2`, `generateImageWithRunwayGen4Turbo`, `generateImageWithControlNet` | 5 each |
| `generateImageWithGemini3ProReplicateOnly` | 4 |
| `generateImageWithNanoBananaPro`, `upscaleImageWithCrystal`, `upscaleImageWithClarity`, `upscaleVideoWithCrystal`, `upscaleVideoWithTopaz`, `separateAudioWithDemucs`, `removeBackgroundWithRembg`, `restoreFaceWithGfpgan`, `restoreFaceWithRestoreFormer`, `interpolateVideoWithRife`, `generateDepthMapWithDpt`, `generateModelWithRodin` | 3 each |
| `generateVideoWithVeoReplicate` | 2 |

- **Cause:** each function loops over several input shapes and treats every error as "wrong input". A timeout therefore sends the job again. The final message says the job was not sent again, which is untrue here. Most of these loops also ignore a user's Stop.
- **Do:** make one shared helper. Try the next input shape only after a 422 or other input-validation error. Stop at once on a cancel, `ProviderJobStillRunningError`, a network error or a failed prediction. Then remove input shapes the model's schema does not accept.
- **Done when:** a test covers every function above and shows one POST for a slow job, one for a cancelled job, and a second only after a validation error.

### FIX-02. Slow non-video jobs are abandoned after 60 checks
- **Evidence:** Reproduced. `replicateTaskKind` classes OmniHuman as a picture, so its job is dropped after 60 checks while it may still finish and be charged. Music, stem separation, 3D and Topaz pictures get the same short limit.
- **Do:** set the waiting time per model, not by words in its name. Save the prediction id, as the fal code already does, so a retry collects the same job.
- **Done when:** a slow OmniHuman job completes after 200 checks, and a restart resumes it without a second POST.

### FIX-03. The default Gemini video model has been shut down
- **Evidence:** Notice and Code. Google lists `gemini-omni-1.1-flash` as shut down on 10 December 2026, replaced by `gemini-omni-1.2-flash` ([Google list](https://aistudio.google.com/docs/deprecations?hl=en)). The app uses it as the default for Gemini video (`aiProviderDefaults.ts:218, 235`), and Auto tries it before Veo (`src/utils/modelAutoSelect.ts:213`). The model fallback covers `generateContent` only, not this call.
- **Do:** move to 1.2 everywhere, check its length setting, and update tracker row APP-914.
- **Done when:** no active route names 1.1, and Auto never picks a retired model.

### FIX-04. Other retired or retiring models

| Model in the code | Status | Where | Replace with |
| --- | --- | --- | --- |
| `imagen-4.0-generate-001` | Shut down 17 August 2026 | `geminiService.ts:684, 707` | A current Gemini image model |
| `gemini-3-pro-image-preview`, `gemini-3.1-flash-image-preview` | Shut down 25 June 2026 | Many files | `gemini-3-pro-image`, `gemini-nano-banana-3` |
| `gemini-embedding-2-preview` | Shut down 6 November 2026 | `geminiEmbeddingService.ts:17` | `gemini-embedding-2` |
| Mirelo SFX 1.5 on fal | [Scheduled to stop 15 December 2026](https://fal.ai/models/mirelo-ai/sfx-v1.5/video-to-audio) | `falAudioHelpers.ts:14` | [`mirelo-ai/sfx2.0/video-to-audio`](https://fal.ai/models/mirelo-ai/sfx2.0/video-to-audio) |
| Luma Ray 2 Reframe on fal | [Changelog lists 5 November 2026](https://fal.ai/changelog) | `falAiService.ts:44` | A current reframe model, or ADD-03's local crop |
| Creatify Aurora on fal | [Changelog lists 3 January 2027](https://fal.ai/changelog) | `falAiService.ts:52` | H3 Max lip-sync or VEED Fabric |
| Wan models on fal | [Changelog lists 4 January 2027](https://fal.ai/changelog); confirm which ids are affected | `falAiService.ts` | Decide after confirming |
| `gemini-2.5-flash-preview-tts` | Shuts down 30 January 2027 | `geminiService.ts:3990, 4046`, `App.tsx:9224`, `voiceStudio.ts:403` | `gemini-3.8-flash-tts` |
| `eleven_english_sts_v2` | [Deprecated](https://elevenlabs.io/docs/overview/models), no date | `elevenLabsConvert.ts:13` | `eleven_voice_changer_v2` |

Google dates come from its [deprecation list](https://aistudio.google.com/docs/deprecations?hl=en). When a saved embedding model changes, re-index the project, because old and new vectors should not be compared. Veo is not affected: the app sends it to Replicate.

### FIX-05. Add one model lifecycle table
- **Problem:** model names are spread over many files, so retirements go unnoticed.
- **Do:** create one table with provider, id, status, stop date, replacement and last check. Settings and every picker should read it. Warn 30 days before a stop date and hide retired models.
- **Done when:** a test fails if code names a model missing from the table or past its stop date.

### FIX-06. Micro drama can replace the whole script
- **Evidence:** Code. `MicrodramaWorkspace.tsx:219-226` cuts an existing script at characters 300 and 1,000. Save then writes the three parts back as the whole project script, with no question.
- **Do:** keep Micro drama text in its own fields. Before replacing a script, show both versions, ask, and save a version first.
- **Done when:** opening the page and pressing Save never changes a script written elsewhere without a yes.

### FIX-07. Live Director Mode cannot start
- **Evidence:** Code, plus a check of the Google library. `LiveConversation.tsx:75` reads `process.env.API_KEY`, but `vite.config.ts:30` turns `process.env` into an empty object. The library then stops with "An API Key must be set". Line 72 opens the microphone first, and the error path does not close it.
- **Do:** read the saved Gemini key the way `getAiClient()` does, use a current Live model, and stop the microphone on every error.
- **Done when:** a saved key connects, and a failed start leaves the microphone off.

## Priority 1

| ID | Problem | Evidence | Do |
| --- | --- | --- | --- |
| FIX-08 | The Clear button on the Script step's moodboard empties it with no question. Undo covers media, timeline, references and shots, not the story bible. | `useMoodboard.ts:66`, `App.tsx:934-1022` | Ask first, then extend undo to the story bible |
| FIX-09 | Persona presets, imported asset packs, collaborators and storage links are removed on one click | `ProjectHubWorkspace.tsx:1913`, `AssetLibraryWorkspace.tsx:397`, `useTeamPhase.tsx:82, 311` | Add an Undo notice or a confirmation |
| FIX-10 | Music length offers 4 to 120 s, but Lyria 2 returns [30 s](https://fal.ai/models/fal-ai/lyria2/llms.txt) | `SoundBrowser.tsx:411`, `cuePlan.ts:70` | Show true lengths per model |
| FIX-11 | Text sound effects use Lyria 2, a music model | `SoundBrowser.tsx:57-60, 422` | Use a sound-effects model (IMP-05) |
| FIX-12 | `mammoth` (Word import) has a high-severity advisory for slow pattern matching | `npm audit` | Run `npm audit fix`, then test DOCX import |
| FIX-13 | The Sampler node passes its input through unchanged | `NodeWorkspace.tsx:3242` | Make it work, or remove it from blueprints and keep old graphs loading |
| FIX-14 | Very small text (8 to 10 px) is common on Images (104 places), Nodes (81) and Set Design (81) | Code scan | Raise to the design system's smallest size |
| FIX-15 | Many finished features were never run with real keys | `tasks.md`, O-30 and APP-459 | Make one low-cost live checklist and run it with the owner |

The tracker also asks the owner to rotate keys that were pasted into chat (O-30). That should happen before live testing.

---

# Part 2. Page-by-page audit

"Close" means the main code paths were read. "Light" means the page guide was read and the code was scanned for faults. No page was opened in the running app.

## Projects and planning

| Page | State | Depth | Improve |
| --- | --- | --- | --- |
| Dashboard | Good | Light | Test saved keys, not just show "Connected". Show progress by scene and episode. |
| Projects | Good; delete asks first | Light | Add series folders and filters |
| Distribution | Planning only | Light | Link each item to real upload results (ADD-12) |
| Project work | Strong | Close | Add lip sync and swap steps; add a series level; split the 5,898-line file as features touch it |
| Micro drama | Weak | Close | Rebuild as a series builder (ADD-05) |
| Library | Good | Light | Add stock video. Stock search covers Unsplash photos only. |
| Moodboard | Good | Light | Extract one style from selected pictures and apply it to the project |
| Brand Kit | Logos, opening clip and closing clip | Light | Add colours, fonts, tone and caption style (ADD-09) |
| Research | Basic | Light | Send sourced facts straight to the Script Generator |
| Team | Basic; adding a person sends no invitation | Light | Add invite links, roles and comments on a timecode |
| Plugins, Local AI | Good | Light | Show disk use and a clear health result |

## Writing

| Page | State | Depth | Improve |
| --- | --- | --- | --- |
| Runs, Topics, Wizard, Library, Generator settings | Strong | Light | Add series planning and long-story import |
| Auteur Script Studio | New, simpler than its source | Light | ADD-16. Also send approved scenes to shots. |
| Choreography Sketchbook | New; separate from Scene Map and 3D Previs | Light | ADD-17 |
| Script Cue Timeline | New; one auto-fill path has no real test data (O-318) | Light | ADD-18. Test with real take reviews. |
| Shot and Take Manager | Good | Light | Compare takes in sync and show the cost of each |
| ScriptFlow Gen | Good | Light | Ask before deleting a custom template |

## Making

| Page | State | Depth | Improve |
| --- | --- | --- | --- |
| Images | Broad | Light | FIX-01, FIX-04. Add a style comparison (ADD-08) and simplify the form. |
| Video | Broad | Light | FIX-03. Add Edit a moment (ADD-07). |
| Bulk queue | Good; asks and estimates first | Light | Stop a whole batch when a model is retired |
| Nodes | Partial | Light | FIX-13. Add shareable templates and links to project shots. |
| Avatar | Partial | Close | Split into Talking avatar, Lip sync and Swap character |
| Voice | Strong | Close | IMP-04 |
| Sound | Good mixer, weak generators | Close | FIX-10, FIX-11, IMP-05, IMP-06 |
| Design | Basic; no undo found on the page | Light | Add undo, Hindi and brand fonts, transparent PNG and SVG export |
| Set Design, Scene Map, 3D Previs | Good; the first two share one set | Light | ADD-19, ADD-20. Bring 3D Previs into the same set. |
| World | Good; video input takes links only | Light | Add video upload and reuse one world for all shots in a place |
| Reel Maker | Good | Light | Extend into the UGC ad studio (ADD-06) |
| Explainer Videos | Good; two styles | Light | Add paper collage and more styles (ADD-04) |
| Promo Templates | Good; fades only | Close | Base for motion graphics (ADD-04) |

## Finishing

| Page | State | Depth | Improve |
| --- | --- | --- | --- |
| Timeline | Strong | Light | Add editing by transcript and multicam (ADD-10) |
| Photo | Strong | Light | Run the untested fill models once |
| Upscale | Good | Light | FIX-01 affects Topaz, Crystal, Clarity and RIFE |
| Composite | Strong | Light | Replace Luma Reframe. Connect Pose & Replace to ADD-02. |
| Trim, Color | Good | Light | No urgent fault found |
| Analysis | Good | Light | Turn the report into timeline markers; feed clipping |
| AI Assistant | Good | Light | FIX-07 for Live Director Mode |
| Director, Requests | Basic; finishing a request does not change the shot | Light | Link each request to its new take |
| Export | Strong | Light | Add an AI label and provenance data (ADD-11) |
| Guide, Changelog, MCP, Design system | Good | Light | Update with every new feature |

## Whole system

- **Desktop security:** sound basics. The main window is sandboxed, web security is on, and keys use the system's encrypted store where available.
- **Structure:** `App.tsx` has 10,835 lines. The old root folders `services/`, `components/` and `workspaces/` look like leftovers. Prove nothing imports them before removing them.
- **Repository size:** `future-improve/` is about 170 MB. Ask the owner before moving it out.
- **Product name:** the original project reserves "AI Video Production Editor". Choose a different public name (O-10).

---

# Part 3. Improve the existing modules

### IMP-01. Micro drama prompts
Every Kling prompt adds rain and tears, whatever the scene. Midjourney flags also reach video models. Build prompts from the actual scene, mood and chosen model. The "AI Script" buttons insert fixed text, so connect them to the chosen text model or rename them.

### IMP-02. Micro drama checklist
The checklist looks for English words such as "slap". Use the text model to judge hook, turn and cliffhanger in any language, and quote the line behind each result.

### IMP-03. Pipeline
Add optional steps after filming: lip sync, character swap, then clipping. Show cost before each. Send results back as new takes, so continuity checks and out-of-date marks keep working.

### IMP-04. Voice
- Add ElevenLabs Text to Dialogue, so characters react to each other in one take.
- Do not default to `eleven_multilingual_v2` for Gujarati, because it [does not list Gujarati](https://elevenlabs.io/docs/overview/models). Use v3 or v4.
- Add [Sarvam Bulbul v3](https://invideo.io/blog/sarvam-bulbul-indian-tts/) for Indian languages. It was listed at ₹30 per 10,000 characters.

### IMP-05. Sound effects
Add `eleven_text_to_sound_v3` for described effects and Mirelo 2.0 for effects that follow the picture. Add ambience loops and a searchable library.

### IMP-06. Music
Add [Eleven Music](https://elevenlabs.io/docs/eleven-api/guides/cookbooks/music) `music_v2_5` for sections and lyrics, plus a current Google Lyria model. Show Sonauto's lyrics and tags, which the service already supports. Add beat markers on the timeline and save licence terms with each track.

---

# Part 4. Features to add

### ADD-01. Lip sync on existing video (small to medium)
- **Seen in:** Open Generative AI, Higgsfield, MagicLight.
- **Have:** talking pictures, dubbing and voice timing (`voiceDub.ts`, `dialogueRoute.ts`).
- **Missing:** changing the mouth in a filmed clip.
- **Build:** a Lip sync action on timeline clips, filmed shots and dubbed clips. Offer LatentSync for drafts ($0.20 up to 40 s), HeyGen Precision ($0.10 per second) and sync-3 ($8 per minute) for finals ([prices](https://fal.ai/learn/tools/ai-lip-sync-generators)).
- **Done when:** the original stays, the result is a new take, length matches within one frame, and Hindi has been tested.

### ADD-02. Swap character (medium)
- **Seen in:** Open Generative AI (Recast and Motion Control), Higgsfield.
- **Have:** Wan Animate Replace and Kling 2.6 Motion Control on the Avatar page.
- **Build:** choose a clip, a person in it and a saved project character. Use [H3 Max Recast](https://fal.ai/models/minimax/h3-max/recast) (up to 4 people, 5 to 30 s, $0.30 per second at 768p) and [Kling 3 Motion Control](https://fal.ai/models/fal-ai/kling-video/v3/pro/motion-control) ($0.168 per second). Split longer clips at cuts and keep the original sound. Add object, outfit and product swap later.
- **Done when:** consent is saved, cost is shown first, and before and after play in sync.

### ADD-03. AI clipping (medium to large)
- **Seen in:** Open Generative AI and its [Shorts Generator](https://github.com/Anil-matcha/AI-Youtube-Shorts-Generator).
- **Have:** transcription, cut detection, Auto Cut, captions, vertical export. Auto Cut keeps pieces of 0.8 to 6 s, so it cannot make shorts by itself.
- **Build:**
  1. Transcribe a long video with word times.
  2. Ask the text model for complete moments of 15 to 90 s, with a hook score and a reason.
  3. Remove overlaps and align to sentences and cuts.
  4. Crop by following the speaker's face, smoothed, with manual correction.
  5. Show a review grid: approve, trim, caption, export all.
- **Also offer:** "find the moment where…" search and timestamps only, which costs less.
- **Done when:** a one-hour video gives ranked clips with no cut-off words, and the face stays in frame.

### ADD-04. Vibe motion and collage explainers (large)
- **Seen in:** Open Generative AI, Higgsfield, Vox motion graphics generator.
- **Have:** 18 promo templates, one renderer for preview and export, Hindi fonts, an explainer flow.
- **Build, stage 1:** add position, scale, rotation, masks, easing, charts, counters and letter-by-letter text to the promo renderer. AI writes template data, never code. A follow-up prompt such as "make the bars gold" edits the same scene.
- **Build, stage 2:** a paper-collage explainer. The user approves the beat list, compares 3 or 4 looks on one beat, then the app makes the rest. Accept a topic, a talking video or one product photo.
- **Build, stage 3:** consider [HyperFrames](https://hyperframes.heygen.com/guides/hyperframes-vs-remotion) (Apache 2.0) in a sandbox without network, files or keys. Avoid Remotion until its [licence](https://www.remotion.dev/docs/license/faq) is cleared.
- **Done when:** preview and export match, text stays editable, and the same data always gives the same video.

### ADD-05. Series builder for micro drama (large)
- **Seen in:** [Higgsfield Short Drama Studio](https://higgsfield.ai/blog/higgsfield-short-drama-studio), DramaClaw, drama-skills, Open AI Micro-Drama Generator.
- **Missing:** no series, season or episode record exists above a project.
- **Build:**
  1. Import an idea, script or novel. Find episode breaks and let the user correct them.
  2. Build a season grid: goal, hook, turn, payoff, cliffhanger, paywall point, open secrets.
  3. Keep one cast and world for the series, with looks and states such as "injured" or "location at night".
  4. Write **continuity locks**: fixed phrases for clothes, hair and props that go into every prompt unchanged.
  5. Send each episode to Project work with 9:16 rules, a 480p draft first, then the final.
  6. Review script, storyboard and finished cut, with place, evidence and fix for each problem.
- **Genres to start:** revenge, hidden identity, family secrets, second-chance romance, rebirth, workplace comedy. Adapt them for Indian audiences.
- **Done when:** a five-episode test keeps faces, clothes, voices and story facts consistent, and one episode can be remade alone.

### ADD-06. UGC ad studio (medium)
- **Seen in:** Open AI UGC, [Higgsfield Shorts Studio](https://higgsfield.ai/blog/higgsfield-introduces-shorts-studio), Marketing Studio.
- **Have:** website and catalogue input, first and last line versions and a presenter in Reel Maker.
- **Build:** product, presenter and place references with `@image1` tags; formats such as unboxing, demo and testimonial; a grid of hooks by presenters by formats; total cost before the run.
- **Done when:** one product makes a tested set of ads and every claim is confirmed by the user. Do not present invented testimonials as real customers.

### ADD-07. Edit a moment (medium to large)
- **Seen in:** [Higgsfield Editing Room](https://higgsfield.ai/creator-hub/changelog?fpr=gabriel-c5d7b4), DramaClaw.
- **Build:** select part of a clip and describe one change: angle, light, place, person or object removal. Send only that part, with handles on each side, then blend it back.
- **Done when:** frames outside the selection are unchanged.

### ADD-08. Style comparison (small)
- **Seen in:** Vox generator, DramaClaw, OiiOii.
- **Build:** draw one scene in 3 or 4 styles side by side, pick one, and lock it for the project. Also read a style from one reference picture.

### ADD-09. Brand and campaign agent (medium)
- **Seen in:** Open AI Design Agent.
- **Build:** extend Brand Kit to colours, fonts and tone. From one brief, plan a set of poster, thumbnail, story and short video. The user approves the plan and can lock or replace any item.

### ADD-10. Edit by transcript and multicam (medium each)
- No sign of either was found in the code. Deleting words should cut the timeline and be undoable. Multicam should align angles by sound and switch between them.

### ADD-11. Consent, AI label and provenance (small to medium)
- **Build with ADD-01 and ADD-02.** Reuse the voice consent card (`VoiceConsentCard.tsx`). Offer a visible AI label and embedded provenance data on export. India's rules on synthetic media have applied since [20 February 2026](https://blog.ipleaders.in/it-rules-2026/); ask a lawyer how they apply.

### ADD-12. Direct publishing (medium)
- Platform sign-in exists in `electron/publish-accounts.js`, but no upload action was found there. Start with YouTube as a private upload, then add others one by one. The owner must confirm every post.

### ADD-13. Channel presets (small)
- **Seen in:** [Higgsfield Faceless Studio](https://higgsfield.ai/blog/faceless-youtube-videos-faceless-studio), MagicLight.
- **Build:** save style, voice, characters, music, length and captions per channel, and suggest the next topics. Add starting points for kids' stories, devotional stories, jingles and explainers.

### ADD-14. Music video maker (medium)
- **Seen in:** OiiOii, MagicLight.
- **Build:** take a song and lyrics, find beats and sections, plan shots, cut on the beat and draw timed lyrics.

### ADD-15. Interactive stories (large, later)
- **Seen in:** DramaClaw. Branching scenes, choices, several endings and an HTML player. Build only if the owner has a customer for it.

### ADD-16. Finish Auteur Script Studio (medium)
- **Source:** ScriptFlow (5.1). Files: `src/auteurScript/`, `AuteurScriptStudioWorkspace.tsx`.
- **Build in this order:** edit in Live view, change cards in the co-writer, custom export recipes with rewrite, the Eval grid with history, then branches.
- **Done when:** every edit in Live gives the same text in Source, and no AI change is applied without a yes.

### ADD-17. Finish Choreography Sketchbook (medium)
- **Source:** StageFlow (5.2), DramaClaw (5.14). Files: `src/choreography/`.
- **Build in this order:** send a camera move to a shot, correct focus maths, contact sheet, live camera cutting, small map, GLB models.
- **Done when:** old saved scores still open, focus distances match a published lens table, and a move reaches the storyboard.

### ADD-18. Prompt match report in Script Cue Timeline (medium)
- **Source:** SceneFlow (5.3). Files: `src/cueTimeline/`.
- **Build:** a video model watches the clip and suggests cue times. The report marks each script part as shown, partly shown or missing. The user confirms, then sends missing parts to Requests.
- **Done when:** suggested times are clearly marked as unconfirmed, and confirmed cues are never overwritten.

### ADD-19. Location, measuring and focus on Scene Map (medium)
- **Source:** Camera Mark Visualizer (5.4). Files: `src/shotdesigner/`, `src/scene/`.
- **Build:** measure lines and units, road, pavement and track tools, focus lines, sun by place and time, a scaled location picture, and camera warnings on the plan.
- **Done when:** a 5 m wall measures 5 m in both units, and Scene Map and Set Design show the same sun.

### ADD-20. Lighting plan (large)
- **Source:** Blush (5.5). A new tab that uses the shared set, not a new floor-plan editor.
- **Build, stage 1:** 20 lights, six shapers, setups per shot, and light words plus a reference frame for AI shots.
- **Build, stage 2:** light meter, contrast ratio, gear list, power total and overload warning.
- **Done when:** meter results match the maker's published figures within an agreed margin, and three AI shots made from one plan keep the same light direction.

### ADD-21. Split a picture into layers (medium)
- **Source:** Open Generative AI (5.6). Split a picture into subject, objects and background, and fill the gaps behind them. Open the result in Photo, Design or Composite.
- **Done when:** the layers put back together match the original, and each one can move alone.

### ADD-22. Plan and share node recipes (medium)
- **Source:** DramaClaw (5.14), Open Generative AI. Files: `NodeWorkspace.tsx`, `src/data/nodeGraphFile.ts`, `src/mcp/modules/nodesTools.ts`. Do FIX-13 first.
- **Build:** a brief becomes a draft graph with cost. The user edits and confirms before it runs. Recipes hold data only and list the keys they need.
- **Done when:** nothing paid runs before a yes, and a recipe from another computer opens without errors.

### ADD-23. Stock video and B-roll finder (medium)
- **Source:** AI B-Roll (5.7). Read the transcript, suggest shots for each line, search free stock video or make one with AI, and place it on a track above the main clip.
- **Done when:** the source and licence are saved with each clip, and the speaker's sound is unchanged.

### ADD-24. Test a character's voice (small)
- **Source:** Open Character AI (5.12). A small chat on the character card. It uses the story bible and the chosen text model.
- **Done when:** it never changes the story by itself, and a line can be saved to the script with one press.

### ADD-25. Reference video breakdown (medium)
- **Source:** drama-skills (5.13). Files: Analysis page and `electron/analysis-tools.js`.
- **Build:** measure shot length, talking time, hook position and ending for one or more videos, then show them beside the user's episode.
- **Done when:** results are numbers with timecodes. Do not copy the reference's plot, names or lines.

---

# Part 5. Every reference, feature by feature

This part covers 17 references: 12 repos and 5 websites. For each one it says what the app has now, how the feature works in the reference, what to add here, and what to leave out with the reason.

**Status words**

| Word | Meaning |
| --- | --- |
| **New** | The app has nothing like it |
| **Improve** | The app has an older or simpler version, and this makes it better |
| **Have it** | The app already does this, so do not build it again |

## Short answer

| Group | Features |
| --- | --- |
| **New to the app** | Lip sync on filmed clips, AI clipping, series and season records, prompt-made motion graphics, paper-collage explainers, lighting plan with exposure and power, reference-video breakdown, image layers, B-roll finder, interactive stories |
| **Better versions of what exists** | Character swap, Micro drama, Brand Kit, Design, Reel Maker, Sound, Nodes, Scene Map, and the four Scene Tools pages |
| **Already in the app** | Most of ScriptFlow, StageFlow and SceneFlow; image and video studios; talking portraits; node graphs you can save to a file; 3D sets; animatics |
| **Leave out** | Web login, credits and payments; companion chat; watermark removal; "no filter" modes; single-purpose photo toys; any code from DramaClaw |

---

## 5.1 ScriptFlow

[Repo](https://github.com/taruma/ScriptFlow), MIT, version 1.5.1. A text script format for AI video, with six views. **The app rebuilt this in version 4.0.0 as Auteur Script Studio** (`src/auteurScript/`), so most of it exists. The gaps below are what is left. All of them belong to task **ADD-16**.

| Feature | How it works in ScriptFlow | The app now | What to add |
| --- | --- | --- | --- |
| Live view | Edit staging on the left and action on the right. Enter or `->` splits a step, and steps can be dragged. | **Improve.** The view is read-only; you edit in Source. | Direct editing, split, merge and drag, with undo |
| Graph | Groups moments into shots and draws a curved line when an earlier camera returns | **Improve.** One row of boxes with arrows | Shot groups, camera-return lines, click to jump to the line |
| Timeline | A moving playhead over separate tracks: camera, action, blocking, dialogue, sound, music | **Improve.** One static strip of coloured blocks | Separate tracks, playback, and a reference video beside it |
| Export rules | Users save their own export rules and share them as small files | **Improve.** Three fixed recipes | Custom saved recipes, with word and token counts |
| AI rewrite on export | Turns the script into a brief, a refined prompt or flowing prose | **New** | One rewrite step, shaped for the chosen video model |
| Eval of a finished clip | First checks that the clip matches the scene. Then scores each track at each moment, shows drift over time, and compares runs. | **Improve.** One overall match, up to six scores and one main problem | A track-by-moment grid, run history, before and after comparison |
| AI co-writer | Asks questions, plans, writes and audits. Every change is a card you accept or reject. | **Improve.** Three actions: patch, draft, review | Clarifying questions and accept or reject for each change |
| Version map | Shows which script was branched from which | **Improve.** Snapshots, restore and a line count | Named branches and a real side-by-side difference view |
| Safe rename | Renames a character or camera everywhere at once | **Improve.** Plain find and replace | Rename by symbol, with a preview |
| Example scripts | 20 scripts to copy and learn from | **Improve.** One example | 8 to 10 original examples, including Hindi |
| Library, linter, five-lens audit | Folders, tags, search and rule checks | **Have it** | Nothing |

**Leave out**

| Feature | Reason |
| --- | --- |
| Gemini-only AI | The app already lets the user choose the text model. Locking it to one company would be a step back. |
| Agent skill and command-line tool | The app already talks to agents through MCP. Add script tools there instead of a second route. |
| Its own themes and browser storage | The app has a design system and project files. |

## 5.2 StageFlow

[Repo](https://github.com/taruma/stageflow), MIT, version 1.3.0. You type a scene as text and see actors and cameras move on a 3D stage. **The app rebuilt this as Choreography Sketchbook** (`src/choreography/`). Remaining work is **ADD-17**.

| Feature | How it works in StageFlow | The app now | What to add |
| --- | --- | --- | --- |
| Camera moves, easing and rigs | Named moves such as dolly, arc and orbit, on a tripod, rail or curve | **Have it** | Nothing |
| Focus and blur | Uses real lens maths for near and far focus, focus changes during a shot, and blur in the camera view | **Improve.** An approximate band drawn as two planes | Correct lens maths, focus pulls, a blur preview |
| Reference video | Local file or YouTube, locked to the stage clock | **Improve.** Local video | Frame-by-frame stepping. Use YouTube only through its official player. |
| Stage map | A live top-down map beside the 3D view | **Improve.** Angle buttons only | A small live map and framing guides |
| 3D models | Load your own GLB models for stage and actors | **New on this page.** Set Design already loads GLB. | Reuse the Set Design loader |
| Storyboard sheet | Saves one frame per shot as a contact sheet or a ZIP | **Improve.** Saves one PNG | Sheet export, plus "send frames to storyboard" |
| Video export | MP4 at several sizes, from the stage camera or an outside view | **Improve.** MP4 only | Size, frame rate, shot range and view |
| Study library | Ready-made scene studies with search and filters | **Improve.** Save, load and delete | Original studies, search, copy and rename |
| Link to the real shots | It has none | **New idea for this app** | Send the finished camera move to a storyboard shot, Scene Map or a Kling motion prompt |

**Leave out**

| Feature | Reason |
| --- | --- |
| Command-line batch recorder | It needs a second hidden browser. The app can already record through its own video tool. |
| Mobile layout | This is a desktop app. |
| Full YAML | The app's own text format is saved in projects already. Changing it would break saved work. |

## 5.3 SceneFlow

[Repo](https://github.com/taruma/SceneFlow), MIT. It lines up a script with a video, so you see which words actually appeared on screen. **The app rebuilt this as Script Cue Timeline** (`src/cueTimeline/`). Remaining work is **ADD-18**.

| Feature | How it works in SceneFlow | The app now | What to add |
| --- | --- | --- | --- |
| Eight cue types, four views, nudge and loop | Each cue links script words to a start and end time | **Have it** | Nothing |
| Making cues with AI | It gives you a prompt to paste into Gemini, then you paste the answer back | **Improve.** The app asks its own model, but the model reads only the script, so every new cue starts at 0:00. | Let a video model watch the clip and suggest times. Mark them "check" until confirmed. |
| Prompt match report | You compare by eye which script parts are missing | **New** | A list: shown, partly shown, missing, not in script. One button makes a retake request. |
| Overlapping cues | A small picker appears when two cues share a moment | **Improve.** No picker was found | Stacked lanes and a picker |
| Repeated phrases | Lets you choose which copy of the phrase a cue belongs to | **Improve.** Resync picks the nearest match | Ask when there is more than one match |
| Timing margin for each type | Dialogue can show earlier than a camera move | **Improve.** The code supports it, but the page guide describes one shared setting | Show the per-type settings |
| Colour-safe mode | Different colours for red-green colour blindness | **New** | Add to the design system, so every page gains it |
| YouTube source | Paste a link | **New** | Official player only, no downloading |

**Leave out**

| Feature | Reason |
| --- | --- |
| Copy-and-paste AI setup | The app can call the model directly, which is quicker and has fewer mistakes. |
| Separate project files | Cues are saved with the project already. |

## 5.4 Camera Mark Visualizer

[Website](https://cameramarkvisualizer.com/), version 7.0 on the page. A browser tool for floor plans and camera positions. Its page shows labels but no help text, and its tutorial video could not be opened. **How it works below is read from those labels.** Work is **ADD-19**, on Scene Map.

| Feature | How it appears to work | The app now | What to add |
| --- | --- | --- | --- |
| Floor plan, walls, cameras, shot list | Draw a room, place cameras, get a shot list | **Have it** in Scene Map | Nothing |
| Play with keyframes | Set a length, place keys, play or loop | **Have it.** Blocking timeline | Loop, if missing |
| Road, sidewalk, floor and track tools | Draw outdoor places and dolly track straight on the plan | **Improve.** Walls and set elements | Road, pavement and track tools for street scenes |
| Measure tool, feet or metres | Drag between two points to read the distance | **New.** No measure tool was found | Measure lines, a unit switch and saved labels |
| DOF view | Shows what is in focus from the chosen camera | **New on Scene Map** | Near and far focus lines on the plan, with a warning when an actor leaves focus |
| Sunlight | Shows sun direction on the plan | **Improve.** Set Design has sun angle; Scene Map does not show it | Place, date and time give the sun angle. Share it with Set Design. |
| Location and surroundings | Shows the area around the set | **New** | Start with a photo or map picture the user uploads, set to scale |
| Checks | A counter of plan problems. The page does not say what it checks. | **Improve.** The app checks the 180-degree line, jump cuts and eyelines in the storyboard | Show those warnings on the plan. Add "camera inside wall" and "actor blocked". |
| Storyboard sets | Named groups of boards | **Improve.** Boards belong to a project | Save alternative boards for one scene and compare them |

**Leave out**

| Feature | Reason |
| --- | --- |
| A separate floor-plan page | Scene Map and Set Design already share one set. A third editor would split the user's work. |
| Live online maps at first | They need a paid key, terms and network access. An uploaded picture gives most of the value. |

## 5.5 Blush

[Website](https://blushtools.com/), free, by cinematographer Daniyal Shah. A lighting diagram tool with real light data ([Newsshooter article](https://www.newsshooter.com/2026/07/20/blush-a-free-lighting-diagram-tool-that-runs-in-your-browser/)). The app has nothing for planning real lights, so this is the most original idea in your new links. Work is **ADD-20**.

| Feature | How it works in Blush | The app now | What to add |
| --- | --- | --- | --- |
| Real light list | Over 100 lights with the maker's brightness and beam data | **Improve.** Set Design has point, sun, spot and area lights with simple power | About 20 common lights first, each with its data source saved |
| Light shapers | Softbox, grid, diffusion, bounce and black flag change the light | **New** | Six basic shapers |
| Light meter | Drop a meter anywhere to read lux and T-stop. Compare light on two sides of a face. | **New** | A meter on the plan, contrast ratio, and settings from ISO, shutter and aperture |
| Sun and weather | Sun direction and height, day or night, weather | **Improve.** Sun angle only | Shared with ADD-19 |
| Power plan | Sockets, cable length, breaker load, generator time, overload warning | **New** | Load total and overload warning first, 230 V as the default for India |
| Gear list | Built from the plan, without repeats | **New** | Lights, stands, cameras and lenses, saved as PDF and CSV |
| Several setups in one scene | Each camera position has its own lighting | **New** | Setups linked to shots |
| Export | PNG or PDF, one or several per page | **Improve.** Scene Map exports PDF, PNG and SVG | Add lighting and gear pages |
| **Light plan to AI prompt** | It has none | **New idea for this app** | Turn the plan into lighting words and a reference frame, so AI shots in one scene keep the same light |

The last row is why this belongs in an AI video app. It gives value even to users who never rent a real light.

**Leave out**

| Feature | Reason |
| --- | --- |
| Copying its light data or artwork | No licence for reuse was found on the page. Use each maker's published data. |
| Cable routing around walls, in the first version | It is a lot of work and helps only real film sets. |
| Room scan import (USDZ), in the first version | Set Design already imports GLB, OBJ and FBX. Add USDZ if users ask. |
| Safety claims | The app must say that power results are estimates and an electrician must check them. |

---

## 5.6 Open Generative AI

[Repo](https://github.com/Anil-matcha/Open-Generative-AI), MIT. Many small studios in one app. Most of its studios send the job to a paid service called MuAPI. **You can learn from the screens, but the clipping and motion engines are not in the repo.**

| Studio | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Lip Sync | Two modes: picture plus voice, or video plus voice. Nine models. | **Improve.** Picture mode exists; video mode does not | The video mode, on any timeline clip or shot | ADD-01 |
| Body Swap (Recast) | Give a video and a character picture. Choose whether to follow the video's or the picture's direction. | **Improve.** One older model of each kind, file upload only | Saved characters, up to 4 people, before and after view | ADD-02 |
| Motion Control | Copies movement from one video onto a character. Can also swap an outfit or product. | **Improve.** Kling 2.6 on the Avatar page | Kling 3, then outfit and product swap | ADD-02 |
| AI Clipping | Give a long video, a prompt, a shape and a number of clips. It returns clips with scores, or only the times. | **New.** The parts exist (transcript, cuts, captions) | The full flow, built with the app's own parts | ADD-03 |
| Vibe Motion | Describe an animation, then change it with another prompt | **New.** Promo templates only fade | Editable scenes that AI fills with data | ADD-04 |
| Layers | Splits a picture into layers. Edit one area, change light or angle. | **Improve.** Photo has layers, masks and fill; Images has relight | Automatic splitting, and sending layers to Design or Composite | ADD-21 |
| Marketing | Product, presenter and format: unboxing, review, tutorial, TV spot | **Improve.** Reel Maker has website, catalogue and presenter input | Formats, saved presenters, product references | ADD-06 |
| AI Influencer | Builds a person from many choices such as age, face, hair and style | **Improve.** The story bible holds characters | A simple character builder that saves to the cast | ADD-02 |
| Cinema | Camera, lens, focal length and aperture menus | **Have it** in Video and Nodes | Nothing | - |
| Workflow | Join models as nodes, use community templates | **Have it.** Nodes with blueprints and graph files | Fix the Sampler node, add sharing | FIX-13, ADD-22 |
| Design Agent, Agent | Chat that plans and makes assets | **Improve.** The assistant can already work on a project | One brief that makes a full set | ADD-09 |
| Image, Video, Audio, history | Forms for many models | **Have it** | Pick up to 14 references with a visible order, where the model allows it | Images page |
| Extend a clip | Continues a finished clip with the same look and sound | **New.** No extend action was found | "Continue this shot" for models that support it, saved as a new take | ADD-07 |
| Local models | Runs small image models on the user's computer | **Improve.** Local AI page exists | Keep the current route; add models only if asked | - |

**Leave out**

| Feature | Reason |
| --- | --- |
| "No content filters" and "spicy" modes | Real people's faces are used here. This brings legal risk and can get provider accounts closed. |
| MuAPI as the only route | One company would control price and uptime. The app already works with several. |
| Resell and white-label offer | It is a sales offer, not a feature. |
| Keys kept in browser storage | The app's encrypted key store is safer. |

## 5.7 Awesome Generative AI Apps

[Repo](https://github.com/Anil-matcha/awesome-generative-ai-apps), MIT. A list of about 70 separate apps, not one product. This table names the useful ones.

| App in the list | How it works | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Clip Anything | Type "the moment they laugh" and get that part | **New** | Search inside a video | ADD-03 |
| AI B-Roll | Reads the script and finds pictures or clips for each line | **New.** Unsplash photos only | Stock video search and AI B-roll, placed above the main clip | ADD-23 |
| Open AI Video Editor | An agent moves clips on the timeline | **Have it.** Timeline tools exist for agents | Nothing | - |
| Open Pomelli | Reads a website and finds the brand's colours, tone and products | **Improve.** Reel Maker reads a website for one video | Save the result as a Brand Kit | ADD-09 |
| Zack D Films generator | One topic becomes a 3D animated explainer | **Improve.** Two explainer styles exist | A 3D look | ADD-04 |
| AI VFX | Adds an effect to a clip from a prompt | **Improve.** Composite has effects | An effect prompt on part of a clip | ADD-07 |
| Social Media Scheduler | Plans and posts to several platforms | **Improve.** Plan only, no upload | Uploads, then dates | ADD-12 |
| Larryloop | Makes swipe posts from a website | **New** | A carousel format in Design | ADD-09 |
| Product photo tools, try-on | Puts a product or outfit into a new picture | **Improve.** Outfits exist in Project work | Product shots for ads | ADD-06 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Watermark removers | They remove ownership and AI marks. That can break law and provider terms. |
| Kissing, ageing, tattoo, body-shape, wedding and royal-portrait apps | Novelty tools, several with high misuse risk. They do not help make a film. |
| Resume, email, blog, SEO, medical and booking apps | Not video work. |
| Separate Nano Banana, Veo and Seedance sites | The app already offers these models in one place. |

## 5.8 Open AI Design Agent

[Repo](https://github.com/Anil-matcha/Open-AI-Design-Agent), MIT. One brief makes a whole campaign. All rows are **ADD-09**.

| Feature | How it works there | The app now | What to add |
| --- | --- | --- | --- |
| Plan from a brief | Lists everything to make: logo, poster, story, 9:16 video | **New** | An editable plan with cost for each item |
| Best model per item | Text posters go to a text-strong model, logos to a vector model | **Improve.** Auto picks by type of job | Rules for text, logo, photo and motion |
| Brand memory | Colours, fonts, logo and tone go into every request | **Improve.** Brand Kit holds logos, an opening clip and a closing clip | Colours, fonts, tone, caption style and banned words |
| Stop and edit at each step | Change or lock one item without starting again | **New for design** | Lock, replace and remake one item |
| Templates | Sizes for posts, ads, thumbnails and posters | **Improve.** Design has 3 | 15 to 20 templates, Hindi included |
| Vector and print export | Turns a picture into SVG, removes the background | **Improve.** The app has an SVG converter; Design saves PNG only | Add both to Design |

**Leave out**

| Feature | Reason |
| --- | --- |
| Its hosted planner | The app can plan with the user's own text model. |
| UI screens, packaging and T-shirt work | Far from video. Users have better tools for these. |

## 5.9 Open AI UGC

[Repo](https://github.com/Anil-matcha/Open-AI-UGC), MIT. A script and pictures become a vertical ad. All rows are **ADD-06**.

| Feature | How it works there | The app now | What to add |
| --- | --- | --- | --- |
| Named references | Up to 7 pictures, used in the text as `@image1` | **Improve.** References exist without this ad flow | Tags with a small picture beside each name |
| Script to ad | One script, one model, one 9:16 clip | **Improve.** Reel Maker does more steps | A quick one-clip mode |
| Change model per run | Same ad on another model | **Improve** | Side-by-side comparison with the cost of each |
| Settings that fit the model | Only shows allowed lengths and sizes | **Have it** | Nothing |

**Leave out**

| Feature | Reason |
| --- | --- |
| Credits, Stripe, Google login | The user brings their own keys to a desktop app. There is nothing to bill. |
| Webhooks and web dashboard | They need a server. The app checks jobs itself. |

## 5.10 Open AI Micro-Drama Generator

[Repo](https://github.com/Anil-matcha/Open-AI-Micro-Drama-Generator). The README says MIT, but there is no licence file. Rows are **ADD-05**.

| Feature | How it works there | The app now | What to add |
| --- | --- | --- | --- |
| Idea to video in one run | Story, script, characters, storyboard, frames, clips, joined film | **Improve.** Project work does this in more depth, with more steps | A "Quick drama" start that fills those steps and stops for approval before spending |
| Fixed and changing features | Face and body stay fixed. Clothes and injuries can change per scene. | **Improve.** Characters and outfits exist | Separate "never changes" from "this scene" |
| Live progress | Shows each stage while it runs | **Have it** | Nothing |

**Leave out**

| Feature | Reason |
| --- | --- |
| Zero manual steps | Mistakes in the first step would be paid for in every later step. |
| Its pipeline code | The app's own has resume, cost limits and take review, which this lacks in its README. |

## 5.11 Vox AI Motion Graphics Generator

[Repo](https://github.com/Anil-matcha/vox-ai-motion-graphics-generator). README says MIT, no licence file. Makes torn-paper collage explainers. Rows are **ADD-04** and **ADD-08**.

| Feature | How it works there | The app now | What to add |
| --- | --- | --- | --- |
| Topic to film | Story beats, one collage picture per beat, motion, voice, music, captions | **Improve.** Explainer has whiteboard and stickman | A collage style |
| Approve the beats | The story plan is shown before any picture is made | **Improve.** Ideas per scene can be edited | A clear approve step with total cost |
| Compare looks | The same beat in 3 or 4 styles | **New** | Pick a look, then lock it (ADD-08) |
| Restyle a talking video | Splits a presenter video by speech and turns it into collage | **New** | Second step, after the topic mode |
| Start from one product photo | Cuts out the product and builds each scene around it | **New** | Link to the UGC ad studio |
| Music under voice | Lowers music while someone speaks | **Have it** in Sound | Use it here |

**Leave out**

| Feature | Reason |
| --- | --- |
| Calling the style "Vox" | It is a media company's name. Call it "Paper collage". |
| AI video for every beat | It costs more and can bend printed words. Move real layers in the app's renderer, and use AI video only when asked. |

## 5.12 Open Character AI

[Repo](https://github.com/Anil-matcha/open-character-ai). README says MIT, no licence file. A chat website with invented characters.

| Feature | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Personality fields | Name, greeting, personality, instructions | **Improve.** The story bible has characters | Speech habits, words they use and avoid | ADD-24 |
| Talk to a character | Chat in their voice | **New** | A small "Test this character" box. It answers from the story bible, can speak with the saved voice, and can save a good line to the script. | ADD-24 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Companion chat site | A different product, with its own safety and age rules. |
| Payments, login, online database | Not needed on a desktop. Its README also warns that one setup command can delete other apps' tables. |

## 5.13 drama-skills

[Repo](https://github.com/zenstory-ai/drama-skills), MIT. Twelve working guides for short drama, written for coding agents. **This is the best source for improving Micro drama.** Most of the guides are in Chinese, so translate the method and keep the MIT notice.

| Feature | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Judge a novel first | Indexes chapters, reads a sample, then says if it is worth adapting | **Improve.** The app imports EPUB, DOCX and PDF | A short report: worth it, risks, number of episodes | ADD-05 |
| Find episode breaks | Reads a long script and marks where each episode starts | **New** | Automatic breaks the user can move | ADD-05 |
| Genre cards | What viewers expect, usual hooks and worn-out plots for each genre | **New.** Micro drama has fixed sample text | Original cards for Indian audiences | ADD-05 |
| Continuity locks | One fixed sentence for a look is pasted unchanged into each prompt | **Improve.** The app checks continuity and locks style | Locks per character, state and prop, with a "missing lock" check | ADD-05 |
| Storyboard with start and end frames | Every cut needs a reason; each shot has a first and, if needed, last frame | **Improve.** Start and end frames exist | A "why cut here" note and a check for joins between shots | ADD-05 |
| Break down a reference drama | Measures shot length, dialogue and where hooks fall, then compares with yours | **New.** Analysis finds cuts and reports on a video | A pacing comparison chart | ADD-25 |
| Preview before paying | Lists every job, prompt and reference first | **Have it.** Bulk queue estimates first | Use the same screen for every batch | ADD-05 |
| Edit list with reasons | Records why each clip starts and ends where it does | **New** | A reason on each Auto Cut decision | ADD-10 |
| Review format | Each problem has a level, place, proof, effect and fix | **Improve.** Requests are simple notes | Use these fields in Requests | ADD-05 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Its Python scripts | They expect Chinese file names and a set folder layout. The app has its own project format. |
| Storing decisions in Markdown files | The app's project file already holds them. Two copies would disagree. |
| Remotion text overlays | The licence needs clearing first. The app's caption tools cover this. |

## 5.14 DramaClaw

[Repo](https://github.com/dramaclaw/dramaclaw), Elastic License 2.0. A full drama production system. **Use the ideas only. Do not copy code, prompts or pictures**, because its licence does not fit with this app's GPL licence.

| Feature | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Agent that builds the node graph | Write a brief. It lays out the nodes, asks you, then runs them. | **Improve.** The app has node tools for outside agents and an assistant | "Plan this for me" in Nodes, with cost and a confirm step | ADD-22 |
| Recipes | Save a working graph and share it | **Improve.** Graphs save to a file | A recipe page with name, picture, inputs and needed keys | ADD-22 |
| Send canvas work to the series | Shows what will change, then moves the result into an episode | **Improve.** Nodes can link to a shot | A preview of changes, and sending several at once | ADD-22 |
| Novel to episodes | Finds episodes, characters and places | **New** | The season builder | ADD-05 |
| Versions per episode | One character keeps one identity but changes look by episode | **Improve.** Outfits exist per project | Looks per episode | ADD-05 |
| Live camera cutting | Press number keys to cut between cameras while the scene plays | **Improve.** 3D Previs cuts by shot list | Live cutting that writes the shot list | ADD-17 |
| 45 ready looks | A wall of short-drama styles | **Improve.** The app has many style presets | A picture wall with search, using original samples | ADD-08 |
| Style from a picture | Reads the look and applies it to the project | **New.** No extract action was found | Read colour, light and texture into the film look | ADD-08 |
| Describe a voice | Type "warm, tired old man" and get a voice | **Have it.** Voice design uses ElevenLabs | Nothing | - |
| Interactive stories | Choices, scores, several endings, a test mode and a web player | **New** | Later, if there is demand | ADD-15 |
| Task centre | Progress, logs, stop and resume for every long job | **Improve.** Job tracking exists in parts | One place for all paid jobs. Do this with FIX-02. | FIX-02 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Its code and "Powered by" badge | The licence forbids some uses and asks for its brand on your screen. |
| Docker, gateway and web server | The app installs as one program. This would make setup harder. |
| Web page builder | Not video. The interactive player is the only web output worth having. |
| Imported outside skills that can run | An unknown file could spend money or read keys. Allow recipes as data only. |

---

## 5.15 OiiOii

[Website](https://www.oiioii.ai). An animation studio run by a team of AI helpers. Studied from public pages and [one competitor's review](https://www.anijam.ai/blog/oiioii-ai-review/), so treat details with care.

| Feature | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Automatic or step-by-step | Choose one click, or approve each stage | **Improve.** Both exist, in different places | One switch at the start of a project | ADD-05 |
| Style library | Pick a look for the whole film | **Improve** | The picture wall | ADD-08 |
| Remake | Rebuild an existing video in another style | **Improve.** Video edit models exist | A "Remake" action that keeps timing | ADD-07 |
| Music video | Song and lyrics become scenes | **Improve.** The app has music-video rules but does not cut on the beat | Beats, lyric timing and cuts | ADD-14 |
| Manga to video | Comic pages become moving shots | **New** | Split panels into shots | ADD-05, later |
| Model ranking | Compare results from several models | **Improve.** The app keeps model status and cost history | A comparison on the user's own prompt | ADD-08 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Named AI helpers as separate characters | The review reports that they lose consistency between them. One assistant with one shared story bible is safer. |
| Hosted credits | The user pays providers directly. |

## 5.16 Higgsfield

[Website](https://higgsfield.ai/). A large hosted studio. Studied from its product pages and [changelog](https://higgsfield.ai/creator-hub/changelog?fpr=gabriel-c5d7b4), without an account.

| Feature | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| [Short Drama](https://higgsfield.ai/blog/higgsfield-short-drama-studio) | Script, then Cast and World, then Episodes. Choose from 4 faces. Draft at 480p, then final. | **Improve.** Micro drama is a form | This three-step screen is the best model for the new page | ADD-05 |
| Editing Room | Choose a moment and change person, angle, place, camera or light | **Improve.** Relight and Pose & Replace exist separately | One screen for all of them, on part of a clip | ADD-07 |
| [Shorts Studio](https://higgsfield.ai/blog/higgsfield-introduces-shorts-studio) | Presenter video from 15 s to 2 min, with presets and a saved presenter | **Improve.** Optional presenter in Reel Maker | Saved presenters and presets | ADD-06 |
| [Faceless Studio](https://higgsfield.ai/blog/faceless-youtube-videos-faceless-studio) | Describe a channel once. It suggests topics and keeps the same style and voice. | **Improve.** Topics and Reel Maker are separate | Channel presets that join them | ADD-13 |
| Motion Designer | Animated text and graphics from a prompt | **New** | Motion graphics | ADD-04 |
| Saved identity (Soul ID) | Trains a consistent person | **Improve.** Characters use reference pictures; its image model is available | Better reference sets first; training only if results are poor | ADD-02 |
| Popcorn storyboards | Several matching frames at once | **Have it.** Storyboard and Burst Frame | Nothing | - |
| Property Studio | Floor plan to 3D to a narrated tour | **Improve.** World, Set Design and Explainer hold the parts | A template that joins them, later | ADD-13 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Open face swap of any person | High risk of harm and legal trouble. Offer character swap with consent only. |
| Copying preset names or samples | They belong to Higgsfield. |

## 5.17 MagicLight

[Website](https://magiclight.ai/). Turns a story into a long video. Studied from its page and [a review](https://www.aiarty.com/ai-video-generator/magiclight-ai.htm).

| Feature | How it works there | The app now | What to add | Task |
| --- | --- | --- | --- | --- |
| Long video | Its page says up to 50 minutes from one story | **Improve.** Script Generator handles long scripts in chapters | Test a full 20-minute film, with resume after a restart | Project work |
| Story templates | Kids, religious, lessons and explainers | **Improve.** Topics exist | Original kids', devotional and moral-story templates | ADD-13 |
| Cast picker | Choose ready characters | **Improve** | Reuse characters from other projects | ADD-05 |
| Remake one scene | Fix a scene without the rest | **Have it** | Nothing | - |
| Cost before making | Shows the price first | **Improve.** Not on every page | The same cost line on every paid button | FIX-05 |
| Music to video | Upload a song | **Improve** | Shared with the music video maker | ADD-14 |

**Leave out**

| Feature | Reason |
| --- | --- |
| Long film with no checks | The review reports weak consistency. Approve the cast and the first scene before the rest. |

---

## Licences

This app is GPL-3.0.

- **MIT, with a licence file:** ScriptFlow, StageFlow, SceneFlow, Open Generative AI, Awesome Generative AI Apps, Open AI Design Agent, Open AI UGC and drama-skills. Code may be reused if its copyright notice is kept. Several of these depend on paid services, so writing it fresh is often better.
- **README says MIT, no licence file:** Micro-Drama Generator, Vox and Open Character AI. Ask the author before copying.
- **Elastic License 2.0:** DramaClaw. Ideas only.
- **Websites:** Camera Mark Visualizer, Blush, OiiOii, Higgsfield and MagicLight. Ideas only. Do not copy names, artwork, text or data.

---

# Part 6. Build order

| Stage | Tasks | Why now |
| --- | --- | --- |
| 1 | FIX-01 to FIX-07 | Stops wasted money, broken defaults and lost scripts |
| 2 | FIX-08 to FIX-15 | Makes later work safe to test |
| 3 | ADD-01, ADD-11, IMP-04, IMP-05, IMP-06 | Lip sync helps dubbing, dialogue and drama |
| 4 | ADD-02, ADD-08, ADD-13 | Reuses the new consent and take flow |
| 5 | ADD-03 | Most parts exist |
| 6 | IMP-01 to IMP-03, ADD-05 | The largest gain for micro drama |
| 7 | ADD-04, ADD-06, ADD-09 | Share one motion and brand system |
| 8 | ADD-18, ADD-19, ADD-22, ADD-25 | Improve pages that already exist |
| 9 | ADD-07, ADD-10, ADD-12, ADD-14, ADD-23 | Valuable, less urgent |
| 10 | ADD-16, ADD-17, ADD-20, ADD-21, ADD-24 | Deeper planning tools |
| Later | ADD-15 | Needs a clear customer |

## First prompt for Claude Code

> Read CLAUDE.md, AGENTS.md, tasks.md and this report. Work only on FIX-01. Check the tracker for an existing row. First write a failing test with a fake network that shows more than one POST for a slow job. Then add the shared helper, move every listed function to it, and run the affected tests and the type check. Make no paid calls. Do not commit or push. Report what changed, what you tested and what is left.

# What was not checked

- The app was not opened, and no paid model was called.
- Pages marked "Light" can still have faults that only appear in use.
- The five websites were studied through public pages and articles, without an account. Some articles were written by competitors or by the companies themselves. Camera Mark Visualizer shows no help text and its tutorial video could not be opened, so its table is based on the labels on its page.
- "No … was found" means a search of the code and page guides. An agent should check again before building.
- fal's stop dates for Aurora, Luma and Wan come from its changelog and need confirming in a fal account.
- Sizes are relative estimates, not schedules.
