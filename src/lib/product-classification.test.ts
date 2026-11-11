import { describe, expect, it } from 'vitest';
import { isChinaProduct, matchesChinaFilter } from './product-classification';

describe('China product selection', () => {
  it('uses China classification only when selected', () => {
    expect(isChinaProduct({ is_china: true })).toBe(true);
  });
  it('preserves the default classification when not selected', () => {
    expect(isChinaProduct({ is_china: false })).toBe(false);
    expect(isChinaProduct({})).toBe(false);
    expect(isChinaProduct({ is_china: null })).toBe(false);
  });
});

describe('Admin China filter', () => {
  it('shows only explicitly selected China products when enabled', () => {
    expect([{ is_china: true }, { is_china: false }, {}].filter(p => matchesChinaFilter(p, true)))
      .toEqual([{ is_china: true }]);
  });
  it('keeps all products when disabled', () => {
    const products = [{ is_china: true }, { is_china: false }, {}];
    expect(products.filter(p => matchesChinaFilter(p, false))).toEqual(products);
  });
});