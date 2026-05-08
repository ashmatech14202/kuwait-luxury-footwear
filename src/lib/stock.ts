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
  if (items.length === 0) return;
  const productIds = Array.from(new Set(items.map(i => i.productId)));

  const [{ data: variations }, { data: prods }] = await Promise.all([
    supabase.from('product_variations').select('id,product_id,size,color,stock').in('product_id', productIds),
    supabase.from('products').select('id,stock').in('id', productIds),
  ]);

  for (const item of items) {
    const variation = (variations || []).find(v =>
      v.product_id === item.productId &&
      String(v.size).trim() === String(item.size).trim() &&
      (v.color || '').trim().toLowerCase() === (item.color || '').trim().toLowerCase()
    );
    if (variation) {
      await supabase.from('product_variations')
        .update({ stock: Math.max(0, (variation.stock ?? 0) - item.quantity) })
        .eq('id', variation.id);
    } else {
      const prod = (prods || []).find(p => p.id === item.productId);
      if (prod) {
        await supabase.from('products')
          .update({ stock: Math.max(0, (prod.stock ?? 0) - item.quantity) })
          .eq('id', item.productId);
      }
    }
  }
}
