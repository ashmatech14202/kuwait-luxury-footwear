export type RevenueOrder = { status?: string | null; total?: number | string | null };

export const isDeliveredOrder = (order: RevenueOrder) => order.status === 'delivered';

/**
 * Total Revenue counts only delivered orders: cancelled, confirmed, shipped and
 * pending amounts are never included.
 */
export const deliveredRevenue = (orders: RevenueOrder[]) =>
  orders.reduce((sum, order) => (isDeliveredOrder(order) ? sum + (Number(order.total) || 0) : sum), 0);

export const deliveredOrderCount = (orders: RevenueOrder[]) =>
  orders.filter(isDeliveredOrder).length;
