# SYS_EMBED_SDK

## What it is for

Lets another website show the story workspace in an iframe and talk to it with messages; includes a host SDK package and a demo page.

Puts the Project work screen into another website inside a frame and exchanges project data by browser messages.

Show the Story Project page in an iframe on another site and exchange state with it by postMessage.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_EMBED_SDK-01 | Show the story workspace inside another page | Fully implemented | KEEP | Entry is in the web build and handles the message contract (not run). | embed.html, src/embed.tsx, src/sdk/StoryProjectEmbed.tsx:197-330 |
| FT-SYS_EMBED_SDK-02 | Drive the embed from a host: init, set data, request state, receive events, optional validation | Fully implemented | IMPROVE | Complete client, but no tests and the package has not been shown to build or publish. | packages/storyboard-embed-sdk/src/index.ts:100-241, packages/storyboard-embed-sdk/src/schema.ts |
| FT-SYS_EMBED_SDK-03 | Demo host page with Init, Request state, Set story bible and Ping buttons | Partially implemented | IMPROVE | Ping only writes 'Ping sent' to the log and sends nothing. | embed-host-demo.html, src/embed-host-demo.ts:65-68 |
| FT-SYS_EMBED_SDK-04 | Show Project work in a frame with chosen steps and features | Fully implemented | KEEP | Address options and the start message are passed to the hub. | src/sdk/StoryProjectEmbed.tsx:113-180, src/sdk/StoryProjectPage.tsx:233 |
| FT-SYS_EMBED_SDK-05 | Host site sends project data and asks for the current state | Fully implemented | KEEP | Each host message has a matching handler. | src/sdk/storyProjectEmbedHost.ts:170-209, src/sdk/StoryProjectEmbed.tsx:247-305 |
| FT-SYS_EMBED_SDK-06 | Host site receives changes made in the frame | Partially implemented | IMPROVE | Events are sent, but results of longer tasks overwrite each other because updates start from an old value. | src/sdk/StoryProjectPage.tsx:101-108 |
| FT-SYS_EMBED_SDK-07 | Try the embed with the demo host page | Mock implementation | KEEP | A demo with sample data; its Ping button only writes a log line. | src/embed-host-demo.ts |
| FT-SYS_EMBED_SDK-08 | Restrict the embed to listed host origins and a session token | Partially implemented | IMPROVE | Checks work, but any origin is accepted when none is listed, and the ready message is not sent when two or more are listed. | src/sdk/StoryProjectEmbed.tsx:209-232 |
| FT-SYS_EMBED_SDK-09 | Send project data into the embed and receive change events back | Fully implemented | KEEP | Message types in the document match the handlers (read, not run). | src/sdk/StoryProjectEmbed.tsx:246-310, src/sdk/storyProjectEmbedHost.ts:160-190 |
| FT-SYS_EMBED_SDK-10 | Limit phases and AI actions by URL or init payload | Unable to verify | INVESTIGATE | Names match the code lists; the effect on the page was not traced. | src/sdk/storyProjectDefaults.ts:13-41, docs/storyboard-embed.md:44-80 |
| FT-SYS_EMBED_SDK-11 | Try the embed with the host demo page | Fully implemented | KEEP | The demo wires buttons to the SDK (read, not run). | src/embed-host-demo.ts:22-63 |

## How data moves

- The host page posts project data into the iframe with postMessage; the embed keeps it in React state and posts events and state back. Nothing is saved by the SDK.
- The host sends the story bible, shots and references by postMessage. They live only in the frame's memory. Changes are posted back to the host. Nothing is saved by the embed itself.
- Host page sends STORY_PROJECT_INIT and SET messages; the embed keeps them in memory and posts events and state back to the host origin. Nothing is saved to disk by the embed bridge.

## Works well, keep

- Origin allow-list and session token options
- Zod schemas for incoming state and events
- The host client fixes the target origin and can use a session token.
- Token checked on every incoming message.
- The first valid message locks the host origin.

## Overlaps

- **src/sdk/storyProjectEmbedHost.ts**: Two near-identical host clients; only the package one validates Suggestion: Merge: make the demo import the package source. (src/embed-host-demo.ts:1, packages/storyboard-embed-sdk/src/index.ts)
- **PROJECT**: Uses the same ProjectHubWorkspace as the desktop Project work page. Suggestion: Keep sharing the one component. (src/sdk/StoryProjectPage.tsx:2)

## Missing

- Tests of the message contract
- Any saving when the embed is opened directly, with no host.
- A test of the message protocol.
- A statement that leaving out allowedOrigins accepts any site.

## Improvements, best first

- Require allowedOrigins (the embed accepts any origin when none is given)
- Use one host client: the app copy src/sdk/storyProjectEmbedHost.ts and the package have drifted
- Add .js extensions to the package's relative imports so the published ES module also loads in plain Node
- Apply function updates to the latest value (functional setState or a ref).
- Set the allowed host origins on the server or at build time, not from the address.
- Show a warning when the embed is opened without a host because work is not saved.
- Send EMBED_READY to each listed origin.
- Refuse messages when no allowedOrigins is given, or say clearly that all are accepted.

## Tests

- None found.
- No test covers src/sdk.
- No test file for the embed or host SDK was found.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0646 | P3 | Embed document misses two behaviours: no ready message with two origins, and every origin accepted when none is given | one reader only | docs/storyboard-embed.md:16 |
| F-0647 | P3 | The embed's list of allowed host sites comes from its own address, and empty means any site | one reader only | src/sdk/StoryProjectEmbed.tsx:212 |
| F-0648 | P3 | Embed: results of longer tasks are lost because updates start from an old value | one reader only | src/sdk/StoryProjectPage.tsx:104 |
| F-0723 | P4 | Embed quickstart says the demo already sends INIT, but it waits for a button | one reader only | docs/storyboard-embed-quickstart.md:21 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
