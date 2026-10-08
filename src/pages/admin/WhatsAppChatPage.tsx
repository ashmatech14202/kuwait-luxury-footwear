import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows, fetchAllRowsChunked } from '@/lib/fetch-all';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import {
  Send, Image as ImageIcon, Mic, Square, Search, Check, CheckCheck,
  AlertCircle, MessageSquare, RefreshCw, Paperclip, ArrowLeft, Sparkles, X,
  MoreVertical, Pencil, Trash2, Sun, Moon, Tag,
} from 'lucide-react';

const CONVO_LABELS: { key: string; name: string; color: string; bg: string; ring: string }[] = [
  { key: 'will_buy', name: 'Will Buy', color: 'text-emerald-800', bg: 'bg-emerald-100', ring: 'ring-emerald-300' },
  { key: 'hot_lead', name: 'Hot Lead', color: 'text-red-800', bg: 'bg-red-100', ring: 'ring-red-300' },
  { key: 'follow_up', name: 'Follow Up', color: 'text-amber-800', bg: 'bg-amber-100', ring: 'ring-amber-300' },
  { key: 'interested', name: 'Interested', color: 'text-blue-800', bg: 'bg-blue-100', ring: 'ring-blue-300' },
  { key: 'ordered', name: 'Ordered', color: 'text-violet-800', bg: 'bg-violet-100', ring: 'ring-violet-300' },
  { key: 'not_interested', name: 'Not Interested', color: 'text-gray-700', bg: 'bg-gray-200', ring: 'ring-gray-300' },
];
const labelByKey = (k?: string | null) => CONVO_LABELS.find(l => l.key === k) || null;
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
} from '@/components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from '@/components/ui/dialog';
import { sendViaCloudAPI, sanitizeWaPhone } from '@/lib/whatsapp-send';
import { useIsMobile } from '@/hooks/use-mobile';

type Conversation = {
  id: string;
  phone: string;
  customer_name: string | null;
  last_message_at: string;
  last_message_preview: string | null;
  last_direction: string | null;
  unread_count: number;
  source: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  fbclid: string | null;
  auto_reply_disabled?: boolean | null;
  label?: string | null;
  channel?: string | null;
  contact_phone?: string | null;
};

type Message = {
  id: string;
  conversation_id: string;
  phone: string;
  direction: 'inbound' | 'outbound';
  message_type: string;
  body: string | null;
  media_url: string | null;
  media_path: string | null;
  media_mime: string | null;
  status: string;
  error: string | null;
  created_at: string;
  sent_by: string | null;
};

type OutboundStatusRow = {
  conversation_id: string;
  status: string | null;
};

type VoiceRecorderState = {
  stream: MediaStream;
  context: AudioContext;
  source: MediaStreamAudioSourceNode;
  processor: ScriptProcessorNode;
  chunks: Int16Array[];
  sampleRate: number;
};

const StatusIcon = ({ status }: { status: string }) => {
  const baseClass = 'w-4 h-4 stroke-[3] shrink-0';
  const textClass = 'text-[10px] font-bold leading-none';

  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-0.5 text-red-300" title="Failed">
        <AlertCircle className={baseClass} />
        <span className={textClass}>Failed</span>
      </span>
    );
  }

  if (status === 'read') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-1.5 py-0.5 text-sky-700 shadow-sm ring-1 ring-sky-300" title="Seen">
        <CheckCheck className={baseClass} />
        <span className={textClass}>Seen</span>
      </span>
    );
  }

  if (status === 'delivered') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-1.5 py-0.5 text-green-800 shadow-sm ring-1 ring-white/70" title="Delivered but not seen">
        <CheckCheck className={baseClass} />
        <span className={textClass}>Unseen</span>
      </span>
    );
  }

  if (status === 'sent') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-1.5 py-0.5 text-green-800 shadow-sm ring-1 ring-white/60" title="Sent">
        <Check className={baseClass} />
        <span className={textClass}>Sent</span>
      </span>
    );
  }

  return null;
};

const ConversationStatusPill = ({ status }: { status?: string | null }) => {
  if (status === 'read') {
    return <span className="font-body text-[10px] font-bold text-sky-600 shrink-0">✓✓ Seen</span>;
  }
  if (status === 'delivered') {
    return <span className="font-body text-[10px] font-bold text-green-700 shrink-0">✓✓ Unseen</span>;
  }
  if (status === 'failed') {
    return <span className="font-body text-[10px] font-bold text-red-600 shrink-0">⚠ Failed</span>;
  }
  if (status === 'sent') {
    return <span className="font-body text-[10px] font-bold text-muted-foreground shrink-0">✓ Sent</span>;
  }
  return null;
};

const MediaBubble = ({ msg, signedUrl }: { msg: Message; signedUrl: string | null }) => {
  const url = signedUrl || msg.media_url;
  if (!url) return <p className="italic text-xs opacity-70">[media unavailable]</p>;
  const t = msg.message_type;
  if (t === 'image') {
    return <img src={url} alt="" className="rounded max-w-[260px] max-h-[300px] object-contain" />;
  }
  if (t === 'audio' || t === 'voice') {
    return <audio src={url} controls className="max-w-[260px]" />;
  }
  if (t === 'video') {
    return <video src={url} controls className="rounded max-w-[260px]" />;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="underline text-xs">
      Open {t} →
    </a>
  );
};

const WhatsAppChatPage = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<string>('all'); // 'all' | 'unseen' | label key
  const [newPhone, setNewPhone] = useState('');
  const [cloudEnabled, setCloudEnabled] = useState<boolean | null>(null);
  const [conversationStatuses, setConversationStatuses] = useState<Record<string, string>>({});
  const [unseenMessageIds, setUnseenMessageIds] = useState<Set<string>>(new Set());
  const [adminNames, setAdminNames] = useState<Record<string, string>>({});
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem('wa_chat_theme') : null;
    return stored === 'dark' ? 'dark' : 'light';
  });
  const toggleTheme = () => {
    setTheme(t => {
      const next = t === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('wa_chat_theme', next); } catch {}
      return next;
    });
  };
  const isMobile = useIsMobile();

  // recording (MP3 — WhatsApp accepts audio/mpeg)
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<VoiceRecorderState | null>(null);

  // AI suggested replies
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<{ english: string; bangla: string; arabic: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const autoResizeTextarea = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const newHeight = Math.min(el.scrollHeight, 128); // max-h-32 = 128px
    el.style.height = Math.max(newHeight, 40) + 'px';
  };

  useEffect(() => {
    supabase.from('site_settings').select('whatsapp_cloud_enabled').limit(1).maybeSingle()
      .then(({ data }) => setCloudEnabled(!!data?.whatsapp_cloud_enabled));
  }, []);

  // load conversations + realtime
  const fetchConversations = async () => {
    let rows: Conversation[] = [];
    try {
      rows = await fetchAllRows<Conversation>((from, to) =>
        supabase
          .from('whatsapp_conversations')
          .select('id, phone, customer_name, last_message_at, last_message_preview, last_direction, unread_count, source, utm_source, utm_medium, utm_campaign, fbclid, auto_reply_disabled, label, channel, contact_phone')
          .eq('archived', false)
          .order('last_message_at', { ascending: false })
          .range(from, to)
      , { maxRows: 50000 });
    } catch (e: any) { toast.error(e?.message || 'Failed to load chats'); return; }
    setConversations(rows);

    const outboundIds = rows.filter(c => c.last_direction === 'outbound').map(c => c.id);
    if (outboundIds.length === 0) { setConversationStatuses({}); return; }
    const statusData = await fetchAllRowsChunked<OutboundStatusRow>(outboundIds, (chunk, from, to) =>
      supabase
        .from('whatsapp_messages')
        .select('conversation_id,status,created_at')
        .in('conversation_id', chunk)
        .eq('direction', 'outbound')
        .order('created_at', { ascending: false })
        .range(from, to)
    , { chunkSize: 100 }).catch(() => [] as OutboundStatusRow[]);
    const next: Record<string, string> = {};
    (statusData || []).forEach((row) => {
      if (row.conversation_id && !next[row.conversation_id]) next[row.conversation_id] = row.status || 'sent';
    });
    setConversationStatuses(next);
  };

  useEffect(() => {
    fetchConversations();
    const channel = supabase
      .channel('wa-convos')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'whatsapp_conversations' },
        () => fetchConversations())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // load messages for active convo + realtime
  useEffect(() => {
    if (!activeId) { setMessages([]); setUnseenMessageIds(new Set()); return; }
    let cancelled = false;
    (async () => {
      const convo = conversations.find(c => c.id === activeId);
      const unreadCount = convo?.unread_count || 0;
      const data = await fetchAllRows<Message>((from, to) =>
        supabase
          .from('whatsapp_messages')
          .select('*')
          .eq('conversation_id', activeId)
          .order('created_at', { ascending: true })
          .range(from, to)
      , { maxRows: 20000 }).catch(() => null);
      if (!cancelled && data) {
        const loadedMessages = data;
        setMessages(loadedMessages);
        // mark the last N inbound messages as unseen (N = unread_count)
        if (unreadCount > 0) {
          const inboundIds = loadedMessages
            .filter(m => m.direction === 'inbound')
            .slice(-unreadCount)
            .map(m => m.id);
          setUnseenMessageIds(new Set(inboundIds));
        } else {
          setUnseenMessageIds(new Set());
        }
        // mark read
        await supabase.from('whatsapp_conversations').update({ unread_count: 0 }).eq('id', activeId);
      }
    })();
    const channel = supabase
      .channel(`wa-msgs-${activeId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'whatsapp_messages', filter: `conversation_id=eq.${activeId}` },
        (payload) => {
          setMessages((prev) => {
            if (payload.eventType === 'INSERT') {
              const m = payload.new as Message;
              if (prev.some(p => p.id === m.id)) return prev;
              // realtime inbound messages are unseen
              if (m.direction === 'inbound') {
                setUnseenMessageIds(ids => new Set([...ids, m.id]));
              }
              return [...prev, m];
            }
            if (payload.eventType === 'UPDATE') {
              return prev.map(p => p.id === (payload.new as Message).id ? (payload.new as Message) : p);
            }
            if (payload.eventType === 'DELETE') {
              return prev.filter(p => p.id !== (payload.old as Message).id);
            }
            return prev;
          });
        })
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [activeId, conversations]);

  // sign media URLs for current messages
  useEffect(() => {
    const paths = messages.filter(m => m.media_path && !signedUrls[m.media_path]).map(m => m.media_path!);
    if (paths.length === 0) return;
    (async () => {
      const { data } = await supabase.storage.from('whatsapp-media').createSignedUrls(paths, 3600);
      if (data) {
        const next: Record<string, string> = {};
        data.forEach((row: any) => { if (row.path && row.signedUrl) next[row.path] = row.signedUrl; });
        setSignedUrls(prev => ({ ...prev, ...next }));
      }
    })();
  }, [messages]);

  // resolve admin display names for sent_by user ids
  useEffect(() => {
    const ids = Array.from(new Set(
      messages.filter(m => m.direction === 'outbound' && m.sent_by).map(m => m.sent_by as string),
    )).filter(id => !(id in adminNames));
    if (ids.length === 0) return;
    (async () => {
      const { data, error } = await supabase.rpc('get_admin_display_names', { _ids: ids });
      if (error || !data) return;
      const next: Record<string, string> = {};
      (data as Array<{ user_id: string; display_name: string | null; email: string | null }>).forEach(r => {
        next[r.user_id] = r.display_name || r.email || 'Admin';
      });
      setAdminNames(prev => ({ ...prev, ...next }));
    })();
  }, [messages, adminNames]);

  // autoscroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, activeId]);

  // auto-resize textarea when text changes
  useEffect(() => {
    autoResizeTextarea();
  }, [text]);

  const active = useMemo(() => conversations.find(c => c.id === activeId) || null, [conversations, activeId]);

  const filteredConvos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter(c => {
      if (filter === 'unseen' && (c.unread_count || 0) <= 0) return false;
      if (filter !== 'all' && filter !== 'unseen' && c.label !== filter) return false;
      if (q && !((c.phone || '').includes(q) || (c.customer_name || '').toLowerCase().includes(q))) return false;
      return true;
    });
  }, [conversations, search, filter]);

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: conversations.length, unseen: 0 };
    for (const l of CONVO_LABELS) out[l.key] = 0;
    for (const c of conversations) {
      if ((c.unread_count || 0) > 0) out.unseen += 1;
      if (c.label && out[c.label] !== undefined) out[c.label] += 1;
    }
    return out;
  }, [conversations]);

  const setConvoLabel = async (id: string, key: string | null) => {
    const prev = conversations;
    setConversations(p => p.map(c => c.id === id ? { ...c, label: key } : c));
    const { error } = await supabase.from('whatsapp_conversations').update({ label: key }).eq('id', id);
    if (error) { setConversations(prev); toast.error(error.message); return; }
    toast.success(key ? `Labeled "${labelByKey(key)?.name}"` : 'Label removed');
  };

  const send = async () => {
    if (!active || !text.trim()) return;
    setSending(true);
    if (active.channel === 'web') {
      const body = text.trim();
      const { data: u } = await supabase.auth.getUser();
      const now = new Date().toISOString();
      const { error } = await supabase.from('whatsapp_messages').insert({
        conversation_id: active.id, phone: active.phone, direction: 'outbound',
        message_type: 'text', body, status: 'sent', sent_by: u.user?.id ?? null,
      });
      if (!error) {
        await supabase.from('whatsapp_conversations').update({
          last_message_at: now, last_message_preview: body.slice(0, 120), last_direction: 'outbound',
        }).eq('id', active.id);
      }
      setSending(false);
      if (error) { toast.error(error.message); return; }
      setText('');
      return;
    }
    const res = await sendViaCloudAPI({
      phone: active.phone, text: text.trim(), customerName: active.customer_name || undefined,
    });
    setSending(false);
    if (!res.ok) { toast.error(res.error || 'Send failed'); return; }
    setText('');
  };

  const lastInbound = useMemo(
    () => [...messages].reverse().find(m => m.direction === 'inbound' && (!!m.body || !!(m as any).media_url)),
    [messages],
  );

  // reset suggestions when switching conversation
  useEffect(() => { setSuggestions(null); }, [activeId]);

  const suggestReply = async () => {
    if (!lastInbound) { toast.error('No customer message to reply to'); return; }
    setSuggesting(true);
    try {
      const history = messages
        .filter(m => !!m.body || !!(m as any).media_url)
        .slice(-30)
        .map(m => ({
          direction: m.direction as 'inbound' | 'outbound',
          body: (m.body as string) || '',
          imageUrl: ((m as any).media_mime?.startsWith?.('image/') ? (m as any).media_url : undefined) || undefined,
        }));
      const lastImageUrls = messages
        .filter(m => m.direction === 'inbound' && (m as any).media_mime?.startsWith?.('image/') && (m as any).media_url)
        .slice(-3)
        .map(m => (m as any).media_url as string);
      const { data, error } = await supabase.functions.invoke('generate-reply', {
        body: {
          customerMessage: lastInbound.body || '(customer sent an image)',
          tone: 'friendly',
          context: active?.customer_name ? `Customer name: ${active.customer_name}` : undefined,
          customerPhone: active?.phone,
          history,
          imageUrls: lastImageUrls,
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setSuggestions({
        english: (data as any).english || '',
        bangla: (data as any).bangla || '',
        arabic: (data as any).arabic || '',
      });
    } catch (e: any) {
      toast.error('AI suggest failed: ' + (e?.message || 'unknown'));
    } finally {
      setSuggesting(false);
    }
  };

  const sendMedia = async (file: File, type: 'image' | 'audio' | 'video' | 'document' | 'voice', captionOverride?: string | null): Promise<boolean> => {
    if (!active) return false;
    if (active.channel === 'web') { toast.error('Website chat-e shudhu text pathano jabe'); return false; }
    return await new Promise<boolean>((resolve) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = reader.result as string;
        const caption = captionOverride !== undefined
          ? (captionOverride || undefined)
          : (type === 'image' || type === 'video' || type === 'document' ? text.trim() || undefined : undefined);
        const res = await sendViaCloudAPI({
          phone: active.phone,
          customerName: active.customer_name || undefined,
          type,
          mediaDataUrl: dataUrl,
          mediaMime: file.type,
          caption,
          filename: type === 'document' ? file.name : undefined,
        });
        if (!res.ok) { toast.error(res.error || 'Send failed'); resolve(false); return; }
        resolve(true);
      };
      reader.readAsDataURL(file);
    });
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setSending(true);
    const sharedCaption = text.trim();
    let sentAny = false;
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const type: any = f.type.startsWith('image/') ? 'image'
        : f.type.startsWith('video/') ? 'video'
        : f.type.startsWith('audio/') ? 'audio'
        : 'document';
      // Only attach caption to the first item to avoid repetition
      const cap = i === 0 ? sharedCaption : '';
      const ok = await sendMedia(f, type, cap);
      if (ok) sentAny = true;
    }
    setSending(false);
    if (sentAny) setText('');
    if (files.length > 1) toast.success(`Sent ${files.length} files`);
  };

  const startRecording = async () => {
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    try {
      const AudioContextCtor = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextCtor) throw new Error('Audio recording is not supported in this browser');

      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      context = new AudioContextCtor();
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const chunks: Int16Array[] = [];

      processor.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        const pcm = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
          const sample = Math.max(-1, Math.min(1, input[i]));
          pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
        }
        chunks.push(pcm);
      };

      source.connect(processor);
      processor.connect(context.destination);
      recorderRef.current = { stream, context, source, processor, chunks, sampleRate: context.sampleRate };
      setRecording(true);
    } catch (e: any) {
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== 'closed') await context.close();
      toast.error('Microphone error: ' + (e?.message || 'unknown'));
    }
  };

  const stopRecording = async () => {
    const recorder = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    if (!recorder) return;

    recorder.processor.onaudioprocess = null;
    recorder.source.disconnect();
    recorder.processor.disconnect();
    recorder.stream.getTracks().forEach((track) => track.stop());
    if (recorder.context.state !== 'closed') await recorder.context.close();

    try {
      if (recorder.chunks.length === 0) throw new Error('No audio captured');
      const lamejs = await import('@breezystack/lamejs');
      const Mp3Encoder = (lamejs as any).Mp3Encoder || (lamejs as any).default?.Mp3Encoder;
      if (!Mp3Encoder) throw new Error('MP3 encoder not loaded');

      const encoder = new Mp3Encoder(1, recorder.sampleRate, 96);
      const mp3Chunks: BlobPart[] = [];
      recorder.chunks.forEach((chunk) => {
        const encoded = encoder.encodeBuffer(chunk);
        if (encoded.length > 0) mp3Chunks.push(new Uint8Array(encoded));
      });
      const flushed = encoder.flush();
      if (flushed.length > 0) mp3Chunks.push(new Uint8Array(flushed));

      const blob = new Blob(mp3Chunks, { type: 'audio/mpeg' });
      const file = new File([blob], `voice-${Date.now()}.mp3`, { type: 'audio/mpeg' });
      sendMedia(file, 'voice');
    } catch (e: any) {
      toast.error('Recording failed: ' + (e?.message || 'unknown'));
    }
  };

  const startConversation = async () => {
    const p = sanitizeWaPhone(newPhone);
    if (!p) { toast.error('Enter phone with country code'); return; }
    const { data: existing } = await supabase
      .from('whatsapp_conversations').select('*').eq('phone', p).maybeSingle();
    if (existing) { setActiveId(existing.id); setNewPhone(''); return; }
    const { data, error } = await supabase
      .from('whatsapp_conversations').insert({ phone: p }).select('*').single();
    if (error) { toast.error(error.message); return; }
    await fetchConversations();
    setActiveId(data.id);
    setNewPhone('');
  };

  // Edit / Delete message
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const openEdit = (m: Message) => {
    setEditingMsg(m);
    setEditText(m.body || '');
  };

  const saveEdit = async () => {
    if (!editingMsg) return;
    const newBody = editText.trim();
    if (!newBody) { toast.error('Message cannot be empty'); return; }
    setSavingEdit(true);
    const { error } = await supabase
      .from('whatsapp_messages')
      .update({ body: newBody })
      .eq('id', editingMsg.id);
    setSavingEdit(false);
    if (error) { toast.error(error.message); return; }
    setMessages(prev => prev.map(x => x.id === editingMsg.id ? { ...x, body: newBody } : x));
    toast.success('Message edited (admin view). Note: WhatsApp does not allow editing the message already delivered to the customer.');
    setEditingMsg(null);
  };

  const deleteForEveryone = async (m: Message) => {
    if (!confirm('Delete this message for everyone? It will be removed from your admin chat.\n\nNote: WhatsApp Cloud API cannot remove the message from the customer\'s phone.')) return;
    const { error } = await supabase
      .from('whatsapp_messages')
      .delete()
      .eq('id', m.id);
    if (error) { toast.error(error.message); return; }
    setMessages(prev => prev.filter(x => x.id !== m.id));
    toast.success('Message deleted');
  };


  if (cloudEnabled === false) {
    return (
      <div className="max-w-2xl">
        <h1 className="font-heading text-2xl md:text-3xl font-bold uppercase tracking-wider text-foreground mb-2">
          WhatsApp Chat
        </h1>
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-5 mt-4">
          <p className="font-body text-sm font-semibold mb-2">WhatsApp Cloud API is not enabled.</p>
          <p className="font-body text-sm">
            Go to <b>Settings → WhatsApp Cloud API</b> and add your Phone Number ID, Access Token, Verify Token, then turn the feature on.
            After saving, configure the webhook in Meta Developer Console using the URL shown there.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
    <style>{`
      .wa-theme-dark {
        --background: 220 18% 8%;
        --foreground: 210 20% 98%;
        --card: 220 18% 11%;
        --card-foreground: 210 20% 98%;
        --popover: 220 18% 13%;
        --popover-foreground: 210 20% 98%;
        --primary: 142 70% 48%;
        --primary-foreground: 0 0% 100%;
        --secondary: 220 14% 16%;
        --secondary-foreground: 210 20% 98%;
        --muted: 220 14% 16%;
        --muted-foreground: 220 12% 78%;
        --accent: 142 70% 48%;
        --accent-foreground: 0 0% 100%;
        --border: 220 14% 24%;
        --input: 220 14% 24%;
        --ring: 142 70% 48%;
        color: hsl(var(--foreground));
        background-color: hsl(var(--background));
      }
      /* Light-tinted utility surfaces → dark equivalents */
      .wa-theme-dark .bg-blue-100 { background-color: rgb(30 58 138 / 0.6) !important; }
      .wa-theme-dark .text-blue-700 { color: rgb(147 197 253) !important; }
      .wa-theme-dark .bg-amber-50 { background-color: rgb(120 53 15 / 0.4) !important; }
      .wa-theme-dark .border-amber-200 { border-color: rgb(180 83 9 / 0.6) !important; }
      .wa-theme-dark .text-amber-900 { color: rgb(252 211 77) !important; }
      .wa-theme-dark .bg-emerald-100 { background-color: rgb(6 78 59 / 0.7) !important; }
      .wa-theme-dark .text-emerald-800 { color: rgb(110 231 183) !important; }
      .wa-theme-dark .bg-sky-100 { background-color: rgb(12 74 110 / 0.7) !important; }
      .wa-theme-dark .text-sky-700,
      .wa-theme-dark .text-sky-600 { color: rgb(125 211 252) !important; }
      .wa-theme-dark .ring-sky-300 { --tw-ring-color: rgb(56 189 248 / 0.5) !important; }
      .wa-theme-dark .text-green-700,
      .wa-theme-dark .text-green-800 { color: rgb(134 239 172) !important; }
      .wa-theme-dark .ring-green-100 { --tw-ring-color: rgb(34 197 94 / 0.3) !important; }
      .wa-theme-dark .bg-white\\/95,
      .wa-theme-dark .bg-white\\/90 { background-color: rgb(255 255 255 / 0.15) !important; }
      .wa-theme-dark .ring-white\\/70,
      .wa-theme-dark .ring-white\\/60 { --tw-ring-color: rgb(255 255 255 / 0.3) !important; }
      .wa-theme-dark .text-red-600 { color: rgb(252 165 165) !important; }
      .wa-theme-dark .text-red-300 { color: rgb(254 202 202) !important; }
      /* Main chat area background slightly lighter than bubbles for separation */
      .wa-theme-dark .bg-secondary\\/20 { background-color: hsl(220 18% 6%) !important; }
      .wa-theme-dark .bg-secondary\\/40,
      .wa-theme-dark .bg-secondary\\/50 { background-color: hsl(220 14% 14%) !important; }
      .wa-theme-dark .bg-background\\/50 { background-color: hsl(220 18% 9% / 0.8) !important; }
    `}</style>
    <div className={theme === 'dark' ? 'wa-theme-dark' : ''}>
    <div className="h-[calc(100vh-7rem)] md:h-[calc(100vh-7rem)] h-[calc(100dvh-4rem)] flex bg-card md:border border-border md:rounded-lg overflow-hidden -mx-3 md:mx-0">
      {/* Sidebar */}
      <aside className={`${isMobile ? (active ? 'hidden' : 'flex w-full') : 'flex w-72'} border-r border-border flex-col bg-background`}>
        <div className="p-3 border-b border-border space-y-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            <h2 className="font-heading text-sm font-bold uppercase tracking-wider">Conversations</h2>
            <button onClick={toggleTheme} className="ml-auto text-muted-foreground hover:text-foreground" title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button onClick={fetchConversations} className="text-muted-foreground hover:text-foreground">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search…" className="pl-7 h-8 text-sm" />
          </div>
          <div className="flex gap-1">
            <Input value={newPhone} onChange={e => setNewPhone(e.target.value)}
              placeholder="+965…" className="h-8 text-sm" />
            <Button size="sm" variant="outline" onClick={startConversation} className="h-8 px-2 text-xs">New</Button>
          </div>
        </div>
        <div className="px-2 pt-2 pb-1 border-b border-border flex flex-wrap gap-1 bg-background">
          {([
            { key: 'all', name: `All (${counts.all})`, cls: 'bg-foreground/10 text-foreground' },
            { key: 'unseen', name: `Unseen (${counts.unseen})`, cls: 'bg-green-600 text-white' },
            ...CONVO_LABELS.map(l => ({ key: l.key, name: `${l.name} (${counts[l.key] || 0})`, cls: `${l.bg} ${l.color}` })),
          ]).map(t => (
            <button
              key={t.key}
              onClick={() => setFilter(t.key)}
              className={`text-[11px] font-bold px-2 py-1 rounded-full transition ring-1 ring-transparent ${
                filter === t.key ? `${t.cls} ring-current` : 'bg-muted text-muted-foreground hover:bg-muted/70'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <ScrollArea className="flex-1">
          {filteredConvos.length === 0 ? (
            <p className="p-6 text-center text-xs text-muted-foreground">No conversations yet</p>
          ) : filteredConvos.map(c => {
            const hasUnread = c.unread_count > 0;
            return (
            <button key={c.id} onClick={() => setActiveId(c.id)}
              className={`w-full text-left px-3 py-3 border-b border-border/50 transition-colors ${
                activeId === c.id ? 'bg-primary/5 border-l-2 border-l-primary' : 'hover:bg-muted/50'
              }`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`font-body text-base truncate ${hasUnread ? 'font-extrabold text-foreground' : 'font-bold text-foreground'}`}>
                    {c.customer_name || (c.channel === 'web' ? `+${c.contact_phone || ''}` : `+${c.phone}`)}
                  </span>
                  {c.channel === 'web' && (
                    <span className="inline-flex items-center rounded bg-primary/10 text-primary text-[10px] font-bold px-1.5 py-0.5 shrink-0">🌐 Web</span>
                  )}
                  {c.source && c.channel !== 'web' && (
                    <span className="inline-flex items-center rounded bg-blue-100 text-blue-700 text-[10px] font-bold px-1.5 py-0.5 shrink-0">
                      {c.source}
                    </span>
                  )}
                  {(() => { const l = labelByKey(c.label); return l ? (
                    <span className={`inline-flex items-center gap-1 rounded ${l.bg} ${l.color} text-[10px] font-bold px-1.5 py-0.5 shrink-0`}>
                      <Tag className="w-2.5 h-2.5" />{l.name}
                    </span>
                  ) : null; })()}
                </div>
                <span className={`font-body text-xs shrink-0 ${hasUnread ? 'text-green-700 font-bold' : 'text-muted-foreground font-semibold'}`}>
                  {new Date(c.last_message_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {c.customer_name && <p className="font-body text-sm font-semibold text-muted-foreground">+{c.phone}</p>}
              <div className="flex items-end justify-between gap-2 mt-1">
                <div className="flex items-center gap-1 min-w-0 flex-1">
                  {c.last_direction === 'outbound' && <ConversationStatusPill status={conversationStatuses[c.id]} />}
                  <p className={`font-body truncate ${hasUnread ? 'text-base text-green-700 font-extrabold' : 'text-sm text-muted-foreground font-medium'}`}>
                    {hasUnread ? `${c.unread_count} new · ` : ''}{c.last_direction === 'outbound' && '↗ '}{c.last_message_preview || '—'}
                  </p>
                </div>
                {hasUnread && (
                  <span className="bg-green-600 text-white rounded-full text-xs font-bold px-2.5 py-1 min-w-[24px] text-center shrink-0 shadow-md ring-2 ring-green-100">
                    {c.unread_count}
                  </span>
                )}
              </div>
            </button>
            );
          })}
        </ScrollArea>
      </aside>

      {/* Main */}
      <main className={`${isMobile ? (active ? 'flex w-full' : 'hidden') : 'flex flex-1'} flex-col bg-secondary/20`}>
        {!active ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-muted-foreground">Select a conversation</p>
          </div>
        ) : (
          <>
            <div className="px-3 md:px-4 py-2.5 md:py-3 border-b border-border bg-background flex items-center gap-2 md:gap-3">
              {isMobile && (
                <button onClick={() => setActiveId(null)} className="p-1 -ml-1 text-muted-foreground hover:text-foreground">
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}
              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shrink-0">
                {(active.customer_name || active.phone)[0]?.toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-body text-sm font-semibold truncate">{active.customer_name || `+${active.phone}`}</p>
                  {active.source && (
                    <span className="inline-flex items-center rounded-full bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-0.5 shrink-0">
                      {active.source}
                    </span>
                  )}
                </div>
                <p className="font-body text-xs text-muted-foreground truncate">
                  {active.channel === 'web' ? (
                    <>🌐 Website chat{active.contact_phone ? ` · +${active.contact_phone}` : ''}</>
                  ) : <>+{active.phone}</>}
                  {(() => {
                    const lastOut = [...messages].reverse().find(m => m.direction === 'outbound' && m.sent_by);
                    const handler = lastOut?.sent_by ? adminNames[lastOut.sent_by] : null;
                    return handler ? (
                      <span className="ml-2 inline-flex items-center rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 align-middle">
                        👤 Handled by {handler}
                      </span>
                    ) : null;
                  })()}
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!active) return;
                  const next = !active.auto_reply_disabled;
                  const { error } = await supabase
                    .from('whatsapp_conversations')
                    .update({ auto_reply_disabled: next })
                    .eq('id', active.id);
                  if (error) { toast.error(error.message); return; }
                  setConversations(prev => prev.map(c => c.id === active.id ? { ...c, auto_reply_disabled: next } : c));
                  toast.success(next ? 'AI auto-reply OFF for this chat' : 'AI auto-reply ON for this chat');
                }}
                title={active.auto_reply_disabled ? 'AI auto-reply is OFF — click to enable' : 'AI auto-reply is ON — click to disable'}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  active.auto_reply_disabled
                    ? 'border-muted-foreground/30 bg-muted text-muted-foreground hover:bg-muted/70'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <span className={`inline-block w-2 h-2 rounded-full ${active.auto_reply_disabled ? 'bg-muted-foreground' : 'bg-emerald-500'}`} />
                🤖 {active.auto_reply_disabled ? 'AI OFF' : 'AI ON'}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  {(() => { const l = labelByKey(active.label); return (
                    <button
                      type="button"
                      title="Label this conversation"
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        l ? `${l.bg} ${l.color} border-transparent` : 'border-border bg-background text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      <Tag className="w-3 h-3" />
                      {l ? l.name : 'Label'}
                    </button>
                  ); })()}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {CONVO_LABELS.map(l => (
                    <DropdownMenuItem key={l.key} onClick={() => setConvoLabel(active.id, l.key)}>
                      <span className={`inline-block w-2.5 h-2.5 rounded-full mr-2 ${l.bg} ring-1 ${l.ring}`} />
                      {l.name}
                    </DropdownMenuItem>
                  ))}
                  {active.label && (
                    <DropdownMenuItem onClick={() => setConvoLabel(active.id, null)} className="text-red-600">
                      <X className="w-3.5 h-3.5 mr-2" /> Remove label
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto px-3 md:px-4 py-3 md:py-4 space-y-2">
              {messages.length === 0 && (
                <p className="text-center text-xs text-muted-foreground py-10">No messages yet — say hi 👋</p>
              )}
              {messages.map(m => {
                const isOut = m.direction === 'outbound';
                const isUnseen = !isOut && unseenMessageIds.has(m.id);
                return (
                  <div key={m.id} className={`group flex items-center gap-1 ${isOut ? 'justify-end' : 'justify-start'}`}>
                    {isOut && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted text-muted-foreground" aria-label="Message options">
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          {m.body && !m.media_path && !m.media_url && (
                            <DropdownMenuItem onClick={() => openEdit(m)}>
                              <Pencil className="w-4 h-4 mr-2" /> Edit
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => deleteForEveryone(m)} className="text-red-600 focus:text-red-700">
                            <Trash2 className="w-4 h-4 mr-2" /> Delete for everyone
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                    <div className={`max-w-[85%] md:max-w-[75%] rounded-lg px-3 py-2 shadow-sm ${
                      isOut ? 'bg-green-600 text-white' : isUnseen ? 'bg-green-600 border-2 border-green-700 shadow-lg' : 'bg-background border border-border'
                    }`}>
                      {m.media_path || m.media_url ? (
                        <div className="space-y-1.5">
                          <MediaBubble msg={m} signedUrl={m.media_path ? signedUrls[m.media_path] : null} />
                          {m.body && m.body !== `[${m.message_type}]` && (
                            <p className={`whitespace-pre-wrap break-words ${isUnseen ? 'text-white font-bold text-base' : 'text-sm'}`}>{m.body}</p>
                          )}
                        </div>
                      ) : (
                        <p className={`whitespace-pre-wrap break-words ${isUnseen ? 'text-white font-bold text-base' : 'text-sm'}`}>{m.body}</p>
                      )}
                      <div className={`flex items-center gap-1.5 mt-1 justify-end text-[10px] ${
                        isOut ? 'text-white/70' : isUnseen ? 'text-white/90 font-semibold' : 'text-muted-foreground'
                      }`}>
                        {isOut && m.sent_by && adminNames[m.sent_by] && (
                          <span className="mr-auto text-white/90 font-semibold" title="Sent by this admin">
                            ✍ {adminNames[m.sent_by]}
                          </span>
                        )}
                        <span>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {isOut && <StatusIcon status={m.status} />}
                        {isUnseen && <span className="text-white font-bold text-[10px] bg-green-800 px-1.5 py-0.5 rounded-full">New</span>}
                      </div>
                      {m.error && <p className="text-[10px] text-red-300 mt-0.5">⚠ {m.error}</p>}
                    </div>
                    {!isOut && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted text-muted-foreground" aria-label="Message options">
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-48">
                          <DropdownMenuItem onClick={() => deleteForEveryone(m)} className="text-red-600 focus:text-red-700">
                            <Trash2 className="w-4 h-4 mr-2" /> Delete for everyone
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                );
              })}
            </div>

            {/* AI suggested replies */}
            {(lastInbound || suggestions) && (
              <div className="border-t border-border bg-background/50 px-2 md:px-3 py-2">
                <div className="flex items-center gap-2 mb-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={suggestReply}
                    disabled={suggesting || !lastInbound}
                    className="h-7 px-2 text-xs gap-1 border-primary/40 text-primary hover:bg-primary/5"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${suggesting ? 'animate-pulse' : ''}`} />
                    {suggesting ? 'Thinking…' : suggestions ? 'Regenerate' : 'AI Suggest Reply'}
                  </Button>
                  {suggestions && (
                    <button onClick={() => setSuggestions(null)} className="text-muted-foreground hover:text-foreground">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {lastInbound && !suggestions && (
                    <p className="text-[10px] text-muted-foreground truncate flex-1">
                      Reply to: "{lastInbound.body?.slice(0, 60)}{(lastInbound.body?.length || 0) > 60 ? '…' : ''}"
                    </p>
                  )}
                </div>
                {suggestions && (
                  <div className="grid gap-1.5">
                    {([
                      ['English', suggestions.english],
                      ['বাংলা', suggestions.bangla],
                      ['عربي', suggestions.arabic],
                    ] as const).filter(([, v]) => v).map(([label, value]) => (
                      <button
                        key={label}
                        onClick={() => { setText(value); setSuggestions(null); }}
                        className="text-left bg-secondary/50 hover:bg-secondary border border-border rounded-lg px-2.5 py-1.5 group"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">{label}</span>
                          <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100">Click to use</span>
                        </div>
                        <p className="text-xs whitespace-pre-wrap break-words text-foreground">{value}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-border bg-background px-2 md:px-3 py-2 md:py-3">
              <div className="flex items-end gap-1.5 md:gap-2 bg-secondary/40 rounded-2xl p-1.5 border border-border/60 focus-within:border-green-600/50 focus-within:bg-background transition-colors">
                <input ref={fileInputRef} type="file" hidden multiple onChange={onFile}
                  accept="image/*,video/*,audio/*,application/pdf" />
                <Button variant="ghost" size="icon" onClick={() => fileInputRef.current?.click()}
                  disabled={sending} title="Attach"
                  className="rounded-full h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-background shrink-0">
                  <Paperclip className="w-[18px] h-[18px]" />
                </Button>
                {!recording ? (
                  <Button variant="ghost" size="icon" onClick={startRecording} disabled={sending} title="Voice note"
                    className="rounded-full h-9 w-9 text-muted-foreground hover:text-foreground hover:bg-background shrink-0">
                    <Mic className="w-[18px] h-[18px]" />
                  </Button>
                ) : (
                  <Button variant="destructive" size="icon" onClick={stopRecording} title="Stop & send"
                    className="rounded-full h-9 w-9 shrink-0 animate-pulse">
                    <Square className="w-[18px] h-[18px]" />
                  </Button>
                )}
                <Textarea
                  ref={textareaRef}
                  value={text}
                  onChange={e => { setText(e.target.value); autoResizeTextarea(); }}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  placeholder={recording ? '🎤 Recording…' : 'Type a message'}
                  rows={1}
                  className="resize-none min-h-[40px] max-h-32 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 px-2 py-2 text-[15px] leading-snug placeholder:text-muted-foreground/70 overflow-y-auto"
                  style={{ fontFamily: "'Inter', system-ui, sans-serif", height: '40px' }}
                  disabled={sending || recording} />
                <Button onClick={send} disabled={sending || recording || !text.trim()}
                  size="icon"
                  className="bg-green-600 hover:bg-green-700 text-white rounded-full h-10 w-10 shrink-0 shadow-sm disabled:opacity-40">
                  <Send className="w-[18px] h-[18px]" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1.5 px-2">
                ℹ Outside the 24h customer-message window, freeform texts may be blocked by Meta — use an approved template instead.
              </p>
            </div>
          </>
        )}
      </main>
    </div>
    </div>


      <Dialog open={!!editingMsg} onOpenChange={(o) => !o && setEditingMsg(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit message</DialogTitle>
          </DialogHeader>
          <Textarea
            value={editText}
            onChange={e => setEditText(e.target.value)}
            rows={5}
            className="resize-none"
          />
          <p className="text-[11px] text-muted-foreground">
            ⚠ This edits the message in your admin chat history. WhatsApp Cloud API cannot change a message already delivered to the customer.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingMsg(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={savingEdit} className="bg-green-600 hover:bg-green-700 text-white">
              {savingEdit ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default WhatsAppChatPage;
