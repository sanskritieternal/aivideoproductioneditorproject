import assert from 'node:assert/strict';
import test from 'node:test';
import { addPiece, finishTurn, liveConfig, startLiveConversation, EMPTY_LIVE_TEXT, type LiveDeps, type LiveText } from './liveConversation.ts';

const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
type Callbacks = Parameters<LiveDeps['connect']>[1];

const setup = (over: Partial<LiveDeps> = {}) => {
  const log: string[] = [];
  const state = { text: EMPTY_LIVE_TEXT as LiveText, sent: [] as unknown[], tools: [] as unknown[], ends: [] as Array<[string, number]>, callbacks: null as Callbacks | null, sound: null as null | ((data: string) => void), log };
  const deps: LiveDeps = {
    readKey: () => 'test-key',
    openMicrophone: async () => { log.push('mic on'); return { stop: () => log.push('mic off') }; },
    listen: (_mic, onSound) => { log.push('listen'); state.sound = onSound; },
    connect: async (_key, callbacks) => { log.push('connect'); state.callbacks = callbacks; callbacks.onopen(); return { close: () => log.push('close'), sendRealtimeInput: (input) => state.sent.push(input), sendToolResponse: (input) => state.tools.push(input) }; },
    play: () => log.push('play'), silence: () => log.push('silence'),
    onText: (update) => { state.text = update(state.text); }, onOpen: () => log.push('open'), onTool: () => undefined,
    onEnd: (error, minutes) => state.ends.push([error, minutes]),
    ...over,
  };
  return { state, talk: startLiveConversation(deps) };
};

test('without a key the microphone is never opened', async () => {
  const { state } = setup({ readKey: () => '' });
  await tick();
  assert.deepEqual(state.log, ['silence']);
  assert.match(state.ends[0][0], /Add your Google Gemini key/);
});

test('sound goes out as 16 kHz PCM in the audio field, and Stop switches everything off once', async () => {
  let time = 0;
  const { state, talk } = setup({ now: () => time });
  await tick();
  state.sound!('QUJD');
  assert.deepEqual(state.sent, [{ audio: { data: 'QUJD', mimeType: 'audio/pcm;rate=16000' } }]);
  time = 120_000;
  talk.stop();
  talk.stop();
  state.callbacks!.onclose({ code: 1000 });
  state.sound!('REVG');
  assert.equal(state.sent.length, 1, 'nothing is sent after the end');
  assert.deepEqual(state.ends, [['', 2]]);
  assert.equal(state.log.filter((entry) => entry === 'mic off').length, 1);
});

test('the microphone goes off after every kind of failure, and the reason stays on the screen', async () => {
  const refused = setup({ connect: async () => { throw new Error('404 model not found'); } });
  await tick();
  assert.ok(refused.state.log.includes('mic off'));
  assert.match(refused.state.ends[0][0], /404 model not found/);

  const failed = setup();
  await tick();
  failed.state.callbacks!.onerror({ message: 'network' });
  failed.state.callbacks!.onclose({ code: 1006 });
  assert.ok(failed.state.log.includes('mic off'));
  assert.deepEqual(failed.state.ends.map(([text]) => text), ['The connection to Google failed: network']);

  const closed = setup();
  await tick();
  closed.state.callbacks!.onclose({ code: 1008, reason: 'API key not valid' });
  assert.ok(closed.state.log.includes('mic off'));
  assert.match(closed.state.ends[0][0], /API key not valid/);

  const blocked = setup({ openMicrophone: async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); } });
  await tick();
  assert.match(blocked.state.ends[0][0], /microphone is blocked/);
});

test('closing the window while the microphone or the connection is still opening leaves neither on', async () => {
  const early = setup();
  early.talk.stop();
  await tick();
  assert.deepEqual(early.state.log.filter((entry) => /mic|connect/.test(entry)), ['mic on', 'mic off']);

  let finish: (() => void) | undefined;
  let closed = 0;
  const late = setup({ connect: () => new Promise((resolve) => { finish = () => resolve({ close: () => { closed += 1; }, sendRealtimeInput: () => undefined, sendToolResponse: () => undefined }); }) });
  await tick();
  late.talk.stop();
  finish!();
  await tick();
  assert.equal(closed, 1);
  assert.ok(late.state.log.includes('mic off'));
  assert.equal(late.state.log.includes('listen'), false);
});

test('the transcript is put together from pieces and kept when the turn ends', async () => {
  const { state } = setup();
  await tick();
  const say = (serverContent: object) => state.callbacks!.onmessage({ serverContent });
  say({ inputTranscription: { text: 'Split' } });
  say({ inputTranscription: { text: ' this clip' } });
  say({ outputTranscription: { text: 'Done.' } });
  assert.deepEqual([state.text.user, state.text.model], ['Split this clip', 'Done.']);
  say({ turnComplete: true });
  assert.deepEqual(state.text, { user: '', model: '', history: ['You: Split this clip', 'AI: Done.'] });
  assert.equal(addPiece('Split', 'Split this'), 'Split this', 'a repeated line is not doubled');
  assert.deepEqual(finishTurn(EMPTY_LIVE_TEXT).history, [], 'no empty lines');
});

test('a tool runs and its answer, or its failure, goes back with the same id; talking over the answer cuts it', async () => {
  const { state } = setup({ runTool: async (name) => { if (name === 'bad') throw new Error('no clip'); return { success: true }; } });
  await tick();
  state.callbacks!.onmessage({ toolCall: { functionCalls: [{ id: '1', name: 'split', args: {} }, { id: '2', name: 'bad' }] } });
  await tick();
  assert.deepEqual(state.tools, [
    { functionResponses: [{ id: '1', name: 'split', response: { result: { success: true } } }] },
    { functionResponses: [{ id: '2', name: 'bad', response: { result: { success: false, message: 'no clip' } } }] },
  ]);
  state.callbacks!.onmessage({ serverContent: { interrupted: true } });
  assert.ok(state.log.includes('silence'));
});

test('the session limit is explained instead of a bare close', async () => {
  const { state } = setup();
  await tick();
  state.callbacks!.onmessage({ goAway: {} });
  state.callbacks!.onclose({ code: 1001 });
  assert.match(state.ends[0][0], /about 15 minutes/);
});

test('the request names the current Live model and asks for both transcripts', () => {
  const request = liveConfig(undefined, '');
  assert.equal(request.model, 'gemini-live-1');
  assert.ok(request.config.inputAudioTranscription && request.config.outputAudioTranscription);
  assert.equal('tools' in request.config, false);
});
