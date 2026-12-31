<!-- guide: pages | title: Bulk queue | page: BULK_QUEUE | summary: Run many prompts as many videos or images, a few at a time. -->

# Bulk queue

The Bulk queue turns a list of prompts into videos or images. It is kept when you close the app.

## What you can do here
- Paste prompts, one per line, or use **Import file** for .txt, .csv or .json files, including ScriptFlow exports.
- Choose **Video** or **Image**, the model, the aspect and the length for new rows.
- Change the prompt, kind, model, aspect or length of any row in the table.
- Set how many rows run at once in **At a time** (up to 6).
- Tick **Place results on the Timeline in row order**.
- Use **Retry failed**, **Renumber**, **Clear finished** and **Clear all**.

## Steps
1. Under **New rows get**, choose Video or Image and pick a model.
2. Set the aspect, and for video the length.
3. Type or paste prompts in **Add prompts** and press the **Add** button.
4. Check the rows. Use **Apply to queued rows** to give all queued and failed rows the same settings.
5. Press **Run queued** and confirm.
6. Use **Pause**, **Resume** or **Stop** while it runs. Rows already running will finish.
7. Press **Media** on a finished row.

## Good to know
- The run controls (**Run queued**, **Pause**, **Resume**, **Stop**, **Cancel running**) are in the bar at the top. **Run queued** has a "credits" tag. The settings for how many rows run at once, retries, the Timeline option and the spending limits are folded under **Run settings** in the left column.
- While a run is going, each row has its own buttons. **Stop** on a running row ends it now (a job the provider already started may still be charged) and puts the row back to queued; the other rows keep going. **Hold** on a queued row skips it until you press **Release**; if only held rows are left, the run waits. Held rows are released when the run ends.
- Each row is a separate request and can use account credits. The app asks before it runs, and the question shows a rough cost in US dollars from the app's price list when it knows the models. Rows whose model it cannot price are counted apart. Your provider's bill decides.
- A model marked **(not set up)** needs setup in Settings first.
- Removing rows keeps their results in Media.
- A CSV needs a "prompt" column. The columns aspect_ratio, duration, type and model are optional. A "scene" and a "shot" column (whole numbers from 1) are optional too: a row that has them is listed under that scene and shot in **Cost by scene** on the Pricing and Usage screen; a row without them is listed under No scene.
- The queue holds at most 1000 rows. A row running when the app closed is queued again.
- **Spending limit**: every paid button counts towards it. At the limit, one press asks whether to go over it this once; a batch or queue stops and says why.
