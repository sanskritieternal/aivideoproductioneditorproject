# VOICE

## What it is for

Makes speech for the Voice page, the Filming narrator and dialogue panels and other pages, with several engines, dubbing, transcription, clean-up and a saved history. This reader covered the engine back ends and the parts listed, not the Voice workspace screen itself.

Turn a script into spoken clips with nine voice engines, help choose voices, direct, translate, dub and check them, and put them in Media, the Timeline, the storyboard or caption files. I read all the voice services in the list and the whole Voice page. Several boxes on the page are separate components that I did not read.

Voice and Script Flow tools: speak, dialogue, captions, translate, dub, convert, check.

Make voice clips from text (guide read).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-VOICE-01 | Speak with the free Edge voices, Azure and Windows voices, with Hindi and other Indian languages | Partially implemented | IMPROVE | Works through IPC, but Edge accepts cut-off audio. | electron/edge-tts.js:186, electron/azure-tts.js, electron/windows-tts.js |
| FT-VOICE-02 | Speak with Sarvam (Indian languages) | Fully implemented | KEEP | Traced to request and usage record; not run with a real key. | src/services/sarvamVoice.ts:96, src/services/voiceStudio.ts:361 |
| FT-VOICE-03 | Speak with your own voice server or a VEO Studio endpoint, and test it | Fully implemented | KEEP | Address checks and no redirects; not run against a live server. | electron/custom-voice-server.js, src/components/VoiceServerBox.tsx:24 |
| FT-VOICE-04 | Record one narrator voice for the whole film, redo, stop | Partially implemented | IMPROVE | Also records character lines and skips the spending limit. | src/components/NarratorPanel.tsx:114, src/services/narratorVoice.ts:53 |
| FT-VOICE-05 | Get a suggested free narrator voice, choose clip sound under narration, see whether lines fit the clip | Fully implemented | KEEP | Saved to the story bible and used when filming and judging length. | src/components/NarratorPanel.tsx:71, src/services/narrationFit.ts:33, src/services/narrationClipSound.ts:44 |
| FT-VOICE-06 | Place recordings on the Timeline and assemble a rough cut with music lowered under speech | Fully implemented | KEEP | Writes Timeline clips through the studio context. | src/components/NarratorPanel.tsx:155 |
| FT-VOICE-07 | Record the speaking shots with each character's voice before filming; see route warnings with one-click fixes and conversation hints | Fully implemented | IMPROVE | Works, but the speaker matching can pick the wrong person. | src/components/DialogueRoutePanel.tsx:65, src/services/dialogueRoute.ts:104 |
| FT-VOICE-08 | Change a filmed clip's voice into the character's ElevenLabs voice | Fully implemented | KEEP | Asks first, stores the recording and strips model sound when possible; not run with a key. | src/components/DialogueRoutePanel.tsx:123, src/services/voiceConvertClip.ts:28 |
| FT-VOICE-09 | Direct a line, dub a clip, translate, transcribe (Gemini, Scribe, Deepgram, offline) and get word timings | Unable to verify | KEEP | Services and boxes read and answers are kept to avoid paying twice; the parent page wiring and paid calls were not run. | src/components/VoiceDubBox.tsx:66, src/components/VoiceTranslateBox.tsx:50, src/services/transcriptionService.ts:206 |
| FT-VOICE-10 | Clean a voice clip (rumble, hum, level) | Fully implemented | KEEP | Pure processing that makes a new clip and leaves the original. | src/services/voiceClean.ts:239, src/services/voiceCleanClip.ts:14 |
| FT-VOICE-11 | Keep, play, remove and clear the history of made clips | Partially implemented | IMPROVE | Works, but a damaged list leads to loss of the audio. | electron/voice-history.js:62, src/components/VoiceHistoryPanel.tsx:24 |
| FT-VOICE-12 | ElevenLabs tools: account, voices, voice settings, cloning, design, multi-speaker dialogue, pronunciation | Unable to verify | KEEP | Code read with consent and confirm steps; never run with a key (owner deferred). | src/services/elevenLabsService.ts:200, src/components/ElevenVoiceSettingsBox.tsx:30 |
| FT-VOICE-13 | Choose a voice engine and voice (Edge, Azure, Windows, local, Gemini, Sarvam, ElevenLabs, MiniMax, custom server), search, filter and favourite voices, set speed, pitch and volume | Fully implemented | KEEP | Each choice is saved on this computer and passed to the engine call. | src/services/voiceStudio.ts, src/workspaces/VoiceStudioWorkspace.tsx:1323-1505 |
| FT-VOICE-14 | Hear a voice sample and compare up to four voices on one line | Fully implemented | KEEP | Recordings are reused in the session and paid engines ask before several are made. | src/services/voiceHear.ts, src/workspaces/VoiceStudioWorkspace.tsx:464-488 |
| FT-VOICE-15 | Speak a script as one clip, per paragraph or per line, with a cost question, Stop, and reuse of lines already spoken | Partially implemented | IMPROVE | It works, but results and text are lost if the page is left. | src/workspaces/VoiceStudioWorkspace.tsx:661-708, src/services/voiceSpeak.ts, src/services/voiceLineStore.ts |
| FT-VOICE-16 | Write pauses, shown\|spoken words, moods, speed, sound cues and comments in the script | Fully implemented | KEEP | Parsed, warned about, and applied to each engine that can follow them. | src/services/voiceScript.ts, src/services/voiceMood.ts, src/services/voiceJoin.ts |
| FT-VOICE-17 | Direct a line in plain words (angrier, slower), in English, Hindi or Gujarati | Unable to verify | KEEP | The logic reads well; the box component itself was not read and the word lists say no native speaker checked them. | src/services/voiceDirect.ts, src/services/voiceDirectWords.ts, src/workspaces/VoiceStudioWorkspace.tsx:1667 |
| FT-VOICE-18 | Several speakers with a voice for each, character voices, and placing them as a dialogue on separate tracks with gaps, quiet cut and level match | Fully implemented | IMPROVE | Works, but ordinary 'Word:' sentences are taken as speaker names. | src/services/voiceSpeakers.ts, src/services/voiceTrim.ts, src/workspaces/VoiceStudioWorkspace.tsx:760-800 |
| FT-VOICE-19 | Speak all speakers as one ElevenLabs conversation | Partially implemented | IMPROVE | Ignores the pronunciation list; the code says it was not run with a real key. | src/workspaces/VoiceStudioWorkspace.tsx:711-735, src/services/elevenDialogue.ts |
| FT-VOICE-20 | Pronunciation list: add, scope to a voice or language, import, export, and give the words to transcription | Fully implemented | KEEP | Saved on this computer and applied to every spoken line except the conversation path. | src/services/voicePronunciation.ts, src/services/voiceKeyTerms.ts |
| FT-VOICE-21 | Backup voice when the free Edge voices are down (ask, automatic or stop) | Fully implemented | KEEP | Traced from the setting to the batch run. | src/services/voiceFallback.ts, src/workspaces/VoiceStudioWorkspace.tsx:1739-1800 |
| FT-VOICE-22 | Takes, New take, Clean voice, Add to Media, Timeline, download, remove and Clear | Fully implemented | KEEP | Each button updates the clip or calls the app's media and timeline functions. | src/workspaces/VoiceStudioWorkspace.tsx:1268-1320 |
| FT-VOICE-23 | Voice history of finished clips | Fully implemented | IMPROVE | Saved only after a whole batch ends; desktop app only. | src/services/voiceHistory.ts, src/services/voiceHistoryClient.ts, src/workspaces/VoiceStudioWorkspace.tsx:151-171 and :1921 |
| FT-VOICE-24 | Captions for one or all clips (several formats and looks), word times by transcription | Fully implemented | KEEP | Files are downloaded and say where their times came from. | src/services/voiceTiming.ts, src/workspaces/VoiceStudioWorkspace.tsx:833-875 |
| FT-VOICE-25 | Check what was said, and check that a voice stays the same (also against a character's reference) | Fully implemented | KEEP | Flags only and never changes audio; the offline speaker engine was not run. | src/services/voiceQc.ts, src/services/voiceDrift.ts, src/services/voiceReference.ts, src/workspaces/VoiceStudioWorkspace.tsx:876-960 |
| FT-VOICE-26 | Change a clip into another ElevenLabs voice | Unable to verify | KEEP | The page flow is complete and asks first; the convert service was not read. | src/workspaces/VoiceStudioWorkspace.tsx:973-1018 |
| FT-VOICE-27 | Translate the script | Fully implemented | KEEP | The service checks answers and retries missing lines; the box component was not read. | src/services/voiceTranslate.ts |
| FT-VOICE-28 | Dub a clip: lines with their times, place on the Timeline, lower the original sound, subtitles, keep speaker voices | Partially implemented | IMPROVE | The one-speaker case fails with the default clip split. | src/services/voiceDub.ts, src/services/voiceDuck.ts, src/workspaces/VoiceStudioWorkspace.tsx:1156-1260 |
| FT-VOICE-29 | Record storyboard narration and place it under the shots | Partially implemented | IMPROVE | Recording works; placing fails after the project is reopened (read from code). | src/workspaces/VoiceStudioWorkspace.tsx:1020-1065 |
| FT-VOICE-30 | Import a script file (text, Markdown, Fountain, Word, PDF, EPUB) | Unable to verify | KEEP | Wired to the text box; the file readers were not in my list. | src/workspaces/VoiceStudioWorkspace.tsx:1521-1540 |
| FT-VOICE-31 | Self-test of each engine, custom server setup, local voice install, speaker tools and offline transcription | Unable to verify | KEEP | Service logic was read; the panels and the desktop engines were not run. | src/services/voiceSelfTest.ts, src/services/voiceSelfTestRun.ts, src/services/voiceServer.ts, src/services/whisperChunks.ts, src/services/whisperRepeats.ts |
| FT-VOICE-32 | List of open-source voice models in the custom server column | Fully implemented | KEEP | A display catalogue only; nothing is downloaded or run. | src/services/voiceModels.ts |
| FT-VOICE-33 | Paid speech, conversion, transcription and self-test ask for consent | Fully implemented | KEEP | Each uses confirmSpending, which also asks the person. | src/mcp/modules/voiceScriptFlowTools.ts:288, :534, :841, :1093, :1129 |
| FT-VOICE-34 | Translate a script and read a direction note with a text provider | Partially implemented | IMPROVE | Consent is only asked for Gemini. | src/mcp/modules/voiceScriptFlowTools.ts:456-470, :1016-1027 |
| FT-VOICE-35 | Lower or mute the original sound under a dub | Partially implemented | IMPROVE | Ignores track locks. | src/mcp/modules/voiceScriptFlowTools.ts:696-720 |
| FT-VOICE-36 | Choose engine, import script, character voices, pronunciation, captions | Unable to verify | KEEP | Labels exist in the source; not traced. | docs/pages/PAGE_VOICE.md |

## How data moves

- Text comes from the Voice page text box or shot voiceover fields. The voice is resolved from endpoint, character profile, narrator, then Settings default. Requests go to Electron main (Edge, Azure, Windows, offline, custom server) or straight from the page to ElevenLabs, Gemini, Sarvam or Deepgram with keys from local storage. Audio becomes Media Bin items and shot voiceoverUrl (saved with the project); history goes to userData/voice-history; kept transcripts and translations go to IndexedDB; usage goes to the usage ledger.
- Text comes from typing, ScriptFlow, a script file, the storyboard or a clip's transcript. It is split into lines, pauses and tags are read, the pronunciation list is applied, and the text goes to the chosen engine (desktop bridge or provider). The audio becomes a media item held by the page. From there it goes to Media, the Timeline, the shot's voiceover field, a downloaded caption file, or the voice history in the app data folder. Spoken lines are remembered in the browser database (300 MB, 30 days). Settings, pronunciations and keys are in local storage.
- Text or clip goes to a voice or transcription engine; results go to the media bin and Timeline; pronunciations and answers are stored locally.
- Text to a voice engine; clips are saved.

## Works well, keep

- One rule (resolveVoice) picks the voice and says which earlier choice was passed over
- Paid batches ask first and name the voice
- Kept transcripts and translations avoid paying twice
- History ids are checked so no path comes from the page
- Cost is asked before batches, with the character count, and already spoken lines are reused.
- Backup rules never mix two voices in one narration without saying so.
- The custom server key is tied to the server's address and redirects are not followed.
- Most logic is in pure files with their own tests.
- Messages say plainly when a check is an estimate or when something was not placed.
- Free local engines are told apart from paid ones.
- 58 tool tests.

## In use

- Recording loops show progress and a Stop button and stop at the first error
- Panels hide themselves when there is nothing to do
- The page has three columns: voices, text and tools, clips. The text column holds many folded boxes.
- Long runs show a status with Stop in the top bar; leaving the page removes it.
- Engines that need the desktop app or a key say so before anything is spoken (Gemini, ElevenLabs and MiniMax keys are found only when the call fails).
- No live use in the app was done; keyboard behaviour was not checked.

## Overlaps

- **SCRIPTFLOW**: ScriptFlow narration (voiceBatch.makeNarration, voiceCast) and the Filming panels decide voices in two ways Suggestion: Share one voice-choosing function so a character sounds the same everywhere. (src/services/voiceCast.ts:45, src/services/resolveVoice.ts:58)

## Missing

- Per-line speaker shown and editable before a batch recording
- Spending limit on manual voice batches
- The script and clip list are not part of the project and do not survive a page change.
- Making a new voice clip for a storyboard shot whose narration text has changed is not flagged.
- No single queue view for long voice runs that keeps going while working elsewhere.

## Improvements, best first

- Keep character lines out of narrator recording
- Make history clean-up safe after a damaged list
- Retry truncated Edge chunks
- Check spend in the recording loops
- Keep the text, clips and dub state across page changes, and save each clip to history as it arrives.
- Make one clip per line whenever a dub is active.
- Link each shot's recording to its media item by id.
- Ask before treating a single 'Word:' prefix as a speaker.
- Apply pronunciations to the conversation path, and keep the parts already made if a later part fails (the dialogue function now discards them).
- Share one 'is this text provider paid' rule.

## Tests

- Good unit coverage of the pure services and Electron modules. No test covers narrator recording of a film with character lines, a second history listing after damage, an Edge close before turn.end, or the React panels.
- About 40 test files cover the pure voice and Whisper logic. There is no test of the Voice page itself, of the engine calls in voiceStudio.ts, or of the whole path from dub script to placement, which is why the one-speaker dub fault is not caught.
- 58 tests in voiceScriptFlowTools.test.ts.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0106 | P1 | 'Record narrator' and the Autonomous run record the characters' own dialogue lines in the narrator voice | confirmed | src/services/narratorVoice.ts:53 |
| F-0107 | P1 | Typed script and made clips are lost when you open another page | partly right | src/workspaces/VoiceStudioWorkspace.tsx:147 |
| F-0108 | P1 | Dubbing a clip with one speaker cannot be placed: the whole script is spoken as one clip | confirmed | src/workspaces/VoiceStudioWorkspace.tsx:1715 |
| F-0497 | P2 | Edge voice keeps a cut-off clip as a success when the connection drops mid-sentence | confirmed | electron/edge-tts.js:186 |
| F-0498 | P2 | One damaged voice-history list leads to all saved voice clips being deleted | confirmed | electron/voice-history.js:67 |
| F-0499 | P2 | Opening another film while voice lines are recording can put them on the other film's shots | one reader only | src/components/NarratorPanel.tsx:139 |
| F-0500 | P2 | Translate and direction tools skip confirm and spending limits for a paid online text provider other than Gemini | one reader only | src/mcp/modules/voiceScriptFlowTools.ts:463 |
| F-0501 | P2 | Two speakers written in Hindi letters in one shot are not refused; one voice reads both, names included | confirmed | src/services/dialogueSequences.ts:15 |
| F-0502 | P2 | A sentence that starts 'Note:' or 'Remember this:' loses those words | confirmed | src/services/voiceSpeakers.ts:25 |
| F-0503 | P2 | 'Speak as one conversation' ignores the pronunciation list | confirmed | src/workspaces/VoiceStudioWorkspace.tsx:711 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
