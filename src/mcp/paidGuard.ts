/**
 * Guard for tools that spend provider credits: they take `confirm: true`
 * and refuse without it (same pattern as upscaleTools).
 */
import type { JsonSchema, StudioTool, StudioToolModule } from './toolModules.ts';
import { gatePaidTool } from './paidApproval.ts';

export const CONFIRM_PROP: Record<'confirm', JsonSchema> = {
  confirm: { type: 'boolean', description: 'Must be true (spends provider credits).' },
};

export function requireConfirm(args: Record<string, unknown>, what: string, reason?: string): void {
  if (args.confirm !== true) {
    throw new Error(`${what} ${reason ?? 'spends provider credits'}. ${reason ? 'Tell the user what will run first, t' : 'C'}hen call again with confirm: true.`);
  }
}

/**
 * For a tool that spends only on some calls (a paid engine, a paid transcription), so it cannot carry
 * `cost: 'paid'` and is not stopped by the tool executor. The agent sets `confirm` itself, so the call
 * also needs the person's yes in the editor and room in the spending limits (paidApproval.ts).
 * Tools marked `cost: 'paid'` must keep using requireConfirm: the executor already gates them.
 */
export async function confirmSpending(tool: string, args: Record<string, unknown>, what: string, reason?: string): Promise<void> {
  requireConfirm(args, what, reason);
  const gate = await gatePaidTool(tool, { model: args.model });
  if (!gate.ok) throw new Error(gate.message);
}

/**
 * Adds the confirm parameter, the check and a description note to every tool
 * of a module that has `cost: 'paid'` (tools that already declare `confirm`
 * are left alone).
 */
export function guardPaidTools(module: StudioToolModule): StudioToolModule {
  return {
    ...module,
    tools: module.tools.map((tool) => {
      if (tool.cost !== 'paid' || tool.parameters.properties?.confirm) return tool;
      return {
        ...tool,
        description: `${tool.description} Spends credits: requires confirm: true.`,
        parameters: { ...tool.parameters, properties: { ...(tool.parameters.properties ?? {}), ...CONFIRM_PROP } },
        handler: (args, ctx) => {
          requireConfirm(args, tool.name);
          const { confirm: _confirm, ...rest } = args;
          return tool.handler(rest, ctx);
        },
      } satisfies StudioTool;
    }),
  };
}
