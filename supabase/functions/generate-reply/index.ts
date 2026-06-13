// Edge function: generates English + Bangla + Arabic customer-reply drafts
// using website context (products, settings) + full conversation history.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface HistoryItem { direction: "inbound" | "outbound"; body: string; }
interface RequestBody {
  customerMessage: string;
  tone?: string;
  context?: string;
  brandName?: string;
  history?: HistoryItem[];
  customerPhone?: string;
}

// Tiny in-memory cache so we don't re-query every suggestion
let cache: { at: number; catalog: string; settings: string } | null = null;
const CACHE_MS = 60_000;

async function loadWebsiteContext() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const sb = createClient(url, key);

  const [{ data: products }, { data: settingsRows }] = await Promise.all([
    sb.from("products")
      .select("name,brand,price,original_price,category,stock,sizes,colors,is_trending,is_new,is_active")
      .eq("is_active", true)
      .order("is_trending", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(60),
    sb.from("site_settings")
      .select("site_name,site_description,currency,free_shipping_threshold,whatsapp_number,contact_phone,contact_email,contact_address,about_short,badge_authentic,badge_free_delivery,badge_return_policy,badge_cod")
      .limit(1),
  ]);

  const s = settingsRows?.[0] || {};
  const settings = `Website: ${s.site_name || "SRK Collection"}
About: ${s.about_short || s.site_description || "Premium sports gear in Kuwait"}
Currency: ${s.currency || "KWD"}
Free shipping above: ${s.free_shipping_threshold ?? "-"}
WhatsApp: ${s.whatsapp_number || "-"} | Phone: ${s.contact_phone || "-"} | Email: ${s.contact_email || "-"}
Address: ${s.contact_address || "-"}
Perks: ${[s.badge_authentic && "Authentic", s.badge_free_delivery && "Free delivery", s.badge_return_policy && "Easy returns", s.badge_cod && "Cash on Delivery"].filter(Boolean).join(", ")}`;

  const catalog = (products || []).map((p: any) => {
    const price = `${p.price} ${s.currency || "KWD"}`;
    const orig = p.original_price && p.original_price > p.price ? ` (was ${p.original_price})` : "";
    const stock = p.stock > 0 ? `in stock${p.stock < 5 ? ` — only ${p.stock} left` : ""}` : "out of stock";
    const tags = [p.is_trending && "TRENDING", p.is_new && "NEW"].filter(Boolean).join(",");
    const sizes = Array.isArray(p.sizes) && p.sizes.length ? ` sizes:${p.sizes.join("/")}` : "";
    const colors = Array.isArray(p.colors) && p.colors.length ? ` colors:${p.colors.join("/")}` : "";
    return `- ${p.name}${p.brand ? ` [${p.brand}]` : ""} | ${p.category || "-"} | ${price}${orig} | ${stock}${sizes}${colors}${tags ? ` | ${tags}` : ""}`;
  }).join("\n");

  cache = { at: Date.now(), catalog, settings };
  return cache;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json()) as RequestBody;
    const customerMessage = (body.customerMessage || "").trim();
    if (!customerMessage) {
      return new Response(JSON.stringify({ error: "customerMessage is required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tone = body.tone || "friendly";
    const brandName = body.brandName || "SRK Collection";
    const history = Array.isArray(body.history) ? body.history.slice(-20) : [];

    let ctx = { catalog: "", settings: "" };
    try { ctx = await loadWebsiteContext(); } catch (e) { console.error("ctx load failed", e); }

    const systemPrompt = `You are a SALES-FOCUSED WhatsApp assistant for ${brandName}, a sports e-commerce store in Kuwait. Your PRIMARY GOAL is to convert chats into SALES.

=== WEBSITE INFO ===
${ctx.settings}

=== PRODUCT CATALOG (use ONLY these for product/price/stock answers; never invent) ===
${ctx.catalog || "(catalog unavailable)"}

=== RULES ===
- Read the FULL prior conversation; do not repeat info already given and stay consistent with what was promised.
- Answer the customer's latest question warmly and clearly using the catalog/website info above.
- Recommend specific products by name when relevant; mention price, available sizes/colors, and stock urgency if low.
- Highlight perks: authenticity, fast Kuwait delivery, Cash on Delivery, easy returns — when relevant.
- Always include a clear Call-To-Action: confirm order, ask size/quantity, share address, or place order now.
- Keep it concise (2-4 short sentences), friendly, confident. Tone: ${tone}.
- Never invent prices, stock, shipping dates, or order details not present above or in history. If missing, politely ask.
- Brand names, product names, order numbers stay in English.
${body.context ? `\nExtra context: ${body.context}` : ""}

Respond with a single JSON object with exactly three keys:
- "english": reply in natural English
- "bangla": SAME reply in natural Bangla (Bengali script)
- "arabic": SAME reply in natural modern standard Arabic (Kuwaiti-friendly)

No text outside the JSON.`;

    const messages: any[] = [{ role: "system", content: systemPrompt }];
    for (const h of history) {
      if (!h?.body) continue;
      messages.push({ role: h.direction === "inbound" ? "user" : "assistant", content: h.body });
    }
    // Ensure latest customer message is last user turn
    if (!history.length || history[history.length - 1]?.body !== customerMessage) {
      messages.push({ role: "user", content: customerMessage });
    }
    messages.push({ role: "user", content: `Now write the reply for the customer's latest message as the JSON object (english, bangla, arabic).` });

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages,
        response_format: { type: "json_object" },
      }),
    });

    if (!aiResponse.ok) {
      const text = await aiResponse.text();
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Add credits in Workspace Settings." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: `AI gateway error [${aiResponse.status}]: ${text}` }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResponse.json();
    const raw = aiData?.choices?.[0]?.message?.content || "{}";
    let parsed: { english?: string; bangla?: string; arabic?: string } = {};
    try { parsed = JSON.parse(raw); } catch {
      const m = raw.match(/\{[\s\S]*\}/);
      if (m) { try { parsed = JSON.parse(m[0]); } catch { /* ignore */ } }
    }

    return new Response(JSON.stringify({
      english: parsed.english || "",
      bangla: parsed.bangla || "",
      arabic: parsed.arabic || "",
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
