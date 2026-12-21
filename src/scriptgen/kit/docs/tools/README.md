# Checker

`check.mjs` is the app's own project check in one file. It needs Node 18 or later and nothing else.

```
node tools/check.mjs Projects/01_My_Film
node tools/check.mjs Examples/Cartoon_Clockwork_Hedgehog
```

- It reads `1_Brief.md`, `2_Research.md`, `3_Production_Bible.md`, `4_Script.txt`, `5_Shots.md` and `Extras/YouTube_Metadata.md` from the folder you give it.
- It reads the niches, structures and limits from `library.json` beside it. The app writes that file with the rest of the kit, so the checker always uses the same Library as the app.
- Exit code 0 means no error, 1 means errors (the app would refuse the import), 2 means the checker could not run.
- On Windows you can also double-click `check.bat` or run `check.bat Projects\01_My_Film`.

Do not edit `check.mjs` or `library.json`: write the kit again from the app (Script Generator, Library, Generator kit) and they are replaced.
