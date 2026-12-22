<!-- guide: pages | title: Avatar | page: AVATAR | summary: Save character pictures as avatars and turn them into talking or animated videos. -->

# Avatar

The Avatar page keeps a library of characters and presenters and makes videos from their pictures.

## What you can do here
- Create an avatar from a name and a reference image.
- Pick a saved avatar, or delete one.
- Choose a model: OmniHuman, MiniMax H3 Max Lip Sync or Creatify Aurora (avatar plus audio), Wan Animate Replace (video plus avatar), Wan 2.2 Animate, Kling 2.6, or Kling Motion Control.
- Upload audio, or type voiceover text and press **Generate Voiceover**.
- Set model options such as resolution, length or aspect ratio when they appear.

## Steps
1. Under **Avatar Library**, type a name and use **Upload reference image**.
2. Press **Create Avatar**.
3. In **AI Avatar Studio**, select the avatar and a model.
4. Add what the model asks for. OmniHuman, H3 Max Lip Sync and Aurora need audio or voiceover text. H3 Max Lip Sync takes 5 seconds to 15 minutes. Creatify Aurora stops on 3 January 2027. Wan Animate Replace and Kling Motion Control need a video. Wan 2.2 Animate, Kling 2.6 and Kling Motion Control need a prompt.
   If you added a video endpoint of your own whose request has a place for audio (`{{audioBase64}}`, see Settings, AI providers), it is in the model list too, marked "(your endpoint)". It needs audio or voiceover text and a prompt, like the built-in avatar models.
5. Press **Generate**.
6. Find the finished video in the Media Bin.

## Good to know
- The preview of the chosen avatar is at the top of the settings, and **Generate** is in the bar above the page. The settings for the chosen model are below the preview.
- The video models run through Replicate or FAL, so the matching key must be set in Settings.
- Voiceover uses ElevenLabs and needs an ElevenLabs API key, or one of your own voice endpoints from Settings, AI providers (shown in the **Voice Model** list). The avatar video models need an audio track, and an endpoint cannot take audio in, so only the voiceover step can use your endpoint.
- Generating video or voice can use provider credits.
- Use pictures and voices only when you have the right to use them.
- The **Voice Model** list also offers ElevenLabs v4 and v4 Turbo (more expressive, not the default). They have not been tried with a real key yet.
- Some models are marked as not yet verified. Test with a short clip first.
- The line beside "Generate" shows what the model costs, from the price list. The bill of the provider decides.
