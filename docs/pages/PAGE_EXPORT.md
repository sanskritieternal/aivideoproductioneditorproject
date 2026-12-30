<!-- guide: pages | title: Export | page: EXPORT | summary: Choose a format and render your timeline to video, stills, audio or interchange files. -->

# Export

Use this page to turn your timeline into finished files. It has the same name, Export, in every mode and on the bottom bar.

## What you can do here
- Switch between the **Premiere** and **DaVinci** layouts.
- Export a media file, project interchange file, still image, image sequence or audio only.
- Choose a preset, format, codec, frame size, frame rate and bitrate.
- Export the entire sequence or an In/Out range.
- Add overlays, timecode, brand kit logos, captions or an output LUT.
- Queue several jobs.
- For a project made from a series episode, the series intro and end card are part of every export. Right after such a project is opened the page shows "Reading the series intro and end card..." for a moment; add and render work when it is done.

## Steps
1. Add clips to the timeline and save the project in a folder.
2. Open **Export** and choose what to export.
3. Enter a file name and pick a preset.
4. Adjust settings and set In and Out if you need only part of the video.
5. Press **Export**, or **Add to queue** (**Add to render queue** in DaVinci layout) to render later.
6. Open the output when the job finishes.

## Good to know
- FFmpeg rendering needs the desktop app. By default files go to the project's exports folder.
- Titles in the exported file are drawn the same way as in the monitor: the same size on the frame, place, slide and fade, keyframes, scale, blur and **auto contrast**. Export draws them first (the job shows **Drawing titles**), so a film with many or moving titles takes a little longer. Auto contrast checks the picture under a title four times a second. Titles are laid over the finished picture, also over clips on a higher track.
- A clip with effects on a video that plays from a smaller preview copy is rendered from your original. If the computer cannot play the original (for example a ProRes .mov), a full-size copy of the used part is made first.
- A title or overlay with transparency (for example a lower third) keeps its see-through background in the export. The export uses the original file you imported when it sits next to the project copy. Baked effect frames are reused only when nothing in the film has changed since the last job in the same run.
- In a browser you can use **Fast (browser)** (WebM without audio), a PNG still or interchange files.
- Interchange formats include FCPXML 1.10, OpenTimelineIO, Nuke and Natron. Import into other tools is not verified for all of them, and FCPXML is not for Premiere Pro.
- Interchange files (FCPXML, EDL, OpenTimelineIO, Nuke, Natron, manifests) are saved in the project folder under **exports/interchange**, and the finished job shows the full path. If the project has no folder yet, or you are in a browser, the file is saved with Save as instead.
- Social and cloud uploads are not available here.
- Imported MOV, MKV and very large videos play from a smaller preview copy. The FFmpeg export always uses your original. **Fast (browser)** uses the original too where the computer can play it, and warns you when it can only record the preview copy.
- After an FFmpeg export the file is read back; a job that says **Saved, but check the file** tells you what looks wrong.
- **Check delivery**: every finished video job has a **Check delivery** block. After an FFmpeg export the video is read again for a picture that does not move, a black picture, silence, a sound that may clip, a loudness that misses the target you set, and a frame rate that differs from the project. Each problem names the time in the file and shows the proof when you hold the pointer over it. **Accept** marks a problem as meant (a long silence you wanted); the mark belongs to that one exported file, and **Undo** takes it back. **Check delivery** (or **Check again**) reads a file you exported earlier. In the **DaVinci** layout the finished job shows the whole block. In the **Premiere** layout it shows one line under the job ("Check: 2 to look at."); hold the pointer over it to read the problems, and switch to the DaVinci layout to accept them. If this computer's copy of FFmpeg cannot do one of the checks, the block says which check was skipped and still shows the others. It only warns: it never stops an export, and nothing in your project changes.
- **Pacing**: for a video or audio file the page shows numbers counted from your clips: how many shots, the average and middle shot length, how many cuts there are and per minute, the shortest and longest shot, shots under 2 s or over 8 s, stretches where no picture plays, how much of the film is spoken (the same clips **Lower music under voices** treats as voices), and how long no sound clip plays. Each picture clip on a video track that is not muted counts as a shot, so clips stacked on several tracks add shots. The same timeline always gives the same numbers.
- **Hardware encoder**: **Automatic** tries the graphics card in your PC (NVIDIA, then AMD, then Intel Quick Sync) on one tiny picture first, and uses it only if it really works; otherwise the export uses the CPU straight away. You can also choose NVIDIA NVENC, AMD AMF or Intel Quick Sync yourself. If your choice is not on this PC, the job says so and uses the CPU. When an export is finished, the job also says which video encoder made the file, for example **Saved. Video encoder: NVIDIA H.264 (h264_nvenc).** 10-bit H.264 and 12-bit HEVC always use the CPU.
- **Lower music under voices** (Audio settings, on only when the sound comes from the clips): while a voice clip speaks, every other audio clip goes down by the amount you pick (10 dB by default), 0.15 s before the voice starts and back up 0.4 s after it. A voice clip is one with word times or speech runs, or one made by a voice maker. The sound of a video clip is not lowered. It is not used when the project has a Sound mix or **Audio from Mixer** is on: the note under the setting says so, and the finished job says **Lower music under voices was not applied**. Use **Duck music** on the Sound page for a Sound mix.
- **AI label** (Effects settings, **Automatic** by default): when a person in a clip was changed by AI (lip sync, character swap), the film gets a small "AI-generated content" label. Choose the corner, turn it on for every film, or turn it off. With or without the label, the file's comment says what was changed, without the person's name. The browser engine cannot write the label. Rules differ by country and platform, so check the ones you publish to.
- **Hide corner mark** (Effects settings, off by default): some clips, for example those from the hosted VEO Studio Veo 3.1 Lite model, carry a small "Veo" mark in the bottom-right corner. **Blur the bottom-right corner** softens a box there (about 14% of the width by 9% of the height, a little in from the edges), so the mark is hidden and the rest of the picture is not touched. **Crop the edges** cuts 5% off every side and zooms back to the full size; it is simple, but it also loses a little of the picture on every side and only hides a mark that sits within that 5% strip. Both work at any export size. It needs the FFmpeg engine, it applies to video, still and image sequence outputs (not audio only), it is applied before the look, timecode, name, image overlay and brand kit logos, so those are never blurred, and it is saved with the other export settings and copied into each queued job. An assistant can set it with `export_settings_set` (`effects.hideCornerMark`: `off`, `blur` or `crop`).
- A render goes on when you open another page. Come back to Export and press **Cancel** to stop it.
- A picture that cannot be read (a damaged file) stops the export before it renders, and the message names the file. Replace the picture and export again.
- Rendering does not use AI credits.
- In the **Premiere** layout the preview is first: it is the large part on the left, with Range, Scaling, In and Out, the summary and the preflight list under it. **Destinations** and the **Settings** of the chosen destination sit on the right, one above the other. In a narrow window they stack under the preview. The **DaVinci** layout keeps its three columns.
- An export never writes over an earlier file. If the name is taken it gets a number (`name-2.mp4`; a picture sequence gets a new folder). A failed or cancelled export leaves what was there.

A job in the queue belongs to the project it was added in. If another project is open when it should render, it does not render: it says which project it came from. Open that project and press Retry.
