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
  z.object({ action: z.literal("send"), token: z.string().min(20).max(100), text: z.string().trim().max(2000).default(""), imageDataUrl: z.string().max(4_000_000).optional() }),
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
    if (!convo) return json({ error: "Chat not found", notFound: true });

    if (b.action === "send") {
      const now = new Date().toISOString();
      let media: { media_path: string; media_mime: string } | null = null;
      if (b.imageDataUrl) {
        const m = b.imageDataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
        if (!m) return json({ error: "Invalid image" }, 400);
        const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
        if (bytes.length > 3_000_000) return json({ error: "Image too large" }, 400);
        const ext = m[1].split("/")[1] === "jpeg" ? "jpg" : m[1].split("/")[1];
        const path = `web/${convo.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
        const up = await sb.storage.from("whatsapp-media").upload(path, bytes, { contentType: m[1] });
        if (up.error) throw up.error;
        media = { media_path: path, media_mime: m[1] };
      }
      if (!media && !b.text) return json({ error: "Empty message" }, 400);
      const { error } = await sb.from("whatsapp_messages").insert({
        conversation_id: convo.id, phone: convo.phone, direction: "inbound",
        message_type: media ? "image" : "text", body: b.text || null, status: "received", ...(media || {}),
      });
      if (error) throw error;
      const preview = b.text ? b.text.slice(0, 120) : "📷 Photo";
      await sb.from("whatsapp_conversations").update({
        last_message_at: now, last_inbound_at: now, last_message_preview: preview,
        last_direction: "inbound", unread_count: (convo.unread_count || 0) + 1, archived: false,
      }).eq("id", convo.id);
      return json({ ok: true });
    }

    const { data: msgs } = await sb.from("whatsapp_messages")
      .select("id, direction, body, created_at, message_type, media_path").eq("conversation_id", convo.id)
      .order("created_at", { ascending: true }).limit(300);
    const out = await Promise.all((msgs || []).map(async (m: any) => {
      let image_url: string | null = null;
      if (m.media_path && m.message_type === "image") {
        const { data } = await sb.storage.from("whatsapp-media").createSignedUrl(m.media_path, 3600);
        image_url = data?.signedUrl || null;
      }
      return { id: m.id, direction: m.direction, body: m.body, created_at: m.created_at, image_url };
    }));
    return json({ name: convo.customer_name, messages: out });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong" }, 500);
  }
});
