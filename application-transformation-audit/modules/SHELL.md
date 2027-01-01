# SHELL — Navigation, editing state and global commands
<!-- Partially implemented | REFACTOR | P1 | Workspace shell | Palette, sidebar and agent agree on every available destination and a rejected switch leaves selection and focus intact -->

**Partially implemented · REFACTOR · P1** · Workspace shell

## Workflow and ownership

The renderer installs secret handling before loading the app (src/index.tsx:96, :114). Navigation combines built-ins in src/config/workspaceNav.ts:58 and registered tools at src/workspaces/studioToolsRegistry.ts:67. src/config/uiModes.ts:193 filters modes and roles. src/App.tsx:909, :2484 and :9976 handle switches and render. Local AI redirects to Settings. The fallback at :10575 renders the instructional placeholder in src/workspaces/ScriptWorkspace.tsx:4.

## Limits and operational exposure

The switch, access checks, deep links and assistant handlers can evolve separately. Key handling at src/App.tsx:6770 shares space with long-running work and unrelated state updates. Hidden actions are a UX policy, never an authorization boundary. Frequent shell state changes may invalidate many children.

## Design and transition

Introduce typed route descriptors wrapping existing lazy views and an explicit redirect map. Share destination discovery with the command palette and agent. Keep role checks at mutation boundaries. Persist old route aliases, restore focus on modal exit and suggest relevant actions from selection without reading unrelated scripts.

## Verification

Run mode × role × selection route tests with keyboard, assistant and restored sessions. Instrument render counts while scrubbing and compare with baseline. **Pass when** Palette, sidebar and agent agree on every available destination and a rejected switch leaves selection and focus intact.
