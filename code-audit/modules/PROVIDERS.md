# PROVIDERS — Provider identity, capability records and dispatch
<!-- Partially implemented | CENTRALIZE | P1 | Provider gateway and capability registry | Settings, Auto, generation and evidence resolve the same provider model and task for a given request, independent of page load order. -->

## Existing path

The provider catalog normalizes aliases, merges extra providers and derives routes (`src/services/modelProviderRegistry.ts:40`, `src/services/modelProviderRegistry.ts:105`, `src/services/modelProviderRegistry.ts:123`). Capability records hold tasks, input forms, availability, aliases and verification (`src/services/modelCapabilityRegistry.ts:61`). The Models panel supports tests, visibility and replacements (`src/components/ModelsPanel.tsx:96`, `src/components/ModelsPanel.tsx:107`). Preferences remain device-local and disabled selections can remain visible for old work (`src/services/modelPrefs.ts:5`). Evidence storage separates credential checks, fixtures and sample outputs (`src/services/modelEvidence.ts:19`, `src/services/modelEvidence.ts:117`).

Actual dispatch remains distributed. Text can use a project override (`src/services/pipelineTextService.ts:139`). Image Auto selects and dispatches at `src/workspaces/ImageGenerationWorkspace.tsx:2638`. Video uses a separate switch at `src/workspaces/VideoGenerationWorkspace.tsx:1408`. Custom endpoint submission, polling and download are implemented at `src/services/endpointRunner.ts:311`. FAL and Replicate have request pickup. A configured route alone gives no live output guarantee.

## Limits and design

Catalog declarations mutate shared records by matching media and alias, unioning tasks and overwriting input fields (`src/services/modelCapabilityRegistry.ts:186`). This warrants load-order and provider-collision tests. Auto selection can be quoted and credited under an alias instead of its actual route. The shared status gate already distinguishes fixtures from live output at line 286. Preserve that distinction. Separate task eligibility, runtime health, operator preference, price and historical success. Show these in pickers with explicit reasons for exclusion. Avoid expensive probes during render and never send private references to a substituted destination without permission.

## Proposed change and acceptance · P1

Finish plan 49 by loading pure descriptors ahead of UI chunks, validating uniqueness per provider, task and surface, and delegating quote, dispatch, polling and evidence to adapters. Keep provider-specific controls and old aliases. Let AI propose a shortlist only after deterministic compatibility and privacy filtering. Migrate by shadow comparison before activating routes one at a time. Extend `src/services/modelCapabilityRegistry.test.ts:85`, `src/services/modelEvidence.test.ts:90` and `src/services/modelProviderRegistry.test.ts:45`. Permute imports and test old IDs, disabled models, fallback refusal, unknown price and changed endpoint. Require identical resolved route and truthful output evidence across all clients. See [report 16](../16-AI-PROVIDERS-AND-MODEL-ARCHITECTURE.md).
