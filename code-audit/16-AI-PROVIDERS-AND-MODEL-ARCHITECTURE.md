# Provider routing

**Recovered summary from this audit’s recorded findings.** The original narrative was replaced in the shared folder.

Images and Video can resolve Auto after their initial price checks. See src/workspaces/ImageGenerationWorkspace.tsx:2571, :2638 and :3201 and src/workspaces/VideoGenerationWorkspace.tsx:1217, :1377 and :1801. Resolve the effective model, recipient, supported inputs and price before dispatch. Persist the selection and resolved engine separately. Display remote status when local polling stops. src/components/AIAssistant.tsx:723 also takes a separate image path to src/services/geminiService.ts:1280. Confirm the actual recipient and require an offline test for local-only chat. See [providers](modules/PROVIDERS.md) and [settings](modules/SETTINGS.md).
