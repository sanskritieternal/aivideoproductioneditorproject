# HyperFrames: assessment for plan 103 (ADD-04, stage 3)

Read on 2026-12-23 from the project's own README. Nothing was installed.

**What it is.** An open-source renderer by HeyGen (Apache-2.0). A film is an HTML page with CSS and GSAP animation. It steps through the page frame by frame in headless Chrome, and FFmpeg makes the video. It is made for AI agents that write the HTML.

**What it needs.** Node.js 22.19 or newer, FFmpeg, and its own pinned download of headless Chrome.

**Not found in the README.** The download size, the FFmpeg version, the full list of dependencies and a promise that two renders are the same.

**Decision: not used.**

- It would add a second browser to an app that already contains one.
- It runs HTML and JavaScript written by an AI model. The app would need a strict sandbox for that.
- Words and numbers inside generated code are hard to check and to edit. In our Motion graphics they are plain data, so a number that you did not write is found before the film is made, and every word can be changed for free.
- Our own renderer draws the preview and the export with the same code, and works without a download.

**When to look again.** If you want effects that our scenes cannot show, for example free 3D or complex web animations. Remotion is not part of plan 103.
