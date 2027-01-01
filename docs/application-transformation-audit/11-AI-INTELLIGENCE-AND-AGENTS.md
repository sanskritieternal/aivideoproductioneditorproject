# AI Intelligence and Agents (`v4.0.24`)

- **Built-in Assistant (`assistantRunner.ts`):** Runs in background, pauses across projects, supports per-turn Undo.
- **Local CLI Agents (`localAgentsService.ts` — Claude Code, Codex, Gemini CLI):** Updated in `1323b963` (`APP-1289`) to wait for their own project and record before/after snapshots for `"Undo this turn"`.
- **MCP Surface:** `59` modules, `595` literal tool names; optional small tool list shipped in `4.0.22`.
