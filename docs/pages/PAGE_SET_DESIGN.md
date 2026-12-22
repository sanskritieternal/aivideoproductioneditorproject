<!-- guide: pages | title: Set Design | page: SET_DESIGN | summary: Arrange props, cameras and lights in a 3D set and capture reference frames. -->

# Set Design

Set Design is a 3D space for planning a set. Place objects, cameras and lights, then save a camera view as a reference picture.

## What you can do here
- Use the **Layout**, **Camera**, **Lighting**, **Assets** and **Classic** tabs.
- Add shapes, cameras and lights from the **Add** menu or with Shift+A.
- Import GLB, glTF, OBJ or FBX models from a file, or add a model by web address.
- Move, rotate and scale objects with G, R and S.
- Manage objects in the **Outliner**.
- Under **Assets**, **3D libraries** finds free models, sky lighting (HDRI) and real picture-based materials from Poly Haven, ambientCG, Sketchfab and the Smithsonian. Each one shows its licence, and the licence is saved with the object. Sketchfab needs a token to download, and the Smithsonian needs a free key. On the **Textures** tab, select a mesh or model first, then **Apply** gives it the picture (colour, bump, shine and the rest, where the library has them), tiled over its surface; it replaces any drawn pattern on the same mesh.
- Pick the picture size under **Format**.
- Export the set as a Blender script from the **View** menu.
- Group objects so they move, turn and scale together. Select some objects and press **Group selection** in the Outliner (or **Ctrl+G** in the viewport; **Ctrl+Alt+G** ungroups). Double-click a group's name in the Outliner to rename it. A group can sit inside another group: pick the outer group in the small list on the group's row. The Outliner then shows a tree, and moving the outer group moves everything below it. **Ungroup** puts the objects back as they were.
- Animate with the **Timeline** button above the viewport. Pick an object, move the playhead to a time, place the object, and press **Set key**. Do it again at another time. Play, step or drag the playhead to see the motion. Drag a key to move it in time, change its easing (smooth, linear or step), or delete it. You can also set the length, the frames per second and loop. Pressing **I** in the viewport does the same as **Set key** for the selected objects.
- Look at the channels of a key. Press the small arrow on an object's row in the Timeline: the row opens into one line per channel (Location, Rotation, Scale, Focal length for a camera, Power for a light), with a diamond only where a key sets that channel. Click a key and a strip appears above the rows with its numbers: type or drag the time and each value (X, Y, Z in the same axes as the Properties panel), press the small cross to take a channel out of the key, or press **+** with a channel name to add one. You do not have to move the object any more to change a key. A key keeps at least one channel. Dragging a diamond moves the whole key.
- Give a shape a simple pattern under **Material** > **Pattern**: checker, stripes, bricks, planks, dots, grid or noise. The pattern is drawn from the base color and a second color, so it needs no picture file and costs nothing.

## Steps
1. Press Shift+A, or open **Assets**, and add objects to the set.
2. Select an object and move, rotate or scale it.
3. Open **Camera** and set up the shot. **Add Camera from View** makes a camera from what you see.
4. Open **Lighting** and add lights.
5. Press **Reference Frame** to save the active camera view to Media.

## Good to know
- Drag with the middle button or Alt to orbit. Use the wheel to zoom.
- The **Classic** tab holds AI blockout from a reference image, World Labs worlds, Sketchfab search, HDRI and render presets. Things made there appear in the same set.
- AI features need the matching API keys in Settings and can use provider credits.
- The set is shared with the camera plan on the Scene Map page.
- **Sun**: select the sun light to set it by place, date and local time. Scene Map shows the same sun, and the **Classic** tab takes it over too.
- **Real lamps**: Scene Map, view **Lighting**, uses the same lights. There you choose the real lamp, read the brightness on a face and see the power.
- An AI agent connected through MCP can also build in the set: rooms with doors and windows, stairs, furniture, groups, copies in a line or circle, patterns on shapes, and keyframe animation of objects, cameras and lights. It can check what touches or cuts into what, and what a camera sees. What an agent builds shows up here like anything else, and keys you set in the Timeline are seen by the agent.
- Moving the playhead puts every animated object where its keys say. That replaces the place you moved it to, so set a key first if you want to keep it. Moving the playhead is not an undo step.
- A pattern shows in **Material Preview** and **Rendered** and in reference frames. It does not show in **Solid** or in the clay and depth passes.
- Not here yet: a graph editor for the curves, and animation from Mixamo. A picture-based material does not yet show on an imported model (GLB/glTF/OBJ/FBX), only on a primitive shape; the model keeps its own look.
