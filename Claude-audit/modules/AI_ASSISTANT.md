# AI_ASSISTANT

## What it is for

Live spoken conversation with Gemini (Live Director Mode).

Chat helper on its own page, in a popup and inside Project; answers with Gemini, a local model or a signed-in agent, and can run editor tools.

Studio Agent runs, hand-offs between chats and the list of things the assistant may do.

Assistant, live voice director and agent tool wiring inside App.tsx.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-AI_ASSISTANT-01 | Talk to the assistant by voice, read the transcript, let it run editor tools, stop | Unable to verify | KEEP | Session logic is tested with stand-ins; microphone and Gemini not run. | src/components/LiveConversation.tsx:66, src/services/liveConversation.ts:57 |
| FT-AI_ASSISTANT-02 | Choose provider and model for each conversation | Fully implemented | KEEP | Choice is saved on the thread and as last used; the rules are pure and tested. | src/components/AIAssistant.tsx:282-340, src/services/assistantBackends.ts |
| FT-AI_ASSISTANT-03 | Chats per project: new, rename, search, archive, delete, export, clean up missing projects, import old chat | Partially implemented | IMPROVE | Saved in localStorage; archived chats have no way back in the panel read, and Clear chat does not ask. | src/components/AIAssistant.tsx:790-890, src/services/assistantConversations.ts |
| FT-AI_ASSISTANT-04 | Send a message and let Gemini or a local model run tools | Partially implemented | IMPROVE | Works, but no Stop or step limit and a second Enter overlaps. | src/components/AIAssistant.tsx:655-750 |
| FT-AI_ASSISTANT-05 | Talk to Claude Code, Codex or Gemini CLI with streamed replies, Stop and permission buttons | Partially implemented | REFACTOR | Replies depend on the panel staying open. | src/components/AIAssistant.tsx:345-445, electron/local-agents.js |
| FT-AI_ASSISTANT-06 | Attach a picture or up to five documents | Partially implemented | IMPROVE | Documents reach the model; pictures are dropped with agents and bypass the local model. | src/components/AIAssistant.tsx:755-800, src/services/assistantAttachments.ts |
| FT-AI_ASSISTANT-07 | Chat / Search / Deep Think modes | Unable to verify | INVESTIGATE | Search mixes Google Search with function tools (not tried live) and Deep Think has no tools. | src/services/geminiService.ts:1600-1612 |
| FT-AI_ASSISTANT-08 | Quick start guide: walkthrough, tips, go-to buttons, ready prompts | Fully implemented | KEEP | Buttons call the tool executor or fill the input. | src/components/AIAssistant.tsx:1070-1200 |
| FT-AI_ASSISTANT-09 | Remember preferences, /remember, /clear-memory, /clear-chat, rate answers | Fully implemented | KEEP | Stored locally and added to the Gemini/local system instruction; agents do not receive it. | src/components/AIAssistant.tsx:600-665 |
| FT-AI_ASSISTANT-10 | Run an end-to-end plan as steps and resume it | Fully implemented | KEEP | A run is bound to its own project and chat. | src/services/studioAgentTaskService.ts:90, src/App.tsx:2002-2135 |
| FT-AI_ASSISTANT-11 | Approve or refuse steps that cost money | Partially implemented | IMPROVE | Concept generation is paid but runs without approval. | src/services/studioAutomationService.ts:208,286, src/hooks/useStudioAgentRuntime.ts:245-262 |
| FT-AI_ASSISTANT-12 | Keep a hand-off per project and chat, cancel a run | Fully implemented | KEEP | Read in full and has tests. | src/services/studioAgentHandoffStore.ts:46-111 |
| FT-AI_ASSISTANT-13 | Duck music under video by voice command (autoMix) | Partially implemented | IMPROVE | The volume keys make music swell at every cut. | src/App.tsx:5879-5920, src/App.tsx:6722, src/App.tsx:6763 |
| FT-AI_ASSISTANT-14 | Agent tools change the project | Fully implemented | IMPROVE | Changes reach saved state, but shot changes skip the out-of-date tracking step. | src/App.tsx:8408-8430 |

## How data moves

- Microphone audio goes to Gemini Live with the saved key; spoken answer and transcript come back; tool calls run in the editor; minutes are recorded as usage.
- Text, documents and project context go from the panel to Gemini, the local server or an agent process; tool calls act on the open project through App's executor; chats are saved in localStorage.
- Requests from the assistant become task steps; hand-offs are stored in local storage; steps call the same page bindings.
- Tool calls run App handlers that change project state, which autosave then writes.

## Works well, keep

- Key is checked before the microphone opens
- Every way of ending switches the microphone off
- Chats are kept per project and survive renames and first save
- Tool calls from a turn of another project are refused
- Delete actions state clearly what goes
- Director treatments wait for review before replacing shots
- Agent actions have approval modes

## Missing

- A record of what a turn changed, with undo
- Stop for Gemini/local turns
- Running cost of a chat turn

## Improvements, best first

- Move turns and saving out of the React panel
- Send pictures through the chosen provider
- Block double submit
- Cap tool rounds and add Stop
- Require approval for concept generation
- Send agent shot updates through the same setter as the screen

## Tests

- liveConversation.test.ts covers the order of events, not the component.
- Conversation store, provider choice, attachments helpers and pending permission are tested. The AIAssistant component (tool loop, streaming, image path) has no test among those seen.
- Hand-off store has 5 tests; I saw no test file for the task service or capability list.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0015 | P1 | An agent's reply is lost if you leave the chat or switch conversation while it works | partly right | src/components/AIAssistant.tsx:398 |
| F-0109 | P2 | Auto-duck makes the music jump back up at every cut | one reader only | src/App.tsx:5879 |
| F-0110 | P2 | After a restart the chat looks continued but the agent remembers none of it | one reader only | src/components/AIAssistant.tsx:412 |
| F-0111 | P2 | A picture attached while an agent is selected is silently not sent | confirmed | src/components/AIAssistant.tsx:692 |
| F-0112 | P2 | With the local model selected, an attached picture goes to Gemini or the picture checker instead | confirmed | src/components/AIAssistant.tsx:715 |
| F-0113 | P2 | Gemini and local chats have no Stop, no step limit and show nothing about the tools they run until the end | confirmed | src/components/AIAssistant.tsx:722 |
| F-0114 | P2 | A large picture attached to the assistant deletes all Make Image histories of other projects and the chat is still not saved | confirmed | src/components/AIAssistant.tsx:780 |
| F-0115 | P2 | 'Clear chat' erases the conversation at once, without asking | one reader only | src/components/AIAssistant.tsx:1021 |
| F-0116 | P2 | Pressing Enter while the assistant is working starts a second turn that overwrites messages | confirmed | src/components/AIAssistant.tsx:1313 |
| F-0117 | P2 | Studio Agent runs paid concept pictures without asking, while storyboard and video steps need approval | one reader only | src/services/studioAutomationService.ts:208 |
| F-0506 | P3 | Shot changes made by the agent or MCP skip out-of-date tracking | one reader only | src/App.tsx:8414 |
| F-0507 | P3 | Typing and scrolling in the assistant rewrite the whole chat store, and scrolling moves a chat to the top of the list | one reader only | src/components/AIAssistant.tsx:1207 |
| F-0508 | P3 | 'Deep Think' mode gives the model no tools | one reader only | src/services/geminiService.ts:1606 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
