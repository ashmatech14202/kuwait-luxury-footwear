import { describe, expect, it } from 'vitest';
import { isSockProduct, selectCartSockProducts, selectCrossSellProducts } from './cross-sell';

const types = [{ id: 'sock-type', name: 'Socks', slug: 'socks' }];
const shoe = { id: 'shoe', name: 'Runner', category: 'shoes', stock: 5 };
const shirt = { id: 'shirt', name: 'T-shirt', category: 'tshirt', stock: 5 };
const socks = { id: 'sock', name: 'Everyday pair', product_type_id: 'sock-type', stock: 50 };
const recommend = (products: typeof shoe[], purchased: string[], limit = 6) =>
  selectCrossSellProducts(products, purchased, types, [], [], limit);

describe('post-order sock recommendations', () => {
  it('puts socks first after shoe and other-category orders', () => {
    for (const id of ['shoe', 'shirt']) {
      expect(selectCrossSellProducts([shoe, shirt, socks], [id], types, [], [])[0].id).toBe('sock');
    }
  });
  it('recommends socks even after a socks order', () => {
    expect(selectCrossSellProducts([shoe, socks], ['sock'], types, [], [])[0].id).toBe('sock');
  });
  it('prefers a different sock over purchased socks', () => {
    const other = { ...socks, id: 'other-sock' };
    expect(selectCrossSellProducts([socks, other], ['sock'], types, [], [])[0].id).toBe('other-sock');
  });
  it('recognizes category-linked and Arabic socks', () => {
    expect(isSockProduct(shoe, [], [{ id: 'cat', name: 'Socks', slug: 'socks' }], [{ product_id: 'shoe', category_id: 'cat' }])).toBe(true);
    expect(isSockProduct({ id: 'ar', name: 'جوارب رياضية' })).toBe(true);
    expect(isSockProduct(shoe)).toBe(false);
  });
  it('does not recommend sold-out socks or purchased non-sock products', () => {
    expect(selectCrossSellProducts([shoe, shirt, { ...socks, stock: 0 }], ['shoe'], types, [], []).map(p => p.id)).toEqual(['shirt']);
  });
  it('respects the display limit', () => {
    expect(recommend([shoe, shirt], [], 1)).toHaveLength(1);
    expect(recommend([shoe], [], 0)).toEqual([]);
  });
});

describe('cart sock suggestions', () => {
  it('suggests available socks without repeating products already in the cart', () => {
    const other = { ...socks, id: 'other-sock' };
    expect(selectCartSockProducts([shoe, socks, other], ['shoe', 'sock'], types, [], []).map(p => p.id)).toEqual(['other-sock']);
  });

  it('does not suggest sold-out socks or non-sock products', () => {
    expect(selectCartSockProducts([shoe, { ...socks, stock: 0 }], ['shoe'], types, [], [])).toEqual([]);
  });

  it('returns no suggestions when every sock is already in the cart', () => {
    expect(selectCartSockProducts([shoe, socks], ['shoe', 'sock'], types, [], [])).toEqual([]);
  });
});