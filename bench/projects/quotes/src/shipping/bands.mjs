import { BANDS } from '../config/shipping.mjs';
import { memo } from '../lib/memo.mjs';

export const bandPrice = memo((zone, weight) => BANDS.find((b) => weight <= b.upTo)[zone]);
