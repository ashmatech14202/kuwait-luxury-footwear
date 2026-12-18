import { describe, expect, it } from 'vitest';
import { adsDateRange, costPer, orderCampaignLabel } from './ads-report';

describe('orderCampaignLabel', () => {
  const names = { '120257964907350405': 'Srk Online kw | Nov 16 | Catalog ads - 1' };

  it('shows the campaign name for an order that carries a known campaign id', () => {
    expect(orderCampaignLabel({ utm_campaign: '120257964907350405', fbclid: 'x' }, names))
      .toEqual({ label: 'Srk Online kw | Nov 16 | Catalog ads - 1', known: true });
  });

  it('falls back to the id when the campaign is not in the account list', () => {
    expect(orderCampaignLabel({ utm_campaign: '999' }, names)).toEqual({ label: 'Campaign 999', known: false });
    expect(orderCampaignLabel({ utm_campaign: '999' }, undefined)).toEqual({ label: 'Campaign 999', known: false });
  });

  it('keeps a typed campaign name as it is', () => {
    expect(orderCampaignLabel({ utm_campaign: 'eid_sale' }, names)).toEqual({ label: 'eid_sale', known: true });
  });

  it('marks an ad click without a campaign id as not recorded', () => {
    expect(orderCampaignLabel({ fbclid: 'abc' }, names)).toEqual({ label: 'Campaign not recorded', known: false });
  });

  it('shows nothing for orders that did not come from an ad', () => {
    expect(orderCampaignLabel(null, names)).toBeNull();
    expect(orderCampaignLabel({ utm_campaign: ' ' }, names)).toBeNull();
  });
});

describe('ads report helpers', () => {
  it('builds inclusive Kuwait-day ranges', () => {
    expect(adsDateRange('today', '2026-12-18')).toEqual({ since: '2026-12-18', until: '2026-12-18' });
    expect(adsDateRange('yesterday', '2026-12-01')).toEqual({ since: '2026-11-30', until: '2026-11-30' });
    expect(adsDateRange('7d', '2026-12-18')).toEqual({ since: '2026-12-12', until: '2026-12-18' });
    expect(adsDateRange('30d', '2026-12-18')).toEqual({ since: '2026-11-19', until: '2026-12-18' });
    expect(adsDateRange('month', '2026-12-18')).toEqual({ since: '2026-12-01', until: '2026-12-18' });
  });

  it('gives no cost per result when there are no results', () => {
    expect(costPer(50, 0)).toBeNull();
    expect(costPer(50, 4)).toBe(12.5);
  });
});
