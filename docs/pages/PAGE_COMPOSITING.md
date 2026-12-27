<!-- guide: pages | title: Composite | page: COMPOSITING | summary: Layer, key and blend shots in a node or layer based composition. -->

# Composite

Use this page to combine several pictures or clips into one shot. It has the same name, Composite, in every mode and on the bottom bar.

## What you can do here
- Create a composition from a clip, or start an **Empty composition**.
- View the same composition in **Fusion**, **After Effects** or **Nuke** style.
- Add sources from the Media Bin.
- Duplicate or delete compositions, and undo or redo changes.
- Open **Tools** for Node Studio, Merge, Keyer, Relight, Pose & Replace, Reframe and Kling Bridge.
- Send the result back to your media with **Render → Media**.
- Read OpenEXR files (`.exr`) from the Media Bin. A Media node shows the file's layers, so you can pick a pass such as a depth or diffuse layer. Values above 1 stay intact in the Nuke view.
- Press **Write EXR** to save the current frame as an OpenEXR file (half precision, ZIP) in the Media Bin.
- In the **Nuke** view, press **Tab** to add one of about 99 float nodes (Grade, Merge, Keyer, Blur, Lens looks and more). They work in 32-bit float, so bright values above white are kept between nodes. The viewer has exposure and gamma sliders, a clipping warning and a pixel readout. The **Learn** tab has nine exercises that check your graph.

## Steps
1. Press **New composition from clip** (it needs a suitable clip), or **Empty composition**.
2. Add your sources from the **From Media** list.
3. Build the shot in the view you prefer.
4. Check the picture in the viewer.
5. Press **Render → Media** to add the result to the Media Bin.

## Good to know
- **Pose & Replace** asks who is in the video before it changes a person. Without an answer nothing is sent.
- Render → Media makes a video in the desktop app. In a browser it saves a PNG still.
- EXR files that use B44, HTJ2K or deep data cannot be read. Save them as ZIP, PIZ or DWAA first.
- AI tools need API keys from Settings and can cost credits. This includes Reframe (MiniMax H3 Max) and Kling O3.
- Green screen keying with CorridorKey works only in the desktop app and needs a local CorridorKey folder that you select.
- Press **Back to composition** to leave the Tools view.
