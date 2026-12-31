<!-- guide: pages | title: Nodes | page: NODES | summary: Build chains of AI and processing steps by linking nodes on a canvas. -->

# Nodes

Nodes lets you build multi-step AI workflows for images, video, text agents, compositing and finishing. Each box is a step, and links pass results from one step to the next.

## What you can do here
- Insert a ready-made graph from **Blueprints**.
- Describe what you want under **Plan from a brief** and get a draft graph with its cost.
- Give a graph to other people with **Save recipe**, and look at theirs with **Open recipe**.
- Keep a graph as a file, or open one, under **Graph file** in the top row.
- See what changes in the storyboard, then send several results at once with **Send results to shots**.
- Search the **Node library** and drag nodes onto the canvas.
- Select a node to see its role, links and settings in the **Inspector**.
- Choose routing: **Local Only**, **Mixed Routing** or **Provider Allowed**.
- Choose the run rule: **Run Immediately**, **Review Before Run** or **Locked**.
- Tidy the layout with **Auto space**.
- Add a **Camera** node (under Inputs) between a Prompt node and a Model or Video node. It adds a shot type, a lens and a camera movement to the prompt that comes in, with the same words the Filming step of a project and the Video page write.
- Join saved videos under **Native finishing**.

## Steps
1. Click a blueprint such as **Text → Image**.
2. Type your prompt and set each node's options.
3. Read any warnings above the canvas and fix them.
4. Choose routing and the run rule.
5. With **Review Before Run**, press **Review graph**, check the plan, then press **Approve & run**.
6. Look at the run trace and **Durable jobs** to follow progress.

## Good to know
- Nodes that call a provider need that provider set up. If setup is missing, that route fails, while local branches can still run.
- Provider nodes can use credits.
- **Model** and **Video** nodes also list your own endpoint models from Settings, AI providers. A connected picture needs a model that takes one.
- A **Video** node also lists the FAL video models and the MachGen video models that the Video page offers, and the two BytePlus Seedance 2.5 models (Seedance 2.5 and Seedance 2.5 Flash). They use your FAL, MachGen or BytePlus key (BytePlus is set in Settings) and run the same way as on the Video page. The BytePlus ones have never been run with a real key yet, and their price is not known. The node uses each model's usual length and resolution, and sends the connected picture as the start frame.
- An **Image In** node with no picture does not stop a **Video** node. The clip is made from the prompt alone, and the run says so ("Image In ... is empty: made from the prompt alone"). A model that needs a picture (Wan I2V) still stops and tells you to add one or remove the connection. Other nodes that need a picture also stop, with a message that names the node.
- **Native finishing** needs the desktop app, a saved project and at least two saved videos from one run.
- A Camera node with nothing connected in writes only the camera words. It needs at least one choice; with none it reports an error when the graph runs. It makes no pictures or clips itself, so it never uses credits.
- **Plan from a brief** sends your brief to the text model chosen in Settings. You then see the steps, the keys they need, what is still missing and the listed cost of one run. **Place on the canvas** puts the draft below the graph you have. Nothing runs: the graph is set to **Review Before Run**, and you can change every step first.
- The cost counts pictures and videos in the price list. Steps without a known price are counted and named as such; the bill of the provider decides.
- A recipe file holds the steps, their prompts and settings, a name, a small picture if you add one, and the names of the keys it needs. It never holds a key, your pictures and videos, links to shots, LoRA addresses or LUT files. Text that looks like a key is taken out. Read your prompts before you give a recipe away.
- A recipe from another person is checked when you open it. Steps this editor does not know are left out and listed, an unknown model is replaced by the usual one, and addresses in the file are not used. Pictures have to be added by you.
- **Send results to shots** shows the picture or clip in each shot now, and after. Pick the results and the shots. Earlier versions stay in the shot. If one result cannot be sent, none is.
- **Locked** stops the graph from running.
- **VEO jobs** shows a summary of VEO Studio jobs.
- A Model node for Gemini 3 Pro, Nano Banana 2 (fast), Nano Banana Pro or Seedream has a **Picture size** (1K, 2K or 4K). Left on the model default it makes the same pictures as before. Seedream makes 2K or 4K, so 1K becomes 2K. Other models have no size choice.

## While a run works

- Every paid picture, clip or sound goes to Media as soon as it arrives, also the ones in the middle of a chain.
- **Stop after step** sends nothing more once the step that is running ends.
- You can open another page: the run goes on, and its progress and Stop are there when you come back. Opening another project stops the run before its next step; a result already asked for is saved in the project that asked.
- **Prepare retry (resume)** keeps what was already made. Moving boxes does not count as a change to the graph.
- An **Output** box takes a picture, a clip or a sound.
- A model that cannot take a connected picture stops before anything is sent and says so.
