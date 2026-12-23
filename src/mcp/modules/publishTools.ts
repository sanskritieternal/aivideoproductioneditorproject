/**
 * MCP tools: YouTube upload. An agent can fill in the upload form and read how uploads are doing. There is no tool that uploads, resumes or signs in:
 * the user presses the button and confirms in the desktop app's own dialog (electron/youtube-upload.js).
 */
import { draftProblems, tagsFromText } from '../../publishing/youtubeDraft.ts';
import { getYouTubeState, patchDraft } from '../../publishing/youtubeStore.ts';
import { filePathOf } from '../../utils/fileUrl.ts';
import type { YouTubeDraft } from '../../publishing/youtubeTypes.ts';
import { registerStudioToolModule, type StudioToolModule } from '../toolModules.ts';

const draftView = (draft: YouTubeDraft | undefined) => (draft ? { ...draft, privacy: 'private', stillToDo: draftProblems(draft) } : null);

export const PUBLISH_TOOL_MODULE: StudioToolModule = {
  id: 'publish',
  label: 'Share: YouTube upload',
  tools: [
    {
      name: 'publish_youtube_get_state',
      description: 'Read the YouTube upload form of the open project and the uploads of this computer with their progress. Uploads are always private.',
      parameters: { type: 'object', properties: {} },
      handler: (_args, ctx) => {
        const { drafts, uploads } = getYouTubeState();
        return {
          draft: draftView(drafts[ctx.getState().projectPath ?? '']),
          uploads: uploads.map(({ id, status, title, fileName, bytes, sent, privacy, url, error, note }) => ({ id, status, title, fileName, bytes, sent, privacy, url, error, note })),
        };
      },
    },
    {
      name: 'publish_youtube_prepare_draft',
      description: 'Fill in the YouTube upload form for the open project. This does NOT upload anything and there is no tool that does: the user checks the form on the Distribution page, presses Upload and confirms. Privacy is always private.',
      writes: true,
      parameters: {
        type: 'object',
        properties: {
          videoPath: { type: 'string', description: 'Full path of the finished video file.' },
          title: { type: 'string', description: 'At most 100 characters, without < and >.' },
          description: { type: 'string', description: 'At most about 5,000 characters, without < and >.' },
          tags: { type: 'string', description: 'Tags with a comma between them, at most 500 characters.' },
          thumbnailPath: { type: 'string', description: 'Full path of a JPG or PNG of at most 2 MB.' },
          madeForKids: { type: 'boolean', description: 'Is the video made for kids? The user checks it.' },
          syntheticMedia: { type: 'boolean', description: 'Does it have realistic AI-made or changed content? The user checks it.' },
        },
      },
      handler: (args, ctx) => {
        const patch: Partial<YouTubeDraft> = {};
        if (typeof args.videoPath === 'string') patch.filePath = filePathOf(args.videoPath);
        if (typeof args.title === 'string') patch.title = args.title.trim();
        if (typeof args.description === 'string') patch.description = args.description.trim();
        if (typeof args.tags === 'string') patch.tags = tagsFromText(args.tags);
        if (typeof args.thumbnailPath === 'string') patch.thumbnailPath = args.thumbnailPath.trim();
        if (typeof args.madeForKids === 'boolean') patch.madeForKids = args.madeForKids;
        if (typeof args.syntheticMedia === 'boolean') patch.syntheticMedia = args.syntheticMedia;
        if (!Object.keys(patch).length) throw new Error('Give at least one field to fill in.');
        const draft = patchDraft(ctx.getState().projectPath ?? '', patch);
        return { draft: draftView(draft), message: 'The form is filled in. Nothing was uploaded. Ask the user to check it on the Distribution page and press "Upload as private…".' };
      },
    },
  ],
};

registerStudioToolModule(PUBLISH_TOOL_MODULE);
