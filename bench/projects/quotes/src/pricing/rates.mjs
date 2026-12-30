import { REGIONS } from '../config/regions.mjs';
import { memo } from '../lib/memo.mjs';

export const rateFor = memo((region, category) => REGIONS[region].rates[category] ?? 0);
