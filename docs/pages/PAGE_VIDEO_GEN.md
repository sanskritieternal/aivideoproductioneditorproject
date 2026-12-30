<!-- guide: pages | title: Video | page: VIDEO_GEN | summary: Generate short video clips from a prompt and optional guide images, video or audio. -->

# Video

The Video page makes motion clips with AI video models. You describe the clip, choose an engine, and add only the guides that model needs.

## What you can do here
- Choose a **Video Engine**, a format, a duration and a **Resolution** (480p, 720p, 1080p, 1440p or 2160p).
- Add a **Start Frame**, end frame, audio or other references when the model supports them.
- Open **Guides, References & Advanced Controls** for model settings.
- The built-in **Veo 3.1** and **Veo 3.1 Fast** cannot take element reference pictures: with one added, nothing is sent and the page says so.
- With a **VEO Studio online** model (your own endpoint), add a start frame (Veo 3.1 Lite also takes an end frame), or use **Add as Element Ref** on library pictures: up to 3 with Veo 3.1 Lite (8 seconds), up to 10 with Omni 10. Use frames or element references, not both. A frame of another shape is cut to the clip's shape from the middle.
- With another OpenAI-compatible video endpoint of your own, you can add one start frame.
- Use library images with **Use as Start** or **Use as End**.
- Open **Camera: shot type, lens, movement** under the prompt to pick a shot type, a lens and a camera movement (and a second movement that follows the first). They add the same camera words the Filming step of a project writes. Leave them on Auto to write the camera yourself.
- Turn on **Use the open project's film look**.
- Try **Burst Frame** to get 20 settings from one start image.
- Burst Frame fits its prompt to the model you picked. For MiniMax it is short (at most 2,000 characters), and if the model cannot make 5 seconds, the clip length changes to the nearest one it can.
- With the model on **Auto**, the page says under the price which model it would use. Auto only uses models whose key you have added; if none can do the job it says which key is needed and sends nothing.
- With two or more results, **Compare clips** shows two side by side.

## Steps
1. Write in **What should the video show?**
2. Pick the engine. Read the notes under **Selected model** to see what it needs.
   Under **Selected model**, a short line says what was checked for that model and when. Open it to see the last 10 checks: date, kind, maker, what was run, what came back and what it cost, when known. "Credentials checked" only means a key was accepted; only "Successful sample" means a clip was really made. A clip you make yourself adds a sample line. Nothing is checked or paid for by itself. In Settings, when you press **Test key** for Replicate, ElevenLabs, xAI or Google Gemini and the key is accepted, every model of that maker gets a free "Credentials checked" line (once a day). For Gemini only the free model list counts; the tiny request that checks its credit is never recorded, so a Gemini key with no credit left still gets the line.
3. Choose the format, duration and resolution.
4. Add a start frame or other guide if the model asks for one.
5. Check **Request that will be sent** and the estimated cost. Open **Prompt for ...** under the prompt to read the final text, with any camera words.
6. Press **Generate Video**. If the button says to complete items, add what is missing first.
7. See the clip under **Latest results**.

## Good to know
- Word rules: when the open film applies them "When sending" or "Both" (Project work, Setup), a clip prompt with a listed word shows you the change before it is sent.
- The bar at the top holds **Generate Video** (or **Stop waiting** while it runs) and, under it, small chips for the engine, duration, format and readiness. The button carries a "credits" tag when a price is known.
- Generating video needs API keys connected in Settings. A model of your own endpoint needs only that endpoint's key, or no key if the server runs on your computer or network.
- Each generation can use credits or your provider account.
- Formats, lengths and guides differ between models.
- Each engine can make only some resolutions. If you pick one it cannot make, the page uses the nearest one it can and tells you under the buttons. Until you pick, every engine uses its own default size, so nothing gets more expensive by itself. Larger sizes usually cost more, and the estimate is for the default size.
- Veo 3.1 and Veo 3.1 Fast (Replicate) and Veo 3.1 Lite (VEO Studio) take 720p or 1080p. 1080p on VEO Studio needs a plan that allows it. Omni 10 makes 720p only.
- Some engines have a fixed size (for example Gemini Omni and Kling). The page says so instead of showing buttons.
- Each engine offers only the lengths it can make, and the length you pick is sent to it. Veo 3.1 and Veo 3.1 Fast (Replicate) offer 4, 6 or 8 seconds, Kling 2.5 Turbo offers 5 or 10 seconds, Wan 2.2 I2V Fast offers 5, 6 and 7 seconds, and P-Video offers 1 to 20 seconds (P-Video ignores the length when you add audio). If a project shot asks for a length the engine cannot make, the note under the model says which length it will use.
- **Lightricks Audio to Video** has no length or size choice. The clip is as long as the audio you add, so the page shows "Follows your audio" instead of a length list and no size buttons.
- There is no 8K option, because no engine makes 8K. Under each finished clip, **Upscale to 8K** opens the Upscale page with that clip, the 8K size and the Bria Video model, the one video model there that reaches 8K. It runs on the Upscale page and has its own cost, shown there first. The button is not shown in Simple mode, which has no Upscale page.
- With a VEO Studio endpoint, you can enter an old job ID to fetch a result without generating again.
- The camera choices are remembered for the page. They are added to your prompt when you generate, and the **Prompt for ...** box under the prompt shows the result. A movement can carry a note (for example "may not work") from tests with video models. The notes are only advice. Burst Frame sends its own prompt unchanged, so the camera box is hidden there.
- The film look switch needs an open project.
- **Unfinished paid jobs**: if the app stops waiting for a job (the connection drops, it takes too long, or the app is closed), the job is listed under **Activity**. Press **Fetch** there to bring the result into the Media Bin. Jobs stay listed for a day.
