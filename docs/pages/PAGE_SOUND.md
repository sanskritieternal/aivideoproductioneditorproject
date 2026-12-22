<!-- guide: pages | title: Sound | page: SOUND | summary: Mix the project's audio and generate voice, music, effects and stems. -->

# Sound

The Sound page mixes the audio on your timeline and creates new sound. One mix is shown in three views.

## What you can do here
- Switch between **Fairlight**, **Pro Tools** and **Studio** views.
- Play the timeline and add tracks with **+ Track**.
- Under **Generate**, make **Voice**, **Music**, **SFX** or **Stems**.
- Browse project and library audio under **Library**.
- Use the **Mastering** tab.
- In Studio view, set stem levels, press **Assign Stems**, **Duck Music Under Dialog** or **Measure Mix**, and save with **Mixdown as WAV**.

## Steps
1. Open **Studio** view for a compact layout.
2. Under **Generate**, pick a type, choose a provider if offered, and describe what you want.
3. Leave **Place result at the playhead in the timeline** ticked to put it on the timeline.
4. Press the generate button.
5. Press **Assign Stems** and check each track's role.
6. Press **Measure Mix** and read the loudness and mix check.
7. Press **Mixdown as WAV**.

## Good to know
- Voice uses ElevenLabs or MiniMax. MiniMax runs through Replicate. With a voice endpoint saved in Settings, AI providers, **Your voice endpoint** is a third choice.
- Music uses Google Lyria 2 or Sonauto v3. Sonauto needs its own API key. Lyria 2 always makes about 30 seconds; for Sonauto you choose about how long the song should be. SFX from a description uses ElevenLabs (0.5 to 30 seconds) and needs your ElevenLabs key.
- **Separate stems** uses Demucs and needs connected API keys.
- Generation and stem separation can use provider credits.
- A line under each button shows what it costs, from the price list.
- **Mirelo** makes 1 to 4 variants. When the clip starts later in its video, the desktop app cuts that part out first and sends only that.
- **SAM Audio** (under **Stems**) and **Mirelo** run on fal with your fal key and ask before spending. If a run stops while fal is still working, run the same request again within a few hours: the result is fetched without a new charge or a second count against your spending limit.
- In Studio view, **Polish dialogue** cleans up speech on your computer, for free. Give a track the role **Dialogue**, pick a preset such as Cinema or Rescue, and press **Put on dialogue tracks**. **A: Original / B: Polished** lets you compare before and after.
- **Edit page** takes you to the editing timeline.
- The top bar is the same bar as on the other pages: the view buttons (Fairlight, Pro Tools, Studio), play, the time, **+ Track** and **Edit page**. The panels below keep their docked layout and follow the app colours in light and dark.
