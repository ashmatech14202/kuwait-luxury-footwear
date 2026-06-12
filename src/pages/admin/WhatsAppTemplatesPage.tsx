import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, RefreshCw, Send, Library, Upload } from 'lucide-react';
import { TEMPLATE_PRESETS, type TemplatePreset } from '@/data/whatsappTemplatePresets';

type Template = {
  id: string;
  name: string;
  language: string;
  status: string;
  category: string;
  components?: any[];
  rejected_reason?: string;
};

const LANGS = ['en', 'en_US', 'en_GB', 'ar', 'ar_AR'];
const CATS = ['MARKETING', 'UTILITY', 'AUTHENTICATION'];

export default function WhatsAppTemplatesPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    language: 'en',
    category: 'MARKETING',
    header: '',
    body: '',
    footer: '',
  });

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke('whatsapp-templates', {
      body: { action: 'list' },
    });
    setLoading(false);
    if (error || data?.error) {
      toast.error(data?.error || error?.message || 'Failed to load templates');
      return;
    }
    setTemplates(data?.data || []);
  };

  useEffect(() => { load(); }, []);

  const submit = async () => {
    if (!form.name || !form.body) {
      toast.error('Name and Body are required');
      return;
    }
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke('whatsapp-templates', {
      body: { action: 'create', ...form },
    });
    setSubmitting(false);
    if (error || data?.error) {
      toast.error(data?.error || error?.message || 'Submission failed');
      return;
    }
    toast.success('Template submitted to Meta for approval');
    setForm({ ...form, name: '', header: '', body: '', footer: '' });
    load();
  };

  const remove = async (t: Template) => {
    if (!confirm(`Delete template "${t.name}"?`)) return;
    const { data, error } = await supabase.functions.invoke('whatsapp-templates', {
      body: { action: 'delete', name: t.name, hsm_id: t.id },
    });
    if (error || data?.error) {
      toast.error(data?.error || error?.message || 'Delete failed');
      return;
    }
    toast.success('Template deleted');
    load();
  };

  const statusColor = (s: string) =>
    s === 'APPROVED' ? 'bg-green-500' : s === 'PENDING' ? 'bg-yellow-500' : s === 'REJECTED' ? 'bg-red-500' : 'bg-gray-500';

  const loadPreset = (p: TemplatePreset) => {
    setForm({
      name: p.name,
      language: p.language,
      category: p.category,
      header: p.header || '',
      body: p.body,
      footer: p.footer || '',
    });
    toast.success(`Loaded "${p.label}" — review and submit`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitPreset = async (p: TemplatePreset): Promise<{ ok: boolean; error?: string }> => {
    const { data, error } = await supabase.functions.invoke('whatsapp-templates', {
      body: {
        action: 'create',
        name: p.name,
        language: p.language,
        category: p.category,
        header: p.header || undefined,
        body: p.body,
        footer: p.footer || undefined,
      },
    });
    if (error || data?.error) return { ok: false, error: data?.error || error?.message || 'Failed' };
    return { ok: true };
  };

  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const submitAll = async () => {
    if (!confirm(`Submit ALL ${TEMPLATE_PRESETS.length} preset templates to Meta for approval?`)) return;
    setBulkSubmitting(true);
    let ok = 0, fail = 0;
    for (const p of TEMPLATE_PRESETS) {
      const r = await submitPreset(p);
      if (r.ok) ok++; else fail++;
    }
    setBulkSubmitting(false);
    toast.success(`Submitted: ${ok} approved request${ok !== 1 ? 's' : ''}${fail ? ` · ${fail} failed (may already exist)` : ''}`);
    load();
  };

  const presetsBySource = TEMPLATE_PRESETS.reduce((acc, p) => {
    (acc[p.source] = acc[p.source] || []).push(p);
    return acc;
  }, {} as Record<string, TemplatePreset[]>);

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">WhatsApp Templates</h1>
          <p className="text-muted-foreground text-sm">Load presets from your site or create custom templates. Submit to Meta for approval.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
          <Button onClick={submitAll} disabled={bulkSubmitting}>
            {bulkSubmitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
            Submit All Presets
          </Button>
        </div>
      </div>

      {/* PRESET LIBRARY */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 font-semibold">
          <Library className="h-4 w-4" /> Template Library ({TEMPLATE_PRESETS.length})
          <span className="text-xs text-muted-foreground font-normal">— from Orders, Checkout Leads, and Bulk WhatsApp</span>
        </div>
        {Object.entries(presetsBySource).map(([src, list]) => (
          <div key={src} className="space-y-2">
            <div className="text-sm font-semibold text-muted-foreground">{src}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {list.map((p) => (
                <div key={p.key} className="border rounded-lg p-3 flex flex-col gap-2 hover:border-primary transition">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium text-sm truncate">{p.label}</div>
                    <Badge variant="outline" className="text-[10px]">{p.language}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{p.body}</p>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" className="flex-1 h-7 text-xs" onClick={() => loadPreset(p)}>
                      Load
                    </Button>
                    <Button
                      size="sm"
                      className="flex-1 h-7 text-xs"
                      onClick={async () => {
                        const r = await submitPreset(p);
                        if (r.ok) { toast.success(`Submitted "${p.label}"`); load(); }
                        else toast.error(r.error || 'Failed');
                      }}
                    >
                      Submit
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 font-semibold"><Plus className="h-4 w-4" /> New / Edit Template</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <Label>Template Name</Label>
            <Input
              placeholder="order_confirmation"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">lowercase, underscores only</p>
          </div>
          <div>
            <Label>Language</Label>
            <Select value={form.language} onValueChange={(v) => setForm({ ...form, language: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {LANGS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Category</Label>
            <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Header (optional, text)</Label>
          <Input value={form.header} onChange={(e) => setForm({ ...form, header: e.target.value })} />
        </div>
        <div>
          <Label>Body *</Label>
          <Textarea
            rows={4}
            placeholder="Hi {{1}}, your order {{2}} is confirmed."
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
          />
          <p className="text-xs text-muted-foreground mt-1">Use {'{{1}}, {{2}}'} for variables.</p>
        </div>
        <div>
          <Label>Footer (optional)</Label>
          <Input value={form.footer} onChange={(e) => setForm({ ...form, footer: e.target.value })} />
        </div>
        <Button onClick={submit} disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
          Submit for Approval
        </Button>
      </Card>

      <div>
        <h2 className="text-lg font-semibold mb-3">All Templates ({templates.length})</h2>
        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : templates.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground">No templates yet.</Card>
        ) : (
          <div className="grid gap-3">
            {templates.map((t) => {
              const body = t.components?.find((c: any) => c.type === 'BODY')?.text;
              return (
                <Card key={`${t.id}-${t.language}`} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold">{t.name}</span>
                        <Badge variant="outline">{t.language}</Badge>
                        <Badge variant="outline">{t.category}</Badge>
                        <Badge className={`${statusColor(t.status)} text-white`}>{t.status}</Badge>
                      </div>
                      {body && <p className="text-sm text-muted-foreground mt-2 whitespace-pre-wrap">{body}</p>}
                      {t.rejected_reason && <p className="text-sm text-red-600 mt-1">Rejected: {t.rejected_reason}</p>}
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => remove(t)}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
