import React from 'react';
import { priceText, type PriceAsk } from '../services/priceLine';

/** What a paid button will cost, in one line. Put it beside every button that sends a paid request. */
export const PriceLine: React.FC<{ ask: PriceAsk; className?: string }> = ({ ask, className = '' }) => (
  <span className={`text-[11px] text-fg-muted ${className}`} data-testid="price-line" title="From the price list in Pricing. The provider's bill decides.">{priceText(ask)}</span>
);
