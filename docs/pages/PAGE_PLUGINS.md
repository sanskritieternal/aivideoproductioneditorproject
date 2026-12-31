<!-- guide: pages | title: Plugins | page: PLUGINS | summary: Install LUT packs, presets and other files from GitHub repositories. -->

# Plugins

Plugins lets you add effect packs, LUTs, DCTLs and presets straight from GitHub. Usable .cube LUTs are added to the Color page.

## What you can do here
- Inspect any public repository by its address or "owner/repo".
- Get a pack from the "Featured" list.
- Turn an installed plugin on or off, check for updates or uninstall it.
- Add or remove single LUTs in Color.
- Download other files and read the plugin's README.

## Steps
1. Paste a GitHub address into the box.
2. Press "Inspect" and wait for the file list.
3. Read the author, license and files.
4. Press "Install".
5. Select the plugin under "Installed" to see its LUTs and files.
6. Press "Open Color" to use the LUTs.

## Good to know
- LUT tables are kept in the app's database, not in the small settings storage, and a plugin that cannot be saved says so.
- Inspecting and installing need an internet connection.
- DCTL and OpenFX files do not run in this editor. They are saved for programs such as DaVinci Resolve, Premiere or Nuke.
- Installer files are not run for you by this page. Download only from authors you trust.
- A plugin can list the SHA-256 of a file in its studio-plugin.json (a `sha256` next to the file's `url`). For a LUT, the editor checks it and refuses a file that does not match. For other files it shows the first digits next to the name so you can compare them with the file you downloaded. A plugin that lists none is not checked.
- If a plugin is turned off, its LUTs are not offered in Color.
- Check each license before using a pack in published work.
- To make your own plugin, add a studio-plugin.json file to a public repository with a name, description, version and asset list. Without it, the editor still scans releases and files.
- Before you open a plugin, the page starts with a bar that shows how many plugins are installed, then the address box and the featured list.
