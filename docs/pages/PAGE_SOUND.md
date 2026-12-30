<!-- guide: pages | title: Sound | page: SOUND | summary: Mix the project's audio and generate voice, music, effects and stems. -->

# Sound

The Sound page mixes the audio on your timeline and creates new sound. One mix is shown in three views.

## What you can do here
- Switch between **Fairlight**, **Pro Tools** and **Studio** views.
- Play the timeline and add tracks with **+ Track**.
- Under **Generate**, make **Voice**, **Music**, **SFX** or **Stems**.
- Browse project and library audio under **Library**, and search it by name or by the description it was made from. **Timeline** puts a sound from another project on this timeline.
- Select a music clip in Studio view and press **Add beat markers**.
- Use the **Mastering** tab.
- In Studio view, set stem levels, press **Assign Stems**, **Duck Music Under Dialog** or **Measure Mix**, and save with **Mixdown as WAV**.
- Splitting a clip also splits its linked picture or sound, and each half keeps its own part of any keyframes.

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
- Music uses Google Lyria 2, Sonauto v3 or Eleven Music. Sonauto needs its own API key; Eleven Music uses your ElevenLabs key. Lyria 2 always makes about 30 seconds; for Sonauto you choose about how long the song should be. SFX from a description uses ElevenLabs (0.5 to 30 seconds) and needs your ElevenLabs key.
- **Eleven Music** makes 3 seconds to 10 minutes. Tick **Write the song in parts, with lyrics** to give each part its own words, length (3 to 120 seconds) and style. Its price is not in the app's price list, so check it at ElevenLabs.
- Tick **Loop** for an ambience such as rain or a busy street. The end of the sound runs into its start, so you can repeat the clip on the timeline.
- After a song is made you see its tags and lyrics, when the provider sends them, and a licence note. They are saved with the song and shown again under **Library**. The note points to the provider's own terms; your plan with the provider decides if you may use the song commercially.
- **Add beat markers** listens to the selected audio clip on your computer, for free. Choose every beat, every 2nd or every 4th. It works best on music with a clear, steady beat; when none is found it adds nothing. You see the markers on the timeline of the **Edit page**. **Remove all beat markers** takes away only these markers.
- **Separate stems** uses Demucs and needs connected API keys.
- Generation and stem separation can use provider credits.
- A line under each button shows what it costs, from the price list.
- **Mirelo** makes 1 to 4 variants. When the clip starts later in its video, the desktop app cuts that part out first and sends only that.
- **SAM Audio** (under **Stems**) and **Mirelo** run on fal with your fal key and ask before spending. If a run stops while fal is still working, run the same request again within a few hours: the result is fetched without a new charge or a second count against your spending limit.
- In Studio view, **Polish dialogue** cleans up speech on your computer, for free. Give a track the role **Dialogue**, pick a preset such as Cinema or Rescue, and press **Put on dialogue tracks**. **A: Original / B: Polished** lets you compare before and after.
- **Edit page** takes you to the editing timeline.
- The top bar is the same bar as on the other pages: the view buttons (Fairlight, Pro Tools, Studio), play, the time, **+ Track** and **Edit page**. The panels below keep their docked layout and follow the app colours in light and dark.
