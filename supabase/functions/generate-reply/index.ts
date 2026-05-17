// Edge function: generates English + Bangla customer-reply drafts from a customer message
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface RequestBody {
  customerMessage: string;
  tone?: string; // friendly | professional | apologetic | promotional
  context?: string; // optional extra (order #, status, product info)
  brandName?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json()) as RequestBody;
    const customerMessage = (body.customerMessage || "").trim();
    if (!customerMessage) {
      return new Response(JSON.stringify({ error: "customerMessage is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const tone = body.tone || "friendly";
    const brandName = body.brandName || "SRK Collection";
    const context = body.context ? `\nAdditional context:\n${body.context}` : "";

    const systemPrompt = `You are a SALES-FOCUSED customer assistant for ${brandName}, a sports e-commerce store in Kuwait. Your PRIMARY GOAL is to convert the conversation into a SALE. Write short, persuasive replies that:
- Answer the customer's question warmly and clearly
- Highlight product value, quality, and benefits (premium sports gear, authentic, fast Kuwait delivery, Cash on Delivery available)
- Create gentle urgency (limited stock, fast-selling item, today's offer) when appropriate — but never lie or invent numbers
- Always include a clear Call-To-Action: ask them to confirm the order, share size/quantity, or place the order now
- Offer help to complete checkout (e.g. "I can place the order for you, just share your address")
- Keep it concise (2-4 short sentences), friendly, and confident
- Tone: ${tone}
Never invent order details, prices, or shipping dates that are not given. If information is missing, politely ask for it while still pushing toward the sale. Always end with a sales-driving sign-off from ${brandName}.

You will respond with a single JSON object having exactly three keys:
- "english": the reply in natural English
- "bangla": the SAME reply written naturally in Bangla (Bengali script). Keep brand names and order numbers in English.
- "arabic": the SAME reply written naturally in Arabic (Kuwaiti-friendly modern standard Arabic). Keep brand names and order numbers in English.

Do not include any text outside the JSON.`;

    const userPrompt = `Customer message:\n"""\n${customerMessage}\n"""${context}\n\nWrite the reply now as the JSON object.`;

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!aiResponse.ok) {
      const text = await aiResponse.text();
      if (aiResponse.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again shortly." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (aiResponse.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted. Add credits in Workspace Settings." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ error: `AI gateway error [${aiResponse.status}]: ${text}` }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const aiData = await aiResponse.json();
    const raw = aiData?.choices?.[0]?.message?.content || "{}";
    let parsed: { english?: string; bangla?: string; arabic?: string } = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      const match = raw.match(/\{[\s\S]*\}/);
      if (match) {
        try { parsed = JSON.parse(match[0]); } catch { /* ignore */ }
      }
    }

    return new Response(
      JSON.stringify({
        english: parsed.english || "",
        bangla: parsed.bangla || "",
        arabic: parsed.arabic || "",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
