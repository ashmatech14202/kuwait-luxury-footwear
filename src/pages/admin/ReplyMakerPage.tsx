import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Sparkles, Copy, MessageCircle, Loader2, Languages } from 'lucide-react';

const tones = [
  { value: 'friendly', label: 'Friendly' },
  { value: 'professional', label: 'Professional' },
  { value: 'apologetic', label: 'Apologetic' },
  { value: 'promotional', label: 'Promotional' },
];

const ReplyMakerPage = () => {
  const [customerMessage, setCustomerMessage] = useState('');
  const [context, setContext] = useState('');
  const [tone, setTone] = useState('friendly');
  const [customerPhone, setCustomerPhone] = useState('');
  const [englishReply, setEnglishReply] = useState('');
  const [banglaReply, setBanglaReply] = useState('');
  const [arabicReply, setArabicReply] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGenerate = async () => {
    if (!customerMessage.trim()) {
      toast.error('Please paste the customer message first');
      return;
    }
    setLoading(true);
    setEnglishReply('');
    setBanglaReply('');
    setArabicReply('');
    try {
      const { data, error } = await supabase.functions.invoke('generate-reply', {
        body: { customerMessage, tone, context },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      setEnglishReply(data?.english || '');
      setBanglaReply(data?.bangla || '');
      setArabicReply(data?.arabic || '');
      if (!data?.english && !data?.bangla && !data?.arabic) {
        toast.error('AI returned an empty reply. Try again.');
      } else {
        toast.success('Reply generated');
      }
    } catch (e: any) {
      toast.error(e?.message || 'Failed to generate reply');
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Copy failed');
    }
  };

  const sendWhatsApp = (text: string) => {
    if (!text) return;
    const phone = customerPhone.replace(/[^\d]/g, '');
    const base = phone ? `https://wa.me/${phone}` : 'https://wa.me/';
    window.open(`${base}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const ReplyCard = ({ title, text, dir }: { title: string; text: string; dir?: 'rtl' | 'ltr' }) => (
    <div className="bg-card border border-border rounded-lg p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Languages className="w-4 h-4 text-primary" />
          <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-foreground">{title}</h3>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => copyToClipboard(text, title)} disabled={!text} className="gap-1.5">
            <Copy className="h-3.5 w-3.5" /> Copy
          </Button>
          <Button
            size="sm"
            onClick={() => sendWhatsApp(text)}
            disabled={!text}
            className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
          >
            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
          </Button>
        </div>
      </div>
      <Textarea
        value={text}
        onChange={(e) => {
          const t = title.toLowerCase();
          if (t.includes('bangla')) setBanglaReply(e.target.value);
          else if (t.includes('arabic')) setArabicReply(e.target.value);
          else setEnglishReply(e.target.value);
        }}
        rows={8}
        dir={dir}
        placeholder={loading ? 'Generating…' : 'Reply will appear here'}
        className="font-body text-sm"
      />
    </div>
  );

  return (
    <div className="max-w-5xl">
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-primary" /> AI Reply Maker
        </h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          Paste a customer message — get a ready-to-send reply in English, Bangla & Arabic.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Input panel */}
        <div className="space-y-4">
          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div>
              <Label className="font-body text-xs">Customer Message *</Label>
              <Textarea
                value={customerMessage}
                onChange={(e) => setCustomerMessage(e.target.value)}
                rows={6}
                placeholder="Paste what the customer wrote (any language)…"
                className="font-body text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="font-body text-xs">Tone</Label>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full px-3 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
                >
                  {tones.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="font-body text-xs">Customer Phone (optional)</Label>
                <Input
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+965..."
                />
              </div>
            </div>

            <div>
              <Label className="font-body text-xs">Context / Order Info (optional)</Label>
              <Textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                rows={3}
                placeholder="e.g. Order ORD-AB12, status: shipped, expected delivery tomorrow"
                className="font-body text-sm"
              />
            </div>

            <Button onClick={handleGenerate} disabled={loading} className="w-full gap-2">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loading ? 'Generating…' : 'Generate Reply'}
            </Button>
          </div>
        </div>

        {/* Output panel */}
        <div className="space-y-4">
          <ReplyCard title="English Reply" text={englishReply} dir="ltr" />
          <ReplyCard title="Bangla Reply (বাংলা)" text={banglaReply} dir="ltr" />
          <ReplyCard title="Arabic Reply (العربية)" text={arabicReply} dir="rtl" />
        </div>
      </div>
    </div>
  );
};

export default ReplyMakerPage;
