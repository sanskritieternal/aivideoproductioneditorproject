# SOUND

## What it is for

ElevenLabs music and sound effects request code.

Make, choose, clean, master and control the music and sound of a film.

Mix the film's sound in three views (Fairlight, Pro Tools, Studio), make AI voice, music and effects, separate stems, measure loudness and deliver a mix.

fal audio and clip jobs: separate sounds, make effects for a video, lip sync, upload with address reuse.

Agent tools for the sound page: mixer, library, voice, music, effects, stems, mastering.

My part: getting a clip's sound in parts for transcription and multicam sync.

Audio mastering only: the Python helpers that even out, shape and export a track (the part of Sound in this reading list).

Audio timeline, voice, music and effects, mastering (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SOUND-01 | Make a sound effect from a description | Unable to verify | KEEP | Request code read; callers not traced and no key used. | src/services/elevenLabsSoundEffects.ts |
| FT-SOUND-02 | Make music with ElevenLabs | Unable to verify | KEEP | Request code read; live checks deferred by the owner. | src/services/elevenMusicService.ts |
| FT-SOUND-03 | Master an audio file (mode, compression, width, loudness target) | Broken | IMPROVE | Works only in a development run; the worker file is not shipped with the installed app. | src/components/AudioMasteringPanel.tsx, electron/audio-mastering-runtime.js:19, package.json:177 |
| FT-SOUND-04 | Remaster a song to match a reference track | Disconnected | INVESTIGATE | No screen calls it. | src/services/audioRemasterService.ts, electron/main.js:1118 |
| FT-SOUND-05 | Ask for a music brief from the cut and generate music or a voiceover in Edit | Fully implemented | IMPROVE | Adds to the Media Bin; voice is free text and no price is shown for voice. | src/components/MusicAssistantPanel.tsx:39-63 |
| FT-SOUND-06 | Generate songs with Sonauto and music or effects with Sonilo | Fully implemented | IMPROVE | Works, but a temporary status error loses the paid task. | src/services/sonautoService.ts:170-200, src/services/soniloService.ts:468-515 |
| FT-SOUND-07 | Choose where the music comes from, approve once, and choose what to do with a video model's own music | Fully implemented | KEEP | Matches the owner's decisions. | src/components/MusicSourcePanel.tsx, src/components/MusicChoiceDialog.tsx, src/services/musicApproval.ts |
| FT-SOUND-08 | Make a clip silent or remove its sound while keeping the original | Fully implemented | KEEP | Stream copy, path checked, original kept. | electron/strip-audio.js:25-45, src/services/silentClip.ts, src/services/stripClipAudio.ts |
| FT-SOUND-09 | Switch between Fairlight, Pro Tools and Studio views; play, stop, timecode, add track | Fully implemented | KEEP | All wired to commands and the shared transport. | src/workspaces/SoundWorkspace.tsx:200-230 |
| FT-SOUND-10 | Mixer: fader, pan, mute, solo, phase, track lock, buses, sends and output routing | Fully implemented | KEEP | Saved in the mix or the shared track and read by the engine. | src/workspaces/sound-pro/commands.ts:249, 289, 504-522 |
| FT-SOUND-11 | Inserts (EQ, compressor, gate, limiter and others) with an editor | Fully implemented | KEEP | Processed by the engine in playback and bounce. | src/workspaces/sound-pro/ui/InsertEditor.tsx, engine/dsp.ts |
| FT-SOUND-12 | Edit clips: move, trim, split, delete, range select, nudge, fades, crossfade, clip gain, edit modes and tools | Partially implemented | IMPROVE | Works, but split mishandles keyframes and Delete prefers an old range. | src/workspaces/sound-pro/ui/SoundTimeline.tsx:150-240, editOps.ts:133, SoundWorkspace.tsx:172 |
| FT-SOUND-13 | Draw and view automation points | Fully implemented | IMPROVE | Points play, but they disable the fader. | src/workspaces/sound-pro/commands.ts:759, engine/mixEngine.ts:416-440 |
| FT-SOUND-14 | Record automation with Touch, Latch or Write | UI only | ADD | No screen code records moves. | src/workspaces/sound-pro/ui/ChannelStrip.tsx:164 |
| FT-SOUND-15 | Record-arm a track | Placeholder | REMOVE | Only flips a flag; the Sound page has no recording. | src/workspaces/sound-pro/ui/ChannelStrip.tsx:192, commands.ts:323-329 |
| FT-SOUND-16 | ADR cue list (role, line, note, done, jump) | Fully implemented | IMPROVE | Saved in the mix; there is no take recording and the role cannot be cleared. | src/workspaces/sound-pro/ui/Panels.tsx:78, commands.ts:930-964 |
| FT-SOUND-17 | Auto-assign stems and Duck music under dialogue | Fully implemented | IMPROVE | Works; Duck overwrites existing automation. | src/workspaces/sound-pro/commands.ts:978, 1060 |
| FT-SOUND-18 | Polish dialogue (Dialog Pro) and before/after compare | Unable to verify | INVESTIGATE | Wired and has unit tests; the sound quality was not listened to. | src/workspaces/sound-pro/engine/dialogue.ts, commands.ts:998, 1045 |
| FT-SOUND-19 | Loudness meters and Measure Mix (LUFS, true peak) | Fully implemented | KEEP | Standard meter with tests; disabled clips are counted. | src/workspaces/sound-pro/engine/loudness.ts, ui/Views.tsx:337 |
| FT-SOUND-20 | Mixdown as WAV, with normalise and stems | Broken | IMPROVE | On Windows the result breaks saving; stems can be silent. | src/workspaces/sound-pro/engine/runtime.ts:31, engine/bounce.ts:127 |
| FT-SOUND-21 | Make AI voice, music (Lyria 2, Sonauto, Eleven Music with parts) and sound effects | Unable to verify | IMPROVE | Traced to the services and the Media Bin; no provider was called. | src/workspaces/sound-pro/SoundBrowser.tsx:207-260 |
| FT-SOUND-22 | Separate stems (Demucs, SAM Audio) and add sound to a picture (Mirelo) | Unable to verify | IMPROVE | Wired; fal runs ask before paying; not run live. | src/workspaces/sound-pro/SoundBrowser.tsx:271-370, falSoundRuns.ts |
| FT-SOUND-23 | Search project and library sound and put it on the timeline | Fully implemented | KEEP | Added to the Media Bin and timeline. | src/workspaces/sound-pro/SoundBrowser.tsx:377, soundSearch.ts |
| FT-SOUND-24 | Find beats in a clip and add or remove beat markers | Fully implemented | KEEP | Markers go to the sequence markers; has tests. | src/workspaces/sound-pro/BeatMarkers.tsx:29, beats.ts |
| FT-SOUND-25 | Audio mastering panel | Unable to verify | INVESTIGATE | The panel itself is outside this reading list. | src/workspaces/sound-pro/SoundBrowser.tsx:595 |
| FT-SOUND-26 | Agent tools: list and run sound commands, transport, library, measure, mixdown | Partially implemented | IMPROVE | Shares the screen's code, so it shares the mixdown fault. | src/mcp/modules/soundTools.ts:254-310 |
| FT-SOUND-27 | Separate music, effects, dialogue or a described sound from a clip (SAM Audio) | Fully implemented | KEEP | Results are added to the project; a running job is picked up again. Not checked live. | src/services/falAudioService.ts:200-265, src/workspaces/sound-pro/SoundBrowser.tsx:353-360 |
| FT-SOUND-28 | Make sound effects that follow a video (Mirelo, 1 to 4 versions) | Fully implemented | KEEP | The used part is cut first and the results are added to the project. Not checked live. | src/services/falAudioService.ts:275-340, src/workspaces/sound-pro/SoundBrowser.tsx:316-324 |
| FT-SOUND-29 | Lip sync a clip to a recording | Fully implemented | KEEP | Only the used part is sent and paid. Not checked live. | src/services/falAudioService.ts:355-393, src/services/lipSyncRun.ts:65 |
| FT-SOUND-30 | Reuse an upload so a retry does not pay twice | Fully implemented | KEEP | Keyed by file hash and account. | src/services/falUploadCache.ts:45-77 |
| FT-SOUND-31 | MAGI-2 reference-to-video | Placeholder | KEEP | Only the request builder exists and no page calls it, as its header says. | src/services/falMagi2Reference.ts:1-49 |
| FT-SOUND-32 | Generate voice, music or effects and put them on the Timeline | Partially implemented | IMPROVE | Single results work; several results in one call are lost or stacked. | src/mcp/modules/soundMediaTools.ts:45-110, :295-319 |
| FT-SOUND-33 | Separate stems (Demucs, SAM Audio) | Broken | IMPROVE | The files reach the Media Bin but the Timeline result is wrong. | src/mcp/modules/soundMediaTools.ts:340-368 |
| FT-SOUND-34 | Mix commands, library search and placement, mastering | Unable to verify | INVESTIGATE | Tool side read; the mixer commands and mastering engine were not traced. | src/mcp/modules/soundTools.ts:39, src/mcp/modules/soundMediaTools.ts:374-502 |
| FT-SOUND-35 | Read a video's sound from disk in parts | Unable to verify | KEEP | Bridge call read; callers not traced. | src/editSound/mediaSound.ts:55 |
| FT-SOUND-36 | Master a track by hand (compression, stereo width, loudness target, ceiling, crossovers) | Broken | IMPROVE | The code is there but the worker script is not in the installed app. | electron/audio-mastering-runtime.js:17-19, package.json build.files |
| FT-SOUND-37 | Automatic streaming master (spotify_auto) | Broken | IMPROVE | Same packaging fault. | scripts/audio_mastering/auto_profile.py:31-71, electron/audio-mastering-runtime.js:19 |
| FT-SOUND-38 | Match the tone of a reference track | Broken | IMPROVE | Not packaged, and doubles the correction when run from source. | scripts/audio_mastering/eq_match.py:37-40 |
| FT-SOUND-39 | See before and after loudness, peak and warnings | Unable to verify | KEEP | Read but not run (librosa is not installed on this PC). | scripts/audio_mastering/metering.py, validation.py, electron/audio-mastering-utils.js |
| FT-SOUND-40 | Matchering remaster | Disconnected | REMOVE | Nothing in src imports the service. | electron/audio-remaster-runtime.js:18-21, scripts/audio_remaster_worker.py |
| FT-SOUND-41 | Three views, tracks, generate audio, library, beat markers, stems, mastering | Unable to verify | KEEP | Labels exist in the source; not traced. | docs/pages/PAGE_SOUND.md |

## How data moves

- Prompt and ElevenLabs key go from the page to ElevenLabs; audio comes back to the caller.
- Text prompts and project cues go to Sonauto, Sonilo, Lyria or ElevenLabs with the user's keys; audio comes back as a blob or file and goes to the Media Bin or the shot. Mastering sends a local file to a Python worker through IPC.
- Reads the shared timeline tracks, clips and media plus the sound mix (project.json soundMix, held in App mcpExtras). Every screen action is a sound command that changes the mix or the timeline; the same commands are MCP tools sound_*. Audio is decoded in the renderer and played or bounced by the app's own mix engine. Mixdowns go to exports/audio and the Media Bin. Generated sound comes from ElevenLabs, Replicate, fal, Sonauto or a custom endpoint into the Media Bin and, if chosen, onto the timeline at the playhead. Export renders the mix with the same engine when a sound mix exists.
- Clips are read in the app, uploaded to fal storage, run in the fal queue; result addresses return as media items added to the project.
- Prompt or clip goes to a provider, the result is added to the media bin, then to Timeline clips and the soundMix extra saved with the project.
- File path to the desktop bridge, or decoded in the window, returned as WAV or FLAC.
- Screen or agent sends a source and optional reference to the main process, which writes a temporary input, runs the Python worker, and returns a 24-bit WAV that is added to the Media Bin.
- Project and library audio and generated audio go on the timeline.

## Works well, keep

- Small request modules with tests
- Music consent and policy are handled in one place
- Removing sound keeps the original file
- Sonilo errors name the task id
- Keys are not sent to download hosts
- One command set serves the screen and the agent tools, with plain error messages
- Stored mix data is normalised and repaired on load
- Own BS.1770 loudness and true-peak code with tests
- Playback, WAV mixdown and export use the same engine
- Paid fal runs ask with a price before sending and check the spend limit
- Pending jobs are recognised and picked up
- Refuses clearly when only the desktop app can cut the clip
- All four paid sound tools check confirm.
- Library audio can be reused without paying again.
- Long camera files are not held whole in memory
- 45 minute limit for in-window decoding
- True peak and loudness are measured before and after.
- Reference influence is reduced when the two tracks differ strongly.

## In use

- Mastering progress is a timer that stops at 92 percent
- Cancel of a Sonauto or Sonilo run stops waiting only; the charge stays
- Keys: F1-F4 edit modes, F6/F7/F8/F10 tools, B split, plus/minus nudge, A automation, Delete or Backspace; Space and J/K/L are handled by the app
- Loading, missing-file and command errors show in the top bar; the generators show one status line
- A generation in progress is not remembered after leaving the page
- The Mirelo result lands at the playhead, so the user must first move the playhead to the clip start
- The user must have Python and set up the environment first.

## Overlaps

- **EDIT**: A second set of split, trim, move and delete functions Suggestion: Share one set; the two already behave differently. (src/workspaces/sound-pro/editOps.ts:133; src/workspaces/edit-pro/editOps.ts:33)
- **EXPORT**: Two audio paths (clip levels or Sound mix) with different speed and duck behaviour Suggestion: Keep both but make their results match, and show which one will be used. (electron/ffmpeg-handler.js:1675; electron/export-settings.js:464)

## Missing

- A working mastering step: the loudness target exists, but mastering fails in the installed app (F-0378, F-0615)
- Before and after comparison at matched level for mastering
- Stop button and real progress for mastering
- Recording of voice-over or ADR takes
- Undo for mixing
- Recording fader moves
- A voice picker (the voice is a typed ID) and use of the voice locked to a character
- Pitch-kept speed change
- Stem export that adds up to the mix
- A test with late state commits.
- A real limiter.
- A before and after listening switch with matched loudness was not seen in the parts read.

## Improvements, best first

- Ship the mastering worker with the installed app
- Retry and resume paid music tasks
- Use one set of mastering limits everywhere
- Replace the timer-based progress bar with worker progress and add a time limit to the Python and pip calls
- Fix the Windows file address of the mixdown and make save survive a bad item
- Filter disabled clips in the engine
- Reuse the Edit page's split and linked edit code
- Put the mix into undo
- Warn before exporting empty stems
- Make the fader work with automation
- Make sure fal result addresses are copied into the project folder (saving was not traced here)
- One batched placement write.
- Use this for Auto Cut transcription
- Package the scripts and keep the Python environment outside the app archive.
- Fix the doubled EQ and the agent tool range.
- Pin Python package versions.

## Tests

- Pure utilities, mixdown, strip-audio, Sonilo and music choice logic are tested. No tests for the Sonauto service or the mastering runtime (path and ready check).
- Tests cover commands, the engine, loudness, WAV, dialogue, beats, fal run guards and the export mixdown. They miss the runtime file address (the MCP test fakes the writer), disabled clips, stems without roles, keyframes on split, Delete with an old selection, and the screen components.
- falAudioHelpers, falUploadCache and falMagi2 tests exist by name; the network service file has no test of its own.
- soundMediaTools has 9 tests and soundTools 5; the harness updates state at once, so the placement fault cannot appear.
- No tests were found for the Python mastering code.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0008 | P0 | After 'Mixdown as WAV' on Windows, the project can no longer be saved | confirmed | src/workspaces/sound-pro/engine/runtime.ts:31 |
| F-0378 | P2 | Audio Mastering cannot work in the installed app | confirmed | electron/audio-mastering-runtime.js:19 |
| F-0379 | P2 | Reference EQ match applies twice the intended correction | confirmed | scripts/audio_mastering/eq_match.py:40 |
| F-0380 | P2 | Stem separation and multi-candidate sound effects lose or stack clips on the Timeline | confirmed | src/mcp/modules/soundMediaTools.ts:83 |
| F-0381 | P2 | Agent mastering tool says EQ match amount is 0 to 1, but the engine reads 0 to 100 | confirmed | src/mcp/modules/soundMediaTools.ts:398 |
| F-0382 | P2 | One failed status check loses a paid Sonilo sound effect or Sonauto song | confirmed | src/services/soniloService.ts:487 |
| F-0383 | P2 | Sound mix changes cannot be undone, and Duck Music overwrites hand-made automation | one reader only | src/workspaces/sound-pro/commands.ts:1075 |
| F-0384 | P2 | Splitting a clip on the Sound page copies all its keyframes into both halves | confirmed | src/workspaces/sound-pro/editOps.ts:133 |
| F-0385 | P2 | Stem files are silent when tracks have no stem role, and stems lose the reverb and other aux returns | partly right | src/workspaces/sound-pro/engine/bounce.ts:127 |
| F-0386 | P2 | Disabled clips are still heard on the Sound page and end up in 'Mixdown as WAV' | confirmed | src/workspaces/sound-pro/engine/mixEngine.ts:214 |
| F-0387 | P2 | After 'Duck Music' or any volume automation the track fader does nothing | confirmed | src/workspaces/sound-pro/engine/mixEngine.ts:435 |
| F-0388 | P2 | Once the project has a Sound mix, clips with changed speed change pitch in the export | confirmed | src/workspaces/sound-pro/engine/mixEngine.ts:509 |
| F-0389 | P2 | Sound page generations do not count toward the spend limit | one reader only | src/workspaces/sound-pro/SoundBrowser.tsx:207 |
| F-0390 | P2 | Automation modes Touch, Latch and Write record nothing | one reader only | src/workspaces/sound-pro/ui/ChannelStrip.tsx:164 |
| F-0391 | P2 | Delete removes an old time range instead of the clip just clicked | confirmed | src/workspaces/SoundWorkspace.tsx:172 |
| F-0613 | P3 | A half-installed mastering environment is reported as ready and cannot be repaired | partly right | electron/audio-mastering-runtime.js:130 |
| F-0614 | P3 | Mastering agent tool accepts values that are then silently changed | confirmed | electron/audio-mastering-utils.js:21 |
| F-0615 | P3 | The mastering limiter only turns the whole track down, so dynamic material misses the loudness target | one reader only | scripts/audio_mastering/limiter.py:13 |
| F-0616 | P3 | The Matchering remaster has a back end but no screen | one reader only | src/services/audioRemasterService.ts:1 |
| F-0617 | P3 | The ADR role box cannot be emptied | one reader only | src/workspaces/sound-pro/commands.ts:959 |
| F-0618 | P3 | Clip gain on the Sound page does nothing for clips with volume keyframes | one reader only | src/workspaces/sound-pro/engine/mixEngine.ts:518 |
| F-0717 | P4 | A second audio remaster engine is wired into the app bridge but nothing uses it | one reader only | electron/audio-remaster-runtime.js:18 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
