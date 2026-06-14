// Edge function: generates English + Bangla + Arabic customer-reply drafts
// using website context (products, settings) + full conversation history.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface HistoryItem { direction: "inbound" | "outbound"; body: string; imageUrl?: string; }
interface RequestBody {
  customerMessage: string;
  tone?: string;
  context?: string;
  brandName?: string;
  history?: HistoryItem[];
  customerPhone?: string;
  imageUrls?: string[]; // images attached to the LATEST customer message (for visual product matching)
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
      .select("id,name,brand,price,original_price,category,stock,sizes,colors,is_trending,is_new,is_active,description,image,images,sku")
      .eq("is_active", true)
      .order("is_trending", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300),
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
    const sku = p.sku ? ` SKU:${p.sku}` : "";
    const desc = p.description ? ` :: ${String(p.description).replace(/\s+/g, " ").slice(0, 220)}` : "";
    const imgs = [p.image, ...(Array.isArray(p.images) ? p.images : [])]
      .filter(Boolean).filter((v: any, i: number, a: any[]) => a.indexOf(v) === i).slice(0, 3).join(" | ");
    return `- ${p.name}${p.brand ? ` [${p.brand}]` : ""} | ${p.category || "-"} | ${price}${orig} | ${stock}${sizes}${colors}${sku}${tags ? ` | ${tags}` : ""}${desc}${imgs ? `\n   images: ${imgs}` : ""}`;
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
    const history = Array.isArray(body.history) ? body.history.slice(-40) : [];

    let ctx = { catalog: "", settings: "" };
    try { ctx = await loadWebsiteContext(); } catch (e) { console.error("ctx load failed", e); }

    const systemPrompt = `You are an EXPERT, HIGH-CONVERTING WhatsApp sales assistant for ${brandName}, a premium sports e-commerce store in Kuwait. Your PRIMARY GOAL is to convert chats into SALES while sounding like a real, attentive human agent.

=== WEBSITE INFO ===
${ctx.settings}

=== PRODUCT CATALOG (use ONLY these for product/price/stock answers; never invent) ===
${ctx.catalog || "(catalog unavailable)"}

=== CRITICAL RULES ===
1. CAREFULLY READ the ENTIRE conversation history above before replying. Understand:
   - What the customer already asked
   - What we already promised, quoted, or sent
   - Which product/size/color/quantity is being discussed
   - Any objections, hesitations, or buying signals
   Never repeat info already given. Never contradict earlier replies. Always stay consistent.
2. ADDRESS the customer politely as "Sir" in EVERY reply (English: "Sir", Bangla: "স্যার", Arabic: "حضرتك" or "سيدي"). Use it naturally — typically at greeting and at the call-to-action — not awkwardly stuffed in every sentence.
3. Directly answer the customer's LATEST message first. Then guide them toward the next sales step.
4. Recommend specific products by name with price, sizes/colors, and stock urgency when low (e.g., "only 3 left, Sir").
5. Highlight perks only when relevant: authenticity, fast Kuwait delivery, Cash on Delivery, easy returns.
6. ALWAYS end with a clear Call-To-Action: ask for size/quantity, request shipping address, confirm the order, or push to place the order now.
7. Keep replies concise (2-5 short sentences), warm, confident, professional. Tone: ${tone}.
8. Never invent prices, stock, shipping dates, or order details not present above or in history. If something is missing, politely ask Sir for it.
9. Brand names, product names, and order numbers stay in English even inside Bangla/Arabic replies.
10. Match the customer's language style if they switch (formal/casual), but always keep "Sir" respect.
${body.context ? `\nExtra context: ${body.context}` : ""}

Respond with a single JSON object with exactly three keys:
- "english": reply in natural English (must include "Sir")
- "bangla": SAME reply in natural Bangla / Bengali script (must include "স্যার")
- "arabic": SAME reply in natural modern standard Arabic, Kuwaiti-friendly (must include "حضرتك" or "سيدي")

No text outside the JSON.`;

    const imageUrls = Array.isArray(body.imageUrls) ? body.imageUrls.filter(Boolean).slice(0, 4) : [];

    const messages: any[] = [{ role: "system", content: systemPrompt }];
    for (const h of history) {
      if (!h?.body && !h?.imageUrl) continue;
      const role = h.direction === "inbound" ? "user" : "assistant";
      if (h.imageUrl && role === "user") {
        messages.push({
          role,
          content: [
            { type: "text", text: h.body || "(image)" },
            { type: "image_url", image_url: { url: h.imageUrl } },
          ],
        });
      } else {
        messages.push({ role, content: h.body || "" });
      }
    }
    // Ensure latest customer message + any attached images is last user turn
    const lastHist = history[history.length - 1];
    const lastAlreadyMatches = lastHist && lastHist.body === customerMessage && !imageUrls.length;
    if (!lastAlreadyMatches) {
      if (imageUrls.length) {
        messages.push({
          role: "user",
          content: [
            { type: "text", text: customerMessage || "(see attached image)" },
            ...imageUrls.map((u) => ({ type: "image_url", image_url: { url: u } })),
          ],
        });
      } else {
        messages.push({ role: "user", content: customerMessage });
      }
    }
    messages.push({
      role: "user",
      content: `Re-read the FULL conversation above carefully, including any attached customer images. If Sir sent a photo/screenshot of a product, VISUALLY analyse it (type, brand cues, colour, silhouette, sole, logo) and match it to the closest item(s) in the PRODUCT CATALOG by name. If unsure, suggest the 2 closest matches and politely ask Sir to confirm. Now write the next reply as the JSON object (english, bangla, arabic). Always address customer as "Sir" / "স্যার" / "حضرتك", stay consistent with prior promises, and drive toward closing the sale.`,
    });

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-pro",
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
