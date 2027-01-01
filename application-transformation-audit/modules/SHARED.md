# SHARED — Cross-cutting libraries, helpers and reference data
<!-- Partially implemented | REFACTOR | P2 | Shared production contracts | A preset or policy change propagates to its consumers with stable IDs, explicit versioning and an explainable fallback -->

**Partially implemented · REFACTOR · P2** · Shared production contracts

## Workflow and ownership

Creative vocabulary is assembled from libraries at src/knowledge/registry.ts:15 and :22. Prompt assembly at src/services/promptCompiler.ts:39 and shot identity at src/services/shotIdentity.ts:107 serve domain consumers. This audit group also indexes utility, translation-adjacent and data modules that have no independent route. See the per-file dependency lists for precise ownership.

## Limits and operational exposure

Cross-domain imports can transfer private context or expensive preset data into unrelated surfaces. A helper storing state behind a pure-looking API complicates recovery. Machine-translated labels and names should never become persisted identity. An unrecognized choice needs a visible fallback.

## Design and transition

Separate pure domain rules, static versioned catalogs and IO adapters by dependency direction. Keep import facades and saved IDs. Suggest presets only when input scope and model support are known, preserve the original choice and expose why a fallback was proposed.

## Verification

Verify ID uniqueness, legacy aliases, importer and generator parity, translation independence, bounded catalog load and zero network traffic for offline suggestions. **Pass when** A preset or policy change propagates to its consumers with stable IDs, explicit versioning and an explainable fallback.
