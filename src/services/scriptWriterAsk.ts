// The Script Generator's writing call: the word rules chosen on its Word rules tab go with every request (plan 105).
import { askStructuredJson as ask } from './geminiService';
import { withWritingRules } from './wordRulesStore.ts';

export const askStructuredJson = (prompt: string, schema: Record<string, unknown>): Promise<string> => ask(withWritingRules(prompt), schema);
