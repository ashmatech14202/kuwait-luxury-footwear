import { supabase } from '@/integrations/supabase/client';

export interface StockLineItem {
  productId?: string;
  productName?: string;
  size: string | number;
  color: string;
  quantity: number;
}

interface StockVariationRow {
  id: string;
  product_id: string;
  size: string;
  color: string;
  stock: number;
}

interface StockProductRow {
  id: string;
  name?: string;
  stock: number | null;
}

const normalizeSize = (value: string | number | null | undefined) => String(value ?? '').trim().toUpperCase();
const normalizeColor = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();

const findVariation = (item: StockLineItem, variations: StockVariationRow[]) => {
  const productId = item.productId || '';
  const size = normalizeSize(item.size);
  const color = normalizeColor(item.color);
  const sameSize = variations.filter(v => v.product_id === productId && normalizeSize(v.size) === size);
  return sameSize.find(v => normalizeColor(v.color) === color)
    || sameSize.find(v => normalizeColor(v.color) === '')
    || sameSize.find(v => (v.stock ?? 0) > 0)
    || sameSize[0]
    || null;
};

const itemLabel = (item: StockLineItem, products: StockProductRow[]) => {
  const productName = item.productName || products.find(p => p.id === item.productId)?.name || 'Product';
  const parts = [productName, item.size ? `Size ${item.size}` : '', item.color || ''].filter(Boolean);
  return parts.join(' / ');
};

/**
 * Validate stock using the same matching rules as the database trigger.
 * Pass restoreItems when editing an existing active order, so old stock is added back before checking new items.
 */
export async function getStockAvailabilityIssues(items: StockLineItem[], restoreItems: StockLineItem[] = []): Promise<string[]> {
  const allItems = [...items, ...restoreItems].filter(i => (i.productId || i.productName) && (Number(i.quantity) || 0) > 0);
  if (allItems.length === 0) return [];

  const productIds = Array.from(new Set(allItems.map(i => i.productId).filter(Boolean))) as string[];
  const needsNameLookup = allItems.some(i => !i.productId && i.productName);
  const productNames = Array.from(new Set(allItems.map(i => i.productName?.trim()).filter(Boolean))) as string[];
  const [{ data: productsById }, { data: productsByName }] = await Promise.all([
    productIds.length > 0
      ? supabase.from('products').select('id,name,stock').in('id', productIds)
      : Promise.resolve({ data: [] }),
    needsNameLookup && productNames.length > 0
      ? supabase.from('products').select('id,name,stock').in('name', productNames)
      : Promise.resolve({ data: [] }),
  ]);
  const mergedProducts = [...(productsById || []), ...(productsByName || [])] as StockProductRow[];
  const mutableProducts = Array.from(new Map(mergedProducts.map(p => [p.id, { ...p, stock: Number(p.stock) || 0 }])).values());
  const resolvedItems = items.map(item => ({ ...item, productId: item.productId || mutableProducts.find(p => p.name?.trim().toLowerCase() === item.productName?.trim().toLowerCase())?.id || '' }));
  const resolvedRestoreItems = restoreItems.map(item => ({ ...item, productId: item.productId || mutableProducts.find(p => p.name?.trim().toLowerCase() === item.productName?.trim().toLowerCase())?.id || '' }));
  const resolvedProductIds = Array.from(new Set([...resolvedItems, ...resolvedRestoreItems].map(i => i.productId).filter(Boolean))) as string[];
  const { data: variations } = resolvedProductIds.length > 0
    ? await supabase.from('product_variations').select('id,product_id,size,color,stock').in('product_id', resolvedProductIds)
    : { data: [] };
  const mutableVariations = ((variations || []) as StockVariationRow[]).map(v => ({ ...v, stock: Number(v.stock) || 0 }));
  const issues: string[] = [];

  const apply = (lineItems: StockLineItem[], sign: 1 | -1) => {
    for (const item of lineItems) {
      if (!item.productId || (Number(item.quantity) || 0) <= 0) continue;
      const quantity = Number(item.quantity) || 0;
      const variation = findVariation(item, mutableVariations);

      if (variation) {
        if (sign < 0 && variation.stock < quantity) {
          issues.push(`${itemLabel(item, mutableProducts)} — ${variation.stock} left`);
        } else {
          variation.stock += sign * quantity;
        }
        continue;
      }

      const product = mutableProducts.find(p => p.id === item.productId);
      if (!product) continue;
      const available = Number(product.stock) || 0;
      if (sign < 0 && available < quantity) {
        issues.push(`${itemLabel(item, mutableProducts)} — ${available} left`);
      } else {
        product.stock = available + sign * quantity;
      }
    }
  };

  apply(resolvedRestoreItems, 1);
  apply(resolvedItems, -1);
  return issues;
}

/**
 * Decrement stock for a list of purchased items.
 * Prefers product_variations matching size+color; falls back to products.stock.
 */
export async function decrementStockForItems(items: StockLineItem[]): Promise<void> {
  await adjustStockForItems(items, -1);
}

/**
 * Restore stock for a list of items (used on order cancel/delete).
 */
export async function restoreStockForItems(items: StockLineItem[]): Promise<void> {
  await adjustStockForItems(items, 1);
}

async function adjustStockForItems(items: StockLineItem[], sign: 1 | -1): Promise<void> {
  if (items.length === 0) return;
  const productIds = Array.from(new Set(items.map(i => i.productId).filter(Boolean))) as string[];

  const [{ data: variations }, { data: prods }] = await Promise.all([
    supabase.from('product_variations').select('id,product_id,size,color,stock').in('product_id', productIds),
    supabase.from('products').select('id,stock').in('id', productIds),
  ]);

  for (const item of items) {
    const delta = sign * item.quantity;
    const variation = findVariation(item, (variations || []) as StockVariationRow[]);
    if (variation) {
      await supabase.from('product_variations')
        .update({ stock: Math.max(0, (variation.stock ?? 0) + delta) })
        .eq('id', variation.id);
    } else {
      const prod = (prods || []).find(p => p.id === item.productId);
      if (prod) {
        await supabase.from('products')
          .update({ stock: Math.max(0, (prod.stock ?? 0) + delta) })
          .eq('id', item.productId);
      }
    }
  }
}

/** Map order.items JSON to StockLineItem[] */
export function orderItemsToStockItems(rawItems: any): StockLineItem[] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems
    .map((it: any) => ({
      productId: it.productId || it.product_id || '',
      productName: it.productName || it.product_name || it.name || '',
      size: it.size ?? '',
      color: it.color ?? '',
      quantity: Number(it.quantity) || 0,
    }))
    .filter(i => (i.productId || i.productName) && i.quantity > 0);
}
