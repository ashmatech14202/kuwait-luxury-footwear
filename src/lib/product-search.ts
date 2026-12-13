export interface SearchProduct { id?: string; name?: string | null; brand?: string | null; sku?: string | null }

export const normalizeProductSearch = (value: string) => value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim().replace(/\s+/g, ' ');

export function getProductSuggestions(products: SearchProduct[], query: string, limit = 6): SearchProduct[] {
  const normalized = normalizeProductSearch(query);
  if (!normalized) return [];
  const words = normalized.split(' ');
  const seen = new Set<string>();
  return products.filter(product => {
    const name = normalizeProductSearch(product.name || '');
    const searchable = normalizeProductSearch(`${product.name || ''} ${product.brand || ''} ${product.sku || ''}`);
    if (!name || !words.every(word => searchable.includes(word)) || seen.has(name)) return false;
    seen.add(name);
    return true;
  }).sort((a, b) => {
    const rank = (product: SearchProduct) => {
      const name = normalizeProductSearch(product.name || '');
      return name === normalized ? 0 : name.startsWith(normalized) ? 1 : name.includes(normalized) ? 2 : 3;
    };
    return rank(a) - rank(b) || (a.name || '').localeCompare(b.name || '');
  }).slice(0, limit);
}