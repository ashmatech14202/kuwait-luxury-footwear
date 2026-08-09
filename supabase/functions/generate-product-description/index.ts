// Generate short attractive product descriptions via Lovable AI Gateway
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireStaff } from '../_shared/auth.ts';

const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');

interface ProductInput {
  name: string;
  brand?: string;
  category?: string;
  colors?: string[];
  sizes?: (string | number)[];
  price?: number;
}

async function generateOne(p: ProductInput): Promise<string> {
  const prompt = `Write a short, attractive product description (2-3 sentences max, ~30-50 words) for this footwear product. Focus on style, comfort, and appeal. No bullet points, no headings. Plain text only.

Product: ${p.name}
Brand: ${p.brand || 'N/A'}
Category: ${p.category || 'N/A'}
Colors: ${(p.colors || []).join(', ') || 'N/A'}
Price: ${p.price ? `${p.price} KWD` : 'N/A'}`;

  const res = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${LOVABLE_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'google/gemini-2.5-flash',
      messages: [
        { role: 'system', content: 'You are a copywriter for a Kuwait sports shoe store. Write punchy, attractive product descriptions in English.' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`AI gateway error [${res.status}]: ${txt}`);
  }
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || '').trim();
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
    const body = await req.json();

    // Bulk mode: { products: [{id, name, ...}, ...] }
    if (Array.isArray(body.products)) {
      const results: { id: string; description: string; error?: string }[] = [];
      for (const p of body.products) {
        try {
          const description = await generateOne(p);
          results.push({ id: p.id, description });
        } catch (e: any) {
          results.push({ id: p.id, description: '', error: e.message });
        }
      }
      return new Response(JSON.stringify({ results }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Single mode
    const description = await generateOne(body);
    return new Response(JSON.stringify({ description }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
