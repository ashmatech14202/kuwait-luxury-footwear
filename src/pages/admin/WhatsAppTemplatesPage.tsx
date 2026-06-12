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

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">WhatsApp Templates</h1>
          <p className="text-muted-foreground text-sm">Create and submit message templates to Meta for approval.</p>
        </div>
        <Button variant="outline" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 font-semibold"><Plus className="h-4 w-4" /> New Template</div>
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
