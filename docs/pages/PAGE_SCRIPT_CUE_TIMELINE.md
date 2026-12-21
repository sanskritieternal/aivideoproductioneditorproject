<!-- guide: pages | title: Script Cue Timeline | page: SCRIPT_CUE_TIMELINE | summary: Mark time-coded cues on a reference video to check it against the script. -->

# Script Cue Timeline

Script Cue Timeline loads a reference video and lets you mark time-coded cues on it, so you can check whether the footage matches the script, scene by scene or shot by shot.

## What you can do here
- Load a video from this computer, or paste a remote video URL and press **Load URL**.
- Scrub the video with its own controls or the time slider.
- Press **Add cue at current time** to drop a cue starting at the playhead.
- Edit each cue's label, start time, end time and note.
- See which cue is playing right now under the video.
- Press **Auto-fill from Review all takes** to seed cues from shots that already have a take review or comparison, with their score if one is known. This never overwrites a cue you already gave real start and end times.
- Press **Export cues** to save the cue list as a JSON file, and **Import cues** to bring one back in.

## Steps
1. Load the reference video.
2. Play or scrub to the moment you want to mark.
3. Press **Add cue at current time**, then type the label and adjust the start and end times.
4. Repeat for each line or shot you want to check.
5. Use **Export cues** to keep a copy, or **Auto-fill from Review all takes** to start from shots you have already reviewed.

## Good to know
- A new cue starts with a short default window around the time you pressed **Add cue at current time**; drag or type the exact start and end you want.
- Auto-filled cues start at 0:00 to 0:00 on purpose — the auto-fill only seeds the label and score, never a guessed time. Set the real start and end yourself.
- Cues are kept with the project when a parent page saves them; this page only edits the cue list it is given.
