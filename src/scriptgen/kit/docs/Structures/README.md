# Script structures

A structure is the order of beats a script follows. Each niche has a
default; the brief's `structure:` line can name a different one.

| File | Beats | Use it for |
|---|---|---|
| `Story_Arc.md` | Hook → Promise and context → Rising story → Re-hook or twist → Climax → Deep dive → Teaching and reflection → Close | Niche default (see below) |
| `Explainer.md` | Hook → Context → Core explanation → Worked example → Limitations → Takeaway and CTA | Niche default (see below) |
| `How_To.md` | Hook → Result first → What you need → Steps → Common mistakes → Recap and CTA | Niche default (see below) |
| `Case_File.md` | Hook → What happened → Evidence → Competing explanations → What is known → Takeaway | Niche default (see below) |
| `List.md` | Hook → Why this list → Items in order → Best one → Takeaway | Niche default (see below) |
| `Character_Story.md` | Cold open → Setup → Problem → Attempts → Climax → Resolution → Tag and close | Niche default (see below) |
| `Myth_vs_Fact.md` | Hook → Why people believe it → Beliefs tested → What is true instead → How to check next time → Takeaway and CTA | Health_Medicine, Ayurveda, Science_Math_Space, History_Archaeology |
| `Comparison.md` | Hook → What is compared and why → Point by point → Where each one wins → Which for whom → Takeaway and CTA | AI_Software_Tech, Business_Finance, Education_Careers, Transport_Vehicles, Travel_Geography |
| `Problem_Solution.md` | Hook → The problem → Why it persists → What works → Proof and limits → First step and CTA | Psychology_Society, Business_Finance, Health_Medicine, Home_Lifestyle, Nature_Earth_Environment |
| `Timeline.md` | Hook → Where it begins → Milestones in order → The turning point → Where it stands now → What comes next | History_Archaeology, AI_Software_Tech, Science_Math_Space, Transport_Vehicles, Government_Law |
| `Biography.md` | Hook → Origins → The making → The trial → The achievement → Legacy → Close | History_Archaeology, Sanatan, Arts_Culture, Sports_Games, Science_Math_Space |
| `Question_Answer.md` | Hook → Why these questions → Questions in order → The one most people miss → Takeaway and CTA | Government_Law, Health_Medicine, Business_Finance, Education_Careers, Sanatan |
| `Journey.md` | Hook → Where and why → Stops in order → The high point → Practical notes → Close | Travel_Geography, Sanatan, Nature_Earth_Environment, History_Archaeology |
| `Review.md` | Hook → What it is and who it is for → Tested point by point → What falls short → Verdict → Takeaway and CTA | AI_Software_Tech, Film_Media, Transport_Vehicles, Education_Careers, Design_Crafts |
| `Festival.md` | Hook → What and when → The story behind it → How it is observed → What it means → Close | Sanatan, Arts_Culture, Food_Agriculture, Travel_Geography |
| `Verse_Teaching.md` | Hook → The text and its source → Part by part → Its setting → In daily life → Close | Sanatan, Psychology_Society, Education_Careers, Science_Math_Space |
| `News_Explained.md` | Hook → What happened → Background → Why it matters → What is not yet known → What comes next | Government_Law, Business_Finance, AI_Software_Tech, Science_Math_Space, Security_Crime |
| `Experiment.md` | Hook → The question and the guess → The setup → The test → The result → Why it happens → Takeaway and CTA | Science_Math_Space, Education_Careers, Engineering_Industry, Food_Agriculture |
| `Two_Sides.md` | Hook → The question and its stakes → The case for → The case against → Where they agree and differ → What would settle it → Close | Government_Law, Psychology_Society, Future_Speculative, History_Archaeology |
| `How_It_Is_Made.md` | Hook → The finished thing → Raw materials → Stages in order → Checks and risks → Where it goes → Takeaway and CTA | Engineering_Industry, Food_Agriculture, Design_Crafts, Transport_Vehicles |
| `Fable.md` | Opening image → Who and what they want → Trouble → Tries → The turn → The moral → Close | Cartoon, Sanatan, Education_Careers, Pets |
| `Song_Bhajan.md` | Intro → Verses → Outro | Named in the brief for sung devotional pieces (bhajan, kirtan, aarti, chalisa); no niche default |

The first six are niche defaults. The other fifteen are used only when
the prompt names one (`Structure: Timeline`).

## Default structure for each niche

| Niche | Default structure |
|---|---|
| Sanatan | `Story_Arc` |
| History_Archaeology | `Story_Arc` |
| Arts_Culture | `Story_Arc` |
| Film_Media | `Story_Arc` |
| Science_Math_Space | `Explainer` |
| AI_Software_Tech | `Explainer` |
| Business_Finance | `Explainer` |
| Education_Careers | `Explainer` |
| Health_Medicine | `Explainer` |
| Ayurveda | `Explainer` |
| Engineering_Industry | `Explainer` |
| Psychology_Society | `Explainer` |
| Nature_Earth_Environment | `Explainer` |
| Future_Speculative | `Explainer` |
| Transport_Vehicles | `Explainer` |
| Home_Lifestyle | `How_To` |
| Food_Agriculture | `How_To` |
| Design_Crafts | `How_To` |
| Pets | `How_To` |
| Security_Crime | `Case_File` |
| Government_Law | `Case_File` |
| General_Knowledge | `List` |
| Travel_Geography | `List` |
| Sports_Games | `List` |
| Cartoon | `Character_Story` |

The same line is in each niche file under "Script and shots".

## Reading a structure table

- **Beat**: one part of the script. Beats are used in the order given.
- **Share**: how much of the running time the beat takes, cards
  included. Stay within the range; the checker warns when a beat is
  more than two points outside it.
- **Chapters**: `1` means the beat is exactly one chapter in bible §13.
  `1+` means one or more; a structure has at most one such beat, the
  one that grows with the length of the film. So the number of chapters
  is never smaller than the number of beats.
- **Card**: what the beat's chapter opens or ends with (see below).

Chapter names in the bible stay about the content ("Chapter 3: The
Birth of Ekadashi Devi"), not the beat name.

## The frame: opening, banners, closing

Every film of 90 seconds or more has the same frame around its
structure.

| Card value | What is added | Where | Planned length |
|---|---|---|---|
| `none` | Nothing | | |
| `title` | Title card showing the film's title | First shot of that beat's chapter, straight after the hook | One shot (`secondsPerShot`, normally 8 seconds) |
| `banner` | Chapter banner showing the chapter's title | First shot of each chapter in that beat | One shot |
| `end` | End card with no text, calm, with clear space | Last shot of the film | One shot |

A card lasts as long as any other shot, so every shot in the film has
the same length. A card may be given two shots' length (16 seconds)
when there is a reason, for example an end card that needs more room.

The user can set other lengths in the brief, and then those are used
exactly:

```
titleCardSeconds: 3
bannerSeconds: 3
endCardSeconds: 10
```

Leave these lines out, or empty, for the default. The end card must
stay between 5 and 20 seconds, the span YouTube uses for end screens.

**Opening.** The hook comes first, with no greeting and no card. The
title card follows it, then the promise. Opening lines are written
fresh for each film.

**Closing.** In this order: the takeaway line; the niche's disclaimer if
it has one; one call to action; then the end card, silent or with music
only. Closing lines are written fresh for each film. YouTube places its
end-screen buttons over the last 5 to 20 seconds, which is why the end
card has no text and leaves space.

**Films under 90 seconds** have no cards. Use the structure's first
beat, its `1+` beat and its last beat only.

## How a card is written

A card is a shot, not a new scene. It is the first shot of its scene
(`S09-01`), and the scene's own shot follows it (`S09-02`). The end
card is the last shot of the last scene. So the script still has one
slugline per scene.

In the shot block:

- `description` carries a line `CARD: title | "text" | drawn: video`,
  `CARD: chapter | "text" | drawn: app` or `CARD: end`, and its first
  line gives the card's seconds (`009 / S09-01 | 8s | wide`). See
  "Who draws the text" below for the `drawn:` value.
- `prompt` asks for the card. With `drawn: video` it contains the same
  text in double quotes, exactly as on the `CARD:` line: `the words "एकादशी देवी का
  जन्म" in large clear lettering, centred, …` then the project's style,
  and it says that these exact words are the only text in the picture.
  Do not add the words "banner", "chapter" or "title card", a studio
  or channel name, or any other wording that could be printed as extra
  text (QA saw a studio name and "chapter" appear in the picture). The
  end card's prompt, and a `drawn: app` card's, asks for no lettering.
- The text is in the film's on-screen language, six words or fewer.
- `environment` is the scene's own; `characters` and `products` are
  empty; the voice fields are empty on the end card and, when the brief
  has `cardNarration: off` or no such line, on every card (see "Spoken
  cards" below); `cameraMovementPreset` is `none` and `motionPrompt` says
  the shot is locked ("Locked camera, no movement, the text stays
  still and fully visible"). A push-in lets the text fade or drift by
  the end of the clip.

### Spoken cards (`cardNarration: on`)

A card that only shows text and holds for eight seconds is dead air. With
`cardNarration: on` in the brief, the title card and every chapter banner
are spoken by the narrator. The end card is never spoken: music only,
clear space for the end screens. A brief with `cardNarration: off` or no
such line keeps every card silent, so earlier projects stay valid.

The spoken line is the card's title, then one short preview sentence of
what the chapter covers:

- Say the title as the printed text, without a colon and without
  "Chapter N" (the number is not on the card). `Four Ways a Fire Burns.
  How the texts describe its states.`
- The preview is one sentence. The whole line fits the card's seconds at
  about 2.5 words a second (20 words for an 8-second card).
- The preview states only what `2_Research.md` supports. List its
  sources under `# 14. Sources cited by this shot`; if it states no fact
  (a plain "what follows"), write `No factual claim` on that line.
- Fields: `voiceoverText` (the line), `voiceCharacterName` (the narrator's
  name), `speakerType: narrator`, `voiceoverDurationSeconds`. The sound
  lines are filled as on any narrated shot.
- In `4_Script.txt` the card's line is its own `NARRATOR (V.O.)` block
  in the card's scene, before the scene's own narration. The card's
  `CARD:` text, `drawn:` value and prompt do not change.
- The checker errors when a spoken-card project has a silent title card
  or banner, or a spoken end card, and warns when the line does not start
  with the card's title, starts with "Chapter N", or has a preview with
  no sources.

### Who draws the text

Each card's text is drawn once, by one side. If both draw it, the
exported film shows it twice, overlapped, at two sizes.

| `drawn:` | The words are drawn by | What to do |
|---|---|---|
| `video` | The video model, in the picture | Keep the quoted text in `prompt`. In the app, when "Place text cards" asks, choose **Skip them** for this shot. |
| `app` | The app's "Place text cards" | Leave the words out of `prompt` (ask for a plain empty background with clear space) and keep them on the `CARD:` line. Choose **Draw all cards**. |

**A `drawn: app` card keeps its words on the `CARD:` line only.** The app reads that line (app 3.2.92):
it finds the card, draws the words as a text clip, and treats the picture as an empty plate. The
prompt asks for a plain scene (a place, a light) and has no quoted words and no word about a banner,
a chapter or a title. The checker gives an error when the words are in the prompt of a `drawn: app`
card, and a warning when a card says neither `drawn: video` nor `drawn: app`.

Even so, the image model may paint a title of its own on the plate (a test film got "SUNRISE SQUARE"
over a town square, with and without wording such as "clear space" or "no lettering"). Since app 3.2.96
the app sends each app-card plate back once and asks the model to remove all writing, so nothing more
is needed in the prompt; do not add "clear space for text" or similar, which does not help.

Default is `video`. Use one value for all cards of the same kind in a
project. The push report lists the choice under "Cards to proof-read".

The text is drawn by the image model when `drawn: video`, which can
misspell it, most often in Devanagari and Gujarati. Every card's text is listed in the push
report under "Cards to proof-read"; compare each generated card with
that list and regenerate any that is wrong.

## Time

Cards use running time. Plan the narrated shots from what is left:
narrated shots = (`lengthSeconds` − all card seconds) ÷ `secondsPerShot`.

## Adding a structure

Copy one file, keep the table's columns, give the first beat `none`,
the second `title`, the last `end`, and mark at most one beat `1+`.
Exception: `Song_Bhajan` has no cards at all (approved by the film owner),
so its second beat is `none` and its last beat is `none`.
The low ends of the shares must add up to 100 or less and the high
ends to 100 or more. Add
it to the two tables above and, if it is to be a default, to the niche
files. Record it in `CHANGELOG.md`.
