// Public website live-chat: visitors start a chat (name + phone), send messages,
// and poll for admin replies. Auth = per-conversation secret token.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (p: unknown, status = 200) =>
  new Response(JSON.stringify(p), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), name: z.string().trim().min(1).max(80), phone: z.string().trim().min(6).max(20), source: z.string().max(40).optional() }),
  z.object({ action: z.literal("send"), token: z.string().min(20).max(100), text: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal("list"), token: z.string().min(20).max(100) }),
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const parsed = Body.safeParse(await req.json());
    if (!parsed.success) return json({ error: "Invalid input" }, 400);
    const b = parsed.data;
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    if (b.action === "start") {
      const digits = b.phone.replace(/\D/g, "");
      if (digits.length < 6) return json({ error: "Invalid phone" }, 400);
      const token = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
      const { data, error } = await sb.from("whatsapp_conversations").insert({
        phone: `web-${crypto.randomUUID().slice(0, 12)}`,
        channel: "web",
        contact_phone: digits,
        customer_name: b.name,
        web_token: token,
        source: b.source || "Website Chat",
        last_message_at: new Date().toISOString(),
        last_message_preview: "Started website chat",
        last_direction: "inbound",
      }).select("id").single();
      if (error) throw error;
      return json({ token, conversationId: data.id });
    }

    const { data: convo } = await sb.from("whatsapp_conversations")
      .select("id, phone, unread_count, customer_name").eq("web_token", b.token).maybeSingle();
    if (!convo) return json({ error: "Chat not found" }, 404);

    if (b.action === "send") {
      const now = new Date().toISOString();
      const { error } = await sb.from("whatsapp_messages").insert({
        conversation_id: convo.id, phone: convo.phone, direction: "inbound",
        message_type: "text", body: b.text, status: "received",
      });
      if (error) throw error;
      await sb.from("whatsapp_conversations").update({
        last_message_at: now, last_inbound_at: now, last_message_preview: b.text.slice(0, 120),
        last_direction: "inbound", unread_count: (convo.unread_count || 0) + 1, archived: false,
      }).eq("id", convo.id);
      return json({ ok: true });
    }

    const { data: msgs } = await sb.from("whatsapp_messages")
      .select("id, direction, body, created_at").eq("conversation_id", convo.id)
      .order("created_at", { ascending: true }).limit(300);
    return json({ name: convo.customer_name, messages: msgs || [] });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong" }, 500);
  }
});
