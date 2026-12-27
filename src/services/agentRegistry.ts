import type { PipelineTextProviderId } from './pipelineTextService.ts';

/**
 * The agents (command-line tools with their own sign-in) the Studio knows about, in one table (plan 107, stage 5b).
 * Agents and Models both read this list. The first three are built in and wired end to end (their launch details are in electron/local-agents.js).
 * A candidate is a CLI the owner may add: it appears only as "Check it" and is offered nowhere until a check passes, so no choice can
 * point at a tool that was never tried. Names and commands of candidates are not confirmed: the check finds out.
 */
export type AgentJobs = { text: boolean; pictures: boolean; insideEditor: boolean };

export type AgentRegistryEntry = {
  id: string;
  label: string;
  /** The command looked for on this computer. */
  command: string;
  builtIn: boolean;
  jobs: AgentJobs;
  /** Pipeline text provider id when this agent can answer text (built-in agents only). */
  textProviderId?: PipelineTextProviderId;
  loginHint: string;
  /** Candidates only: how the tool starts as an agent-protocol server and how to get it. From the tools' own docs (2026-12-27); none has been run here. */
  acp?: { args: readonly string[]; install: string };
};

export const BUILT_IN_AGENTS: readonly AgentRegistryEntry[] = [
  { id: 'claude-code', label: 'Claude Code', command: 'claude', builtIn: true, jobs: { text: true, pictures: true, insideEditor: true }, textProviderId: 'claude-code-agent', loginHint: 'Run `claude` in a terminal once and sign in with your Anthropic account.' },
  { id: 'codex', label: 'Codex', command: 'codex', builtIn: true, jobs: { text: true, pictures: false, insideEditor: true }, textProviderId: 'codex-agent', loginHint: 'Run `codex login` in a terminal once and sign in with your ChatGPT account.' },
  { id: 'gemini-cli', label: 'Gemini CLI', command: 'gemini', builtIn: true, jobs: { text: true, pictures: false, insideEditor: true }, textProviderId: 'gemini-cli-agent', loginHint: 'Run `gemini` in a terminal once and sign in, or set GEMINI_API_KEY.' },
];

/** CLIs the owner may want. Not confirmed to exist in a usable form; each is checked one at a time before anything is offered. */
export const CANDIDATE_AGENTS: readonly AgentRegistryEntry[] = [
  { id: 'qwen-code', label: 'Qwen Code', command: 'qwen', builtIn: false, jobs: { text: false, pictures: false, insideEditor: false }, loginHint: 'Run `qwen`, then type /auth and sign in.', acp: { args: ['--acp'], install: 'npm i -g @qwen-code/qwen-code@latest' } },
  { id: 'kimi-cli', label: 'Kimi Code CLI', command: 'kimi', builtIn: false, jobs: { text: false, pictures: false, insideEditor: false }, loginHint: 'Run `kimi`, then type /login.', acp: { args: ['acp'], install: 'npm i -g @moonshot-ai/kimi-code' } },
  { id: 'mistral-cli', label: 'Mistral Vibe', command: 'vibe', builtIn: false, jobs: { text: false, pictures: false, insideEditor: false }, loginHint: 'Run `vibe` once; its setup asks for your Mistral account or key. Starts as `vibe-acp`.', acp: { args: [], install: 'uv tool install mistral-vibe' } },
  { id: 'goose', label: 'Goose', command: 'goose', builtIn: false, jobs: { text: false, pictures: false, insideEditor: false }, loginHint: 'Sign in with the tool\'s own login, if it has one.', acp: { args: ['acp'], install: 'See the Goose install page' } },
  { id: 'cursor-agent', label: 'Cursor agent', command: 'agent', builtIn: false, jobs: { text: false, pictures: false, insideEditor: false }, loginHint: 'Run `agent login`.', acp: { args: ['acp'], install: 'See the Cursor CLI page' } },
  { id: 'copilot-cli', label: 'GitHub Copilot CLI', command: 'copilot', builtIn: false, jobs: { text: false, pictures: false, insideEditor: false }, loginHint: 'Run `copilot`, then type /login.', acp: { args: ['--acp'], install: 'npm i -g @github/copilot' } },
];

export const ALL_AGENTS: readonly AgentRegistryEntry[] = [...BUILT_IN_AGENTS, ...CANDIDATE_AGENTS];

export const agentById = (id: string): AgentRegistryEntry | undefined => ALL_AGENTS.find((entry) => entry.id === id);

/** A command name that is safe to look for on the path: letters, digits, dot, dash and underscore only. */
export const isSafeCommandName = (command: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(command);

export type AgentCheckStep = { id: 'found' | 'signed-in' | 'text' | 'protocol'; label: string; state: 'pass' | 'fail' | 'not-run' };

/**
 * The four steps of the check for one candidate. Only the first can be decided by looking at the computer; the other three need the
 * tool's own flags, which are added with the tool, one at a time. A step not run says so: it is never shown as passed.
 */
export const agentCheckSteps = (found: boolean | null): AgentCheckStep[] => [
  { id: 'found', label: 'Found on this computer', state: found === null ? 'not-run' : found ? 'pass' : 'fail' },
  { id: 'signed-in', label: 'Signed in with its own login', state: 'not-run' },
  { id: 'text', label: 'Answers one text request with no tools', state: 'not-run' },
  { id: 'protocol', label: 'Starts under the agent protocol', state: 'not-run' },
];
