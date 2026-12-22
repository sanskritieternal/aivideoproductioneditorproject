import test from 'node:test';
import assert from 'node:assert/strict';
import { proposeScriptDraft, proposeScriptPatch, reviewScriptIssues, type CallTextModel } from './aiCoWriter.ts';

// getPipelineTextAvailability() with no localStorage (node) and the default provider ('gemini-api')
// reads availability from process.env.API_KEY. We toggle that to drive the gate deterministically.
const withModelConfigured = async <T>(fn: () => Promise<T>): Promise<T> => {
  const previous = process.env.API_KEY;
  process.env.API_KEY = 'test-key';
  try { return await fn(); } finally {
    if (previous === undefined) delete process.env.API_KEY; else process.env.API_KEY = previous;
  }
};

const withNoModelConfigured = async <T>(fn: () => Promise<T>): Promise<T> => {
  const previous = process.env.API_KEY;
  delete process.env.API_KEY;
  try { return await fn(); } finally {
    if (previous !== undefined) process.env.API_KEY = previous;
  }
};

const LONG_SCRIPT = '[INTENT]\nA story about a lighthouse keeper.\n\n[EXECUTION]\nS1 Mara climbs the stairs.\n-> She pauses to listen.\n\nS2 Mara finds a bottle.\n-> She opens it slowly.\n';

const fenced = (obj: unknown) => '```json\n' + JSON.stringify(obj) + '\n```';

// ---- proposeScriptPatch ------------------------------------------------------------------------------------------------------

test('proposeScriptPatch: gate blocks the call when no model is configured', async () => {
  await withNoModelConfigured(async () => {
    let called = false;
    const call: CallTextModel = async () => { called = true; return '{}'; };
    const result = await proposeScriptPatch(LONG_SCRIPT, 'Add a third macro-state.', call);
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.error.length > 0);
    assert.equal(called, false, 'the model is never called when the gate is closed');
  });
});

test('proposeScriptPatch: a clean JSON response is accepted', async () => {
  await withModelConfigured(async () => {
    const patched = LONG_SCRIPT + '\nS3 Mara reads the note. <wind>\n';
    const call: CallTextModel = async () => JSON.stringify({ patchedText: patched, summary: 'Added S3.' });
    const result = await proposeScriptPatch(LONG_SCRIPT, 'Add a third macro-state.', call);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.patchedText, patched);
      assert.equal(result.summary, 'Added S3.');
    }
  });
});

test('proposeScriptPatch: a fenced-code response is accepted', async () => {
  await withModelConfigured(async () => {
    const patched = LONG_SCRIPT + '\nS3 Mara reads the note.\n';
    const call: CallTextModel = async () => fenced({ patchedText: patched, summary: 'Added S3.' });
    const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.patchedText, patched);
  });
});

test('proposeScriptPatch: a prose-wrapped JSON response is accepted', async () => {
  await withModelConfigured(async () => {
    const patched = LONG_SCRIPT + '\nS3 new beat.\n';
    const call: CallTextModel = async () => `Sure, here you go:\n${JSON.stringify({ patchedText: patched, summary: 'ok' })}\nHope that helps!`;
    const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
    assert.equal(result.ok, true);
  });
});

test('proposeScriptPatch: a truncated/garbage answer is rejected by the sanity guard', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ patchedText: 'S1', summary: 'oops' });
    const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /cut short|empty/i);
  });
});

test('proposeScriptPatch: an empty response is rejected', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => '';
    const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
    assert.equal(result.ok, false);
  });
});

test('proposeScriptPatch: an empty patchedText field is rejected', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ patchedText: '', summary: 'x' });
    const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
    assert.equal(result.ok, false);
  });
});

test('proposeScriptPatch: unparseable JSON is rejected without throwing', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => 'not json at all';
    const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
    assert.equal(result.ok, false);
  });
});

test('proposeScriptPatch: a thrown/rejected call is reported, not thrown', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => { throw new Error('network down'); };
    await assert.doesNotReject(async () => {
      const result = await proposeScriptPatch(LONG_SCRIPT, 'instruction', call);
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.error, 'network down');
    });
  });
});

test('proposeScriptPatch: a short original script skips the ratio guard (only emptiness matters)', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ patchedText: 'S1 x', summary: 'ok' });
    const result = await proposeScriptPatch('S1 x', 'instruction', call);
    assert.equal(result.ok, true);
  });
});

// ---- proposeScriptDraft -------------------------------------------------------------------------------------------------------

test('proposeScriptDraft: gate blocks the call when no model is configured', async () => {
  await withNoModelConfigured(async () => {
    let called = false;
    const call: CallTextModel = async () => { called = true; return '{}'; };
    const result = await proposeScriptDraft('A paragraph about a lighthouse.', call);
    assert.equal(result.ok, false);
    assert.equal(called, false);
  });
});

test('proposeScriptDraft: a clean response is accepted', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ scriptText: LONG_SCRIPT });
    const result = await proposeScriptDraft('A paragraph about a lighthouse.', call);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.scriptText, LONG_SCRIPT);
  });
});

test('proposeScriptDraft: a fenced-code response is accepted', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => fenced({ scriptText: LONG_SCRIPT });
    const result = await proposeScriptDraft('brief', call);
    assert.equal(result.ok, true);
  });
});

test('proposeScriptDraft: a truncated/garbage answer is rejected', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ scriptText: 'hi' });
    const result = await proposeScriptDraft('brief', call);
    assert.equal(result.ok, false);
  });
});

test('proposeScriptDraft: an empty response is rejected', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => '';
    const result = await proposeScriptDraft('brief', call);
    assert.equal(result.ok, false);
  });
});

test('proposeScriptDraft: a thrown/rejected call is reported, not thrown', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => { throw new Error('boom'); };
    const result = await proposeScriptDraft('brief', call);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, 'boom');
  });
});

test('proposeScriptDraft: a non-Error throw is still reported as a string', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => { throw 'strange failure'; };
    const result = await proposeScriptDraft('brief', call);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, 'strange failure');
  });
});

// ---- reviewScriptIssues --------------------------------------------------------------------------------------------------------

test('reviewScriptIssues: gate blocks the call when no model is configured', async () => {
  await withNoModelConfigured(async () => {
    let called = false;
    const call: CallTextModel = async () => { called = true; return '{}'; };
    const result = await reviewScriptIssues(LONG_SCRIPT, [], [], call);
    assert.equal(result.ok, false);
    assert.equal(called, false);
  });
});

test('reviewScriptIssues: a clean response with several suggestions is accepted and capped at 5', async () => {
  await withModelConfigured(async () => {
    const suggestions = Array.from({ length: 8 }, (_, index) => ({ message: `Fix number ${index}`, relatedLine: index + 1 }));
    const call: CallTextModel = async () => JSON.stringify({ suggestions });
    const result = await reviewScriptIssues(LONG_SCRIPT, [{ line: 1, message: 'lint issue' }], [{ note: 'continuity' }], call);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.suggestions.length, 5);
      assert.equal(result.suggestions[0].message, 'Fix number 0');
      assert.equal(result.suggestions[0].relatedLine, 1);
    }
  });
});

test('reviewScriptIssues: malformed items are skipped, not thrown', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ suggestions: [
      { message: 'Good one' },
      { message: '' },
      { notMessage: 'bad shape' },
      null,
      42,
      { message: 'Another good one', relatedLine: 'not a number' },
    ] });
    const result = await reviewScriptIssues(LONG_SCRIPT, [], [], call);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.deepEqual(result.suggestions.map((entry) => entry.message), ['Good one', 'Another good one']);
      assert.equal(result.suggestions[1].relatedLine, undefined);
    }
  });
});

test('reviewScriptIssues: an unusable/empty response gives ok:true with no suggestions, not an error', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => 'not json';
    const result = await reviewScriptIssues(LONG_SCRIPT, [], [], call);
    assert.equal(result.ok, true);
    if (result.ok) assert.deepEqual(result.suggestions, []);
  });
});

test('reviewScriptIssues: a response with no suggestions field gives an empty list', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => JSON.stringify({ somethingElse: true });
    const result = await reviewScriptIssues(LONG_SCRIPT, [], [], call);
    assert.equal(result.ok, true);
    if (result.ok) assert.deepEqual(result.suggestions, []);
  });
});

test('reviewScriptIssues: a thrown/rejected call is reported as an error result, not thrown', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => { throw new Error('rate limited'); };
    const result = await reviewScriptIssues(LONG_SCRIPT, [], [], call);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, 'rate limited');
  });
});

test('reviewScriptIssues: findings are passed through into the prompt', async () => {
  await withModelConfigured(async () => {
    let seenPrompt = '';
    const call: CallTextModel = async (prompt) => { seenPrompt = prompt; return JSON.stringify({ suggestions: [] }); };
    await reviewScriptIssues(LONG_SCRIPT, [{ line: 3, message: 'unknown tag' }], [{ issue: 'prop mismatch' }], call);
    assert.match(seenPrompt, /unknown tag/);
    assert.match(seenPrompt, /prop mismatch/);
  });
});

test('reviewScriptIssues: a fenced-code response is accepted', async () => {
  await withModelConfigured(async () => {
    const call: CallTextModel = async () => fenced({ suggestions: [{ message: 'tighten the opening' }] });
    const result = await reviewScriptIssues(LONG_SCRIPT, [], [], call);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.suggestions.length, 1);
  });
});
