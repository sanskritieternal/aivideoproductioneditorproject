# DESIGN

## What it is for

Make titles, thumbnails, posts and posters with layers of text, shapes and pictures.

A small layout canvas for titles, thumbnails, posts and posters made from project pictures and brand kit colours.

MCP design canvas tools.

My part: the design canvas data model.

## Features

| ID | What you can do | Status | Decision | Why | Evidence |
|---|---|---|---|---|---|
| FT-DESIGN-01 | Start from one of 18 templates in the brand's colours, fonts and logo | Partially implemented | IMPROVE | The templates are built well, but one click removes the design on the canvas with no question and no undo. | src/data/designTemplates.ts:30-90, src/workspaces/DesignWorkspace.tsx:183-198, src/workspaces/DesignWorkspace.tsx:455 |
| FT-DESIGN-02 | Save a design as PNG to the Media Bin or the timeline | Fully implemented | KEEP | The design is drawn by one shared part, and the file is copied into the project folder when a project is open. | src/App.tsx:5482-5506, src/services/designRender.ts:42 |
| FT-DESIGN-03 | Keep several designs in one project | Missing | ADD | The project holds exactly one design, so a new one always replaces the last one. | src/App.tsx:1087, src/App.tsx:4001, src/App.tsx:10455 |
| FT-DESIGN-04 | Choose one of four shapes | Fully implemented | EXPAND | 16:9, 9:16, 1:1 and 4:5 work; there is no free size for print. | src/workspaces/DesignWorkspace.tsx:59, src/utils/designCanvas.ts |
| FT-DESIGN-05 | Add and edit text, boxes, circles and pictures; order, hide, lock, duplicate, delete | Fully implemented | IMPROVE | Layers are saved in the project, but nothing on this page can be undone. | src/workspaces/DesignWorkspace.tsx:143, src/workspaces/DesignWorkspace.tsx:154, src/workspaces/DesignWorkspace.tsx:168, src/workspaces/DesignWorkspace.tsx:249 |
| FT-DESIGN-06 | Start from 18 templates with the brand kit | Partially implemented | IMPROVE | Works, but it replaces the present design at once with no way back. | src/workspaces/DesignWorkspace.tsx:183, src/data/designTemplates.ts |
| FT-DESIGN-07 | Place a project picture | Partially implemented | IMPROVE | Only the first 24 pictures, the oldest ones, are offered. | src/workspaces/DesignWorkspace.tsx:125, src/workspaces/DesignWorkspace.tsx:492 |
| FT-DESIGN-08 | Generate a picture layer (paid) | Fully implemented | KEEP | The model can be chosen, the spending limit is checked and the picture goes to the media bin too. Not run live. | src/workspaces/DesignWorkspace.tsx:255, src/services/plainPicture.ts |
| FT-DESIGN-09 | Remove the background of a layer (paid) | Fully implemented | KEEP | The spending limit is checked and the old picture stays. Not run live. | src/workspaces/DesignWorkspace.tsx:317 |
| FT-DESIGN-10 | Export PNG to the media bin or the Timeline, or save an SVG | Fully implemented | IMPROVE | Both formats are written; the SVG drops rounded corners of pictures. | src/workspaces/DesignWorkspace.tsx:290, src/workspaces/DesignWorkspace.tsx:298, src/services/designRender.ts:115, src/App.tsx:5482 |
| FT-DESIGN-11 | Edit canvas layers, apply templates, export | Unable to verify | KEEP | Tool layer read only. | src/mcp/modules/designTools.ts |
| FT-DESIGN-12 | Add, edit, duplicate, reorder and remove layers; change canvas size | Unable to verify | KEEP | Pure functions read; the canvas page not read. | src/utils/designCanvas.ts:120 |

## How data moves

- The design comes from a template, from the user's layers or from a campaign item. Pictures come from the Media Bin. The one design of the project is saved in project.json as designCanvas. PNG files go to the Media Bin.
- The one design of the project is designCanvasState in project.json. Pictures come from the media bin, the PNG goes to the media bin and Timeline, and the SVG is a browser download.
- Tool > design document.
- Canvas state is saved in project.json as designCanvas.

## Works well, keep

- The words of all templates were tested to be readable with any brand colours.
- Long words make the text smaller, so it stays in its box.
- Hindi templates and fonts are included.
- A missing picture or logo leaves no hole.
- Preview and export share the same drawing code and line heights
- The Assistant and MCP tools can build and export a design with the same functions
- Template apply is marked destructive
- Loaded state is normalised field by field

## In use

- The page says that a template replaces the layers, in small text above the list.
- The header undo button does not cover the design.
- Layers and options stay docked, as the owner decided
- Status text is shown after each paid or export action
- An empty project shows a short note in place of pictures

## Missing

- Undo and redo on the canvas.
- A list of saved designs.
- A small picture of each template before it is chosen.
- Making one design in several shapes in one step.
- Undo and redo
- More than one design per project
- Snap lines, align buttons and free canvas size

## Improvements, best first

- Ask before a template or a campaign design replaces a canvas with layers.
- Save a list of designs in the project and add a new design in place of replacing.
- Add undo for the canvas.
- Add the design to the app's Undo
- Keep a list of designs with names
- Show newest pictures first, with a search box and Show more
- Keep Hindi letters in the SVG file name

## Tests

- The templates have good tests for text size, contrast, Hindi and missing pictures. There is no test for replacing a design.
- designCanvas.test.ts, designTemplates.test.ts and designTools.test.ts cover the layer rules, templates and tools. No test was found for the page itself or for designRender.ts.
- designTools test exists.
- designCanvas test exists.

## Findings

| ID | Level | Title | Second check | Where |
|---|---|---|---|---|
| F-0021 | P1 | One click on a template, or on a campaign design, replaces the design on the Design page with no question and no undo | confirmed | src/workspaces/DesignWorkspace.tsx:183 |
| F-0168 | P2 | Design offers only the 24 oldest pictures of the project | one reader only | src/workspaces/DesignWorkspace.tsx:492 |
| F-0524 | P3 | SVG export of a design drops rounded picture corners, and Hindi project names are lost in the file name | one reader only | src/services/designRender.ts:115 |

Full text of each finding: [data/backlog.json](../data/backlog.json).
