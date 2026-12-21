<!-- guide: pages | title: Choreography Sketchbook | page: CHOREOGRAPHY | summary: Write a short camera score as text and watch it play on a simple 3D stage. -->

# Choreography Sketchbook

Choreography Sketchbook is a text-first sketchpad for camera moves. You type a short score describing where things stand and where the camera goes, and it plays on a simple 3D stage.

## What you can do here
- Type a score in the **Score** box: entities (people and props) with a position, and shots with a camera position, a look-at point, a lens and a time.
- Watch the **3D stage** update live as you type, with a camera frustum and two see-through planes showing roughly how much is in focus.
- Drag on the 3D stage to orbit the view, and scroll to zoom.
- Move the **time slider** or press **Play** to step through the shots.
- Load a video with **Reference video** to play it alongside the 3D stage, in step with the same time.
- Press **Import from Storyboard** to turn your project's shots into a starting score.

## Steps
1. Start from the example score that is already in the box, or write your own.
2. Add an `entity` line for each person or prop, and a `shot` block for each camera.
3. Press **Play**, or drag the time slider, to see the shots in order.
4. Want a starting point from your film? Press **Import from Storyboard**. If you already have a score typed in, you are asked to confirm before it is replaced.
5. Optionally load a reference video to check your camera against real footage.

## Good to know
- A line the score does not understand is skipped, and the reason is shown under the Score box with its line number. The rest of the score still plays.
- **Import from Storyboard** only reads your shots — it never changes them. It writes a fresh score into this page only after you confirm.
- The depth-of-field planes are a simple approximation from the lens and aperture, for a feel of what is sharp — not an exact calculation.
- This page does not share code with Scene Map or 3D Previs; it is a separate sketchbook.
