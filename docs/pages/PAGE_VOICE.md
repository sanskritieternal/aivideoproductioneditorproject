<!-- guide: pages | title: Voice | page: VOICE | summary: Turn text into speech with free or paid voices and place it in your project. -->

# Voice

The Voice page turns text into speech. You can add the clips to Media, to the timeline or under storyboard shots.

## What you can do here
- Choose an engine: Edge neural voices (free), Azure, Windows, Local (offline), Gemini, Sarvam (Indian languages), ElevenLabs, MiniMax or a custom server.
- Type text or use **Import script file**.
- Make one clip, one per paragraph or one per line.
- Give characters fixed voices with **Character voices**.
- Fix how words are said under **Pronunciation**.
- Use script tools, dubbing and translation panels.
- Adjust speed, pitch and volume where the engine allows.
- Save captions for clips.

## Steps
1. Pick an engine at the top, then a voice on the left.
2. Type or paste your text. Blank lines separate paragraphs. Write [pause 1s] for silence.
3. Choose how to split it under **Make**.
4. Press **Speak**.
5. Play each clip, then press **Add to Media** or **Timeline**. **All to Timeline** places them in order.
6. For storyboard shots, use **Record missing lines**, then **Place under shots**.

## Good to know
- Your script, the clips and a batch that is still running stay when you open another page. **Stop** is there when you come back, and each clip goes into the voice history as soon as it is made. The typed script is also kept after a restart.
- A dub is made as one clip per line, so **Place the dub** can find each line.
- The bar at the top holds the engine tabs, **Character voices** and **Speak**, so the main button is always in the same place.
- Edge, Windows, Local, speaker tools and offline transcription need the desktop app.
- Edge voices need no key but use an unofficial Microsoft service that can change.
- Local voices are installed once, about 126 MB.
- **Sarvam** speaks Hindi, Gujarati, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Odia and Indian English. It takes the language from the letters of your text. It has not been tried with a real key yet.
- **Speak as one conversation** (ElevenLabs, when the text has two or more speakers): all speakers are in one recording, so they react to each other. Use **Speak** when you want each line as its own clip. Not tried with a real key yet.
- Gujarati text with ElevenLabs is spoken with Eleven v3, because the default model does not know Gujarati.
- Azure, Gemini, Sarvam, ElevenLabs and MiniMax need their keys. Paid engines use provider credits.
- Voice history is kept by the desktop app.
- With the custom server engine, you can pick a voice endpoint saved in Settings, AI providers. An agent can list the saved endpoints (never their keys) and pick one too. For one outside your computer and network it must confirm first.
- **Import script file** takes Word (.docx), PDF, EPUB and text files. A book with more than 4,000 words asks which chapters to load, and the contents page and Gutenberg header pages are left out. A PDF set in two columns is read one column after the other. Footnotes (smaller numbered notes at the foot of a page) move to a last chapter called **Footnotes**; untick it if you do not want them spoken. A speckled scan is cleaned before it is read. Check the text, because unusual layouts can still come out in the wrong order.
- Offline transcription (Whisper small and turbo) cannot read Gujarati speech: on real recordings the words come out wrong or one word repeats until it runs out. Use another transcription provider for Gujarati. Hindi, English and other languages are not affected.
- Offline transcription checks for a sentence that was said twice but written once. This reads some parts again, so it can take longer. It cannot catch every case.
