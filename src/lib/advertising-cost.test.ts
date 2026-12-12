import { describe, expect, it } from 'vitest';
import { advertisingSummary, parseKdAmount } from './advertising-cost';

const entries = [
  { kind: 'opening', amount_kwd: 100, entry_date: '2026-12-01' },
  { kind: 'expense', amount_kwd: 1.125, entry_date: '2026-12-12' },
  { kind: 'expense', amount_kwd: 2.875, entry_date: '2026-12-12' },
];
const orders = [
  { status: 'delivered', items: [{ quantity: 2 }] },
  { status: 'confirmed', items: [{ quantity: 2 }] },
  { status: 'shipped', items: [{ quantity: 1 }] },
  { status: 'cancelled', items: [{ quantity: 10 }] },
];
describe('KD advertising ledger', () => {
  it('uses the user-confirmed previous total of 2323 KD', () => {
    expect(advertisingSummary([{ kind: 'opening', amount_kwd: 2323, entry_date: '2026-12-12' }], orders).totalKd).toBe(2323);
  });
  it('adds multiple dated amounts instead of replacing the previous entry', () => {
    expect(advertisingSummary(entries, orders).totalKd).toBe(104);
    expect(entries.filter(entry => entry.entry_date === '2026-12-12')).toHaveLength(2);
  });
  it('keeps lifetime non-cancelled order and pair divisors', () => {
    expect(advertisingSummary(entries, orders)).toMatchObject({ pairs: 5, orders: 3, perPair: 20.8, perOrder: 104 / 3 });
  });
  it('keeps promotion average based on all delivered orders', () => {
    expect(advertisingSummary(entries, orders).perDelivered).toBe(104);
  });
  it('does not mix an unconverted USD opening balance with KD additions', () => {
    expect(advertisingSummary([{ ...entries[0], amount_kwd: null }, entries[1]], orders)).toMatchObject({ totalKd: null, recordedKd: 1.125, perPair: null, perOrder: null });
  });
  it('accepts three decimal KD amounts and rejects invalid additions', () => {
    expect(parseKdAmount('1.125')).toBe(1.125);
    expect(() => parseKdAmount('0')).toThrow();
    expect(() => parseKdAmount('-1')).toThrow();
    expect(() => parseKdAmount('1.1234')).toThrow();
    expect(parseKdAmount('0', true)).toBe(0);
  });
});