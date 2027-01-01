# Video Gen

**Recovered work-order excerpt.** The original module narrative was overwritten in the shared folder. This page preserves the relevant findings and acceptance criteria from the [saved work orders](../verified/27-AGENT-READY-IMPLEMENTATION-PACKAGES.md). Scope and tests apply to the full package.

## R02 · Resolve model, quote, prompt and recipient before dispatch · P1

**Module gate** — Pure videoRequestBuilder resolves Auto first; lazy-encodes only accepted inputs; warns on URL-only local files (grok); exposes audio/kling-motion controls; adds persistent history & real cancel

Resolve a route once. Present canonical input, adaptation diff, omissions, supported controls, provider destination and price. Freeze the payload and effective model. Preserve original wording. Requote after edits. Share the shot context and reference rail but retain still-specific and time-based controls.

**Risk** — A single universal form can conceal constraints. Delegate validation to modality-specific adapters.

**Test** — Contract-test fake Auto, unavailable local model, custom endpoint, oversized reference set, exact quoted signage, RTL dialogue and cancellation. Reopen a still as a video start frame without resending it.
