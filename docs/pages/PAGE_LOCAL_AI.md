<!-- guide: pages | title: Local AI | page: LOCAL_AI | summary: Set up open-weights text, image and video models that run on your own computer. -->

# Local AI

Local AI connects the editor to models on your computer. It lives in **Settings → On this computer**; the Local AI entry in the sidebar opens it there. It has three tabs: "Text models", "Image & video models" and "Draw Things".

## What you can do here
- Connect to a text model server such as Ollama or LM Studio.
- Download models into Ollama.
- Test a model and install models. You choose which model does a job in Settings, AI providers, Models.
- Download image and video models for ComfyUI.
- Check a Draw Things connection.

## Steps
1. Install Ollama and open it.
2. In "Text models", choose Ollama under "Server" and press "Check".
3. Under "Download a model", press "Download" on a model that fits your computer's memory.
4. Pick it in the "Model" list and press "Test".
5. Open Settings, AI providers, Models, find the model under "On this computer" and press "Use for pipeline text". This page then shows that choice but does not change it.

## Good to know
- Local models are not billed. They need disk space, memory and, for pictures and video, a capable graphics card.
- In LM Studio, download and load a model there, start its server, then press "Check".
- Steps that make or read images, video or audio can still use Gemini when a key is set.
- Downloading image and video models needs the desktop app, ComfyUI and a chosen ComfyUI models folder.
- Some models need a Hugging Face token and your acceptance of their license.
- Check each model's license label before commercial use.
- Draw Things runs on Apple devices. Turn on its API server, then press "Check".
- A project can still choose another text connection of its own.
