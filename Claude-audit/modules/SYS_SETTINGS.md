# SYS_SETTINGS

## What it is for

The Settings page (ApiKeyModal): keys, default providers, and the other settings sections.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-SYS_SETTINGS-01 | Enter, show or hide, and save provider API keys | Fully implemented | KEEP | Keys are written to storage by the footer Save; blank removes them. | src/components/ApiKeyModal.tsx:272-288 |
| FT-SYS_SETTINGS-02 | Test a key (Gemini, Replicate, ElevenLabs, xAI) | Fully implemented | EXPAND | Works for four providers; the Gemini test sends a one-token paid request and calls any 429 'no credit'. | src/services/apiKeyCheck.ts |
| FT-SYS_SETTINGS-03 | Set default providers and models for image, video, voice, music and subtitles | Partially implemented | IMPROVE | Saved, but can be overwritten by stale page state or overridden by the VEO-only shortcut. | src/components/ApiKeyModal.tsx:292-294, src/services/aiProviderDefaults.ts:23 |
| FT-SYS_SETTINGS-04 | App-wide preferred provider with per-task overrides | Fully implemented | IMPROVE | Works for Gemini, fal, Replicate, xAI and local; MachGen and Higgsfield are not known to it. | src/services/appWidePreferredProvider.ts |
| FT-SYS_SETTINGS-05 | Keep provider keys out of the page (experimental) | Fully implemented | KEEP | Placeholder is replaced only for each provider's own hosts; OpenAI, Anthropic and similar keys are not covered. | electron/key-injection.js |
| FT-SYS_SETTINGS-06 | Midjourney sign-in, local agents, cloud storage, shortcuts, startup and autosave settings | Unable to verify | INVESTIGATE | Screen wiring was read; the services behind them are outside this reading list. | src/components/ApiKeyModal.tsx:330-930 |

## How data moves

- Form state is read from localStorage on open; the footer Save writes keys, defaults and the main video connection back to localStorage (encrypted by secretStorage on desktop, not traced here).

## Works well, keep

- Keys marked saved or unsaved
- Rejected keys show a readable reason
- The preferred-provider map shows every fallback before saving

## In use

- Some controls save at once and others need the footer Save
- The footer button reads Save or Save & start

## Missing

- A warning when leaving with unsaved keys or defaults
- Test key for fal, the provider with the most models here

## Improvements, best first

- Re-read defaults when they change elsewhere
- Save each control as it changes, or show one clear unsaved state
- Add a fal key test if fal offers a free call

## Tests

- Tests exist by name for defaults, preferred provider, key check and readiness; none were opened, and none by name covers the Settings page saving over newer defaults.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0099 | P1 | Footer Save in Settings undoes the default model you just set from the endpoint form (or moved with 'Newer version') | confirmed | src/components/ApiKeyModal.tsx:292 |
| F-0467 | P2 | Default chosen with 'Make default' on the Models tab is shown as set but not saved until the footer Save | one reader only | src/components/ApiKeyModal.tsx:693 |
| F-0468 | P2 | With VEO Studio connected, choosing Local ComfyUI or MachGen as the default is ignored | confirmed | src/services/aiProviderDefaults.ts:23 |
| F-0688 | P3 | Saved profiles are not loaded when the recent-projects list is missing | one reader only | src/App.tsx:2851 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
