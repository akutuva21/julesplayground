import { describe, expect, it } from 'vitest';
import { parseBNGL } from '../../services/parseBNGL';
import { buildRegulatoryInsights } from '../../services/visualization/regulatoryInsights';

describe('reversible rule products and rates', () => {
  it.each([
    ['kf', '0.01'], ['kf', '.5'], ['kf', '1e-4'], ['2.5', 'kr'], ['kf', 'kr'], ['1', '2'],
  ])('keeps %s,%s out of a compartmentalized product', (rate, reverseRate) => {
    const product = 'A(b!1)@Blood.B(a!1,s~P)@PM';
    const model = parseBNGL(`begin model
begin parameters
  kf 1
  kr 2
end parameters
begin reaction rules
  A(b)@Blood + B(a,s~U)@PM <-> ${product} ${rate},${reverseRate}
end reaction rules
end model`);
    expect(model.reactionRules[0]).toMatchObject({ products: [product], rate, reverseRate });
    expect(() => buildRegulatoryInsights(model)).not.toThrow();
  });
});
