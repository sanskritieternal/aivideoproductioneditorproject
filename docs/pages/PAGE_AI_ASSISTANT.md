<!-- guide: pages | title: AI Assistant | page: AI_ASSISTANT | summary: Chat with an assistant that can answer questions and act in your project. -->

# AI Assistant

Use this page to plan your work by chat and let the assistant carry out tasks in the open project.

## What you can do here
- Pick a **Provider** and **Model**: a local agent, Ollama or LM Studio, or Gemini.
- Choose **Chat**, **Search** or **Deep Think** below the conversation.
- Attach images or documents.
- Press **Stop** while it works. A chat also stops by itself after 25 steps; say "continue" to go on.
- Manage chats with the **···** button: **New chat**, **Rename**, **Archive**, **Delete** and **Export**. Search them in the side list.
- Set the Studio Agent to **Agent mode** or **Manual only**.
- Choose approvals for **Important decisions** or **Every action**.
- Press **Quick popup** to use the assistant over another page.

## Steps
1. Open the project you want to work on.
2. Choose a provider that is set up.
3. Choose your agent and approval settings.
4. Type a request and press **Send**.
5. Review any approval request before the assistant continues.
6. Check the changes in your project.

## Good to know
- A provider marked "not set up" cannot be used yet. Gemini needs an API key in Settings.
- **Local only** (Settings, AI providers) keeps everything on this computer: any step that would go online stops and says why, and signed-in agents do not run.
- Claude Code, Codex and Gemini CLI cannot take pictures from this panel. With the local model, the picture stays on your computer.
- Local agents need to be installed and signed in on this computer. Local models are chosen in Local AI.
- Local agents ask before they edit files or run commands. Under Settings, Agents, **Permissions and folders** you can see each running agent's policy, switch one session to Allow (it goes back to Ask when the agent stops), choose the folders agents may work in, and read or export the activity log of every permission answer.
- Agents only work inside an approved folder: the open project, the editor's own agent workspace, or a folder you added. Any other folder is refused.
- Generating images, video or sound through the assistant can cost credits.
- Chats are grouped by project. **Clear chat** empties the messages in view.
- AI answers can be wrong, so check important results.
- An agent's reply is saved into its own conversation even if you look at another one or close the panel while it works.
- A Gemini or local chat also goes on with the panel closed. If you open another project, it waits at its next step that works on the project, and continues when you come back.
- **Undo this turn**, under the last reply of a turn that changed the project, puts back what that turn changed and keeps what you changed afterwards. Files it made stay on disk, and it is offered until the app is closed. It is not offered for Claude Code, Codex or Gemini CLI turns.

A large picture you attach is made smaller (at most 1536 pixels) before it is kept in the chat.

A paid Studio Agent step runs only after your yes: press Approve, or send a message saying so. The assistant cannot approve it by itself.
