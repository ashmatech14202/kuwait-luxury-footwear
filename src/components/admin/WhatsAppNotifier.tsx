import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { MessageCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

// Plays a short notification beep via WebAudio (no asset needed).
function playBeep() {
  try {
    const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext);
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur + 0.05);
    };
    // Two-tone "ding"
    playTone(880, 0, 0.18);
    playTone(1320, 0.18, 0.22);
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    // ignore
  }
}

function showBrowserNotification(title: string, body: string) {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/favicon.ico', tag: 'wa-msg' });
    }
  } catch {
    // ignore
  }
}

const WhatsAppNotifier = () => {
  const navigate = useNavigate();
  const mountedAt = useRef<number>(Date.now());

  useEffect(() => {
    // Ask for browser notification permission once.
    try {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    } catch {}

    const channel = supabase
      .channel('admin-wa-messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'whatsapp_messages' },
        async (payload) => {
          const msg: any = payload.new;
          if (!msg || msg.direction !== 'inbound') return;
          // Avoid double-notify on stale events
          const ts = msg.created_at ? new Date(msg.created_at).getTime() : Date.now();
          if (ts < mountedAt.current - 5000) return;

          // Look up customer name
          let name = msg.phone;
          try {
            const { data } = await supabase
              .from('whatsapp_conversations')
              .select('customer_name, phone')
              .eq('id', msg.conversation_id)
              .maybeSingle();
            if (data?.customer_name) name = data.customer_name;
            else if (data?.phone) name = data.phone;
          } catch {}

          const preview =
            (msg.body && String(msg.body).slice(0, 120)) ||
            `[${msg.message_type || 'message'}]`;

          playBeep();
          showBrowserNotification(`New WhatsApp from ${name}`, preview);
          toast(`New WhatsApp from ${name}`, {
            description: preview,
            icon: <MessageCircle className="w-4 h-4 text-green-500" />,
            action: {
              label: 'Open',
              onClick: () => navigate('/admin/whatsapp-chat'),
            },
            duration: 8000,
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [navigate]);

  return null;
};

export default WhatsAppNotifier;
