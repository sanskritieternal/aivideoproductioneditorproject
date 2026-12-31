<!-- guide: pages | title: Images | page: IMAGE_GEN | summary: Create still images and references with AI models, and relight or check them. -->

# Images

Use the Images page to make stills and reference pictures with AI models. Results are shown beside the form and added to your media bin.

## What you can do here
- **Generate**: describe a picture, choose the engine, format and output size, and add reference images. A VEO Studio online model (your own endpoint) takes up to 5, another OpenAI-compatible endpoint one.
- **Moodboard**: upload style references for a consistent look.
- **Relight**: change the lighting of an uploaded or pasted image. Pick a lighting from the picture grid; each name is written in light letters on a dark strip so it can be read in the dark and the light look.
- **Photoreal Check**: ask how real an image looks and how to fix it.
- **Director Mode**: turn a script or scene description into a shot list with **Auto-Direct Scene**.
- Reuse library images as a reference, moodboard, relight source or check source.
- Send a result to video with **Animate in Video Gen**.
- With the model on **Auto**, the page says which model it would use and what it costs. Auto only uses models whose key you have added, and the picture is saved under the model that made it.

## Steps
1. Open the **Generate** tab.
2. Write in **What should the image show?** and, if needed, **What should it avoid?**
3. Pick the **Creative Engine**, **Format** and **Output Size**. **Apply Route** can suggest a setup from a goal.
4. The **Creative Engine** list can be searched and is grouped by maker. Each model shows whether it takes reference images. Under the prompt, drop, paste, upload or pick reference pictures from your project or library. If the model only makes pictures from text and has an edit version, the page switches to the edit version when you add a picture.
   Under the engine, a short line says what was checked for that model and when. Open it to see the last 10 checks: date, kind, maker, what was run, what came back and what it cost, when known. "Credentials checked" only means a key was accepted; only "Successful sample" means a picture was really made. A picture you make yourself with that model adds a sample line. Nothing is checked or paid for by itself. In Settings, when you press **Test key** for Replicate, ElevenLabs, xAI or Google Gemini and the key is accepted, every model of that maker gets a free "Credentials checked" line (once a day). For Gemini only the free model list counts; the tiny request that checks its credit is never recorded, so a Gemini key with no credit left still gets the line. The line is the same size as the text around it, a small triangle shows that it opens, and long words in a note wrap instead of running out of the box.
5. If the Format you chose is not available for a model, the page uses the closest one and tells you. A failed job shows the error text from the provider.
4. For more control, open **Creative Direction & Advanced Options**.
5. Check the estimated cost, then press **Create Image**.
6. Find the result under **Latest results**.

## Good to know
- **Visual Style** also lists your saved looks that have art style words (the same list as Project work, Saved looks), and a style you add with **Add Custom** joins that list. Only the art style words are sent here, not the film look. Removing one removes it from both places.
- Word rules: when the open film applies them "When sending" or "Both" (Project work, Setup), a picture prompt with a listed word shows you the change before it is sent.
- The bar at the top of the Generate tab holds **Create Image**, with the price (or "Local ComfyUI — no cost") next to it. Buttons that spend credits carry a small "credits" tag.
- Creating images needs API keys added in Settings.
- Generation uses credits or your provider account. The page shows an estimate and expected time.
- Director Mode needs a Gemini API key.
- Some engines are marked **Output not yet verified**.
- The **Soul** engines need a Higgsfield key, work from text only, and show no cost estimate because Higgsfield publishes no price.
- Nano Banana 3 makes 1K pictures, so **Output Size** is greyed out for it and only the aspect ratio can be chosen.
- Under each finished picture, **Upscale to 8K** opens the Upscale page with that picture and the 8K UHD size (7680 x 4320) set. No picture engine makes 8K itself. It runs on the Upscale page and has its own cost. The button is not shown in Simple mode, which has no Upscale page.
- Under each finished picture, **Convert to SVG** turns it into a vector picture with your fal.ai key. A small window asks **Standard** (Recraft, $0.01 a picture) or **Detailed** (Unlimited-SVG, billed by length). For Detailed you pick the most it may write (4,000, 10,000 or 30,720 tokens) and the window shows the most that can cost ($0.40, $1.00 or $3.07). When it is done it shows the real cost, and says so if the drawing may be cut off. The SVG is saved as a new picture in your library, named like the original, and the original is not changed. An SVG picture does not get the Convert or Upscale buttons. Without a fal.ai key the window says so. Prices are from fal's pages and have not been checked with a real conversion yet.
- What you type and add on this page stays when you open another page, for each project. The text and choices also stay after a restart; added pictures and running jobs stay only until you close the app.
