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
