// Public Facebook/Google product feed (XML + CSV)
// Compatible with Facebook Commerce Manager, Instagram Shop, Google Merchant Center.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { collectFeedPages, feedClassification } from "./category.ts";

const SITE_URL = Deno.env.get("FEED_SITE_URL") || "https://srkcollection.shop";
const DEFAULT_BRAND = "SRK Collection";
const CURRENCY = "KWD";

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function csvEsc(v: unknown): string {
  const s = String(v ?? "");
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function absUrl(u: string | null | undefined): string {
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  return `${SITE_URL.replace(/\/$/, "")}${u.startsWith("/") ? "" : "/"}${u}`;
}

async function fetchAllProducts(supabase: any, category?: string) {
  let categoryId: string | undefined;
  if (category) {
    const { data, error } = await supabase.from("categories").select("id").eq("slug", category).single();
    if (error) throw error;
    categoryId = data.id;
  }
  return collectFeedPages<any>(async (from, to) => {
    let query = supabase
      .from("products")
      .select(`id,name,brand,price,original_price,category,image,images,description,stock,is_active,sku,updated_at${categoryId ? ",product_categories!inner(category_id)" : ""}`)
      .eq("is_active", true)
      .order("id", { ascending: true });
    if (categoryId) query = query.eq("product_categories.category_id", categoryId);
    const { data, error } = await query.range(from, to);
    if (error) throw error;
    return data || [];
  });
}

function buildItem(p: any) {
  const availability = (p.stock ?? 0) > 0 ? "in stock" : "out of stock";
  const hasSale = p.original_price && Number(p.original_price) > Number(p.price);
  const regular = hasSale ? Number(p.original_price) : Number(p.price);
  const sale = hasSale ? Number(p.price) : null;
  const desc = stripHtml(p.description || p.name || "");
  const link = `${SITE_URL.replace(/\/$/, "")}/product/${p.id}`;
  const image = absUrl(p.image || (Array.isArray(p.images) ? p.images[0] : ""));
  const additionalImages = Array.isArray(p.images)
    ? p.images.slice(1, 11).map(absUrl).filter(Boolean)
    : [];
  return {
    id: p.sku || p.id,
    title: p.name || "",
    description: desc || p.name || "",
    availability,
    condition: "new",
    price: `${regular.toFixed(3)} ${CURRENCY}`,
    sale_price: sale != null ? `${sale.toFixed(3)} ${CURRENCY}` : "",
    link,
    image_link: image,
    additional_image_links: additionalImages,
    brand: p.brand || DEFAULT_BRAND,
    ...feedClassification(p.category),
  };
}

function buildXml(items: ReturnType<typeof buildItem>[]) {
  const now = new Date().toUTCString();
  const entries = items.map((it) => `  <item>
    <g:id>${esc(it.id)}</g:id>
    <g:title>${esc(it.title)}</g:title>
    <g:description>${esc(it.description)}</g:description>
    <g:availability>${esc(it.availability)}</g:availability>
    <g:condition>${esc(it.condition)}</g:condition>
    <g:price>${esc(it.price)}</g:price>
    ${it.sale_price ? `<g:sale_price>${esc(it.sale_price)}</g:sale_price>` : ""}
    <g:link>${esc(it.link)}</g:link>
    <g:image_link>${esc(it.image_link)}</g:image_link>
    ${it.additional_image_links.map((u) => `<g:additional_image_link>${esc(u)}</g:additional_image_link>`).join("")}
    <g:brand>${esc(it.brand)}</g:brand>
    <g:google_product_category>${esc(it.google_product_category)}</g:google_product_category>
    ${it.product_type ? `<g:product_type>${esc(it.product_type)}</g:product_type>` : ""}
    ${it.custom_label_0 ? `<g:custom_label_0>${esc(it.custom_label_0)}</g:custom_label_0>` : ""}
    <g:identifier_exists>false</g:identifier_exists>
  </item>`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
  <title>${esc(DEFAULT_BRAND)} Product Feed</title>
  <link>${esc(SITE_URL)}</link>
  <description>Product catalog feed for Facebook, Instagram, and Google Merchant Center</description>
  <lastBuildDate>${now}</lastBuildDate>
${entries}
</channel>
</rss>`;
}

function buildCsv(items: ReturnType<typeof buildItem>[]) {
  const headers = [
    "id","title","description","availability","condition","price","sale_price",
    "link","image_link","additional_image_link","brand","google_product_category","product_type","custom_label_0",
  ];
  const lines = [headers.join(",")];
  for (const it of items) {
    lines.push([
      it.id, it.title, it.description, it.availability, it.condition,
      it.price, it.sale_price, it.link, it.image_link,
      it.additional_image_links.join(","), it.brand, it.google_product_category, it.product_type, it.custom_label_0,
    ].map(csvEsc).join(","));
  }
  return lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405, headers: { ...corsHeaders, Allow: "GET, OPTIONS" } });

  try {
    const url = new URL(req.url);
    const parsed = z.object({
      category: z.literal("smart-watches").optional(),
      format: z.enum(["xml", "csv", "json"]).optional(),
    }).strict().safeParse(Object.fromEntries(url.searchParams));
    if (!parsed.success) return new Response(JSON.stringify({ error: parsed.error.flatten() }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    const path = url.pathname.toLowerCase();
    const fmtParam = parsed.data.format || "";
    const format = path.endsWith(".csv") || fmtParam === "csv" ? "csv"
      : path.endsWith(".json") || fmtParam === "json" ? "json"
      : "xml";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const products = await fetchAllProducts(supabase, parsed.data.category);
    const items = products.map((product) => buildItem(parsed.data.category ? { ...product, category: parsed.data.category } : product));

    if (format === "json") {
      return new Response(JSON.stringify({ count: items.length, items, generated_at: new Date().toISOString() }), {
        headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=300" },
      });
    }
    if (format === "csv") {
      return new Response(buildCsv(items), {
        headers: {
          ...corsHeaders,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `inline; filename="${parsed.data.category || "facebook-feed"}.csv"`,
          "Cache-Control": "public, max-age=300",
        },
      });
    }
    return new Response(buildXml(items), {
      headers: {
        ...corsHeaders,
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (e) {
    console.error("facebook-feed error", e);
    return new Response(JSON.stringify({ error: String((e as Error).message || e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
