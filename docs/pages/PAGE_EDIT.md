<!-- guide: pages | title: Timeline | page: EDIT | summary: Assemble your video from clips on the main timeline. -->

# Timeline

Use this page to build the main edit: load media, mark the parts you want and place them on tracks. In Simple mode the sidebar calls it Edit Video.

## What you can do here
- Switch between the **Edit**, **Color**, **Effects**, **Audio** and **Classic** layouts.
- Preview a clip in the **Source** monitor and your sequence in the **Program** monitor.
- Use the **Project**, **Effects**, **Markers**, **History** and **Info** tabs.
- Switch the Media Bin between **Project** and **Library**.
- Change the sequence aspect ratio, program guides and aspect mask.
- Besides the usual shapes there are 1.85:1 and 2.39:1 (Scope). With **Custom**, you can type a shape such as 2.39:1 or 16:9, and the height is worked out from the width.
- Press **P** (or F11) to see the program monitor full screen, and press it again to leave. You can choose another key in the shortcuts list.
- In the desktop app, a ProRes, MXF or similar video that you add from the library gets a lighter copy for editing. A see-through title stays see-through. The export always uses your original file.
- Under the Program monitor, choose a playback resolution (Full, 1/2, 1/4 or 1/8) to make effects lighter while you play, and a separate **Paused** resolution for when the picture stands still or you scrub. The export always uses full size.
- The **Playback** button beside them opens a menu. **Render cache** (desktop app only): a part of the timeline with heavy effects can be drawn once into a video file and played from that file, so it does not drop frames. Choose *Render In to Out* (or *Render the whole sequence* when no range is set) or *Render heavy sections*, and turn *Play rendered sections* on or off. A thin bar at the bottom of the ruler shows the sections: amber is heavy, green is rendered, blue is being rendered or waiting. When you change anything in a section, its file is no longer used and the section is drawn live again until you render it again. *Clear the render cache* deletes the files; the cache keeps to a size limit and removes the oldest files first. A rendered file that has not been played or rendered for 7 days is deleted too (when the app starts and after each render); a section that is playing from its file counts as used. Sound is always played live, and the export never uses these files. **Proxies**: *Use proxies* switches the monitor between the small preview copies and the original files, and *Make proxies* makes a preview copy of every video that has none. Preview copies made from now on have a key frame every 12 frames, which makes the render cache faster; copies made before still work and are not made again by *Make proxies*. If you want the older copies to get the short key-frame interval too, choose *Remake proxies*: it finds the copies that are older, makes a new copy of each video, switches the monitor to the new copy and only then deletes the old file. A file that something still uses is never deleted. The task list shows the progress, and *Stop making proxies* (or Stop in the task list) lets the video being made finish and does not start the rest. The same is available to an AI agent through the `playback_set_proxies` tool with `remake` set to true. The export always uses the original files.
- Pick editing tools such as Selection, Ripple Edit and Razor beside the timeline.
- Open **AI Tools** for the assistant.

## Steps
1. Press **Upload Media** and choose your files.
2. Double-click a clip, or use **Load media...**, to open it in the Source monitor.
3. Set the In and Out points for the part you want.
4. Press **Insert** to add it at the playhead and push later clips back, or **Overwrite** to replace what is there. You can also drag media onto a track.
5. Trim and arrange the clips, then play the result in the Program monitor.
6. Go to **Export** to render the video.

## Good to know
- The **ACES Transform** effect grades in ACEScct: put an **Input** one first in a clip's effects, your grade next, and an **Output** one after it. The first use of an Input takes a few seconds to prepare.
- The keyboard shortcuts button (or the ? key) lists all shortcuts.
- Insert is also on the comma key and Overwrite on the period key.
- Insert and Overwrite use the active track when it fits. If the active track is the wrong kind (for example an audio track and your source is a video) or is locked, they use the targeted track, or the first unlocked one of the right kind.
- To move a clip to the next track, select it and press **Alt+Up** or **Alt+Down** (or use the clip menu). The clip keeps its time, and locked tracks are skipped. At the top video track, **Alt+Up** makes a new track. You can also drag a clip above the top row or below the last row to put it on a new track.
- **Film Emulation** (Effects panel) has two data stocks, Vision3 50D 5203 and Vision3 500T 5219 on 2383. They are worked out from the Kodak data sheets and give a film look where grey stays grey. The other stocks are looks made from sliders. Set **Input Space** to match your footage. It is a look, not a measurement of real film; docs/film-emulation-methodik.md explains the method and its limits.
- **360° Reframe** (Effects panel, category 360° / VR) turns flat-looking 360° footage into a normal shot. Use it on a clip whose picture is an equirectangular panorama (twice as wide as high). Set yaw, pitch, roll and field of view, or press **Open 360° viewer…**, drag to look around, and press **Set the view at the playhead** to write a keyframe. The `vr_*` agent tools do the same, and one of them writes 360° metadata into an exported MP4 so YouTube and headsets know it is 360°.
- Drag a divider to resize panels; double-click it to reset. **Reset** is at the top right.
- AI features may need an API key and can use paid credits. Basic cutting does not.
- **Lip sync…** (right-click a video clip) makes the person in the clip say a recording: the audio under the clip, or a file. The new take takes the clip's place and the original stays in the Media Bin. You are asked who is in the video first.
- **Edit by words…** (right-click a video or audio clip) shows what is said in the clip. Mark words or whole sentences, or let the page list the filler words (um, uh, मतलब, હમ્મ) and the long pauses. One button cuts them out and closes the timeline up, picture and linked sound together. One Undo brings everything back. Turning speech into words can cost money; the price is shown before the button, and the words are remembered until you close the app. A clip with a speed ramp cannot be edited this way.
- **Edit a moment…** (right-click a video clip) makes one change in a part of the clip: the light, the place, the camera angle, or an object or person taken away. Only that part, with up to a second on each side, is sent to the model. Before and after it the clip stays your original file. The price is shown first, and you are asked who is in the video when a person changes. It needs the desktop app and a fal key. Watermarks, logos and faces are not changed.
- **Multicam…** (right-click a video clip) is for 2 to 6 videos of the same event. The editor lines them up by their sound, says how sure it is, and lets you correct each start by hand. Then press 1 to 6 or click a picture to switch the camera while it plays. The result is ordinary clips on the timeline, with the sound of one camera or of a separate recording. It is free and works on your computer.
- **Follow a point** (Inspector, Transform tab) makes a title, picture or sticker move with a spot in the video under it. Put the clip over a video clip, press **Follow a point…**, click a sharp detail in the picture, press **Track**, and then **Make the clip follow**. It writes position keyframes you can change in the Keyframes tab. It follows well-lit, sharp details that stay in view; it stops where the spot is lost or hidden, and the rest of the clip keeps its last place. It assumes the video fills the frame.
- Typed times follow the project frame rate (24, 25, 30, 23.976, 29.97, 59.94 and so on). In the timecode box, `+12` moves 12 frames, not 12/24 of a second, and at 29.97 or 59.94 with drop-frame on you type the semicolon before the frames (`00:01:00;02`). Agents that use the timeline tools read the project rate each time, so changing the rate needs no reopening.

- **Auto Cut** clips play their own part of the video that is already in your library. Applying segments to a clip on the timeline makes one clip for each segment; one **Undo** brings the whole clip back.
- A picture or a title can be dragged longer at its right end.
- One drag of a slider or colour wheel is one **Undo** step.
