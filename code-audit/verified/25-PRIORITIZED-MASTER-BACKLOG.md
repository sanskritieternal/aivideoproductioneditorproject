# 25 · What to fund first

Treat P0 as a release gate for the affected operation. Hosted settlement gates paid hosting only. A historical folder may remain entirely local. P1 removes high-impact workflow friction and correctness risks, P2 deepens specialist tools, P3 needs stronger foundations and P4 is a research decision.

H, M and L mean high, medium and low for impact, complexity, risks and confidence. Effort bands are relative. M means a bounded flow with fixtures, L crosses several contracts, XL requires staged compatibility work. Discovery has no defensible build estimate. Upkeep describes expected long-term cost. These are planning judgments, without measured velocity or production incident frequency. Every detailed decision inherits the impact and risk profile of its package. Within each package release the narrow corrective changes first.

| ID | Priority | Objective | After | User | Business | Technical | Complexity | Effort | Dependency | Migration | Upkeep | Confidence |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Q01 | P0 | Make queue migration durable and isolate late work | Independent | H | H | H | M | M | L | H | down | H |
| D01 | P0 | Preserve last-good assets across partial writes | Independent | H | H | H | H | L | M | H | up | H |
| C01 | P0 | Enforce the declared destination on attachments | Independent | H | H | H | M | M | M | L | neutral | H |
| B01 | P0 | Settle hosted usage exactly once | Independent | H | H | H | H | L | H | H | up | M |
| S01 | P0 | Guard the whole season run and order prerequisite writing | Independent | H | H | H | M | M | M | M | neutral | H |
| I02 | P1 | Bind project, shot, task and take revisions | D01, Q01 | H | H | H | H | XL | H | H | down | H |
| L02 | P1 | Keep full-resolution sources and rights through reuse | D01 | H | H | H | H | L | M | H | down | H |
| R02 | P1 | Resolve model, quote, prompt and recipient before dispatch | C01, Q01 | H | H | H | H | L | H | M | down | H |
| G02 | P1 | Make script import reversible and acknowledge durable saves | I02 | H | H | H | H | L | M | H | neutral | H |
| J02 | P1 | Verify job outcomes across UI and agents | Q01, C01, I02, R02 | H | H | H | H | L | H | M | down | H |
| E02 | P1 | Share edit semantics and keep effect intent | Independent | H | H | H | H | L | M | M | down | H |
| X02 | P1 | Freeze delivery intent and verify published outputs | E02, I02, L02 | H | H | H | H | L | H | M | neutral | H |
| V02 | P1 | Keep character, dialogue and likeness consent linked | I02, R02 | H | H | H | H | L | M | H | neutral | H |
| P02 | P1 | Separate tenant access from creative collaboration | B01, I02 | H | H | H | H | XL | H | H | up | M |
| H02 | P1 | Unify route and desktop contracts incrementally | Independent | H | M | H | H | L | M | M | down | H |
| K02 | P1 | Transfer staged shots without changing the wrong scene | I02 | H | M | M | M | M | M | M | neutral | H |
| T03 | P2 | Preserve specialist drafts and reusable creative direction | K02, L02, G02 | H | M | M | H | XL | H | M | neutral | M |
| U03 | P2 | Make quality, help and local tools explain their evidence | H02, J02 | M | M | H | H | L | M | M | down | M |
| A04 | P3 | Separate historical search hits and explore timeline comparison | P02, X02 | M | M | M | M | M | M | L | neutral | M |
| F05 | P4 | Evaluate a continuity-aware planning assistant offline | J02, T03, X02 | M | L | M | H | discovery | H | L | up | L |

Start Q01 and E02 with the reproducible failures. Run D01, C01, S01, H02 and the hosted B01 track alongside them with separate owners. Resource estimates must be revisited after contract tests, representative media measurements and a confirmed deployment target. Do not count proposals as tracker resolutions. See [package instructions](27-AGENT-READY-IMPLEMENTATION-PACKAGES.md).
