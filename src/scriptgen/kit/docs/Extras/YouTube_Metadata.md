# Extra — YouTube metadata

Everything needed to fill YouTube's upload page for the finished film:
titles, description with chapters and sources, tags, hashtags, a
thumbnail brief, a pinned comment and the upload settings.

Read `workflow/6_Extras.md` first; its rules apply.

## YouTube's limits

Checked on 18 November 2026. Check them again if this file is more than
a few months old.

| Item | Limit | Source |
|---|---|---|
| Title | 100 characters | YouTube Data API reference |
| Description | 5,000 (the API counts bytes; Devanagari letters take three each) | YouTube Data API reference |
| Tags | 500 characters for the whole list; a tag with a space counts two extra | YouTube Data API reference |
| Hashtags | Over 60 and YouTube ignores all of them; up to three show above the title | support.google.com/youtube/answer/6390658 |
| Chapters | First timestamp 00:00; at least three; ascending; each at least 10 seconds | support.google.com/youtube/answer/9884579 |
| AI disclosure | Required when content that looks realistic was made or meaningfully changed with AI; not required for clearly unrealistic content | support.google.com/youtube/answer/14328491 |

## How to write each part

**Titles.** Three options in the narration language. One may add a
short English or transliterated phrase for search. Aim for 70
characters or fewer so the title is not cut off; never over 100. The
title promises only what the film delivers (the brief's `promise`).
No "shocking", "secret", "must watch", no all-capitals.

**Chosen title.** Name the one title to upload with, from the three options,
and say why in one sentence (the app's `chosenTitle` and `titleReason`).

**Description.** In the narration language, in this order:

1. Two lines that say what the viewer will learn. These show before
   "more", so they carry the search words.
2. A short list of what the film covers, from the bible's chapters.
3. `Chapters:` then one line per chapter, `MM:SS Title`.
4. Any caution the script itself gives (for example "consult a doctor
   before fasting"), in the script's words.
5. `Sources:` then the main links from bible §14, one per line. Six to
   ten is enough.
6. One line saying the visuals were made with AI.
7. Three to five hashtags on the last line.

**Chapters.** One per row of bible §13, in order. Start time of a
chapter = (number of shots before its first scene) × `secondsPerShot`.
Drop the words "Chapter N:" and translate the title into the narration
language. If a chapter would be shorter than 10 seconds, merge it into
the one before and say so under "To decide by hand".

**Tags.** Ten to fifteen, comma-separated, most specific first: the
topic, the named people and texts, then the niche. Both scripts if the
audience searches in both.

**Hashtags.** Three to five, no spaces inside a hashtag.

**Thumbnail.** Start from the `thumbnail` row in bible §15 if there is
one. Give the shot it is based on, the reference codes to use, two to
four words of text for the image, and an image prompt that ends with
the project's `visualStyle`. Leave room for the text. Niche rules still
apply.

**Pinned comment.** One question that invites viewers to answer from
their own experience. No link, no fact.

**Upload settings.** Language, category, made for kids (yes or no, with
the reason), and the AI disclosure answer with its reason.

## The form

Write the file exactly in this shape. Text meant to be pasted into
YouTube goes inside the fenced blocks.

````
# YouTube metadata — <project title>

## Titles

```
1. <title>
2. <title>
3. <title>
```

recommended: <1 | 2 | 3>
reason: <one line>

## Description

```
<the whole description, ready to paste>
```

## Tags

```
<tag>, <tag>, <tag>
```

## Thumbnail

```
basedOnShot: <shot number>
references: <codes>
thumbnailText: <two to four words>
thumbnailPrompt: <prompt ending with the project's visualStyle>
```

## Pinned comment

```
<one question>
```

## Upload settings

```
videoLanguage: <language>
category: <YouTube category>
madeForKids: <yes | no>
madeForKidsReason: <one line>
aiDisclosure: <required | not required | decide at upload>
aiDisclosureReason: <one line>
```

## To decide by hand

- <anything the user must choose or confirm>
````

## What the checker tests

Errors: a missing section; not exactly three titles; a title over 100
characters; description over 5,000 characters; chapter lines that do
not start at 00:00, are fewer than three, are out of order, are under
10 seconds, or do not match the times calculated from bible §13 and the
shots; a link that is not in bible §14; tags over 500 characters; more
than 60 hashtags; a hashtag with a space; `basedOnShot` that is not a
shot; `madeForKids` not yes or no; a leftover `<...>` from the form.

Warnings: a title over 70 characters; description over 5,000 bytes;
more than five hashtags; fewer than ten or more than fifteen tags.
