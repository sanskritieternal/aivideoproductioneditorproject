// Audit WP-41 (F-0045): every tool says whether it spends and whether it deletes. A tool without a line in toolMarks.ts fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { listStudioToolModules } from './toolModules.ts';
import { TOOL_MARKS } from './toolMarks.ts';
import { PAID_PROJECT_TOOLS } from './paidApproval.ts';
import { PROJECT_AGENT_TOOL_DECLARATIONS } from '../services/projectAgentTools.ts';

for (const file of readdirSync(new URL('./modules', import.meta.url)).filter((name) => /Tools\.ts$/.test(name))) await import(`./modules/${file}`);

const moduleTools = listStudioToolModules().flatMap((module) => module.tools);
const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
const chatStart = app.indexOf('const assistantTools: FunctionDeclaration[] = [');
const chatNames = [...app.slice(chatStart, app.indexOf('\n    ];', chatStart)).matchAll(/^ {12}name: '([A-Za-z0-9_]+)'/gm)].map((match) => match[1]);
const names = [...moduleTools.map((tool) => tool.name), ...PROJECT_AGENT_TOOL_DECLARATIONS.map((tool) => tool.name || ''), ...chatNames];
const DELETE_NAME = /(^|_)(delete|remove|clear|reset|discard|purge|wipe)(_|[A-Z]|$)|^(delete|remove|clear|reset)/;
const has = (name: string, mark: string) => (TOOL_MARKS[name] || '').split(' ').includes(mark);

test('every tool has a line, and no line names a tool that is gone', () => {
  assert.ok(chatNames.length > 10 && moduleTools.length > 700, 'the tool lists were read');
  assert.deepEqual(names.filter((name) => TOOL_MARKS[name] === undefined), [], 'add these to src/mcp/toolMarks.ts');
  assert.deepEqual(Object.keys(TOOL_MARKS).filter((name) => !names.includes(name)), [], 'remove these from src/mcp/toolMarks.ts');
});

test('the paid and delete marks agree with the tools', () => {
  for (const tool of moduleTools) {
    assert.equal(has(tool.name, 'paid'), tool.cost === 'paid', `${tool.name}: paid`);
    assert.equal(has(tool.name, 'delete'), Boolean(tool.destructive), `${tool.name}: delete`);
    if (tool.parameters?.properties?.confirm && tool.cost !== 'paid') assert.ok(has(tool.name, 'asks'), `${tool.name} takes confirm but has no 'asks'`);
  }
  for (const name of names) {
    if (DELETE_NAME.test(name)) assert.ok(has(name, 'delete'), `${name} is named like a delete`);
    if (PAID_PROJECT_TOOLS.has(name)) assert.ok(has(name, 'paid'), `${name}: paid`);
  }
});
