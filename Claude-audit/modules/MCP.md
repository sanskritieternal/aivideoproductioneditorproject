# MCP

## What it is for

Here the step driver that lets an outside agent do the generator steps through the app tools.

Let Claude Code, Codex, Claude Desktop and scripts control the editor.

Lets outside agents read and change the open project and start generation; connects Claude, Codex and others.

Lets an outside AI agent read and control the open editor over a local server (HTTP and a stdio bridge).

The tool layer that lets an outside agent drive the editor: registration, paid and confirm guards, shortening of large results, and writing project extras.

My part: builds the tool list shown on the MCP page.

Connection steps and the tool list.

The project's .mcp.json lets a coding assistant start the bridge to the running editor's tools.

Let Claude Code, Codex or another agent drive the app (agent-connect, recipes, local agents documents).

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-MCP-01 | Let an agent read a step, send its answer and approve it | Fully implemented | KEEP | The agent gets the same prompt, schema, checks and merge as the app model, and steps out of order are refused. | src/scriptgen/agentRoute.ts:85, src/scriptgen/agentRoute.ts:161, src/scriptgen/agentRoute.ts:196, src/scriptgen/agentRoute.ts:230, src/mcp/modules/scriptGeneratorTools.ts:98 |
| FT-MCP-02 | Connect or disconnect Claude Code, Codex and Claude Desktop | Fully implemented | IMPROVE | Claude Desktop config handling can drop other servers when the file does not parse. | electron/agent-connect.js, src/components/StudioConnectPanel.tsx |
| FT-MCP-03 | Test connection, copy manual config, show files, show or renew the token, see recent agent actions | Fully implemented | KEEP | Each button reaches an IPC handler. | src/components/StudioConnectPanel.tsx, electron/agent-connect-utils.js |
| FT-MCP-04 | Read project, story, references, shots, presets, models and see pictures | Fully implemented | KEEP | Read in full. | src/services/projectAgentTools.ts:812-1119 |
| FT-MCP-05 | Write story, world, references, outfits, shots and scenes, import a script package | Fully implemented | KEEP | Deletes keep a restore point and scene writing protects shots that have media. | src/services/projectAgentTools.ts:1856,1947,1994,2034 |
| FT-MCP-06 | Create, save, open and copy projects | Fully implemented | KEEP | The open project is saved first. | src/services/projectAgentTools.ts:1119-1133 |
| FT-MCP-07 | Generate frames, clips, references, outfits, angles, sheets and reviews; watch or cancel jobs | Partially implemented | IMPROVE | Works, but has no approval or spending gate. | src/services/projectAgentTools.ts:2357,2553,2725, src/App.tsx:8617 |
| FT-MCP-08 | Connect or disconnect a client, new token, test the connection, manual setup | Unable to verify | INVESTIGATE | Only the renderer wrapper was read; the Electron side was not. | src/services/studioConnectService.ts:46-65 |
| FT-MCP-09 | Connect an agent over local HTTP (/mcp and /api) with a bearer token | Fully implemented | KEEP | Localhost only, token checked, calls forwarded to the renderer. | electron/studio-mcp-server.js |
| FT-MCP-10 | Connect through the stdio bridge (for desktop clients) | Fully implemented | IMPROVE | Works but serial. | electron/studio-mcp-stdio.js:89 |
| FT-MCP-11 | Guard against saving over another project folder | Fully implemented | KEEP | project_save/save_as/new check for an existing project.json. | electron/studio-mcp-server.js |
| FT-MCP-12 | Drive pages that register live settings and actions | Fully implemented | KEEP | One shared path opens the page and runs the same handler as the button. | src/mcp/livePageTools.ts, src/mcp/livePage.ts, src/mcp/liveCommands.ts |
| FT-MCP-13 | Tool modules are collected and published to the MCP server | Fully implemented | KEEP | Traced from registration to the bridge, with a scope check and a redraw wait between calls. | src/mcp/toolModules.ts:105, src/App.tsx:8623-8630 |
| FT-MCP-14 | Paid tools need confirm and one approval by the person per session | Partially implemented | IMPROVE | The dialog works as written, but the money limit does not cover these calls. | src/mcp/toolModules.ts:136, src/mcp/paidApproval.ts:56, src/index.tsx:109 |
| FT-MCP-15 | Media file paths given by an agent are turned into file addresses | Fully implemented | KEEP | Checks that the file exists before the tool runs. | electron/studio-mcp-server.js:86-105 |
| FT-MCP-16 | Search and filter agent tools by read, write, paid and destructive | Unable to verify | KEEP | Catalog builder read; page not read. | src/services/mcpCatalog.ts:20 |
| FT-MCP-17 | Copy connection steps and search or filter tools by kind | Fully implemented | KEEP | The list is read from the app. | src/workspaces/McpWorkspace.tsx |
| FT-MCP-18 | Connect an assistant opened in the project folder to the editor | Fully implemented | KEEP | The config starts the bridge, which reads the address and token written by the running editor, so no secret is in the file (read, not run). | .mcp.json:1-9, electron/studio-mcp-stdio.js:1-40 |
| FT-MCP-19 | Connect an outside agent from Settings or the MCP page | Unable to verify | KEEP | The screen path exists in code, but the connection was not run. | src/components/StudioConnectPanel.tsx:35, docs/agent-connect.md:9 |
| FT-MCP-20 | Use the documented tool recipes | Unable to verify | KEEP | The tool names in the recipes all exist in the source; no tool was called. | docs/mcp-recipes.md |

## How data moves

- In: a run id, a step id and the agent answer. Out: the run saved in the store, plus the issues, what was ignored and the next step.
- A bridge script and a discovery file with URL and token are written locally; clients' configs get only the bridge command.
- Tool calls arrive from the Electron server, run in the page against the project state, and are saved with the project.
- Agent request > local server (token) > IPC > renderer tool executor > page stores or project state; results return the same way. Discovery file on disk holds port and token.
- Agent call goes through the Electron MCP server to the page executor, then to a module handler, which reads App state and writes through setters that the project saves.
- Registered tool modules in, grouped list out.
- Tool registry to screen.
- The bridge reads ~/.ai-video-production-editor/studio-connect.json and forwards JSON-RPC from stdin to the editor's local /mcp address.
- The agent calls a local server on 127.0.0.1 with a token read from a file in the user's home folder; changes go into the open project.

## Works well, keep

- The same rules hold for an agent and for the app model.
- The next step is always named, so an agent does not have to guess.
- No token written into client configs
- The connection test names the failing step
- Long batches become jobs with live progress
- A stuck shot times out and the rest are still reported
- One paid gate with a human approval window the agent cannot answer (src/index.tsx:109)
- Tool modules declare cost, writes and destructive in one place
- File paths from agents are turned into file URLs by shared code
- One place for the paid gate, data URL shortening and errors.
- Waiting for approval never queues a paid call, so retries are not run later.
- The list comes from the app itself
- Marks tools that cost credits or delete
- No token is stored in the repository.
- The connection document gives the port, token handling and how to check the connection

## In use

- On the agent route the wizard waits and you press Check to load the answer.

## Missing

- A sign in the open wizard that an agent has just changed this film.
- Confirmation before making a new token
- One visible list of which tools spend money
- A check that fails when a tool says it spends credits but has no gate
- A way to make several writes in one tool call see each other; getState returns the last redraw for clips, tracks and media.

## Improvements, best first

- Tell the agent how to go on when a film has no props; today the next step stays "bible:props".
- Refuse to overwrite an unreadable config
- Gate every spending tool
- Fix the musicVideoTools comment that says these tools ask
- Add a test: every tool whose description says 'credits' is cost:'paid' or calls confirmSpending
- Make stdio handling concurrent
- Make getState read live values after each action, not only for extras.
- Make mcpHarness commit state late so such faults show in tests.
- Give the assistant and project tools real write/paid flags so the filters include them
- None needed from this read
- Mark docs/mcp-coverage.md as an old German working note or remove it, so it is not read as current

## Tests

- src/scriptgen/agentChapterShots.test.ts plus the route tests; they pass. No test covers a film with no props.
- Path choice and connection test are covered; connect and disconnect writing is not.
- projectAgentTools has 46 tests on merging, jobs, timeouts and import. No test checks that paid project tools are gated.
- Server, stdio, tool-target, live commands, paid guard and tool module tests exist (names only). They do not stop an unmarked paid tool such as photo_generative_fill.
- Not checked in this part.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0037 | P1 | An MCP agent can start paid picture and video generation with no approval in the editor and no spending limit | confirmed | src/App.tsx:8617 |
| F-0226 | P2 | Connecting Claude Desktop can replace its settings file when the file cannot be parsed | one reader only | electron/agent-connect.js:105 |
| F-0550 | P3 | The stdio bridge handles one request at a time, so a long tool blocks pings and cancel | one reader only | electron/studio-mcp-stdio.js:89 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
