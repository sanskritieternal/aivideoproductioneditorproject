# PLUGINS

## What it is for

Installs plugin packs from GitHub and offers their LUTs and files.

Add LUT and other file packs from GitHub and use their LUTs in Color.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-PLUGINS-01 | Inspect and install a plugin from GitHub | Partially implemented | IMPROVE | Large LUT sets may not be saved and are not hash-checked. | src/services/pluginService.ts:270, src/workspaces/PluginsWorkspace.tsx:204 |
| FT-PLUGINS-02 | Add or remove one LUT, enable, disable, update, remove a plugin | Unable to verify | KEEP | Service code read; buttons only partly traced. | src/services/pluginService.ts:127 |
| FT-PLUGINS-03 | Inspect a GitHub repository and install it | Partially implemented | IMPROVE | Large packs fail to save while the page says installed. | src/services/pluginService.ts:262-394, src/workspaces/PluginsWorkspace.tsx:200 |
| FT-PLUGINS-04 | Add or remove one LUT in Color | Fully implemented | IMPROVE | Checks the hash; limited by the same storage size. | src/services/pluginService.ts:127-155 |
| FT-PLUGINS-05 | Save plugin files to disk | Unable to verify | INVESTIGATE | Uses a plain download link; not run in the app. | src/workspaces/PluginsWorkspace.tsx:148 |
| FT-PLUGINS-06 | Check for updates, uninstall, turn on or off | Partially implemented | IMPROVE | Update drops choices; uninstall has no confirm. | src/workspaces/PluginsWorkspace.tsx:216-280 |

## How data moves

- GitHub API and raw files come in; records with LUT tables go to localStorage; Color page reads them.
- GitHub API and raw files (through the desktop request bridge) to browser storage key installed_plugins_v1; Color and the AI tools read LUTs from there.

## Works well, keep

- DCTL and OpenFX are honestly labelled as not running in the editor
- Single LUT add checks SHA-256
- Says plainly which file kinds the editor cannot run
- The page's content security policy blocks script links

## Missing

- Storage for LUTs outside localStorage
- Size shown before install
- A list of files that were skipped

## Improvements, best first

- Move LUT tables to files or IndexedDB
- Check hashes at install
- Move LUT data out of browser storage
- Confirm before uninstall

## Tests

- pluginAssetState has tests; pluginService install and storage size have none in my list.
- No test seen for the page or the service next to these files.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0048 | P1 | Installing a LUT plugin can delete Make Image histories and still say 'installed' when nothing was saved | confirmed | src/services/pluginService.ts:107 |
| F-0565 | P3 | Plugin LUTs added at install are not checked against the listed SHA-256 | confirmed | src/services/pluginService.ts:365 |
| F-0566 | P3 | 'Check for updates' on a plugin replaces the LUTs the user had chosen | confirmed | src/services/pluginService.ts:397 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
