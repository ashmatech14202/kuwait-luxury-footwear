import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Download, FileText, Database, Loader2, FileCode } from 'lucide-react';
import { DB_SCHEMA_SQL } from '@/lib/db-schema';
import { toast } from 'sonner';

const TABLES = [
  'activity_logs', 'banners', 'categories', 'checkout_leads', 'coupons',
  'customer_profiles', 'driver_profiles', 'imported_customers', 'orders',
  'page_contents', 'page_views', 'product_categories', 'product_variations',
  'products', 'reviews', 'shipping_methods', 'site_settings',
  'staff_permissions', 'user_roles', 'visitor_sessions',
  'order_outcome_events', 'order_status_history', 'bi_reason_categories', 'bi_settings',
] as const;

type TableName = typeof TABLES[number];

const PAGE_SIZE = 1000;

async function fetchAll(table: TableName): Promise<any[]> {
  const rows: any[] = [];
  let from = 0;
  while (true) {
    const { data, error } = await (supabase as any)
      .from(table)
      .select('*')
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

function toCSV(rows: any[]): string {
  if (rows.length === 0) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: any) => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
}

function sqlEsc(v: any): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (Array.isArray(v)) {
    const inner = v.map(x => {
      if (x === null) return 'NULL';
      if (typeof x === 'number') return String(x);
      return `"${String(x).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    }).join(',');
    return `'{${inner.replace(/'/g, "''")}}'`;
  }
  if (typeof v === 'object') return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

function toSQL(table: string, rows: any[]): string {
  if (rows.length === 0) return `-- ${table}: no rows\n`;
  const cols = Object.keys(rows[0]);
  const header = `-- Table: ${table} (${rows.length} rows)\n`;
  const stmts = rows.map(r =>
    `INSERT INTO public.${table} (${cols.join(', ')}) VALUES (${cols.map(c => sqlEsc(r[c])).join(', ')});`
  );
  return header + stmts.join('\n') + '\n\n';
}

function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

const DatabaseExportPage = () => {
  const [busy, setBusy] = useState<string | null>(null);

  const exportTable = async (table: TableName, format: 'csv' | 'sql') => {
    setBusy(`${table}-${format}`);
    try {
      const rows = await fetchAll(table);
      if (format === 'csv') {
        download(`${table}-${stamp()}.csv`, toCSV(rows), 'text/csv');
      } else {
        download(`${table}-${stamp()}.sql`, toSQL(table, rows), 'application/sql');
      }
      toast.success(`Exported ${rows.length} rows from ${table}`);
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  const exportAllSQL = async () => {
    setBusy('all-sql');
    try {
      let out = `-- Lovable Cloud database export\n-- Generated: ${new Date().toISOString()}\n\n`;
      for (const t of TABLES) {
        const rows = await fetchAll(t);
        out += toSQL(t, rows);
      }
      download(`database-${stamp()}.sql`, out, 'application/sql');
      toast.success('Full SQL export downloaded');
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  const exportAllCSV = async () => {
    setBusy('all-csv');
    try {
      for (const t of TABLES) {
        const rows = await fetchAll(t);
        if (rows.length > 0) {
          download(`${t}-${stamp()}.csv`, toCSV(rows), 'text/csv');
          await new Promise(r => setTimeout(r, 250));
        }
      }
      toast.success('All CSV files downloaded');
    } catch (e: any) {
      toast.error(e.message || 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Database className="w-6 h-6" /> Database Export
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          One-click export of your database tables as SQL or CSV.
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <h2 className="font-semibold">Export everything</h2>
        <div className="flex flex-wrap gap-3">
          <Button
            onClick={() => {
              download(`schema-${stamp()}.sql`, DB_SCHEMA_SQL, 'application/sql');
              toast.success('Schema SQL downloaded');
            }}
            disabled={!!busy}
          >
            <FileCode className="w-4 h-4 mr-2" />
            Download schema (SQL)
          </Button>
          <Button onClick={exportAllSQL} disabled={!!busy} variant="secondary">
            {busy === 'all-sql' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Database className="w-4 h-4 mr-2" />}
            Download all data as SQL
          </Button>
          <Button onClick={exportAllCSV} disabled={!!busy} variant="secondary">
            {busy === 'all-csv' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
            Download all data as CSV
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Migration flow: (1) create a new Supabase project, (2) run the schema SQL there, (3) run the data SQL export to import your rows.
        </p>
      </Card>

      <Card className="p-6">
        <h2 className="font-semibold mb-4">Per-table export</h2>
        <div className="divide-y">
          {TABLES.map(t => (
            <div key={t} className="flex items-center justify-between py-2.5">
              <span className="font-mono text-sm">{t}</span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportTable(t, 'csv')}
                  disabled={!!busy}
                >
                  {busy === `${t}-csv` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><FileText className="w-3.5 h-3.5 mr-1.5" />CSV</>}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportTable(t, 'sql')}
                  disabled={!!busy}
                >
                  {busy === `${t}-sql` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <><Database className="w-3.5 h-3.5 mr-1.5" />SQL</>}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default DatabaseExportPage;
