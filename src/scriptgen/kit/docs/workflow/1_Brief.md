# Step 1 — Brief

Set the intended audience, tone and any limits in the brief. The Cartoon preset leaves fear, peril and camera movement to the film. Horror and Action keep injury off screen. Comedy avoids jokes built on cruelty.

Goal: one short file that fixes what is being made, so nothing later is
a guess. Output: `Projects/<NN_Short_Title>/1_Brief.md`.

## How to do it

1. Take whatever the user gave you (often only a topic).
2. Fill every field below. Where the user said nothing, use the default
   and mark the line with `(default)` so they can see what you assumed.
3. Read `Niches/<niche>.md` if the niche has a file. If it does not,
   write `niche: General` and carry on.
4. Show the brief and ask for approval, unless `approvalMode: run-all`.

## The file

Write it exactly in this shape: one `key: value` per line, no bullets.

```
topic:
niche:                  (a file name from Niches/ without .md, or General)
promise:                (one sentence: what the viewer knows or feels at the end)
audience:               (who it is for, and what they already know)
lengthSeconds:          (total running time in seconds)
secondsPerShot:         (default 8; the app suggests a length for each format: feature 6, short 5,
                         microdrama 4, commercial 3, music-video 3, documentary 8, social 3,
                         explainer 6, audiobook 10, animated-series 5, podcast 15, corporate 6,
                         game-trailer 3. The brief keeps 8 unless the user or the format asks for another)
productionFormat:       (feature | short | microdrama | commercial | music-video | documentary |
                         social | explainer | audiobook | animated-series | podcast | corporate |
                         game-trailer)
aspectRatio:            (16:9 | 9:16 | 1:1 | 4:5 | 2.35:1)
narrationLanguage:      (language and script, e.g. Hindi in Devanagari)
onScreenText:           (none | key terms | full quotes)
narratorSetup:          (one narrator | narrator plus speaking characters | characters only)
narratorVoice:          (man | woman | boy | girl; default man)
visualStyle:            (one named look, plus two or three words on palette and light;
                         if the request gives a style id such as VS-08, copy that style's
                         line from Visual_Styles/STYLE_INDEX_1000.md)
filmLook:               (optional: none, or the look the user wants in words, e.g. "warm amber with a little
                         mist, light leak, strength 60"; step 3 turns it into the keys of section 9a)
tone:                   (three words at most)
mustInclude:
mustAvoid:
preferredSources:       (books, sites or traditions the user wants used first)
structure:              (a file name from Structures/; default is the niche's)
titleCardSeconds:       (optional; default is secondsPerShot)
bannerSeconds:          (optional; default is secondsPerShot)
endCardSeconds:         (optional, 5 to 20; default is secondsPerShot)
cardNarration:          (on | off; on means the title card and chapter banners are spoken, see
                         Structures/README.md "Spoken cards"; default on; the end card is always silent)
approvalMode:           (step-by-step | run-all)
extras:                 (none | youtube | instagram — optional step 6, see workflow/6_Extras.md)
videoResolution:        (optional Setup line: 480p | 720p | 1080p | 1440p | 2160p; the size every clip is filmed at; empty = the editor's own setting)
imageSize:              (optional Setup line: 1K | 2K | 4K; empty = the editor's own setting)
chainLongShots:         (optional Setup line: yes | no; yes = a shot longer than the longest clip the video model makes is filmed as chained clips and joined)
musicVolume:            (optional Setup line: 0 to 100, how loud the music is under the narration)
musicDuck:              (optional Setup line: yes | no, the music dips while the narrator speaks)
musicFadeIn:            (optional Setup line: seconds, 0 to 30)
musicFadeOut:           (optional Setup line: seconds, 0 to 30)
```

The Setup lines (`secondsPerShot`, `aspectRatio`, `videoResolution`, `imageSize`, `chainLongShots`,
`narrationLanguage`, `narratorVoice`, `musicVolume`, `musicDuck`, `musicFadeIn`, `musicFadeOut`) are the
film choices of Project Setup in the editor. Leave one empty to follow the editor's own setting. The
editor fills its Project Setup from them when the package is imported.

Remove the hints in brackets when you fill the file.

## Defaults when the user gives only a topic

| Field | Default |
|---|---|
| `lengthSeconds` | 600 for a main video, 60 for a short |
| `secondsPerShot` | 8 |
| `productionFormat` | `explainer` for teaching content, `short` for under 90 seconds, `animated-series` for a cartoon episode |
| `aspectRatio` | 16:9; 9:16 when `productionFormat` is `social` or `microdrama` (the app gives those two a vertical frame); 2.35:1 when `productionFormat` is `feature` (the app's feature frame). `short` is 16:9 in the app |
| `narratorSetup` | one narrator |
| `narratorVoice` | man |
| `onScreenText` | key terms |
| `filmLook` | none (left out) |
| `structure` | the default named in the niche file |
| `titleCardSeconds`, `bannerSeconds`, `endCardSeconds` | left out, which means one shot each |
| `cardNarration` | on (an older brief with no such line is read as off) |
| `approvalMode` | step-by-step |
| `extras` | none |

Planned shot count = `lengthSeconds ÷ secondsPerShot`, rounded. State it
in your message to the user so the size of the job is clear.

**Short films with the YouTube extra.** Every beat of the structure is one
chapter, and YouTube needs every chapter to be at least 10 seconds. With
8-second shots that means two shots per beat, so a seven-beat structure
(Character_Story) needs at least 14 shots (112 seconds), and a six-beat one
12 shots. If the brief asks for a shorter film, raise `lengthSeconds` or drop
`extras: youtube`; the checker warns about it.

## Formats the app knows

From the December 15 appendix (`PRODUCTION_FORMATS`). The aspect ratio is the
project's; the video ratio is what the app's video models are asked for.
The seconds per shot are suggestions for the format; the brief default stays 8.

| `productionFormat` | Project aspect ratio | Video aspect ratio | Suggested seconds per shot |
|---|---|---|---|
| `feature` | 2.35:1 (235:100) | 21:9 | 6 |
| `short` | 16:9 | 16:9 | 5 |
| `microdrama` | 9:16 | 9:16 | 4 |
| `commercial` | 16:9 | 16:9 | 3 |
| `music-video` | 16:9 | 16:9 | 3 |
| `documentary` | 16:9 | 16:9 | 8 |
| `social` | 9:16 | 9:16 | 3 |
| `explainer` | 16:9 | 16:9 | 6 |
| `audiobook` | 16:9 | 16:9 | 10 |
| `animated-series` | 16:9 | 16:9 | 5 |
| `podcast` | 16:9 | 16:9 | 15 |
| `corporate` | 16:9 | 16:9 | 6 |
| `game-trailer` | 21:9 | 16:9 | 3 |

`aspectRatio` in the brief takes 16:9, 9:16, 1:1, 4:5 or 2.35:1. A `feature`
uses 2.35:1, the app's feature frame; the checker reports any other value.
