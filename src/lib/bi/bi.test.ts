import { describe, expect, it } from 'vitest';
import { normalizePhone } from './phone';
import { DEFAULT_THRESHOLDS as T, mergeThresholds } from './thresholds';
import { classifyCustomer, classifyProduct, classifyStock, findDuplicateOrders, outcomeRates, reasonFromLegacyNote } from './classify';
import { previousRange, resolveRange } from './date-range';
import { toCsv } from './csv';

describe('normalizePhone', () => {
  it('matches different ways of writing the same Kuwait number', () => {
    for (const p of ['50964369', '+965 509 64369', '0096550964369', '965-5096-4369', '٥٠٩٦٤٣٦٩']) {
      expect(normalizePhone(p)).toBe('50964369');
    }
  });
  it('keeps foreign numbers whole', () => {
    expect(normalizePhone('+63 917 123 4567')).toBe('639171234567');
  });
});

describe('outcomeRates', () => {
  it('leaves pending orders out of the rates', () => {
    const r = outcomeRates({ delivered: 8, returned: 1, cancelled: 1, pending: 10 });
    expect(r.resolved).toBe(10);
    expect(r.successRate).toBe(80);
    expect(r.returnRate).toBe(10);
  });
  it('gives no rate when nothing is finished', () => {
    expect(outcomeRates({ delivered: 0, returned: 0, cancelled: 0, pending: 3 }).successRate).toBeNull();
  });
});

describe('classifyProduct', () => {
  it('recommends scaling 85 delivered / 5 returned', () => {
    expect(classifyProduct({ delivered: 85, returned: 5, cancelled: 0 }, T).status).toBe('scale');
  });
  it('asks to investigate 20 delivered / 15 returned and names the main reason', () => {
    const v = classifyProduct({ delivered: 20, returned: 15, cancelled: 0, topReturnReason: 'Product Quality Issue' }, T);
    expect(v.status).toBe('high_return_risk');
    expect(v.reason).toContain('Product Quality Issue');
  });
  it('never judges a product on one or two orders', () => {
    expect(classifyProduct({ delivered: 0, returned: 2, cancelled: 0 }, T).status).toBe('insufficient');
    expect(classifyProduct({ delivered: 1, returned: 0, cancelled: 1 }, T).status).toBe('insufficient');
  });
  it('suggests pausing when most units fail', () => {
    expect(classifyProduct({ delivered: 4, returned: 6, cancelled: 5 }, T).status).toBe('consider_pausing');
  });
  it('follows changed limits', () => {
    expect(classifyProduct({ delivered: 3, returned: 0, cancelled: 0 }, { ...T, minProductSample: 3 }).status).toBe('scale');
  });
});

describe('classifyCustomer', () => {
  it('marks the example customer (4 delivered, 2 returned, 2 cancelled) for manual review', () => {
    const v = classifyCustomer({ delivered: 4, returned: 2, cancelled: 2 }, T);
    expect(v.segment).toBe('manual_review');
    expect(v.warning).toBe(true);
  });
  it('requires manual review when failures outnumber deliveries', () => {
    const v = classifyCustomer({ delivered: 1, returned: 2, cancelled: 2 }, T);
    expect(v.segment).toBe('manual_review');
    expect(v.warning).toBe(true);
  });
  it('separates new, repeat and loyal customers', () => {
    expect(classifyCustomer({ delivered: 1, returned: 0, cancelled: 0 }, T).segment).toBe('new');
    expect(classifyCustomer({ delivered: 2, returned: 0, cancelled: 0 }, T).segment).toBe('repeat');
    expect(classifyCustomer({ delivered: 4, returned: 0, cancelled: 0 }, T).segment).toBe('loyal');
  });
  it('does not flag a loyal customer for a single return', () => {
    expect(classifyCustomer({ delivered: 10, returned: 1, cancelled: 0 }, T).segment).toBe('loyal');
  });
  it('flags frequent returns', () => {
    expect(classifyCustomer({ delivered: 2, returned: 2, cancelled: 0 }, T).segment).toBe('frequent_returns');
  });
});

describe('reasonFromLegacyNote', () => {
  it('matches common old notes', () => {
    expect(reasonFromLegacyNote('Size problem ').key).toBe('size_variant');
    expect(reasonFromLegacyNote('No response 2 days').key).toBe('customer_unreachable');
    expect(reasonFromLegacyNote('Dubble order').key).toBe('duplicate_order');
    expect(reasonFromLegacyNote('Customer dekhe cancel korce').key).toBe('customer_refused_delivery');
    expect(reasonFromLegacyNote("Customer don’t like quality").key).toBe('product_quality');
  });
  it('does not invent a reason', () => {
    expect(reasonFromLegacyNote('').key).toBe('not_recorded');
    expect(reasonFromLegacyNote('Batpar').key).toBe('unmatched_note');
  });
});

describe('findDuplicateOrders', () => {
  const now = new Date('2026-12-19T12:00:00Z');
  const orders = [
    { id: 'a', order_number: 'A', created_at: '2026-12-19T10:00:00Z', status: 'pending', outcome: 'pending', items: [{ productId: 'p1' }] },
    { id: 'b', order_number: 'B', created_at: '2026-12-10T10:00:00Z', status: 'delivered', outcome: 'delivered', items: [{ productId: 'p1' }] },
    { id: 'c', order_number: 'C', created_at: '2026-06-01T10:00:00Z', status: 'delivered', outcome: 'delivered', items: [{ productId: 'p1' }] },
    { id: 'd', order_number: 'D', created_at: '2026-06-01T10:00:00Z', status: 'delivered', outcome: 'delivered', items: [{ productId: 'p9' }] },
  ];
  it('flags unconfirmed, recent and same-product orders but not old history', () => {
    const hits = findDuplicateOrders(orders, { productIds: ['p1'], now }, T);
    expect(hits.map(h => h.order.id)).toEqual(['a', 'b']);
    expect(hits[0].flags).toEqual(expect.arrayContaining(['Unconfirmed order', 'Same product']));
  });
  it('ignores the order being viewed', () => {
    expect(findDuplicateOrders(orders, { excludeId: 'a', productIds: [], now }, T)).toEqual([]);
  });
});

describe('classifyStock', () => {
  const now = new Date('2026-12-19T00:00:00Z');
  it('suggests restocking a fast seller that is running out', () => {
    const v = classifyStock({ stock: 3, delivered30d: 30, delivered90d: 70, lastDeliveredAt: '2026-12-18T00:00:00Z' }, T, now);
    expect(v.tags).toEqual(expect.arrayContaining(['fast', 'low_stock', 'restock']));
    expect(v.suggestedRestock).toBe(27);
  });
  it('marks unsold stock as excess with no recent sales', () => {
    const v = classifyStock({ stock: 40, delivered30d: 0, delivered90d: 0, lastDeliveredAt: null }, T, now);
    expect(v.tags).toEqual(expect.arrayContaining(['no_recent_sales', 'excess']));
  });
});

describe('date ranges', () => {
  const now = new Date('2026-12-19T13:00:00Z'); // 16:00 in Kuwait
  it('uses Kuwait days', () => {
    expect(resolveRange('today', null, null, now)).toEqual({ from: '2026-12-18T21:00:00.000Z', to: '2026-12-19T21:00:00.000Z' });
  });
  it('compares with the period of the same length just before', () => {
    const r = resolveRange('7d', null, null, now);
    expect(previousRange(r)).toEqual({ from: '2026-12-05T21:00:00.000Z', to: r.from });
    expect(previousRange(resolveRange('all'))).toBeNull();
  });
  it('includes the whole last day of a custom range', () => {
    expect(resolveRange('custom', '2026-12-01', '2026-12-02', now)).toEqual({ from: '2026-11-30T21:00:00.000Z', to: '2026-12-02T21:00:00.000Z' });
  });
});

describe('thresholds and csv', () => {
  it('keeps defaults for missing or invalid saved values', () => {
    expect(mergeThresholds({ minProductSample: 20, scaleSuccessRate: 'x' })).toMatchObject({ minProductSample: 20, scaleSuccessRate: 85 });
  });
  it('escapes commas, quotes and formulas', () => {
    expect(toCsv([{ a: 'x,y', b: '=1+1', c: 'say "hi"' }])).toBe('a,b,c\r\n"x,y",\'=1+1,"say ""hi"""');
  });
});
