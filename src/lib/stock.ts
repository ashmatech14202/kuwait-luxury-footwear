import { supabase } from '@/integrations/supabase/client';

export interface StockLineItem {
  productId: string;
  size: string | number;
  color: string;
  quantity: number;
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
  const productIds = Array.from(new Set(items.map(i => i.productId)));

  const [{ data: variations }, { data: prods }] = await Promise.all([
    supabase.from('product_variations').select('id,product_id,size,color,stock').in('product_id', productIds),
    supabase.from('products').select('id,stock').in('id', productIds),
  ]);

  for (const item of items) {
    const delta = sign * item.quantity;
    const itemColor = (item.color || '').trim().toLowerCase();
    const sameSizeVariations = (variations || []).filter(v =>
      v.product_id === item.productId &&
      String(v.size).trim() === String(item.size).trim()
    );
    const variation = sameSizeVariations.find(v =>
      (v.color || '').trim().toLowerCase() === itemColor
    ) || sameSizeVariations.find(v => !(v.color || '').trim());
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
      size: it.size ?? '',
      color: it.color ?? '',
      quantity: Number(it.quantity) || 0,
    }))
    .filter(i => i.productId && i.quantity > 0);
}
