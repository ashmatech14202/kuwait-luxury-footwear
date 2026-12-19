export interface BIThresholds {
  minProductSample: number;
  scaleSuccessRate: number;
  goodSuccessRate: number;
  pauseSuccessRate: number;
  highReturnRate: number;
  repeatDeliveredOrders: number;
  loyalDeliveredOrders: number;
  frequentReturnCount: number;
  frequentCancelCount: number;
  manualReviewFailCount: number;
  riskSharePercent: number;
  duplicateWindowHours: number;
  sameProductWindowDays: number;
  fastMovingUnits30d: number;
  slowMovingUnits30d: number;
  noSalesDays: number;
  lowStockDaysCover: number;
  excessStockDaysCover: number;
}

export const DEFAULT_THRESHOLDS: BIThresholds = {
  minProductSample: 10,
  scaleSuccessRate: 85,
  goodSuccessRate: 70,
  pauseSuccessRate: 45,
  highReturnRate: 25,
  repeatDeliveredOrders: 2,
  loyalDeliveredOrders: 4,
  frequentReturnCount: 2,
  frequentCancelCount: 2,
  manualReviewFailCount: 3,
  riskSharePercent: 30,
  duplicateWindowHours: 48,
  sameProductWindowDays: 14,
  fastMovingUnits30d: 10,
  slowMovingUnits30d: 2,
  noSalesDays: 60,
  lowStockDaysCover: 14,
  excessStockDaysCover: 120,
};

export const THRESHOLD_FIELDS: { key: keyof BIThresholds; label: string; help: string; group: 'Products' | 'Customers' | 'Duplicate orders' | 'Stock' }[] = [
  { key: 'minProductSample', label: 'Minimum finished units', help: 'A product needs this many delivered + returned + cancelled units before it gets a recommendation.', group: 'Products' },
  { key: 'scaleSuccessRate', label: 'Scale Sales from (%)', help: 'Delivery success rate at or above this = Scale Sales.', group: 'Products' },
  { key: 'goodSuccessRate', label: 'Good Performer from (%)', help: 'Delivery success rate at or above this = Good Performer.', group: 'Products' },
  { key: 'pauseSuccessRate', label: 'Consider Pausing below (%)', help: 'Delivery success rate below this = Consider Pausing Sales.', group: 'Products' },
  { key: 'highReturnRate', label: 'High Return Risk from (%)', help: 'Return rate at or above this = High Return Risk.', group: 'Products' },
  { key: 'repeatDeliveredOrders', label: 'Repeat customer (delivered orders)', help: 'Delivered orders needed to be a Repeat Customer.', group: 'Customers' },
  { key: 'loyalDeliveredOrders', label: 'Loyal customer (delivered orders)', help: 'Delivered orders needed to be a Loyal Customer.', group: 'Customers' },
  { key: 'frequentReturnCount', label: 'Frequent returns (orders)', help: 'Returned orders needed before a customer is flagged.', group: 'Customers' },
  { key: 'frequentCancelCount', label: 'Frequent cancellations (orders)', help: 'Cancelled orders needed before a customer is flagged.', group: 'Customers' },
  { key: 'manualReviewFailCount', label: 'Manual review (failed orders)', help: 'Returned + cancelled orders that trigger Manual Review when they are at least as many as delivered orders.', group: 'Customers' },
  { key: 'riskSharePercent', label: 'Minimum share of failed orders (%)', help: 'Returns or cancellations must be at least this share of finished orders to flag a customer.', group: 'Customers' },
  { key: 'duplicateWindowHours', label: 'Recent order window (hours)', help: 'Another order from the same customer inside this window is shown as a possible duplicate.', group: 'Duplicate orders' },
  { key: 'sameProductWindowDays', label: 'Same product window (days)', help: 'Another order with the same product inside this window is shown as a possible duplicate.', group: 'Duplicate orders' },
  { key: 'fastMovingUnits30d', label: 'Fast-moving (units / 30 days)', help: 'Delivered units in the last 30 days at or above this = fast-moving.', group: 'Stock' },
  { key: 'slowMovingUnits30d', label: 'Slow-moving (units / 30 days)', help: 'Delivered units in the last 30 days at or below this = slow-moving.', group: 'Stock' },
  { key: 'noSalesDays', label: 'No recent sales (days)', help: 'No delivered sale for this many days.', group: 'Stock' },
  { key: 'lowStockDaysCover', label: 'Low stock cover (days)', help: 'Stock that lasts fewer days than this at the current sales speed needs restocking.', group: 'Stock' },
  { key: 'excessStockDaysCover', label: 'Excess stock cover (days)', help: 'Stock that lasts more days than this is excess.', group: 'Stock' },
];

export const mergeThresholds = (saved: unknown): BIThresholds => {
  const out = { ...DEFAULT_THRESHOLDS };
  if (saved && typeof saved === 'object') {
    for (const key of Object.keys(DEFAULT_THRESHOLDS) as (keyof BIThresholds)[]) {
      const v = Number((saved as Record<string, unknown>)[key]);
      if (Number.isFinite(v) && v >= 0) out[key] = v;
    }
  }
  return out;
};
