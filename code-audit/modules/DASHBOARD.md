# DASHBOARD — Return to work and readiness
<!-- Partially implemented | IMPROVE | P2 | Production overview | An untested connection and a recently failed probe never appear verified, and a task opens its owning project -->

**Partially implemented · IMPROVE · P2** · Production overview

## Workflow and ownership

The landing view combines recent folders, provider cards, local agent state, project progress and Activity. See src/App.tsx:9978, src/workspaces/DashboardWorkspace.tsx:2 and :144. Deletion goes through a shared callback (:174) and src/App.tsx:3368. Project access and trash live outside the view.

## Limits and operational exposure

The curated presence check (:47, :109) can only answer whether a value is present. It cannot establish model access or current balance. Repeating probes on mount would slow startup and send unnecessary traffic. Names and paths on a presentation screen also merit a hide option.

## Design and transition

Share a read-only connection summary with Settings and a recent-project command with Projects. Keep the dashboard curated. Add last successful check, scope and age. Derive the next blocked step locally from existing progress and task records, with a deep link and no background model call. Unknown age is valid for older installs.

## Verification

Exercise absent, managed and refused connections offline, then rename a folder while a task exists. Check both recent lists and keyboard resume. **Pass when** An untested connection and a recently failed probe never appear verified, and a task opens its owning project.
