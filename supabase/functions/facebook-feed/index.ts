// Public Facebook/Google product feed (XML + CSV)
// Compatible with Facebook Commerce Manager, Instagram Shop, Google Merchant Center.
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const SITE_URL = Deno.env.get("FEED_SITE_URL") || "https://srkcollection.shop";
const DEFAULT_BRAND = "SRK Collection";
const DEFAULT_GOOGLE_CATEGORY = "Apparel & Accessories";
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

async function fetchAllProducts(supabase: any) {
  const all: any[] = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("products")
      .select("id,name,brand,price,original_price,category,image,images,description,stock,is_active,sku,updated_at")
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw error;
    const rows = data || [];
    all.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }
  return all;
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
    google_product_category: DEFAULT_GOOGLE_CATEGORY,
    product_type: p.category || "",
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
    "link","image_link","additional_image_link","brand","google_product_category","product_type",
  ];
  const lines = [headers.join(",")];
  for (const it of items) {
    lines.push([
      it.id, it.title, it.description, it.availability, it.condition,
      it.price, it.sale_price, it.link, it.image_link,
      it.additional_image_links.join(","), it.brand, it.google_product_category, it.product_type,
    ].map(csvEsc).join(","));
  }
  return lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const url = new URL(req.url);
    const path = url.pathname.toLowerCase();
    const fmtParam = (url.searchParams.get("format") || "").toLowerCase();
    const format = path.endsWith(".csv") || fmtParam === "csv" ? "csv"
      : path.endsWith(".json") || fmtParam === "json" ? "json"
      : "xml";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const products = await fetchAllProducts(supabase);
    const items = products.map(buildItem);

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
          "Content-Disposition": 'inline; filename="facebook-feed.csv"',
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
