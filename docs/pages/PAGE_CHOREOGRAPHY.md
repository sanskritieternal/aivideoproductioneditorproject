<!-- guide: pages | title: Choreography Sketchbook | page: CHOREOGRAPHY | summary: Write a short camera score as text and watch it play on a simple 3D stage. -->

# Choreography Sketchbook

Choreography Sketchbook is a text-first sketchpad for camera moves. You type a short score describing where things stand and where the camera goes, and it plays on a simple 3D stage.

## What you can do here
- Type a score in the **Score** box: entities (people and props) with a position, and shots with a camera position, a look-at point, a lens and a time.
- Watch the **3D stage** update live as you type, with a camera frustum and two see-through planes showing where the sharp part begins and ends.
- See the same moment on the **small map** below the score: people and things from above, the camera path, and the sharp part of the camera view.
- **Send a move to the Storyboard**: the camera movement, lens, focus and pace of one shot go into a Storyboard shot. You see every change first.
- **Cut live**: play the scene and press the number keys 1 to 9 to cut from camera to camera. Your cuts become a new score.
- Make a **contact sheet**: one page with a picture of every shot.
- Put your own **3D models** (GLB files) on the stage.
- Drag on the 3D stage to orbit the view, and scroll to zoom.
- Move the **time slider** or press **Play** to step through the shots.
- Switch the **point of view**: Scripted (the camera the score itself describes), Free Orbit (drag and zoom the stage yourself), or Stage Cam (what the camera of the shot sees, with its lens).
- With Free Orbit on, press **Top / Iso / Front / Side** to snap the view to a standard angle. These buttons are greyed out in the other two points of view.
- Choose what **Labels** show above entities and cameras: All, Cast only, Camera only, or Off.
- If a shot has a second, independent camera, a **Stage / Observer** switch appears so you can look at either one.
- Read the **Telemetry** box for a short line of text about the camera at the current moment, and press **Copy** to copy it.
- Press **Save PNG** to download a picture of the stage at the current moment.
- Press **Record Video** to render the whole score to a video file, with a progress bar and a **Cancel** button while it runs. Then press **Save the video**.
- Load a video with **Reference video** to play it alongside the 3D stage, in step with the same time.
- Press **Import from Storyboard** to turn your project's shots into a starting score.
- Use the **Library** panel at the bottom to save the score you are working on under a name, and load or delete scores you saved earlier.

## Steps
1. Start from the example score that is already in the box, or write your own.
2. Add an `entity` line for each person or prop, and a `shot` block for each camera.
3. Press **Play**, or drag the time slider, to see the shots in order.
4. Want a starting point from your film? Press **Import from Storyboard**. If you already have a score typed in, you are asked to confirm before it is replaced.
5. Optionally load a reference video to check your camera against real footage.
6. Happy with a score? Type a name in the **Library** box and press **Save current score** to keep it. Press **Load** next to a saved score to bring it back (you are asked to confirm first if you have something typed that is not saved), or **Delete** to remove it.
7. When the score is ready, press **Record Video** to save it as a video file. Watch the progress bar, or press **Cancel** to stop partway. Then press **Save the video** to keep it.

### Send a move to the Storyboard
1. Choose the shot of your score and the Storyboard shot it goes to, or **A new shot at the end**.
2. Look at the table: it shows what is there now and what will be there after.
3. Press **Send to the Storyboard**. The prompt, the people and your own words stay. The motion prompt gets one line that starts with "Camera move:"; sending again replaces only that line.
4. **Undo** takes the last sending back.

### Cut live
1. Every shot of the score is a camera, with a number. You need at least two.
2. Give the length and press **Start cutting**.
3. Press 1 to 9 to cut. **Esc** or **Stop** ends it.
4. Save the cut in the Library, use it in place of your score, or throw it away.

### Use a 3D model
1. Press **Add a GLB file** and choose a file from your computer.
2. Press **Put on the stage**. A line with `model=` is added to the score. Add `size=1.8` for the height in metres and `turn=90` to turn it.

## Good to know
- A line the score does not understand is skipped, and the reason is shown under the Score box with its line number. The rest of the score still plays.
- **Import from Storyboard** only reads your shots, it never changes them. Only **Send to the Storyboard** and **Use as sketches** change them, and both can be undone.
- A move is read from the way the camera really travels. In a live cut, a moving camera makes its whole move within its cut.
- **Import from Storyboard** writes a fresh score into this page only after you confirm.
- The sharp part is worked out with the lens formula for a full-frame camera. It is close to printed lens tables (the far end can differ by up to 8 percent). Without a `focus` line the look-at point is sharp. Write `focus 2` for 2 metres, or `focus 2 4` to move the focus during the shot.
- A model file can be 5 MB, and all models of a project together 15 MB. A file that needs other files or an internet address is not taken.
- **Record Video** needs the desktop app — it uses the same bundled video tool as the Edit page's own render cache. It will tell you if it cannot run.
- The saved scores in the **Library** are kept with the rest of this project; they travel with the project file, the same as the typed score.
- The stage of this page is its own. It does not change Scene Map or 3D Previs.
