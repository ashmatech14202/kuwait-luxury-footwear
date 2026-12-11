interface RecommendationProduct {
  id: string;
  name: string;
  category?: string | null;
  product_type_id?: string | null;
  stock?: number | null;
}

interface Taxonomy { id: string; name: string; slug: string; name_ar?: string }
interface CategoryLink { product_id: string; category_id: string }

export function isSockProduct(
  product: RecommendationProduct,
  types: Taxonomy[] = [],
  categories: Taxonomy[] = [],
  links: CategoryLink[] = [],
) {
  const type = types.find(t => t.id === product.product_type_id);
  const categoryIds = links.filter(l => l.product_id === product.id).map(l => l.category_id);
  const names = categories.filter(c => categoryIds.includes(c.id)).map(c => `${c.name} ${c.slug}`);
  return /\bsocks?\b|\bmoza\b|جوارب|মোজা/i.test(
    [product.name, product.category, type?.name, type?.slug, type?.name_ar, ...names].join(' '),
  );
}

export function selectCartSockProducts<T extends RecommendationProduct>(
  products: T[], cartIds: string[], types: Taxonomy[], categories: Taxonomy[],
  links: CategoryLink[], limit = products.length,
): T[] {
  if (limit <= 0) return [];
  const inCart = new Set(cartIds);
  const hasSocksInCart = products.some(p => inCart.has(p.id) && isSockProduct(p, types, categories, links));
  if (hasSocksInCart) return [];
  return products
    .filter(p => !inCart.has(p.id) && (p.stock == null || p.stock > 0) && isSockProduct(p, types, categories, links))
    .slice(0, limit);
}

export function selectCrossSellProducts<T extends RecommendationProduct>(
  products: T[], purchasedIds: string[], types: Taxonomy[], categories: Taxonomy[],
  links: CategoryLink[], limit = 6,
): T[] {
  if (limit <= 0) return [];
  const purchased = new Set(purchasedIds);
  const bought = products.filter(p => purchased.has(p.id));
  const boughtTypes = new Set(bought.map(p => p.product_type_id).filter(Boolean));
  const boughtCats = new Set(links.filter(l => purchased.has(l.product_id)).map(l => l.category_id));
  const legacyCats = new Set(bought.map(p => p.category).filter(Boolean));
  const available = products.filter(p => p.stock == null || p.stock > 0);
  const sock = (p: T) => isSockProduct(p, types, categories, links);
  // Always offer socks, including the purchased sock when it is the only available option.
  const socks = available.filter(sock).sort((a, b) => Number(purchased.has(a.id)) - Number(purchased.has(b.id)));
  const score = (p: T) => {
    const differentType = !!p.product_type_id && !boughtTypes.has(p.product_type_id);
    const type = types.find(t => t.id === p.product_type_id);
    if (differentType && /t-?shirt|apparel|cloth/i.test(`${type?.name} ${type?.slug}`)) return 0;
    if (differentType) return 1;
    if (!legacyCats.has(p.category) && !links.some(l => l.product_id === p.id && boughtCats.has(l.category_id))) return 2;
    return 3;
  };
  const others = available.filter(p => !purchased.has(p.id) && !sock(p)).sort((a, b) => score(a) - score(b));
  const picked: T[] = socks.slice(0, 2);
  const usedCats = new Set<string>();
  for (const p of others) {
    if (picked.length >= limit) break;
    const key = links.find(l => l.product_id === p.id)?.category_id || p.category || 'other';
    if (usedCats.has(key)) continue;
    usedCats.add(key);
    picked.push(p);
  }
  for (const p of [...others, ...socks]) {
    if (picked.length >= limit) break;
    if (!picked.some(item => item.id === p.id)) picked.push(p);
  }
  return picked.slice(0, limit);
}