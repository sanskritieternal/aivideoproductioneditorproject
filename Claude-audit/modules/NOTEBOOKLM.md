# NOTEBOOKLM

## What it is for

Page "Research": collect web sources, see them as a map and ask a NotebookLM notebook.

The app's own MCP client that talks to a NotebookLM server.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-NOTEBOOKLM-01 | Run a web, news and picture search and get a dossier | Partially implemented | IMPROVE | Works with a Brave key, but one failed search kind throws away the others and the 13th dossier removes the oldest without a word. | src/services/projectResearchService.ts:340-378, src/components/ProjectResearchPanel.tsx:126 |
| FT-NOTEBOOKLM-02 | Copy a brief or pitch notes | Partially implemented | REDESIGN | Much of the text is fixed sentences filled with the topic, not a real reading of the sources. | src/services/projectResearchService.ts:145-191, 244-311 |
| FT-NOTEBOOKLM-03 | Bring pictures into the moodboard | Partially implemented | IMPROVE | Only small preview addresses on the internet are stored, so they can disappear or be too small to use. | src/components/ProjectResearchPanel.tsx:178-239 |
| FT-NOTEBOOKLM-04 | See a knowledge graph of dossiers, links and topics, and add links | Partially implemented | IMPROVE | Works, but the picture never comes to rest in a project without dossiers or links. | src/components/KnowledgeGraphPanel.tsx:140-223 |
| FT-NOTEBOOKLM-05 | Ask questions to a NotebookLM notebook | Partially implemented | INVESTIGATE | Needs an extra local program; when that fails the real reason is hidden. Not tried live. | src/services/notebookLMService.ts:133-145, electron/main.js:1256-1270, electron/mcp-client.js:6-7 |
| FT-NOTEBOOKLM-06 | Connect to NotebookLM and query notebooks | Broken | IMPROVE | Message framing not readable by a Python MCP server (tested with a stand-in server). | electron/mcp-client.js:23 |

## How data moves

- In: the topic, the Brave key, or a local NotebookLM helper program. Out: dossiers and links in the project (researchReports, researchSources), used by the project search, the Script Generator research step and agent tools; pictures go to the moodboard. NotebookLM answers can only be copied.
- Research page > IPC > uv-started server over standard input and output.

## Works well, keep

- Every dossier keeps its sources with links
- Results are used in other parts of the app
- A missing key leads to Settings
- Server package version is pinned

## In use

- Three tabs in the top bar
- NotebookLM chat is lost when the tab changes

## Overlaps

- **SCRIPT_GEN_TOPICS**: Both search the web with the same Brave key Suggestion: Share one search part, so Research can also use the other sources. (src/services/braveSearchService.ts and src/services/trendSources.ts)

## Missing

- A real AI summary of the sources with source numbers
- Saving NotebookLM answers in the project
- Sending a finding to the script or a note

## Improvements, best first

- Show the results of the search kinds that worked, with a note for the one that failed
- Ask before the oldest dossier is removed, or keep all
- Let the chosen text model write findings from the sources and mark each with its source
- Show the real start error of NotebookLM
- Newline framing and a test against a real MCP server

## Tests

- No test for the research service, the research panel, the graph or the NotebookLM service.
- Only the version pin test is listed for this client.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0245 | P2 | NotebookLM connection sends messages in a framing the Python MCP server does not read, so Connect times out | partly right | electron/mcp-client.js:23 |
| F-0246 | P2 | The knowledge graph keeps the processor busy without end in a project without research | one reader only | src/components/KnowledgeGraphPanel.tsx:140 |
| F-0560 | P3 | The 13th research dossier removes the oldest without a word | one reader only | src/components/ProjectResearchPanel.tsx:126 |
| F-0561 | P3 | The real reason why NotebookLM does not start is hidden | one reader only | src/services/notebookLMService.ts:133 |
| F-0562 | P3 | One failed search kind throws away the whole research run | one reader only | src/services/projectResearchService.ts:369 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
