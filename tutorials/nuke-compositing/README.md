# Advanced compositing in the Nuke view

This tutorial walks through the float nodes of the Nuke view (Fusion page → view **Nuke**) and nine hands-on exercises. All the exercises are also built into the app: open the **Learn** tab in the Properties Bin on the right, pick an exercise, click **Load exercise**, build it, then click **Check**.

> The nodes are our own implementation modelled on Foundry Nuke (class names and knob names follow the Nuke convention, so muscle memory and tutorials carry over). No Nuke code is included.

---

## 1. Basics you need

### 1.1 Scene-linear and float

The nodes calculate with 32-bit float per channel, **scene-linear** and **unclamped**:

- Values above 1.0 are allowed (highlights, sun, light bulbs) and are not lost.
- Negative values can appear (for example from a Grade with lift < 0) and are kept until you clamp them.
- Only the viewer converts to the display (sRGB). With **f/** (exposure in stops) and **γ** (gamma) you change only the display, not the image.

Why linear? Because light adds up. Two lamps at 0.6 each give 1.2, not "a bit brighter". Merges, blurs, defocus and glows only look physically right in linear light.

### 1.2 Premultiplied alpha

An image is **premultiplied** when RGB has already been multiplied by alpha:

```
RGB_premult = RGB × alpha
```

- Outside the matte (alpha = 0), RGB is then **black**.
- At a soft edge (alpha = 0.5), RGB is half as bright.

Almost all merge operations expect premultiplied inputs. The formula for **over** shows why:

```
A over B = A + B × (1 − a)
```

If A is not premultiplied, the full colour of A is **added** onto B outside the matte. The result is a bright haze over the background.

| Node | Effect | When |
|---|---|---|
| **Premult** | RGB × alpha | after copying/shuffling in a new alpha, after keyers without "premultiply result" |
| **Unpremult** | RGB ÷ alpha | before colour corrections on premultiplied images |
| Checkbox **(un)premult by alpha** (on Grade, ColorCorrect …) | does Unpremult → operation → Premult internally | standard for colour correction on CG/keys |

**Rules of thumb**

1. Always use the *(un)premult by alpha* checkbox for colour correction on a premultiplied image. Otherwise the edges change colour and lift brightens the transparent area.
2. Never premultiply twice. The result is a dark fringe on soft edges (Exercise 2).
3. Filters (Blur, Defocus, Transform) work on **premultiplied** images. That way no colours bleed out of transparent areas.

### 1.3 Merge maths

A = foreground (input A), B = background (input B, the main pipe), a/b = their alphas.

| operation | Formula | Typical use |
|---|---|---|
| over | A + B(1−a) | standard layering |
| under | A(1−b) + B | put A behind B |
| plus | A + B | adding light, glows, lens flares |
| screen | A + B − AB | soft brightening (only useful in 0–1) |
| multiply | A·B | shadows, darkening |
| in | A·b | A only inside B |
| out | A(1−b) | A only outside B |
| mask | B·a | B only inside A |
| stencil | B(1−a) | B only outside A |
| atop | Ab + B(1−a) | A only where B is, on top |
| difference | \|A−B\| | comparing, plate differences |
| min / max | min(A,B) / max(A,B) | combining mattes |
| from | B − A | subtracting |
| divide | A ÷ B | normalising |

Every operation is also available directly as an entry in the Tab menu (for example "Merge (plus)"). It creates a Merge2 with the operation preset. **Shift+X** swaps A and B.

### 1.4 The Grade formula

The Grade node calculates as in Nuke:

```
A   = multiply × (gain − lift) / (whitepoint − blackpoint)
B   = offset + lift − A × blackpoint
out = (A × x + B) ^ (1 / gamma)
```

- **blackpoint/whitepoint** say which input values are black/white.
- **lift/gain** say where black/white should go.
- **multiply/offset** are plain multiplication/addition.
- **gamma** bends the midtones.
- **reverse** inverts the formula. This is how you match two plates backwards.

With the **4** button next to a slider you split it into r/g/b/a, and with **1** you combine the channels again.

---

## 2. Viewer and controls

| Key | Function |
|---|---|
| Tab | Node menu (empty = grouped by category, otherwise search) |
| M / T / G / B | Merge2 / Transform / Grade / Blur |
| K / C / P / L | Keyer / ColorCorrect / Premult / Lens |
| R / O / . | Read / Roto Radial / Dot |
| D | Disable node |
| Shift+X | Swap A/B on the Merge |
| 1 / 2 | Send the selected node to viewer input A / B |
| F | Fit graph |
| ← / → | Frame back / forward |

**Viewer bar:** A/B inputs with wipe, **f/** (exposure, double-click = 0), **γ** (gamma, double-click = 1), **Clip** (marks values above 1 and below 0), **Px** (pixel values under the mouse pointer, linear and unclamped), the channels **RGB R G B A Y** (Y = luminance) and the checkerboard for transparency.

---

## 3. Node reference (float nodes)

In total 99 node classes plus merge shortcuts for every operation. `fusion_nk_nodes_list` (MCP) returns the full list with all knobs.

Knobs shared by almost all nodes: **channels** (which channels to work on), **mask** + **maskChannel** + **invert mask**, **mix**, and for colour nodes **(un)premult by alpha**.

- **Image** (4): Constant, CheckerBoard, ColorBars, ColorWheel
- **Draw** (7): Ramp, Radial, Rectangle, Noise, Grain, Grid, Flare
- **Color** (23): Grade, ColorCorrect, Add, Multiply, Gamma, Clamp, Invert, EXPTool, Saturation, HueShift, HSVTool, HueCorrect, ColorMatrix, Colorspace, Log2Lin, Posterize, SoftClip, Toe, Histogram, OCIOCDLTransform, ColorLookup, ClipTest, Expression
- **Channel** (5): Shuffle, ShuffleCopy, Copy, ChannelMerge, Remove
- **Merge** (10): Merge2, KeyMix, Dissolve, Blend, AddMix, Switch, Premult, Unpremult, MergeExpression, CopyRectangle
- **Keyer** (6): Keyer, HueKeyer, ChromaKeyer, IBKKeyer, Difference, Despill
- **Transform** (11): Transform, Crop, Mirror, Position, Tile, CornerPin2D, Reformat, STMap, IDistort, LensDistortion, Shake2D
- **Filter** (22): Blur, Defocus, ZDefocus, DirBlur, VectorBlur, Dilate, FilterErode, ErodeBlur, EdgeDetect, EdgeBlur, Sharpen, Soften, Median, Matrix, Emboss, Laplacian, Bilateral, Glow, Godrays, Glint, LightWrap, EdgeExtend
- **Lens** (11): Lens, LensDefocus, ChromaticAberration, Vignette, Breathing, Halation, Diffusion, LensFlare, AnamorphicStreak, LensDirt, Sensor

The old 8-bit layer nodes are still available under unambiguous names: *Merge (Layer)*, *Transform (Layer)*, *Grade (GPU)*, *Blur (GPU)*, *Constant (Layer)*, *Roto Radial/Rectangle*.

### 3.1 The Lens node and lens looks

**Lens** is an all-in-one lens. It works in this order, the way light passes through a real lens:

1. **Geometry:** distortion (k1/k2), anamorphic squeeze, breathing/focus pull
2. **Defocus:** optionally driven by a depth matte on the *Depth* input. Bokeh shape through aperture blades, roundness, cat's eye, swirl, field curvature and axial CA.
3. **Chromatic aberration:** lateral, optionally anisotropic
4. **Diffusion** (Pro-Mist style) and **Halation** (red glow around highlights, as on film)
5. **Flare:** ghosts, halo, coating colour and **streak** (anamorphic light streak)
6. **Lens dirt**, **vignette** (optical and mechanical)
7. **Sensor:** grain, noise, debayer artefacts

All sizes are given in **px at 1080p** and scale with the resolution.

**Presets:** the Lens panel has 25 built-in looks, for example *Clean Prime*, *Swirl Vintage*, *Petzval Dream*, *Mist ¼/½*, *Glamour Halation*, *Film 35*, *Super 16*, *Anamorphic Blue/Amber/Vintage/Modern*, *Dirty Vintage*.

**Local preset libraries:** the **Load local presets** button reads preset JSON files from `~/Downloads/glass/presets` or `~/.nuke/glass/presets` and converts them into Lens knobs. The files are only read locally and are neither copied nor uploaded. They appear under "Imported". Via MCP: `fusion_lens_preset_from_json` with the file contents.

The single nodes (ChromaticAberration, Halation, LensFlare …) are the same building blocks on their own, for when you want to decide the order yourself.

### 3.2 Reading and writing OpenEXR

EXR is the exchange format of compositing: scene-linear, premultiplied, float, values above 1 are kept. The Nuke view works the same way, so EXR pixels go in and out without conversion.

**Reading:** load an `.exr` into the media pool like any image (or import it on the Media page). On a Read / MediaIn node the panel shows the size, pixel type, compression and the layers. Under **Layer** you pick the pass:

- Channels without a dot (R, G, B, A, Y) form `rgba`; a single `Z` becomes `depth`.
- `diffuse.R/G/B` becomes the layer `diffuse`; Blender multilayer passes are named like `ViewLayer.Combined` and `ViewLayer.Depth`.
- AOV layers without their own alpha take the alpha of the main layer; single-channel layers show as grey.

Supported: scanline and tiles, multipart (Blender "Multi-Layer"), half/float/uint, compression NONE, RLE, ZIPS, ZIP, PIZ, PXR24, DWAA, DWAB, data and display window (overscan is cropped).
Not supported: B44/B44A, HTJ2K, deep EXR, tiled PIZ/DWA files, and for DWA any channels other than R/G/B/A/Y. The node then says which channels are missing.

**Writing:** **Write EXR** in the header writes the current frame as an EXR (half, ZIP) into the media pool; in the desktop app it is saved next to the other renders in the project folder. Through MCP: `fusion_render_exr` with `type` (`half`/`float`), `compression` (`none`, `rle`, `zips`, `zip`, `pxr24`) and optionally `nodeId` to write a single node.

**Exercise:** load a Blender multilayer EXR, set the Read node to `ViewLayer.Depth` and connect it to the depth input of the Lens node while a second Read supplies the Combined pass. You get real depth defocus from the renderer instead of an estimated depth.

## 4. Exercises

Each exercise creates a **new** composition. Your own compositions stay unchanged. **Check** renders your graph with the float renderer and measures real pixel values. **Show measured values** tells you what was measured. **Show solution** puts the model solution next to yours as its own composition.

### Exercise 1 · Premultiplied: copy alpha and premultiply (Basics)
**Goal:** The orange colour plate should only sit inside the round matte over the checkerboard, with a soft, clean edge.
1. Select *FG_Color*, press Tab and add **Copy**. Connect Matte to the A input of the Copy (A.a → a).
2. Insert **Premult** after the Copy (P).
3. Connect Premult to the A input of the Merge. The background stays on B.
4. Viewer: check channel **A** (white circle), then **RGB**. The corners show the checkerboard.

*What you learn:* An alpha on its own cuts nothing out. Only Premult makes RGB black outside the matte, and only then does over calculate correctly.

### Exercise 2 · Find the double Premult (Basics)
**Goal:** The circle over the light background has a dark fringe. Find the cause and fix it without changing the edge.
1. Switch the viewer to Premult1 and Premult2 and compare the edge (turn **Px** on, put the mouse on the edge).
2. Disable (D) or delete the extra Premult.
3. Check again.

*What you learn:* At alpha 0.5, a double Premult gives 0.25 instead of 0.5 colour, which is a dark rim. This is the classic problem with CG renders that already arrive premultiplied.

### Exercise 3 · Grade on premultiplied images (Intermediate)
**Goal:** The Grade should brighten the element with lift without the area outside the circle spreading over the whole background.
1. Viewer on the Merge: the whole area is brightened.
2. In the Grade panel, tick **(un)premult by alpha**.
3. Compare: only the circle is brighter, and the background stays unchanged.

*What you learn:* lift also adds where alpha is 0. Unpremult → Grade → Premult limits the correction to the element.

### Exercise 4 · Merge operations: in, out, stencil, mask (Intermediate)
**Goal:** Show only the part of the blue rectangle (A) that lies inside the circle (B).
1. Select Merge1.
2. Set operation from **over** to **in**.
3. Then try **out**, **mask**, **stencil** and **atop**, and set it back to **in** for the check.

*What you learn:* You combine holdouts and mattes with merge operations instead of roto.

### Exercise 5 · Keying pipeline: Key → Despill → Premult → Merge (Intermediate)
**Goal:** Key the person out of the green screen and place them in front of the new background (gradient), with no green fringe.
1. After *Person*, insert an **IBKKeyer**: screen type *green*, pick = screen colour 0.05 / 0.55 / 0.1, *premultiply result* on.
2. Alternatively: **Keyer** (greenscreen) → **Despill** → **Premult**.
3. Connect the result to the A input of Merge1. *BG_New* sits on B.
4. Viewer on **A**: the person is white, the screen is black.

*What you learn:* Order matters. The keyer delivers the alpha, Despill removes the green spill from RGB, and only the premultiplied result goes into the Merge.

### Exercise 6 · Move channels with Shuffle (Intermediate)
**Goal:** Turn the red channel of the gradient into a matte: alpha = red, RGB white and premultiplied.
1. After *Gradient*, insert a **Shuffle**.
2. alpha ← r, red/green/blue ← 1.
3. Then **Premult**. Check the viewer on A.

*What you learn:* Mattes often come from other channels (luminance, ID passes, depth). Shuffle is the tool for that.

### Exercise 7 · Matte edges: erode and soft edge (Intermediate)
**Goal:** The rectangle matte is 6 px too large. Shrink it by 6 px and give it a soft edge of about 4 px.
1. After *Matte_too_big*, insert a **FilterErode**: size 6, channels *alpha*.
2. Then a **Blur** with size 4 on alpha.
3. Finish with a **Premult**.

*What you learn:* Shrink the edge first, then soften it. The other way round, the edge moves outwards again.

### Exercise 8 · Light is linear: plus and SoftClip (Pro)
**Goal:** Two lights should add up like real light (brighter where they overlap), and the highlights should roll off softly below 1.0.
1. Set the operation of Merge1 and Merge2 to **plus**.
2. Viewer: read the pixel values in the middle. They are above 1.0 (**Clip** shows it in colour).
3. Insert a **SoftClip** after Merge2.

*What you learn:* Light is added, not screened. Above 1.0 is not an error. You decide deliberately how it gets into the display range.

### Exercise 9 · Lens look with the Lens node (Pro)
**Goal:** Give the clean CG image an anamorphic look: a horizontal light streak on the bright light and darkened corners.
1. Insert a **Lens** before the Write (L).
2. Choose preset **Anamorphic Blue Streak**, or set streak and vignette yourself.
3. Viewer: raise **f/** briefly and look at the streak.

*What you learn:* Lens flaws make CG believable. Streak, vignette, halation and grain work best when the image is linear and has real highlights above 1.0.

---

## 5. Keep practising

- Build Exercise 5 with **ChromaKeyer** and compare the edges with IBKKeyer (viewer wipe: A = IBK, B = Chroma).
- In Exercise 8, put a **Glow** (plus) over the result and use **Clip** to see where values above 1 appear.
- In Exercise 9, feed a depth matte (Ramp) into the Depth input of the Lens and turn on *useDepth*: the defocus then increases towards the back.
- Via MCP: `nuke_exercise_list`, `nuke_exercise_load`, `nuke_exercise_check`. With these an agent can guide you through the exercises and check your graph.
