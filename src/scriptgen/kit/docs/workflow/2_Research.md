# Step 2 — Research

Goal: everything the script will state as fact, each item tied to a
source, before a single line of narration is written.
Output: `Projects/<NN_Short_Title>/2_Research.md`.

## When to skip it

If the film is wholly invented (a cartoon, a horror story, a comedy, a
music film) and touches nothing real, research is optional. The app skips
step 2 for those niches. Write a short `2_Research.md` that says so: the
question "No outside research: this is an invented story.", source `S0`
(Invented for this story), one fact `F1` that cites `S0` and says nothing
in the film is offered as a fact about the real world, and one "Do not
claim" line. Then go straight to step 3. If the film does touch a real
thing (a craft, an animal, a place, a festival), do the research.

For a quick film you may do light research: the same file, but a source
you could not open may stay unchecked. List it with its link, say in
"Open items" that it is unchecked, and do not rate any fact that rests
only on it as `high`.

## How to do it

1. Turn the brief's `topic` and `promise` into one research question.
2. Find sources. Use web search when you have it. Prefer, in order:
   primary texts and official bodies; scholarly or reference works;
   reputable journalism; everything else. The niche file may set a
   stricter order — follow it.
3. Record each source with its real URL. Never invent or guess a URL. If
   you know a source exists but cannot open it, list it with the URL
   cell empty and add it to "Open items".
4. Write each usable fact as one row, in your own words, with the
   source ids that support it.
5. Separate what is disputed from what is settled. Where traditions or
   experts disagree, record each view with its source; do not pick one
   silently.
6. Write down what the script must not claim, so step 4 does not drift.
7. Collect names, terms and pronunciations; they become the glossary.
8. List the people, places and objects worth showing; they become the
   bible's characters, environments and props.

A fictional project (an original cartoon story) still needs this step:
research the real things it touches (a craft, an animal, a festival) and
record the story's own invented facts under "Verified facts" with the
source written as `S0` and the row "S0 | | Invented for this story |
original | — | canon" in the Sources table.

## The file

```
# Research — <project title>

## Question
<one or two sentences>

## Sources

| id | url | title | type | why it is trusted | tags |
|---|---|---|---|---|---|
| S1 | https://… | … | primary / reference / journalism / official / original | … | … |

## Verified facts

| id | fact | sources | confidence | notes |
|---|---|---|---|---|
| F1 | … | S1, S3 | high / medium | … |

## Disputed or uncertain
- <the point> — view A (S2); view B (S4). How the script should handle it.

## Do not claim
- <statement the script must avoid, and why>

## Names, terms and pronunciation

| term | meaning | pronunciation or spelling note | source |
|---|---|---|---|

## People, places and things to show

| what | kind (character / environment / prop) | why it matters | facts it rests on |
|---|---|---|---|

## Open items for the user
- <anything you could not confirm, or a source the user must supply>
```

## Rules

- `confidence: high` needs two independent sources or one primary
  source. One secondary source is `medium`. Anything weaker does not go
  in the table.
- A fact row without a source id is an error.
- Do not paste long passages from a source. One short quotation per
  source at most, in quotation marks; everything else in your own words.
- Aim for enough facts to fill the running time honestly. As a guide,
  one fact for every two shots of narration.
