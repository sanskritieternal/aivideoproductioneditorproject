# Risks and Architectural Decisions

- **ADR-01:** Use `git worktree` (`F:\wt-calm-studio`) instead of raw folder copy for safe side-by-side redesign.
- **ADR-02:** Keep single business-logic codebase; switch/evolve UI shell and tokens rather than duplicating page logic.
- **Risk-01 (High):** The character detector ignores the separate Age field (`F-0084` / `L-43`).
- **Risk-02 (Medium):** Live external API providers remain unverified without keys.
