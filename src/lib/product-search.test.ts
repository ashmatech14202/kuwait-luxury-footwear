import { describe, expect, it } from 'vitest';
import { getProductSuggestions } from './product-search';

const products = [
  { id: '1', name: 'Nike Air Force 1', brand: 'Nike', sku: 'AF1' },
  { id: '2', name: ' NIKE AIR FORCE 1 ', brand: 'Nike' },
  { id: '3', name: 'Air Nike Runner', brand: 'Nike' },
  { id: '4', name: 'Adidas Berry', brand: 'Adidas', sku: 'BR01' },
];
describe('product name suggestions', () => {
  it('matches typing case-insensitively and puts names beginning with the query first', () => {
    expect(getProductSuggestions(products, 'NIKE').map(p => p.name)).toEqual(['Nike Air Force 1', 'Air Nike Runner']);
  });
  it('matches all typed words and removes duplicate product names', () => {
    expect(getProductSuggestions(products, 'force nike').map(p => p.id)).toEqual(['1']);
  });
  it('uses only the supplied catalog, never inventing names or showing empty-query suggestions', () => {
    expect(getProductSuggestions([products[3]], 'nike')).toEqual([]);
    expect(getProductSuggestions(products, 'unlisted')).toEqual([]);
    expect(getProductSuggestions(products, '  ')).toEqual([]);
  });
  it('returns product names for brand/SKU matches and limits the list', () => {
    expect(getProductSuggestions(products, 'BR01').map(p => p.name)).toEqual(['Adidas Berry']);
    expect(getProductSuggestions(products, 'nike', 1)).toHaveLength(1);
  });
});