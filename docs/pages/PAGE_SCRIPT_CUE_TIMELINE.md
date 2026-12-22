<!-- guide: pages | title: Script Cue Timeline | page: SCRIPT_CUE_TIMELINE | summary: Mark time-coded cues on a reference video to check it against the script. -->

# Script Cue Timeline

Script Cue Timeline loads a reference video and lets you mark time-coded cues on it, so you can check whether the footage matches the script, scene by scene or shot by shot.

## What you can do here
- Load a video from this computer, or paste a remote video URL and press **Load URL**.
- Scrub the video with its own controls or the time slider.
- Press **Add cue at current time** to drop a cue starting at the playhead.
- Edit each cue's label, category, start time, end time and note.
- See which cue is playing right now under the video.
- Press **Auto-fill from Review all takes** to seed cues from shots that already have a take review or comparison, with their score if one is known. This never overwrites a cue you already gave real start and end times.
- Press **Export cues** to save the cue list as a JSON file, and **Import cues** to bring one back in.

## The script panel
- When the project has script text, it is shown in a scrolling, plain-text panel.
- Select (highlight) any stretch of the script with your mouse, then press **Add cue here** to make a new cue anchored to that exact text, starting at the video's current time. The cue remembers the quote it was made from.
- If the project has no script text yet, this panel says so and the rest of the page still works as before.
- Press **Generate cues with AI** to have this app's own configured text model read the whole script and propose a list of cues (label, category and an anchoring quote from the script). It never invents timecodes — new cues come in at 0:00 to 0:00, the same way auto-filled cues do, so you set the real start and end yourself. The button is grayed out until a text model is chosen and ready in Settings.
- Press **Resync cues** after the script text changes to re-find each cue's anchored quote in the new text and keep cues lined up with the lines they came from.

## Does the clip show the script?
This panel compares the loaded clip with the script. It needs a Gemini API key, because Gemini watches the whole clip with its sound. The price stands beside the button.
1. Choose what to compare with: the whole script, the text you selected in the script panel, or one shot. One check takes at most 80 parts.
2. Press **Check**. Each part of the script is marked **Shown**, **Partly shown**, **Missing** or **Not checked** (the model gave no answer).
3. A time marked **Suggested** comes from the model and is not a cue. Press it to look at that moment. Press **Confirm time** when it is right; then it becomes a cue. **Confirm all** does this for every suggested time.
4. A cue that already has a time is never changed, also when you run the check again.
5. If the model is wrong, choose the right result in the list. For a missing part press **Yes, missing**.
6. Choose the shot to make again and press **Send to Requests**. All parts you confirmed as missing or partly shown go into one request on the Requests page.
Things that happen in the clip but are not in the script are listed below the parts. The model can be wrong, so look at the clip before you confirm.

## Categories and colors
- Every cue can be given a category: Dialogue, Action, Camera, Shot, Audio, VFX, Transition or Environment. Each has its own color, shown as a small dot or left-border wherever the cue appears.
- A cue with no category is shown as "Uncategorized".

## Four ways to view the cues
Switch between them with the view buttons above the cue list:
- **List**: the original editable list, one row per cue with every field.
- **Timeline**: one horizontal lane per category, with each cue drawn as a colored block positioned by its start and end time, and a line marking the current playback position. Click a block to jump the video there.
- **Cards**: cues grouped into small clusters when they sit close together in time, shown as rows of cards you can click to jump to.
- **Compact**: a dense table (category, label, start, end) for scanning a long cue list quickly.
Every view shows every cue, and clicking a cue always seeks the video to its start.

## Nudging, looping and following
- Select a cue (click it in any view) to see its nudge controls: four small buttons each for Start and End (-0.5s, -0.1s, +0.1s, +0.5s) to fine-tune its timing without retyping numbers.
- Press **Play cue** to jump the video to the cue's start and play. Turn on **Loop** first to have playback jump back to the start automatically whenever it reaches the cue's end.
- Turn on **Follow playback** to have the page scroll the current view so the cue that is playing right now stays in view, without fighting you if you scroll elsewhere yourself.

## Timing buffers
A small panel lets you set how many seconds before and after a cue's own window still count as "near" it (used when deciding which cues are active at the current time). Leave both at 0 for today's exact behavior.

## Steps
1. Load the reference video (and, if the project has one, the script shows automatically).
2. Play or scrub to the moment you want to mark.
3. Press **Add cue at current time**, or select text in the script and press **Add cue here**, then type the label, pick a category, and adjust the start and end times.
4. Repeat for each line or shot you want to check, or press **Generate cues with AI** to get a starting list from the whole script.
5. Switch views (List, Timeline, Cards, Compact) to check the cues however is clearest.
6. Use **Export cues** to keep a copy, or **Auto-fill from Review all takes** to start from shots you have already reviewed.

## Good to know
- A new cue starts with a short default window around the time you pressed **Add cue at current time**; drag or type the exact start and end you want.
- Auto-filled cues, and cues the AI proposes, start at 0:00 to 0:00 on purpose — they only seed the label (and for AI cues, category and quote), never a guessed time. Set the real start and end yourself.
- Cues are kept with the project when a parent page saves them; this page only edits the cue list it is given.
