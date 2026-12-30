import { REGIONS } from '../config/regions.mjs';
import { totalWeight } from './weight.mjs';
import { bandPrice } from './bands.mjs';

export const shippingFor = (region, lines) => bandPrice(REGIONS[region].zone, totalWeight(lines));
