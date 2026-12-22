/** UGC ad studio (plan 103, ADD-06): one product, several short ads to test. Data only; the rules are in adRules.ts. */
import type { LikenessAnswer } from '../services/aiChange.ts';

export type AdReferenceKind = 'product' | 'presenter' | 'place' | 'other';
export type AdReference = {
  id: string;
  kind: AdReferenceKind;
  name: string;
  /** A data address. */
  url: string;
  /** Presenters only: who the person is, and who agreed. Nothing is made before this is answered. */
  who?: LikenessAnswer;
  person?: string;
};
export type AdHook = { id: string; text: string };
export type AdFormatId = 'unboxing' | 'demo' | 'problem';
/**
 * What happens in one hook and format, for every presenter. `action` names the pictures with @product, @presenter, @place or @other-<id>, so the same script
 * serves each presenter; the page shows them as @image1, @image2. `rest` is what is said after the hook.
 */
export type AdScript = { action: string; rest: string };
export type AdTake = { id: string; ad: string; prompt: string; model: string; modelLabel: string; seconds: number; cost: string; mediaName: string; /** Plays only until the app is closed; the file is in the Media Bin. */ url?: string };
export type AdSet = {
  id: string;
  name: string;
  product: string;
  audience: string;
  offer: string;
  facts: string;
  language: string;
  aspect: '9:16' | '16:9';
  references: AdReference[];
  hooks: AdHook[];
  /** The ads that are switched on: "hook|format|presenter". */
  picks: string[];
  /** By "hook|format". */
  scripts: Record<string, AdScript>;
  /** What the writing model said about a sentence: the claim in it, or '' when it makes none. */
  notes: Record<string, string>;
  /** Sentences the user said are true. */
  confirmed: string[];
  model: string;
  seconds: number;
  takes: AdTake[];
  updatedAt: number;
};
