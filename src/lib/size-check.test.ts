import { describe, expect, it } from 'vitest';
import { getInStockSizeRows } from './size-check';

const products = [
  { id: 'shoe', name: 'Air Force 1', image: 'shoe.jpg', sizes: [38, 39, 40], stock: 50 },
  { id: 'shirt', name: 'Training T-Shirt', image: 'shirt.jpg', sizes: ['M', 'L'], stock: 10 },
  { id: 'empty', name: 'Sold Out Shoe', image: 'empty.jpg', sizes: [42], stock: 0 },
];

describe('getInStockSizeRows', () => {
  it('shows only variation sizes with stock greater than zero', () => {
    const rows = getInStockSizeRows([products[0], products[2]], [
      { product_id: 'shoe', size: '38', stock: 2 },
      { product_id: 'shoe', size: '39', stock: 1 },
      { product_id: 'shoe', size: '40', stock: 0 },
    ]);

    expect(rows).toEqual([
      { id: 'shoe', name: 'Air Force 1', image: 'shoe.jpg', availableSizes: ['38', '39'] },
    ]);
  });

  it('combines color variations of the same size without duplicates', () => {
    const rows = getInStockSizeRows([products[0]], [
      { product_id: 'shoe', size: '38', stock: 1 },
      { product_id: 'shoe', size: '38', stock: 2 },
    ]);

    expect(rows[0].availableSizes).toEqual(['38']);
  });

  it('uses declared sizes for a stocked product without variations', () => {
    const rows = getInStockSizeRows([products[1]], []);

    expect(rows).toEqual([
      { id: 'shirt', name: 'Training T-Shirt', image: 'shirt.jpg', availableSizes: ['L', 'M'] },
    ]);
  });

  it('does not use general product stock when all its variations are sold out', () => {
    const rows = getInStockSizeRows([products[0]], [
      { product_id: 'shoe', size: '38', stock: 0 },
      { product_id: 'shoe', size: '39', stock: 0 },
    ]);

    expect(rows).toEqual([]);
  });
});
