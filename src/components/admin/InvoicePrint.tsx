import type { DbOrder } from '@/hooks/useDatabase';
import { getOrderCharges } from '@/lib/order-charges';

// Escape any database-derived value before embedding it in printed HTML (XSS guard)
const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface InvoicePrintProps {
  order: DbOrder;
}

export const printInvoice = (order: DbOrder) => {
  const items = (order.items as any[]) || [];
  const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Invoice - ${esc(order.order_number)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #1a1a1a; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; border-bottom: 3px solid #111; padding-bottom: 20px; }
    .logo { font-size: 28px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; }
    .invoice-title { text-align: right; }
    .invoice-title h2 { font-size: 24px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; }
    .invoice-title p { color: #666; font-size: 13px; margin-top: 4px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 30px; }
    .info-block h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #999; margin-bottom: 8px; }
    .info-block p { font-size: 14px; line-height: 1.6; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
    th { background: #111; color: #fff; text-align: left; padding: 12px 16px; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; }
    td { padding: 12px 16px; border-bottom: 1px solid #eee; font-size: 14px; }
    tr:nth-child(even) { background: #f9f9f9; }
    .totals { text-align: right; margin-top: 10px; }
    .totals .row { display: flex; justify-content: flex-end; gap: 40px; padding: 6px 0; font-size: 14px; }
    .totals .total-row { font-size: 20px; font-weight: 900; border-top: 2px solid #111; padding-top: 10px; margin-top: 6px; }
    .footer { margin-top: 50px; text-align: center; font-size: 12px; color: #999; border-top: 1px solid #eee; padding-top: 20px; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">SRK Collection</div>
    <div class="invoice-title">
      <h2>Invoice</h2>
      <p>${esc(order.order_number)} · ${new Date(order.created_at).toLocaleDateString('en-GB')}</p>
    </div>
  </div>
  <div class="info-grid">
    <div class="info-block">
      <h4>Bill To</h4>
      <p><strong>${esc(order.customer_name)}</strong></p>
      <p>${esc(order.customer_phone)}</p>
      ${order.customer_email ? `<p>${esc(order.customer_email)}</p>` : ''}
      <p>${esc(order.shipping_address)}</p>
    </div>
    <div class="info-block">
      <h4>Order Details</h4>
      <p><strong>Order:</strong> ${esc(order.order_number)}</p>
      <p><strong>Date:</strong> ${new Date(order.created_at).toLocaleDateString('en-GB')}</p>
      <p><strong>Payment:</strong> ${esc(order.payment_method).toUpperCase()}</p>
      <p><strong>Status:</strong> ${esc(order.status.charAt(0).toUpperCase() + order.status.slice(1))}</p>
    </div>
  </div>
  <table>
    <thead>
      <tr><th>Item</th><th>Size</th><th>Color</th><th>Qty</th><th style="text-align:right">Price</th><th style="text-align:right">Total</th></tr>
    </thead>
    <tbody>
      ${items.map((item: any) => `
        <tr>
          <td>${esc(item.productName)}</td>
          <td>${esc(item.size)}</td>
          <td>${esc(item.color)}</td>
          <td>${esc(item.quantity)}</td>
          <td style="text-align:right">${Number(item.price).toFixed(3)} KWD</td>
          <td style="text-align:right">${(item.price * item.quantity).toFixed(3)} KWD</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
  ${(() => {
    const c = getOrderCharges(order);
    return `<div class="totals">
      <div class="row"><span>Subtotal:</span><span>${c.itemsSubtotal.toFixed(3)} KWD</span></div>
      <div class="row"><span>${c.deliveryLabel}:</span><span>${c.deliveryCharge === 0 ? 'Free' : c.deliveryCharge.toFixed(3) + ' KWD'}</span></div>
      ${c.extraCharge > 0 ? `<div class="row"><span>Other Charges:</span><span>${c.extraCharge.toFixed(3)} KWD</span></div>` : ''}
      <div class="row total-row"><span>Total:</span><span>${c.total.toFixed(3)} KWD</span></div>
    </div>`;
  })()}
  <div class="footer">
    <p>Thank you for shopping with SRK Collection · Kuwait</p>
  </div>
</body>
</html>`;
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.onload = () => win.print();
  }
};

export const printCourierSlip = (order: DbOrder) => {
  const items = (order.items as any[]) || [];
  const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Courier Slip - ${esc(order.order_number)}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; padding: 30px; color: #1a1a1a; max-width: 400px; margin: 0 auto; }
    .slip { border: 2px solid #111; padding: 24px; }
    .slip-header { text-align: center; border-bottom: 2px dashed #ccc; padding-bottom: 16px; margin-bottom: 16px; }
    .slip-header h1 { font-size: 20px; font-weight: 900; text-transform: uppercase; letter-spacing: 2px; }
    .slip-header p { font-size: 11px; color: #666; margin-top: 4px; text-transform: uppercase; letter-spacing: 1px; }
    .section { margin-bottom: 16px; }
    .section-title { font-size: 10px; text-transform: uppercase; letter-spacing: 1.5px; color: #999; margin-bottom: 6px; font-weight: 700; }
    .field { font-size: 14px; line-height: 1.5; }
    .field strong { font-weight: 700; }
    .order-num { font-size: 22px; font-weight: 900; text-align: center; background: #111; color: #fff; padding: 10px; margin-bottom: 16px; letter-spacing: 2px; }
    .items-list { font-size: 12px; line-height: 1.8; }
    .cod-badge { text-align: center; background: #fef3c7; color: #92400e; font-weight: 900; font-size: 16px; padding: 10px; margin-top: 16px; text-transform: uppercase; letter-spacing: 2px; border: 2px solid #f59e0b; }
    .total-amount { text-align: center; font-size: 28px; font-weight: 900; margin-top: 12px; }
    .footer { text-align: center; margin-top: 16px; padding-top: 16px; border-top: 2px dashed #ccc; font-size: 10px; color: #999; }
    @media print { body { padding: 10px; } }
  </style>
</head>
<body>
  <div class="slip">
    <div class="slip-header">
      <h1>SRK Collection</h1>
      <p>Courier Delivery Slip</p>
    </div>
    <div class="order-num">${esc(order.order_number)}</div>
    <div class="section">
      <div class="section-title">Deliver To</div>
      <div class="field"><strong>${esc(order.customer_name)}</strong></div>
      <div class="field">${esc(order.customer_phone)}</div>
      <div class="field">${esc(order.shipping_address)}</div>
    </div>
    <div class="section">
      <div class="section-title">Items (${items.reduce((sum: number, i: any) => sum + i.quantity, 0)} pcs)</div>
      <div class="items-list">
        ${items.map((item: any) => `• ${esc(item.productName)} — Size ${esc(item.size)}, ${esc(item.color)} ×${esc(item.quantity)}`).join('<br/>')}
      </div>
    </div>
    <div class="cod-badge">Cash on Delivery</div>
    <div class="total-amount">${Number(order.total).toFixed(3)} KWD</div>
    <div class="footer">
      <p>Date: ${new Date(order.created_at).toLocaleDateString('en-GB')}</p>
    </div>
  </div>
</body>
</html>`;
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.onload = () => win.print();
  }
};

export const printBulkCourierSlips = (orders: DbOrder[]) => {
  if (!orders.length) return;
  const slipHtml = (order: DbOrder) => {
    const items = (order.items as any[]) || [];
    const c = getOrderCharges(order);
    const multi = items.length > 1;
    return `
      <div class="slip">
        <div class="slip-head">
          <div class="brand">SRK Collection</div>
          <div class="ord">${esc(order.order_number)}</div>
        </div>
        <div class="row"><strong>${esc(order.customer_name)}</strong> · ${esc(order.customer_phone)}</div>
        <div class="row addr">${esc(order.shipping_address)}</div>
        <div class="items">
          ${items.map((i: any) => {
            const line = (Number(i.price) * i.quantity).toFixed(3);
            return `• ${esc(i.productName)} — ${esc(i.size)}/${esc(i.color)} ×${esc(i.quantity)}${multi ? ` <span class="ip">${line}</span>` : ''}`;
          }).join('<br/>')}
        </div>
        <div class="charges">
          <span>Items: <b>${c.itemsSubtotal.toFixed(3)}</b></span>
          <span>Ship: <b>${c.deliveryCharge === 0 ? 'Free' : c.deliveryCharge.toFixed(3)}</b></span>
          ${c.extraCharge > 0 ? `<span>Extra: <b>${c.extraCharge.toFixed(3)}</b></span>` : ''}
        </div>
        <div class="foot">
          <span class="cod">COD</span>
          <span class="total">${c.total.toFixed(3)} KWD</span>
        </div>
      </div>
    `;
  };
  const pages: DbOrder[][] = [];
  for (let i = 0; i < orders.length; i += 10) pages.push(orders.slice(i, i + 10));
  const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Courier Slips (${orders.length})</title>
  <style>
    @page { size: A4; margin: 8mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #111; }
    .page { display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(5, 1fr); gap: 4mm; width: 194mm; height: 281mm; page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .slip { border: 1.5px dashed #111; padding: 6px 8px; display: flex; flex-direction: column; overflow: hidden; font-size: 10.5px; line-height: 1.35; }
    .slip-head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #111; padding-bottom: 3px; margin-bottom: 4px; }
    .brand { font-weight: 900; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; }
    .ord { font-weight: 900; font-size: 12px; background: #111; color: #fff; padding: 1px 6px; border-radius: 2px; }
    .row { margin-bottom: 2px; }
    .addr { color: #333; font-size: 10px; }
    .items { font-size: 9.5px; color: #222; margin: 3px 0; flex: 1; overflow: hidden; }
    .items .ip { float: right; font-weight: 700; color: #111; }
    .charges { display: flex; gap: 8px; flex-wrap: wrap; font-size: 9.5px; color: #444; border-top: 1px dashed #ccc; padding-top: 3px; margin-top: 3px; }
    .charges b { color: #111; }
    .foot { display: flex; justify-content: space-between; align-items: center; border-top: 1px dashed #999; padding-top: 3px; margin-top: 3px; }
    .cod { background: #fef3c7; color: #92400e; font-weight: 900; font-size: 9.5px; padding: 1px 6px; border: 1px solid #f59e0b; }
    .total { font-weight: 900; font-size: 13px; }
    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  </style>
</head>
<body>
  ${pages.map(p => `<div class="page">${p.map(slipHtml).join('')}</div>`).join('')}
</body>
</html>`;
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.onload = () => win.print();
  }
};

