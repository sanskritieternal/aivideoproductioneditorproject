<!-- guide: pages | title: Composite | page: COMPOSITING | summary: Layer, key and blend shots in a node or layer based composition. -->

# Composite

Use this page to combine several pictures or clips into one shot. It has the same name, Composite, in every mode and on the bottom bar.

## What you can do here
- Create a composition from a clip, or start an **Empty composition**.
- View the same composition in **Fusion**, **After Effects** or **Nuke** style.
- Add sources from the Media Bin.
- Duplicate or delete compositions, and undo or redo changes.
- Open **Tools** for Merge, Keyer, Relight, Pose & Replace, Reframe and Kling Bridge.
- Send the result back to your media with **Render → Media**.
- Read OpenEXR files (`.exr`) from the Media Bin. A Media node shows the file's layers, so you can pick a pass such as a depth or diffuse layer. Values above 1 stay intact in the Nuke view.
- Press **Write EXR** to save the current frame as an OpenEXR file (half precision, ZIP) in the Media Bin.
- Add **3D** nodes: **Text 3D** (extruded text), **Image Plane 3D** (a picture as a flat plane in 3D space), **Camera 3D**, **Renderer 3D** and **Depth Map**. In the Nuke view they are called Text3D, Card, Camera, ScanlineRender and DepthGenerator. Renderer 3D draws the 3D objects over your shot.
- Use **Depth Map** to let the app guess how far each part of a shot is from the camera. Connect the shot to Depth Map, then connect Depth Map to the **depth** input of Renderer 3D. With **Depth occlusion** switched on, 3D objects disappear behind things that are closer to the camera.
- Depth Map is slow on video: with **Calculation: Every frame** it runs the model once for each frame, about 15 seconds each on the tested PC. For a long clip the Depth Map settings show how long that would take. Set **Calculation** to **Once (steady camera)**, or **Resolution** to 364, or use the **Gradient (no model)** method.
- Ask Claude or Codex to build a 3D title over a shot with the MCP tools **fusion_3d_title** and **fusion_depth_estimate**.
- In the **Nuke** view, press **Tab** to add one of about 99 float nodes (Grade, Merge, Keyer, Blur, Lens looks and more). They work in 32-bit float, so bright values above white are kept between nodes. The viewer has exposure and gamma sliders, a clipping warning and a pixel readout. The **Learn** tab has nine exercises that check your graph.
- A render can take a long time. **Cancel**, next to the frame counter, stops it; nothing is added to the Media Bin.
- Node Studio and the Natron panel are gone; the composition views do their work. A setup you saved in them becomes a composition ("From Node Studio" or "From Natron panel": plates, keyer, grade, transform and merge) the first time you open this page for that project. A copy of the project file is kept in `history/replaced` first. Its AI boxes and preview-only effects are not carried over, and the notice names the effects.

## Steps
1. Press **New composition from clip** (it needs a suitable clip), or **Empty composition**. A composition made from a video clip starts where the clip was trimmed and plays at the clip's speed.
2. Add your sources from the **From Media** list.
3. Build the shot in the view you prefer.
4. Check the picture in the viewer.
5. Press **Render → Media** to add the result to the Media Bin.

## Good to know
- The first time Depth Map runs, the app downloads the Depth Anything V2 Small model from Hugging Face. It is about 99 MB, free, and licensed Apache-2.0. It is saved on your computer, so the download happens once. After that, depth runs on your computer and sends nothing out. The Depth Map settings show the download progress. You can also choose **Gradient (no model)**, which needs no download.
- To keep the page safe, the app allows WebAssembly (needed to run the model) and downloads from Hugging Face only. Nothing else was opened.
- 3D results are 8-bit pictures. Float nodes after a 3D node still work, but the 3D part has no values above white.
- **Pose & Replace** asks who is in the video before it changes a person. Without an answer nothing is sent.
- A clip with a speed ramp is used at its average speed. The first and last pictures are right, the ones between can differ a little from the timeline.
- Render → Media makes a video in the desktop app. In a browser it saves a PNG still.
- EXR files that use B44, HTJ2K or deep data cannot be read. Save them as ZIP, PIZ or DWAA first.
- AI tools need API keys from Settings and can cost credits. This includes Reframe (MiniMax H3 Max) and Kling O3.
- Green screen keying with CorridorKey works only in the desktop app and needs a local CorridorKey folder that you select.
- Press **Back to composition** to leave the Tools view.

Before CorridorKey or surface maps run code from a folder, a system window shows the folder and the command. It asks every time when an agent wants it and every time something is installed; otherwise once per folder.
