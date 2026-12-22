/** MCP tools: a test chat with a character. Asking can cost credits, so it needs confirm. Only character_chat_save_line changes the project, and only the end of the script. */
import { withScriptLine, type ChatStore } from '../../characterChat/characterChat.ts';
import type { ReferenceItem, StoryBible } from '../../types';
import { requireConfirm } from '../paidGuard.ts';
import { registerStudioToolModule, str, type StudioToolContext, type StudioToolModule } from '../toolModules.ts';

let load: () => Promise<ChatStore> = async () => (await import('../../characterChat/characterChatApp')).chatStore();
/** For tests: a store with a stand-in for the text model. */
export const useChatStoreForTest = (store: ChatStore): void => { load = async () => store; };

const characterOf = (ctx: StudioToolContext, id: string): ReferenceItem => {
  const people = ((ctx.getState().extras.references ?? []) as ReferenceItem[]).filter((entry) => entry.type === 'character');
  const found = people.find((entry) => entry.id === id);
  if (!found) throw new Error(`Unknown characterId. Characters: ${people.map((entry) => `${entry.id} (${entry.name})`).join(', ') || 'none yet'}.`);
  return found;
};
const bibleOf = (ctx: StudioToolContext) => { const bible = ctx.getState().extras.storyBible as StoryBible | undefined; if (!bible) throw new Error('Open a project first.'); return bible; };
const characterId = { type: 'string' as const, description: 'The id of a character of this project (project_list_references).' };

export const CHARACTER_CHAT_TOOL_MODULE: StudioToolModule = {
  id: 'character-chat',
  label: 'Project: Talk to a character',
  tools: [
    {
      name: 'character_chat_get',
      description: 'Read the test chat with a character. The chat is not saved with the project.',
      parameters: { type: 'object', properties: { characterId }, required: ['characterId'] },
      handler: async (args, ctx) => { const chat = (await load()).get(characterOf(ctx, str(args, 'characterId')).id); return { turns: chat.turns, busy: chat.busy, error: chat.error }; },
    },
    {
      name: 'character_chat_ask',
      description: 'Say something to a character and get the answer in character, from the text model in Settings. It does not change the story. Requires confirm: true.',
      cost: 'paid',
      parameters: { type: 'object', properties: { characterId, message: { type: 'string', description: 'At most 1000 characters.' }, confirm: { type: 'boolean', description: 'Must be true: this can spend credits.' } }, required: ['characterId', 'message', 'confirm'] },
      handler: async (args, ctx) => {
        requireConfirm(args, 'character_chat_ask');
        const answer = await (await load()).send(characterOf(ctx, str(args, 'characterId')), bibleOf(ctx), str(args, 'message'));
        return { turnId: answer.id, answer: answer.text };
      },
    },
    {
      name: 'character_chat_save_line',
      description: 'Put one answer of the character at the end of the project script. Nothing else in the script changes.',
      writes: true,
      parameters: { type: 'object', properties: { characterId, turnId: { type: 'string', description: 'The id of an answer from character_chat_get.' } }, required: ['characterId', 'turnId'] },
      handler: async (args, ctx) => {
        const store = await load();
        const character = characterOf(ctx, str(args, 'characterId'));
        const chat = store.get(character.id);
        const turn = chat.turns.find((entry) => entry.id === args.turnId && entry.who === 'character');
        if (!turn) throw new Error('Unknown turnId. Only an answer of the character can be saved.');
        if (chat.savedIds.includes(turn.id)) throw new Error('This line is already in the script.');
        const bible = bibleOf(ctx);
        ctx.actions.setExtra('storyBible', { ...bible, script: withScriptLine(bible.script, character.name, turn.text) });
        store.markSaved(character.id, turn.id);
        return { saved: turn.text };
      },
    },
  ],
};

registerStudioToolModule(CHARACTER_CHAT_TOOL_MODULE);
