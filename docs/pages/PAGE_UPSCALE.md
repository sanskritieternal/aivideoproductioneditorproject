<!-- guide: pages | title: Upscale | page: UPSCALE | summary: Enlarge images and videos and improve detail with cloud AI models. -->

# Upscale

Use this page to raise the resolution of pictures and clips, and compare the result with the original.

## What you can do here
- Add inputs from files, the Media Bin or the Library.
- Set **Output size** by **Factor**, **Preset** or **Custom** width and height.
- Choose an enhancement model under **AI Models**.
- For video, turn on **Frame Interpolation** or **SDR → HDR**.
- Add local **Sharpen** and **Grain** post-processing.
- Compare in single view, side by side or split view.
- Follow your work in the **Jobs** list.

## Steps
1. Drag a video or image onto the page, or use the add buttons under **Inputs**.
2. Select the input and choose the output size.
3. Pick a model.
4. Press **Render preview** to test a small part.
5. Check the estimated file size and **Cost (approx.)**.
6. Press **Export**. By default the result goes to the project's Media Bin.

## Good to know
- Upscaling runs on cloud services and costs credits. Enhancement and interpolation models run through Replicate; the HDR options use LTX or Runway. The matching API keys are needed.
- If the page shows **API keys missing**, add keys in Settings.
- Each model has its own maximum scale and size, shown under the model list.
- Image formats are PNG, JPEG and WebP.
- Saving to an output folder works only in the desktop app.
- For video, the grain setting shows in the preview only.
- **Bria Video (up to 8K)** is the one video model that reaches 8K (7680 x 4320). It makes a clip 2x or 4x larger, costs about $0.05 per second of output before any margin, and enlarges without rebuilding detail as strongly as Topaz. Topaz and Crystal stop at 4K. It has not been run with a real key yet.
- **Upscale to 8K** under a finished picture or clip on the Make Image and Make Video pages opens this page with that file, the 8K size and, for a clip, the Bria Video model already chosen.
- In the Calm single sidebar style the picture gets more room: the side panels are narrower. Nothing else changes.
- An SVG picture cannot be upscaled: it is already lines and shapes. The page says so and does not queue it. Use a PNG, JPEG or WebP picture.


## While jobs run

- You can open another page: the queue, inputs and previews stay, and jobs go on. A result goes to the Media Bin of the project that queued it.
- The keys for every step are checked before anything is paid. If a later step fails or you press **Cancel**, the last finished paid result is kept in the Media Bin.
- **Cancel** tells the provider to stop where it can; a step already sent may still be charged.
- If the model sends back a smaller file than you asked for, the page says the rest was only stretched.
