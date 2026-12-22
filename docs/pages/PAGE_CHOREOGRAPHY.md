<!-- guide: pages | title: Choreography Sketchbook | page: CHOREOGRAPHY | summary: Write a short camera score as text and watch it play on a simple 3D stage. -->

# Choreography Sketchbook

Choreography Sketchbook is a text-first sketchpad for camera moves. You type a short score describing where things stand and where the camera goes, and it plays on a simple 3D stage.

## What you can do here
- Type a score in the **Score** box: entities (people and props) with a position, and shots with a camera position, a look-at point, a lens and a time.
- Watch the **3D stage** update live as you type, with a camera frustum and two see-through planes showing roughly how much is in focus.
- Drag on the 3D stage to orbit the view, and scroll to zoom.
- Move the **time slider** or press **Play** to step through the shots.
- Switch the **point of view**: Scripted (the camera the score itself describes), Free Orbit (drag and zoom the stage yourself), or Stage Cam.
- With Free Orbit on, press **Top / Iso / Front / Side** to snap the view to a standard angle. These buttons are greyed out in the other two points of view.
- Choose what **Labels** show above entities and cameras: All, Cast only, Camera only, or Off.
- If a shot has a second, independent camera, a **Stage / Observer** switch appears so you can look at either one.
- Read the **Telemetry** box for a short line of text about the camera at the current moment, and press **Copy** to copy it.
- Press **Save PNG** to download a picture of the stage at the current moment.
- Press **Record Video** to render the whole score to a video file, with a progress bar and a **Cancel** button while it runs.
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
7. When the score is ready, press **Record Video** to save it as a video file. Watch the progress bar, or press **Cancel** to stop partway.

## Good to know
- A line the score does not understand is skipped, and the reason is shown under the Score box with its line number. The rest of the score still plays.
- **Import from Storyboard** only reads your shots — it never changes them. It writes a fresh score into this page only after you confirm.
- The depth-of-field planes are a simple approximation from the lens and aperture, for a feel of what is sharp — not an exact calculation.
- **Record Video** needs the desktop app — it uses the same bundled video tool as the Edit page's own render cache. It will tell you if it cannot run.
- The saved scores in the **Library** are kept with the rest of this project; they travel with the project file, the same as the typed score.
- This page does not share code with Scene Map or 3D Previs; it is a separate sketchbook.
