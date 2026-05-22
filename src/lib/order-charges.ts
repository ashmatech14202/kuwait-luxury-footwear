import type { DbOrder } from '@/hooks/useDatabase';

export interface OrderCharges {
  itemsSubtotal: number;
  deliveryCharge: number;
  extraCharge: number;
  total: number;
  deliveryLabel: string;
}

// Parse delivery charge and method from order.notes (saved as e.g. "Shipping: Kuwait City (2 KWD)" or "Delivery Charge: 2 KWD")
export const getOrderCharges = (order: DbOrder): OrderCharges => {
  const items = (order.items as any[]) || [];
  const itemsSubtotal = items.reduce((s, i) => s + Number(i.price || 0) * Number(i.quantity || 0), 0);
  const total = Number(order.total || 0);
  const notes = order.notes || '';

  let deliveryCharge = 0;
  let deliveryLabel = 'Delivery';

  // Try "Shipping: <name> (<n> KWD|Free)"
  const ship = notes.match(/Shipping:\s*([^()\n]+?)\s*\(([^)]+)\)/i);
  if (ship) {
    deliveryLabel = ship[1].trim() || 'Shipping';
    const v = ship[2].trim().toLowerCase();
    deliveryCharge = v === 'free' ? 0 : parseFloat(v) || 0;
  } else {
    const dc = notes.match(/Delivery\s*Charge:\s*([\d.]+)/i);
    if (dc) deliveryCharge = parseFloat(dc[1]) || 0;
  }

  const extraCharge = Math.max(0, +(total - itemsSubtotal - deliveryCharge).toFixed(3));

  return { itemsSubtotal, deliveryCharge, extraCharge, total, deliveryLabel };
};
