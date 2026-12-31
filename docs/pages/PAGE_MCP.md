<!-- guide: pages | title: MCP | page: MCP | summary: Connect Claude, Codex or another agent to the editor and browse the tools it gets. -->

# MCP

Use this page to let an outside AI agent read and change your open project, and to see which tools it can use.

## What you can do here
- **Connect** or **Disconnect** Claude Code, Codex or Claude Desktop.
- Press **Test connection**.
- Copy a configuration for another MCP client with **Copy config**.
- See recent agent actions.
- Switch on **Give agents a small tool list**: agents get a few core tools and find the others when they need them. It is off unless you switch it on. Start the agent again after changing it.
- Open **Direct HTTP access for scripts** for the MCP address, REST address and token.
- Search the tool list, or filter by **All**, **Read only**, **Changes the project**, **Costs credits** or **Deletes**.

## Steps
1. Open the desktop app and the project you want to work on.
2. Open **MCP** under Help.
3. Press **Connect** beside your client. Restart Claude Desktop if that is the one.
4. Press **Test connection**.
5. Ask the agent for a task and watch the changes in the editor.

## Good to know
- Connecting works in the desktop app only.
- A client marked **not installed** cannot be connected.
- Tools marked **costs credits** can spend money; tools marked **deletes** remove things. Before an agent spends, the editor asks **Allow paid tools?** The answer covers the session, and your spending limits still apply. This includes the project tools that make pictures, clips, voice, music and reviews, and Photo's generative fill and subject selection. When a money limit is on and the price of a call is not known, the editor asks for each such call.
- Assistant tools are listed as a group that is not marked by kind.
- The token and connection file give access to the editor. Treat them like a password. **New token** replaces the token.
- The copied config contains no token.
- The title bar stays in view while you scroll. The tool list is read from the running app, as before.
