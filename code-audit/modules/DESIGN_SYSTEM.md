# DESIGN_SYSTEM — Style and theme reference
<!-- Fully implemented | KEEP | P2 | Workspace shell | A style change preserves focus and selected theme across restart at both audited widths -->

**Fully implemented · KEEP · P2** · Workspace shell

## Workflow and ownership

The workspace consumes DESIGN_STYLES and the shared theme callback at src/App.tsx:10500. src/workspaces/DesignSystemWorkspace.tsx:3, :53 and :85 select, preview and apply through src/services/designStyle.ts:1. Theme and style are separate preferences.

## Limits and operational exposure

Style choice can affect density, reachability and contrast. Changing global layout while editing can disturb focus. User preference storage may be unavailable. Token previews alone cannot show a crowded inspector or long translation.

## Design and transition

Keep one token source and existing persisted IDs. Add a representative two-pane fixture and per-style keyboard focus preview using actual shared controls. Suggest density from viewport only with user opt-in. Do not transmit UI preferences. Avoid re-rendering full media previews when sampling controls.

## Verification

Pair design token tests with four viewport/theme checks, denied storage, long labels and high zoom. Ensure fallback for an unknown prior style. **Pass when** A style change preserves focus and selected theme across restart at both audited widths.
