import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessagesSquare, X, Send, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getAttribution } from '@/lib/attribution';

type Msg = { id: string; direction: 'inbound' | 'outbound'; body: string | null; created_at: string };
const TOKEN_KEY = 'srk_web_chat_token';

const LiveChatWidget = () => {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY));
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unread, setUnread] = useState(0);
  const seenRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const isAdmin = location.pathname.startsWith('/admin');

  const load = async (t: string) => {
    const { data, error } = await supabase.functions.invoke('web-chat', { body: { action: 'list', token: t } });
    if (error || data?.error) {
      if ((error as any)?.context?.status === 404 || data?.error === 'Chat not found') {
        localStorage.removeItem(TOKEN_KEY); setToken(null);
      }
      return;
    }
    const list: Msg[] = data.messages || [];
    setMsgs(list);
    const outCount = list.filter(m => m.direction === 'outbound').length;
    if (open) seenRef.current = outCount;
    else setUnread(Math.max(0, outCount - seenRef.current));
  };

  useEffect(() => {
    if (!token || isAdmin) return;
    load(token);
    const iv = setInterval(() => load(token), open ? 4000 : 15000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, open, isAdmin]);

  useEffect(() => { if (open) { setUnread(0); endRef.current?.scrollIntoView({ behavior: 'smooth' }); } }, [open, msgs.length]);

  if (isAdmin) return null;

  const start = async () => {
    setError('');
    if (!name.trim() || phone.replace(/\D/g, '').length < 8) { setError('Please enter your name and a valid phone number'); return; }
    setBusy(true);
    const attr = getAttribution();
    const fromFb = attr?.utm_source?.toLowerCase().includes('fb') || attr?.utm_source?.toLowerCase().includes('facebook') || !!attr?.fbclid;
    const { data, error } = await supabase.functions.invoke('web-chat', {
      body: { action: 'start', name: name.trim(), phone: phone.trim(), source: fromFb ? 'Facebook Ads' : 'Website Chat' },
    });
    setBusy(false);
    if (error || !data?.token) { setError('Could not start chat. Please try again.'); return; }
    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
  };

  const send = async () => {
    if (!token || !text.trim()) return;
    const body = text.trim();
    setText('');
    setMsgs(prev => [...prev, { id: `tmp-${Date.now()}`, direction: 'inbound', body, created_at: new Date().toISOString() }]);
    const { error } = await supabase.functions.invoke('web-chat', { body: { action: 'send', token, text: body } });
    if (error) setError('Message failed. Please try again.');
    load(token);
  };

  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        aria-label="Chat with us"
        className="fixed bottom-40 right-4 md:bottom-24 md:right-6 z-50 w-14 h-14 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center hover:scale-110 transition-transform"
      >
        {open ? <X className="w-6 h-6" /> : <MessagesSquare className="w-6 h-6" />}
        {!open && unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-destructive text-destructive-foreground text-xs font-bold flex items-center justify-center">{unread}</span>
        )}
      </button>

      {open && (
        <div className="fixed z-50 bottom-56 right-4 md:bottom-40 md:right-6 w-[calc(100vw-2rem)] max-w-sm h-[min(28rem,60vh)] bg-background border border-border rounded-xl shadow-2xl flex flex-col overflow-hidden" dir="ltr">
          <div className="bg-primary text-primary-foreground px-4 py-3">
            <p className="font-heading font-bold uppercase tracking-wider text-sm">SRK Collection</p>
            <p className="font-body text-xs opacity-90">Ask us anything or place your order here</p>
          </div>

          {!token ? (
            <div className="flex-1 p-4 space-y-3 font-body">
              <p className="text-sm text-foreground">Hi! 👋 Please share your details to start chatting.</p>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Your name" maxLength={80}
                className="w-full px-3 py-2 border border-border rounded-md bg-background text-sm text-foreground focus:outline-none focus:border-primary" />
              <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="Phone (e.g. 9xxxxxxx)" inputMode="tel" maxLength={20}
                className="w-full px-3 py-2 border border-border rounded-md bg-background text-sm text-foreground focus:outline-none focus:border-primary" />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <button onClick={start} disabled={busy}
                className="w-full py-2 rounded-md bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Start Chat
              </button>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-muted/40 font-body">
                {msgs.length === 0 && <p className="text-xs text-center text-muted-foreground mt-6">Send us a message — we usually reply within minutes.</p>}
                {msgs.map(m => (
                  <div key={m.id} className={`flex ${m.direction === 'inbound' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] px-3 py-2 rounded-lg text-sm whitespace-pre-wrap break-words ${
                      m.direction === 'inbound' ? 'bg-primary text-primary-foreground' : 'bg-card text-card-foreground border border-border'}`}>
                      {m.body}
                      <div className="text-[10px] opacity-70 mt-0.5 text-right">
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>
              {error && <p className="text-xs text-destructive px-3 pt-1">{error}</p>}
              <div className="p-2 border-t border-border flex gap-2">
                <input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()}
                  placeholder="Type a message…" maxLength={2000}
                  className="flex-1 px-3 py-2 border border-border rounded-md bg-background text-sm text-foreground focus:outline-none focus:border-primary" />
                <button onClick={send} disabled={!text.trim()} aria-label="Send"
                  className="w-10 h-10 rounded-md bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-50">
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
};

export default LiveChatWidget;
