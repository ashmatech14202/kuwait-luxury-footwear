import { useEffect, useState } from 'react';
import { Bell, Send, Users, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

type Campaign = {
  id: string;
  title: string;
  body: string;
  image_url: string | null;
  click_url: string | null;
  total_targets: number;
  sent_count: number;
  failed_count: number;
  status: string;
  created_at: string;
};

const PushNotificationsPage = () => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [image, setImage] = useState('');
  const [url, setUrl] = useState('/');
  const [sending, setSending] = useState(false);
  const [subCount, setSubCount] = useState<number>(0);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  const loadStats = async () => {
    const { count } = await (supabase.from('push_subscriptions') as any)
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true);
    setSubCount(count || 0);
    const { data } = await (supabase.from('push_campaigns') as any)
      .select('*')
      .order('created_at', { ascending: false })
      .limit(30);
    setCampaigns((data as Campaign[]) || []);
  };

  useEffect(() => {
    loadStats();
  }, []);

  const send = async () => {
    if (!title.trim() || !body.trim()) {
      toast.error('Title and body are required');
      return;
    }
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('push-send', {
        body: { title, body, image: image || undefined, url: url || '/' },
      });
      if (error) throw error;
      toast.success(`Sent to ${data.sent} / ${data.total} subscribers`);
      setTitle('');
      setBody('');
      setImage('');
      loadStats();
    } catch (e: any) {
      toast.error(e.message || 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const resend = async (c: Campaign) => {
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('push-send', {
        body: {
          title: c.title,
          body: c.body,
          image: c.image_url || undefined,
          url: c.click_url || '/',
        },
      });
      if (error) throw error;
      toast.success(`Resent to ${data.sent} / ${data.total}`);
      loadStats();
    } catch (e: any) {
      toast.error(e.message || 'Failed');
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this campaign record?')) return;
    await (supabase.from('push_campaigns') as any).delete().eq('id', id);
    loadStats();
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-primary/10">
            <Bell className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="font-heading text-2xl font-bold">Push Notifications</h1>
            <p className="text-sm text-muted-foreground">Send browser notifications to all visitors</p>
          </div>
        </div>
        <Card className="px-4 py-3 flex items-center gap-3">
          <Users className="w-4 h-4 text-muted-foreground" />
          <div>
            <div className="text-xs text-muted-foreground">Active subscribers</div>
            <div className="font-bold text-lg">{subCount.toLocaleString()}</div>
          </div>
        </Card>
      </div>

      <Card className="p-5 space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Title *</Label>
            <Input
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="🔥 50% off all sneakers!"
            />
          </div>
          <div className="space-y-2">
            <Label>Click URL</Label>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/shop" />
          </div>
        </div>
        <div className="space-y-2">
          <Label>Message *</Label>
          <Textarea
            maxLength={200}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Limited time — shop now before sizes sell out."
          />
        </div>
        <div className="space-y-2">
          <Label>Image URL (optional)</Label>
          <Input
            value={image}
            onChange={(e) => setImage(e.target.value)}
            placeholder="https://..."
          />
        </div>

        {(title || body) && (
          <div className="rounded-lg border bg-muted/30 p-4">
            <div className="text-xs text-muted-foreground mb-2">Preview</div>
            <div className="flex gap-3 bg-card rounded-md p-3 shadow-sm border">
              <div className="w-10 h-10 rounded bg-primary/10 flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">{title || 'Title'}</div>
                <div className="text-xs text-muted-foreground line-clamp-2">{body || 'Message'}</div>
              </div>
              {image && (
                <img src={image} alt="" className="w-12 h-12 rounded object-cover shrink-0" />
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <Button onClick={send} disabled={sending || subCount === 0}>
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Sending…
              </>
            ) : (
              <>
                <Send className="w-4 h-4" /> Send to {subCount} subscribers
              </>
            )}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="font-heading text-lg font-bold mb-3">Recent campaigns</h2>
        {campaigns.length === 0 ? (
          <p className="text-sm text-muted-foreground">No campaigns yet.</p>
        ) : (
          <div className="space-y-2">
            {campaigns.map((c) => (
              <div
                key={c.id}
                className="flex items-start gap-3 p-3 rounded-lg border hover:bg-muted/30 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm truncate">{c.title}</div>
                  <div className="text-xs text-muted-foreground line-clamp-1">{c.body}</div>
                  <div className="text-[11px] text-muted-foreground mt-1">
                    {new Date(c.created_at).toLocaleString()} · Sent {c.sent_count} / {c.total_targets}
                    {c.failed_count > 0 && ` · ${c.failed_count} failed`}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => resend(c)} disabled={sending}>
                  Resend
                </Button>
                <Button size="icon" variant="ghost" onClick={() => remove(c.id)}>
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

export default PushNotificationsPage;
