# Checks seen running

Made by the lead auditor in a separate test copy of the editor, with stand-in providers. No real key was used. "Seen running" in the reports means one of these.

- L1 PASS script, cast, shots -> 4 pictures -> 3 clips -> rough cut (3 clips, 1 subtitle, 12 s) -> 1080p H.264 file (14.9 MB). No page errors.
- L2 PASS close and reopen: cast, shots, pictures, clips and timeline identical.
- L3 FAIL (P0) Add Extra Shot after shot 1, then save three times: old shot 3 (picture fbdc3d98) became shot 4 and its file now holds shot 3's picture (3503eaf6). 0 copies of fbdc3d98 left in the project folder. After reopening, shots 3 and 4 show the same picture.
- L4 PARTLY Next: Storyboard on Concept with shots that HAVE pictures: asks "Regenerate the whole shot list? Existing frames and videos will be dropped." Not silent.
- L5 FAIL (P0) The same button with a hand-written shot list that has NO pictures: no question; 4 shots became 0 after an unusable AI answer.
- L6 FAIL one rough cut stores each clip three times: storyboards/shot_01_video.mp4, videos/shot_1_...mp4 and videos/shot_1_..._2.mp4 (same md5). project.json does not use the _2 file.
- L7 NOTE the text model answered "ok." as motion prompt and the clip request was sent with "ok." and without the shot's own action.
- L8 PASS weak AI answer in the generator ("ok" for every field): Run all stopped at the brief, changed nothing and named every refused field.
- L9 PASS three full sample packages (cartoon 15 shots/11 refs, commercial 4/4, documentary 7/4) imported into new projects with nothing ignored, 1.6 s for all three.
- L10 PASS series -> cast, place, episode with script -> Send episode 1 to Project work -> own project with cast, place, outfit, style, format (microdrama) and script.
- L11 FAIL (gap) Library shows characters, places and props of other recent projects, but a selected one without a picture offers no action at all, and with a picture only media actions; nothing puts the character (name, description, outfits, voice) into the open project. Reuse works only inside one Series.
- L12 SPEED 500 shots with pictures, 40 characters: open Storyboard 1.35 s, Filming 0.89 s, Concept 0.40 s, Script 0.17 s; 16-24 ms per typed key; 2,127 page elements. Save 5.9 s, and 4.4 s again with nothing changed. project.json 0.35 MB.
- L13 FAIL (P0) never-saved project, Nodes page: 5 nodes -> "Choose Project Folder" -> 3 (starter graph). The added nodes are gone, no question asked. (shots 22-before, 23-after)
- L14 FAIL fresh session, nothing approved: agent tools project_generate_shot_images and project_generate_shot_videos ran with no approval dialog (stand-in picture and clip requests each +1). Code: src/App.tsx:8617 registers projectAgentExecutor without gatePaidTool; only module tools are gated (src/mcp/toolModules.ts:137).
