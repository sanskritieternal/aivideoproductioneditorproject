# Asset and media handoff

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

src/workspaces/AssetLibraryWorkspace.tsx:95 and :238 and src/hooks/useLibraryAssets.ts:52 and :229 independently map recent media. src/services/projectService.ts:1671 can load a video with separate original and preview URLs. A projection that retains only the preview can lose the original or credit when copying across folders. This is an inferred risk. Verify with a proxy-backed stock clip, a disconnected source and a clean project. Keep Library and Import separate. Share the original ID, revision, rights and derivative record. See [asset library](modules/ASSET_LIBRARY.md) and [data](modules/DATA.md).
