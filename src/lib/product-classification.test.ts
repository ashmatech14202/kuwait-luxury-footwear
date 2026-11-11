import { describe, expect, it } from 'vitest';
import { isChinaProduct } from './product-classification';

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