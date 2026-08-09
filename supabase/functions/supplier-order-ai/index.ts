// AI-powered supplier reorder recommendation
// Analyzes delivered orders, browsing (page_views), current stock, and
// recommends how many pcs per size to order from the supplier.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { requireStaff } from '../_shared/auth.ts';

const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

interface ReqBody {
  productIds: string[];
  days?: number;      // analyze window (default 60)
  leadDays?: number;  // days of stock to cover (default 30)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const auth = await requireStaff(req, 'products');
    if (!auth.ok) {
      return new Response(JSON.stringify({ error: auth.error }), {
        status: auth.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!LOVABLE_API_KEY) throw new Error('LOVABLE_API_KEY not configured');
    const { productIds, days = 60, leadDays = 30 } = (await req.json()) as ReqBody;
    if (!Array.isArray(productIds) || productIds.length === 0) {
      return new Response(JSON.stringify({ error: 'productIds required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);
    const since = new Date(Date.now() - days * 86400_000).toISOString();

    const [{ data: products }, { data: variations }, { data: orders }, { data: views }] = await Promise.all([
      supabase.from('products').select('id,name,brand,price,stock').in('id', productIds),
      supabase.from('product_variations').select('id,product_id,size,color,stock').in('product_id', productIds),
      supabase.from('orders').select('items,status,created_at').gte('created_at', since).limit(5000),
      supabase.from('page_views').select('page_url,created_at').gte('created_at', since).limit(10000),
    ]);

    const productMap = new Map((products || []).map(p => [p.id, p]));
    const nameToId = new Map((products || []).map(p => [String(p.name).trim().toLowerCase(), p.id]));

    // Aggregate delivered sales per product per size
    // salesPerProduct[pid] = { total, bySize: { S: n, ... }, byColor: { red: n } }
    type Agg = { delivered: number; ordered: number; cancelled: number; bySize: Record<string, number>; byColor: Record<string, number> };
    const agg = new Map<string, Agg>();
    const emptyAgg = (): Agg => ({ delivered: 0, ordered: 0, cancelled: 0, bySize: {}, byColor: {} });

    for (const o of orders || []) {
      const items = Array.isArray(o.items) ? o.items : [];
      for (const it of items as any[]) {
        let pid: string | undefined = it.productId || it.product_id;
        if (!pid) {
          const n = String(it.productName || it.product_name || it.name || '').trim().toLowerCase();
          if (n) pid = nameToId.get(n);
        }
        if (!pid || !productMap.has(pid)) continue;
        const qty = Number(it.quantity) || 0;
        if (qty <= 0) continue;
        if (!agg.has(pid)) agg.set(pid, emptyAgg());
        const a = agg.get(pid)!;
        if (o.status === 'delivered') {
          a.delivered += qty;
          const sz = String(it.size ?? '').trim().toUpperCase();
          const cl = String(it.color ?? '').trim().toLowerCase();
          if (sz) a.bySize[sz] = (a.bySize[sz] || 0) + qty;
          if (cl) a.byColor[cl] = (a.byColor[cl] || 0) + qty;
        } else if (o.status === 'cancelled') {
          a.cancelled += qty;
        } else {
          a.ordered += qty;
        }
      }
    }

    // Views per product (matches /product/<id> in page_url)
    const viewsMap = new Map<string, number>();
    for (const v of views || []) {
      const url = String(v.page_url || '');
      const m = url.match(/\/product\/([a-f0-9-]{20,})/i);
      if (m && productMap.has(m[1])) {
        viewsMap.set(m[1], (viewsMap.get(m[1]) || 0) + 1);
      }
    }

    // Build per-product stats payload
    const productsPayload = (products || []).map(p => {
      const a = agg.get(p.id) || emptyAgg();
      const vars = (variations || []).filter(v => v.product_id === p.id).map(v => ({
        size: v.size, color: v.color, stock: v.stock ?? 0,
      }));
      return {
        id: p.id,
        name: p.name,
        brand: p.brand,
        price: p.price,
        totalStock: p.stock ?? 0,
        variations: vars,
        deliveredLastNDays: a.delivered,
        pendingOrders: a.ordered,
        cancelledLastNDays: a.cancelled,
        salesBySize: a.bySize,
        salesByColor: a.byColor,
        pageViewsLastNDays: viewsMap.get(p.id) || 0,
      };
    });

    const systemPrompt = `You are a smart inventory & supply-chain assistant for a Kuwait footwear/sports store called SRK Collection.
Given delivered sales, pending orders, cancellations, current stock per size, and browsing (page views), recommend exactly how many pieces to reorder from the supplier per product and per size.

Guidelines:
- Base recommendations on delivered sales velocity (per day) plus a demand-signal boost from high page views.
- Cover approximately ${leadDays} days of forecast demand PLUS a small safety buffer (~20%).
- Subtract current stock per size. If current stock already covers the target, recommend 0 for that size.
- For sizes that had no sales but exist as variations and have low stock, suggest a small restock (1–2) only if the product overall sells.
- If a product has almost no sales AND low views, recommend NOT reordering (0) and mark reason "low demand".
- Round up to whole pieces. Never suggest negative numbers.
- Keep output concise. Numbers must be realistic.`;

    const userPrompt = `Analysis window: last ${days} days. Target coverage: ${leadDays} days.

Products data (JSON):
${JSON.stringify(productsPayload, null, 2)}

For each product return: total pieces to order, per-size breakdown, a short reason, and a priority (high/medium/low). Also return an overall summary.`;

    const schema = {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        totalPieces: { type: 'number' },
        recommendations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              productId: { type: 'string' },
              productName: { type: 'string' },
              totalToOrder: { type: 'number' },
              priority: { type: 'string', enum: ['high', 'medium', 'low'] },
              reason: { type: 'string' },
              perSize: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    size: { type: 'string' },
                    quantity: { type: 'number' },
                    currentStock: { type: 'number' },
                    soldLastNDays: { type: 'number' },
                  },
                  required: ['size', 'quantity'],
                  additionalProperties: false,
                },
              },
            },
            required: ['productId', 'productName', 'totalToOrder', 'priority', 'reason', 'perSize'],
            additionalProperties: false,
          },
        },
      },
      required: ['summary', 'totalPieces', 'recommendations'],
      additionalProperties: false,
    };

    const aiRes = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'google/gemini-2.5-flash',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'supplier_reorder', strict: true, schema },
        },
      }),
    });

    if (!aiRes.ok) {
      const txt = await aiRes.text();
      if (aiRes.status === 429) return new Response(JSON.stringify({ error: 'Rate limited. Please retry in a moment.' }), { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      if (aiRes.status === 402) return new Response(JSON.stringify({ error: 'AI credits exhausted. Please add credits.' }), { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      throw new Error(`AI error [${aiRes.status}]: ${txt}`);
    }

    const aiData = await aiRes.json();
    const content = aiData.choices?.[0]?.message?.content || '{}';
    let parsed: any;
    try { parsed = JSON.parse(content); } catch { parsed = { summary: content, totalPieces: 0, recommendations: [] }; }

    return new Response(JSON.stringify({ ...parsed, meta: { days, leadDays, analyzed: productsPayload.length } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
