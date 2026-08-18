import { supabase } from '@/integrations/supabase/client';

export const VAPID_PUBLIC_KEY =
  'BOZWG2zWLgBx0Zzo8ES7QBo4MDDTy9XPlKnPdTKP2ERX_mjP7DtqbcMlepVwGLGhkn7SdYaipMz1JOJIFFXX9bk';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function pushPermission(): NotificationPermission {
  if (!pushSupported()) return 'denied';
  return Notification.permission;
}

async function registerSW(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/sw.js');
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

function getDeviceType(): string {
  const w = window.innerWidth;
  if (w < 768) return 'Mobile';
  if (w < 1024) return 'Tablet';
  return 'Desktop';
}

export async function subscribeToPush(): Promise<boolean> {
  if (!pushSupported()) return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;

  const reg = await registerSW();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const keyBytes = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes.buffer.slice(keyBytes.byteOffset, keyBytes.byteOffset + keyBytes.byteLength) as ArrayBuffer,
    });
  }

  const json: any = sub.toJSON();
  const payload = {
    endpoint: json.endpoint,
    p256dh: json.keys?.p256dh,
    auth: json.keys?.auth,
    user_agent: navigator.userAgent,
    device_type: getDeviceType(),
    language: navigator.language || 'en',
    visitor_id: localStorage.getItem('v_id'),
    is_active: true,
    last_seen_at: new Date().toISOString(),
  };

  // Insert only — visitors cannot modify existing rows (RLS). Duplicate
  // endpoints are ignored; the server prunes dead endpoints on send.
  await (supabase.from('push_subscriptions') as any).insert(payload);

  localStorage.setItem('push_subscribed', '1');
  return true;
}

export async function unsubscribeFromPush(): Promise<void> {
  if (!pushSupported()) return;
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    // Unsubscribing at the browser level invalidates the endpoint; the
    // server deactivates it automatically on the next failed delivery.
    await sub.unsubscribe();
  }
  localStorage.removeItem('push_subscribed');
}
