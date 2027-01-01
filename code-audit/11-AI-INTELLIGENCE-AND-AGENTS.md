# Agent execution

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

The studio capability list at src/services/studioAutomationService.ts:11 includes 23 declarations. The dispatch section in src/hooks/useStudioAgentRuntime.ts:336–452 had 16 explicit branches. The gap covers three edit-plan actions, two individual shot actions and PDF and timeline export in this dispatcher. Other entry points can exist. The verification branches at :463 and :490 require stronger outcome checks for creative edits. A callback can resolve before an output is readable. Require a scoped project revision and a verified artifact or approved no-op. Compare [agent sessions](modules/AGENTS.md), [MCP](modules/MCP.md) and [job state](modules/JOBS.md).
