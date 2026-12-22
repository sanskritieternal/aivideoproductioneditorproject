/**
 * The one sentence about money that stands beside a paid button (plan 103, FIX-05). It uses the price list of Settings → Pricing, and it says
 * so when the list does not know the model: another model's price is never shown in its place.
 */
import { DEFAULT_COST_RATES, DEFAULT_MODEL_RATES } from '../data/defaultCostRates.ts';
import type { CostRate, UsageKind, UsageProvider } from '../types';
import { listedPricePerItem } from './batchEstimate.ts';

const APP_MARGIN = 1.02;
let activeRates: CostRate[] = [...DEFAULT_MODEL_RATES, ...DEFAULT_COST_RATES];
/** The app hands over the price list of the open project (the user can change prices there). */
export const setPriceRates = (rates: CostRate[]): void => { activeRates = rates; };

export type PriceAsk =
  /** By the name the provider's API takes. `units` is in the unit of the price list (seconds, pictures, clips); left out or 0 = the price per unit is shown. */
  | { provider: UsageProvider; kind: UsageKind; model?: string; units?: number }
  /** By the name shown on the page. Pictures count one; a video counts `seconds`. */
  | { label: string; kind: 'image' | 'video'; seconds?: number }
  | { free: string };

const money = (dollars: number): string => (dollars < 0.01 ? 'less than $0.01' : `about $${(Math.ceil(dollars * 100 - 1e-9) / 100).toFixed(2)}`);
export const UNKNOWN_PRICE = 'Cost: not in the price list. Check the price at the provider.';

export const priceText = (ask: PriceAsk, rates: CostRate[] = activeRates): string => {
  if ('free' in ask) return ask.free;
  if ('label' in ask) {
    const dollars = listedPricePerItem(ask.label, ask.kind, rates, ask.seconds);
    if (dollars === null) return UNKNOWN_PRICE;
    return `Cost: ${money(dollars)} ${ask.kind === 'video' ? `for ${ask.seconds ?? 5} s` : 'a picture'}`;
  }
  const rate = rates.find((entry) => entry.provider === ask.provider && entry.kind === ask.kind && (ask.model ? entry.model === ask.model : !entry.model));
  if (!rate) return UNKNOWN_PRICE;
  const each = rate.unitCost / APP_MARGIN;
  if (!ask.units || !Number.isFinite(ask.units)) return `Cost: $${Number(each.toFixed(3))} a ${rate.unitLabel}`;
  const units = Math.max(0, ask.units);
  const amount = rate.unitLabel === 'minute' && units < 1 ? `${Math.round(units * 600) / 10} s` : rate.unitLabel === 'second' ? `${Math.round(units * 10) / 10} s` : `${Math.round(units * 10) / 10} ${rate.unitLabel}${units === 1 ? '' : 's'}`;
  return `Cost: ${money(each * units)} for ${amount}`;
};

/** The same line for a "Cost" chip, which has its own label. */
export const priceChip = (ask: PriceAsk, rates: CostRate[] = activeRates): string => (priceText(ask, rates) === UNKNOWN_PRICE ? 'not in the price list' : priceText(ask, rates).replace(/^Cost: /, ''));
