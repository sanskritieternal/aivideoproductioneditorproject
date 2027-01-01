# Work order dependencies

Reconstructed from the [saved backlog](verified/implementation-backlog.json). The original shared roadmap belongs to the other audit.

| Order | Priority | Objective | Start after |
|---|---|---|---|
| Q01 | P0 | Make queue migration durable and isolate late work | Baseline checks |
| D01 | P0 | Preserve last-good assets across partial writes | Baseline checks |
| C01 | P0 | Enforce the declared destination on attachments | Baseline checks |
| B01 | P0 | Settle hosted usage exactly once | Baseline checks |
| S01 | P0 | Guard the whole season run and order prerequisite writing | Baseline checks |
| I02 | P1 | Bind project, shot, task and take revisions | D01, Q01 |
| L02 | P1 | Keep full-resolution sources and rights through reuse | D01 |
| R02 | P1 | Resolve model, quote, prompt and recipient before dispatch | C01, Q01 |
| G02 | P1 | Make script import reversible and acknowledge durable saves | I02 |
| J02 | P1 | Verify job outcomes across UI and agents | Q01, C01, I02, R02 |
| E02 | P1 | Share edit semantics and keep effect intent | Baseline checks |
| X02 | P1 | Freeze delivery intent and verify published outputs | E02, I02, L02 |
| V02 | P1 | Keep character, dialogue and likeness consent linked | I02, R02 |
| P02 | P1 | Separate tenant access from creative collaboration | B01, I02 |
| H02 | P1 | Unify route and desktop contracts incrementally | Baseline checks |
| K02 | P1 | Transfer staged shots without changing the wrong scene | I02 |
| T03 | P2 | Preserve specialist drafts and reusable creative direction | K02, L02, G02 |
| U03 | P2 | Make quality, help and local tools explain their evidence | H02, J02 |
| A04 | P3 | Separate historical search hits and explore timeline comparison | P02, X02 |
| F05 | P4 | Evaluate a continuity-aware planning assistant offline | J02, T03, X02 |
