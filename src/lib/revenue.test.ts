import { describe, expect, it } from 'vitest';
import { deliveredOrderCount, deliveredRevenue } from './revenue';

const orders = [
  { status: 'delivered', total: 10.5 },
  { status: 'delivered', total: '4.250' },
  { status: 'cancelled', total: 99 },
  { status: 'confirmed', total: 7 },
  { status: 'shipped', total: 3 },
  { status: 'pending', total: 5 },
];

describe('Total Revenue', () => {
  it('adds only delivered order amounts', () => {
    expect(deliveredRevenue(orders)).toBe(14.75);
  });
  it('excludes the cancelled order amount', () => {
    expect(deliveredRevenue(orders)).not.toBe(128.75);
    expect(deliveredRevenue([{ status: 'cancelled', total: 50 }])).toBe(0);
  });
  it('counts delivered orders only', () => {
    expect(deliveredOrderCount(orders)).toBe(2);
  });
});
