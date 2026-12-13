import { afterEach, describe, expect, it, vi } from 'vitest';
import { groupPromotionProducts, preparePromotionJpegs, type PromotionProduct } from './size-check-promotion';

const products: PromotionProduct[] = Array.from({ length: 20 }, (_, i) => ({
  id: `product-${i}`, name: `Shoe ${i}`, image: `${i}.jpg`, price: 12.9 + i, availableSizes: ['40', '42'],
}));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe('Size Check promotion grouping', () => {
  it('puts nine products on each JPEG, preserving every filtered product exactly once', () => {
    const pages = groupPromotionProducts(products);
    expect(pages.map(page => page.length)).toEqual([9, 9, 2]);
    expect(pages.flat()).toEqual(products);
  });
  it('includes only the passed filter results and preserves their exact prices and sizes', () => {
    const filtered = [products[3], products[15]];
    expect(groupPromotionProducts(filtered)).toEqual([filtered]);
    expect(groupPromotionProducts(filtered).flat().map(p => p.id)).not.toContain(products[0].id);
  });
  it('honors smaller page sizes without losing the remainder', () => {
    expect(groupPromotionProducts(products.slice(0, 8), 3).map(p => p.length)).toEqual([3, 3, 2]);
    expect(groupPromotionProducts(products.slice(0, 8), 6).map(p => p.length)).toEqual([6, 2]);
  });
  it('returns no pages for empty filters', () => {
    expect(groupPromotionProducts([])).toEqual([]);
  });
  it('renders exact filtered prices and sizes into real JPEG output without fetching excluded products', async () => {
    const fillText = vi.fn();
    const ctx = { measureText: (s: string) => ({ width: s.length * 10 }), fillText, fillRect: vi.fn(), beginPath: vi.fn(), roundRect: vi.fn(), fill: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback, type) => callback(new Blob(['jpeg'], { type })));
    Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() }, configurable: true });
    vi.stubGlobal('Image', class { naturalWidth = 400; naturalHeight = 400; decode = async () => {}; });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:picture', revokeObjectURL: vi.fn() });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['picture'], { type: 'image/jpeg' }) }));
    const filtered = [{ ...products[3], price: 14.8 }];
    const files = await preparePromotionJpegs(filtered, 'Available now');
    expect(fetch).toHaveBeenCalledExactlyOnceWith(products[3].image);
    expect(fillText.mock.calls.map(call => call[0])).toContain('14.800 KWD');
    expect(fillText.mock.calls.map(call => call[0])).toContain('Sizes: 40 · 42');
    expect(files[0].blob.type).toBe('image/jpeg');
    expect(files[0].filename).toMatch(/^srk-promotion-\d+-1\.jpg$/);
    expect(toBlob.mock.calls[0].slice(1)).toEqual(['image/jpeg', 0.92]);
  });
});