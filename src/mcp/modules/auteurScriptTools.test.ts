import test from 'node:test';
import assert from 'node:assert/strict';

import './auteurScriptTools.ts';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';
import { registerLiveCommands } from '../liveCommands.ts';

test('auteur script tools: paid calls and accepting a card need a yes; the rest reaches the page', async () => {
  const { ctx } = createTestContext({});
  const actions: string[] = [];
  const dispose = registerLiveCommands({
    'auteurScript.get': () => ({ settings: {}, info: {} }),
    'auteurScript.set': () => ({ settings: {} }),
    'auteurScript.action': (args) => { actions.push(String(args.action)); return { result: null, info: {} }; },
  });
  const mcp = await createMcpHarness(ctx);
  const refused = async (name: string, args: Record<string, unknown>) => {
    let failed = false;
    try { const out = await mcp.call(name, args); failed = out.ok === false; } catch { failed = true; }
    assert.ok(failed, name);
  };
  try {
    for (const name of ['ask_ai', 'rewrite_export', 'check_clip']) assert.match(mcp.list().find((tool) => tool.name === `auteur_script_${name}`)!.description, /COSTS CREDITS/);
    await refused('auteur_script_ask_ai', { instruction: 'x' });
    await refused('auteur_script_rewrite_export', { recipe: 'x' });
    await refused('auteur_script_check_clip', {});
    await refused('auteur_script_accept_card', { cardId: 'c' });
    assert.deepEqual(actions, []);
    await mcp.call('auteur_script_propose_text', { scriptText: 'x' });
    await mcp.call('auteur_script_accept_card', { cardId: 'c', confirm: true });
    await mcp.call('auteur_script_refuse_card', { cardId: 'c' });
    await mcp.call('auteur_script_new_branch', { name: 'x' });
    await mcp.call('auteur_script_check_clip', { confirm: true });
    assert.deepEqual(actions, ['proposeText', 'acceptCard', 'refuseCard', 'newBranch', 'checkClip']);
  } finally { dispose(); mcp.dispose(); }
});
