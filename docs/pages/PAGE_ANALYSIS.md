<!-- guide: pages | title: Analysis | page: ANALYSIS | summary: Get AI feedback on a video and turn pictures or videos into prompts and shot lists. -->

# Analysis

Use this page to check how viewers may react to your work, and to study reference pictures and videos. Standard mode calls it QC.

## What you can do here
- **Viewer reaction**: run **Quick Scan**, **Deep Analysis**, an audio pass or **Analyze Audience Fit**.
- **Image to prompt**: make one prompt for each picture, then copy them or send them to the image or video queue.
- **Video master prompt**: make one structured prompt from frames of a video.
- **Video breakdown**: find cuts, read the shots, then export CSV, download the shots file or send it to a project.
- **Compare pace**: measure how videos are cut and how much is talked, beside your own episode.

## Steps
1. Open **Viewer reaction**.
2. Press **Select File** or drag in a video. You can add a .txt script for context.
3. Press **Quick Scan** for a fast check on sampled frames, or **Deep Analysis** for the full video.
4. Read the scene feedback and recommendations.
5. For sound only, press **Upload Audio**, then **Analyze Audio**.

## Compare pace
1. Open **Compare pace**. Add your episode as a video file, or tick **Use the storyboard plan of this project** when you have not filmed yet.
2. Add up to six reference videos, each up to 60 minutes long. Use only videos you may analyse.
3. Press **Measure**. This is free. ffmpeg reads the files on this computer and nothing is uploaded.
4. Look at the strips: blocks are shots, the line below is talking, the upright line is the hook. The table shows average shot, cuts in a minute, talking time, hook, last shot and the quiet at the end, and how your episode differs.
5. The hook is the first moment in the opening where something changes: a cut, talking, or a jump in the sound. If the real hook is somewhere else, type its second.
6. If too many or too few cuts are found, change **Find cuts** and measure again. **Save as a table** makes a CSV file. It numbers the references and leaves out their file names.

Talking time is an estimate from the sound. Singing can count as talking, and a whisper can be missed. The tool gives only numbers and times: nothing of a reference's story, names or lines is read or copied.

## Good to know
- Deep Analysis and the audio pass need a Gemini API key.
- Quick Scan and Audience Fit can also use a local vision model chosen in Local AI.
- The picture tools follow **Settings, AI providers, Models**. Claude Code works there in the desktop app with your own sign-in.
- The two video tools and Compare pace need the desktop app.
- Cloud runs can use paid quota; Claude Code runs count against your sign-in limits.
- AI feedback is an estimate, not audience testing.
- **Auto Upgrade to Deep** is off unless you tick it: it is a second, paid run on the whole video.
