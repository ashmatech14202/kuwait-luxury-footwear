import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Copy, Download, ExternalLink, RefreshCw, Rss } from "lucide-react";

const PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID;
const FEED_BASE = `https://${PROJECT_ID}.supabase.co/functions/v1/facebook-feed`;
const XML_URL = `${FEED_BASE}/facebook-feed.xml`;
const CSV_URL = `${FEED_BASE}/facebook-feed.csv`;
const WATCH_XML_URL = `${XML_URL}?category=smart-watches`;
const WATCH_CSV_URL = `${CSV_URL}?category=smart-watches`;

const copy = async (text: string) => {
  await navigator.clipboard.writeText(text);
  toast.success("Copied to clipboard");
};

const ProductFeedPage = () => {
  const [lastUpdated, setLastUpdated] = useState<string>("");
  const [downloading, setDownloading] = useState<string | null>(null);

  const { data: stats, refetch, isFetching } = useQuery({
    queryKey: ["product-feed-stats"],
    queryFn: async () => {
      const { count } = await supabase
        .from("products")
        .select("*", { count: "exact", head: true })
        .eq("is_active", true);
      const { data: latest } = await supabase
        .from("products")
        .select("updated_at")
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return { count: count ?? 0, latest: latest?.updated_at ?? null };
    },
  });

  useEffect(() => {
    setLastUpdated(new Date().toLocaleString());
  }, [stats]);

  const downloadFeed = async (format: "xml" | "csv", url: string, filename: string) => {
    setDownloading(url);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${filename}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      toast.success(`${format.toUpperCase()} feed downloaded`);
    } catch (e: any) {
      toast.error(`Download failed: ${e.message}`);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="font-heading text-3xl">Product Feed</h1>
        <p className="text-muted-foreground font-body text-sm mt-1">
          Public XML & CSV feed for Facebook Commerce, Instagram Shop, and Google Merchant Center. Feeds update live from the database.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardDescription>Total Products</CardDescription></CardHeader>
          <CardContent><div className="text-3xl font-heading">{stats?.count ?? "—"}</div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardDescription>Last Product Updated</CardDescription></CardHeader>
          <CardContent>
            <div className="text-sm font-body">
              {stats?.latest ? new Date(stats.latest).toLocaleString() : "—"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardDescription>Feed Snapshot</CardDescription></CardHeader>
          <CardContent>
            <div className="text-sm font-body">{lastUpdated || "—"}</div>
            <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isFetching ? "animate-spin" : ""}`} /> Refresh
            </Button>
          </CardContent>
        </Card>
      </div>

      {[
        { label: "Smart Watches XML Feed", url: WATCH_XML_URL, fmt: "xml" as const, filename: "smart-watches" },
        { label: "Smart Watches CSV Feed", url: WATCH_CSV_URL, fmt: "csv" as const, filename: "smart-watches" },
        { label: "XML Feed (Facebook / Instagram / Google)", url: XML_URL, fmt: "xml" as const, filename: "facebook-feed" },
        { label: "CSV Feed", url: CSV_URL, fmt: "csv" as const, filename: "facebook-feed" },
      ].map((f) => (
        <Card key={f.url}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg"><Rss className="w-4 h-4" /> {f.label}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input aria-label={`${f.label} URL`} readOnly value={f.url} className="font-mono text-xs" />
              <Button aria-label={`Copy ${f.label}`} variant="outline" onClick={() => copy(f.url)}><Copy className="w-4 h-4" /></Button>
              <Button variant="outline" asChild>
                <a aria-label={`Open ${f.label}`} href={f.url} target="_blank" rel="noreferrer"><ExternalLink className="w-4 h-4" /></a>
              </Button>
              <Button aria-label={`Export ${f.label}`} onClick={() => downloadFeed(f.fmt, f.url, f.filename)} disabled={downloading === f.url}>
                <Download className="w-4 h-4 mr-2" />
                {downloading === f.url ? "Downloading…" : "Export"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader><CardTitle className="text-lg">How to use</CardTitle></CardHeader>
        <CardContent className="text-sm font-body space-y-2 text-muted-foreground">
          <p>1. Copy the XML Feed URL above.</p>
          <p>2. Go to <strong>Facebook Commerce Manager → Catalog → Data sources → Add Items → Scheduled feed</strong> and paste the URL. Set the schedule to hourly or daily.</p>
          <p>3. For Google Merchant Center, use the same XML URL under <strong>Products → Feeds → Scheduled fetch</strong>.</p>
          <p>4. The feed only includes active products and reflects current price, stock, and images automatically — no manual re-upload required.</p>
          <p>5. For watches only, use the Smart Watches XML Feed. After Meta imports it, create a set with <strong>Product type = Smart Watches</strong> or <strong>Custom label 0 = Smart Watches</strong>. Updates appear after Meta's scheduled fetch, not instantly.</p>
          <p>Do not add a second feed containing the same IDs if your existing all-products feed already supplies these watches. Refresh that source instead, then filter its products into a Smart Watches set.</p>
        </CardContent>
      </Card>
    </div>
  );
};

export default ProductFeedPage;
