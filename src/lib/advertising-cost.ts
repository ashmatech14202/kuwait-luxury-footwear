type CostEntry = { amount_kwd: number | null; kind: string; entry_date: string };
type Order = { status: string; items: unknown };

export const kuwaitToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuwait', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function parseKdAmount(value: string, allowZero = false) {
  if (!/^\d+(\.\d{1,3})?$/.test(value.trim())) throw new Error('Enter an amount with up to 3 decimal places');
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount > 99999999999.999 || (allowZero ? amount < 0 : amount <= 0)) throw new Error('Enter a valid KD amount');
  return amount;
}

export function advertisingSummary(entries: CostEntry[], orders: Order[]) {
  const pendingOpening = entries.some(entry => entry.kind === 'opening' && entry.amount_kwd === null);
  const recordedKd = entries.reduce((sum, entry) => sum + Math.round(Number(entry.amount_kwd || 0) * 1000), 0) / 1000;
  const active = orders.filter(order => order.status !== 'cancelled');
  const pairs = active.reduce((sum, order) => sum + (Array.isArray(order.items) ? order.items.reduce((total, item) => total + (Number(item?.quantity) || 0), 0) : 0), 0);
  const delivered = orders.filter(order => order.status === 'delivered').length;
  const totalKd = pendingOpening ? null : recordedKd;
  return { totalKd, recordedKd, pendingOpening, pairs, orders: active.length, delivered,
    perPair: totalKd === null ? null : pairs > 0 ? totalKd / pairs : 0,
    perOrder: totalKd === null ? null : active.length > 0 ? totalKd / active.length : 0,
    perDelivered: totalKd === null ? null : delivered > 0 ? totalKd / delivered : 0,
  };
}