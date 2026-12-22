# Plan 103: checks that need your own keys

These parts were built and tested with stand-ins for the providers. No paid call was made. Tick a line when you have seen it work.
Prices are from the price list in the app; look at the price line next to the button before you press.

## Replicate

- [ ] Sound, Music, Lyria 2: "Generate music" makes **one** prediction on your Replicate page and the piece is about 30 seconds.
- [ ] Compositing, OpenPose: one press, one prediction.
- [ ] Project, Filming, Build soundtrack from cues (two shots, one with a music cue longer than 30 s): the music repeats until the shots end, the effect stops with its shot.

## fal

- [ ] Lip sync (Avatar, Lip sync tab): an 8 s clip and a short recording with LatentSync. The mouth follows the voice and the new clip has the same length.
- [ ] Lip sync on the timeline: the new take is in the same place, and the export shows the AI label.
- [ ] Swap character, H3 Max Recast, 768p: a 5 s clip with one person and one project character (about $1.20). The scene stays, the person is your character, the sound is the original.
- [ ] Swap character, Kling 3 Motion Control Standard: a 3 s clip (about $0.40). Your character copies the movement.
- [ ] Swap character with a clip of 20 s or more with a cut in it: the parts join without a jump and the length is the same.
- [ ] World, Look, "Compare looks": two looks on one scene (two pictures), then "Use for the project".
- [ ] Avatar, MiniMax H3 Max Lip Sync: a short portrait and a 5 s voice give a talking clip.
- [ ] Compositing, Reframe: an 8 s clip from 16:9 to 9:16.
- [ ] Sound, SFX, Mirelo 2.0: with a video clip selected, the sound follows the clip.

## ElevenLabs

- [ ] Voice, "Speak as one conversation": two speakers, two voices, one recording.
- [ ] Voice, a Gujarati sentence with the default model.
- [ ] Sound, Music, Eleven Music: a short piece.
- [ ] Sound, SFX, ElevenLabs: "door slam", 3 seconds. You hear an effect, not music, and it is about 3 seconds.

## Gemini (the key needs credit)

- [ ] Images, Nano Banana: one picture.
- [ ] Make Video, Gemini Omni Flash 1.2: one clip of 3 seconds.
- [ ] Live Director Mode: say one sentence, get an answer, press Stop; the microphone light of Windows goes off.

## Sonauto

- [ ] First: does Sonauto still answer at the old address? If a song fails with a network or 404 error, tell me and I change the address to api.treblo.com (APP-996).
- [ ] Sound, Music, Sonauto v3, 60 s: a song of about that length.

## Sarvam

- [ ] Voice, Sarvam: one Hindi and one Gujarati sentence. The words and the language are right.

## Series builder (Microdrama)

Text steps use the text model chosen in Settings; a model you use through a signed-in account costs nothing extra for each question.

- [ ] Screenplay tab: paste a Hindi script and press Check. Each "Found" shows a real line from the script.
- [ ] Story: import an EPUB, then Report and Find breaks. The risks make sense, breaks can be moved, no text is lost.
- [ ] Episodes: write one script. It is in Hindi and fits the cast and the last cliffhanger.
- [ ] Send an episode to an empty folder, close and open the app. The project is 9:16 and 480p, and the series is still there. (free)
- [ ] Give a person fixed clothes, send, then make 2 pictures in different scenes. The clothes and hair are the same.
- [ ] Film one shot. The clip is 9:16 and its prompt holds the fixed words.
- [ ] Change the script of episode 2 and press Remake. The old project and the other episodes did not change. (free)
- [ ] After filming: Lip sync (LatentSync, $0.20 up to 40 s) and Swap in this clip (about $1.17 for 5 s). Each gives a new take; the old take stays.

## AI Clipping

Text and word-timing services are not in the price list: check the price at the provider. Local Whisper is free.

- [ ] A talk of 5 to 10 minutes with local Whisper: press Find moments and play each clip. No clip starts or ends inside a word, and scores and titles fit.
- [ ] A 60 minute talk (13 sound requests and about 5 text requests): press Stop once, then Go on. Finished parts are not asked again.
- [ ] A clip with two people: press Suggest where the speaker is, then drag one frame. Your own positions stay.
- [ ] Ask the text model for a moment in other words. The right place is in the list.
- [ ] Approve 3 clips, export, send one to the timeline. Size, crop, captions and sound are right. (free)
- [ ] Change page during a run, come back, restart the app. The work is still there. (free)

## Script Cue Timeline, Nodes, Scene Map, Analysis

- [ ] Script Cue Timeline, Gemini Flash: check a short clip against its script, confirm one time, check again. The confirmed cue did not move. Send one missing part to Requests.
- [ ] Nodes, Plan from a brief: write two sentences, Make a draft, Place on the canvas. Cost and keys show first, and nothing runs until Approve & run.
- [ ] Nodes: save a recipe, open it on another computer. No errors, the needed keys are listed, the file has no key. (free)
- [ ] Scene Map: load your own location picture, Set scale with two points, measure the same distance. It equals the length you typed. (free)
- [ ] Scene Map and Set Design show the same sun after you set place, date and time. (free)
- [ ] Analysis, Compare pace: your episode and two references. Numbers and times match what you see, and the CSV opens. (free)

## Brand Kit, Design, Motion graphics, UGC ads

- [ ] Brand Kit, Read website: your own site. The colours and words fit, and nothing is saved until you choose it. (free)
- [ ] Brand Kit, Campaign: 3 items in Hindi with one price. Every number is one you wrote, the text is readable, a locked item stays after Plan again.
- [ ] Design: remove a background (Replicate) and make a picture with a second model. The price shows first.
- [ ] Motion graphics: describe a film of 20 to 30 s in Hindi with your text model. The plan makes sense, no invented number passes, the export has the voice and captions of the preview.
- [ ] Motion graphics: write "make scene 2 shorter and warmer". Only scene 2 changes. Undo brings it back.
- [ ] UGC ads, Seedance 2.0 (fal, about $2.42 for 8 s): one product, one presenter, one ad. The product keeps its shape and label, the face stays the same, the words are the script.
- [ ] UGC ads: the same ad with a second model. Both play side by side with their costs.
- [ ] UGC ads: three presenters of the same hook. Each has its own face and the same words.
