# Coverage

Commit `9dfbd074`. Every tracked file with its depth is in [data/coverage.csv](data/coverage.csv). "Read fully" means a reader reported reading it from first to last line; that is the reader's own report.

| Depth | Files | Lines |
|---|---|---|
| read fully | 2535 | 525529 |
| read in part | 12 | 13310 |
| listed only | 2953 | 977759 |
| **All tracked files** | **5500** | |

## By area

| Area | Read fully | Read in part | Listed only |
|---|---|---|---|
| A1-projects | 46 | 0 | 10 |
| A2-hub-story | 27 | 0 | 4 |
| A3-hub-shots | 43 | 0 | 12 |
| B1-gen-engine | 138 | 2 | 79 |
| B2-gen-pages | 47 | 0 | 1 |
| B3-script-pages | 65 | 0 | 29 |
| C1-series | 104 | 0 | 36 |
| D1-library | 96 | 0 | 41 |
| E1-images | 39 | 0 | 12 |
| E2-video | 59 | 1 | 31 |
| E3-nodes | 14 | 0 | 13 |
| F1-set | 93 | 0 | 29 |
| F2-staging | 48 | 0 | 18 |
| G1-voice | 123 | 0 | 76 |
| G2-sound | 96 | 1 | 30 |
| H1-edit | 96 | 0 | 50 |
| H2-photo-color | 58 | 0 | 21 |
| H3-comp | 64 | 0 | 15 |
| H4-fx | 83 | 3 | 104 |
| H6-native | 21 | 0 | 22 |
| I1-makers | 127 | 0 | 54 |
| J1-delivery | 101 | 0 | 63 |
| K1-assistant | 61 | 0 | 37 |
| K2-providers | 106 | 0 | 75 |
| K3-prompts-cost | 56 | 0 | 44 |
| K4-mcp | 76 | 0 | 59 |
| L1-app | 30 | 0 | 22 |
| L2-electron | 30 | 0 | 36 |
| L3-saving | 61 | 0 | 335 |
| L4-hosted | 99 | 0 | 2 |
| L5-shell | 39 | 0 | 10 |
| M1-legacy | 32 | 0 | 0 |
| M2-build | 178 | 1 | 53 |
| M3-docs | 179 | 4 | 142 |
| M4-history | 0 | 0 | 1388 |

## Excluded

`docs/application-transformation-audit` and `code-audit`: not used, by the owner's instruction. Both were not in git and had already disappeared from the working folder before the audit began.

## Listed only, and why

- 1324: old report or archive
- 984: test file (run, not read)
- 500: binary file
- 116: plans, task list and tracker: read only for owner decisions
- 29: not on a reading list
