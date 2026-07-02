// Capture and persist UTM / Facebook attribution parameters
const STORAGE_KEY = 'srk_attribution';

export interface AttributionData {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  fbclid?: string | null;
  referrer?: string | null;
}

/**
 * Reads UTM params and fbclid from current URL and stores them.
 * Call this once on app mount / page load.
 */
export function captureAttribution(): AttributionData {
  const params = new URLSearchParams(window.location.search);
  const data: AttributionData = {
    utm_source: params.get('utm_source') || undefined,
    utm_medium: params.get('utm_medium') || undefined,
    utm_campaign: params.get('utm_campaign') || undefined,
    fbclid: params.get('fbclid') || undefined,
    referrer: document.referrer || undefined,
  };

  const existing = getAttribution();
  const merged: AttributionData = {
    utm_source: data.utm_source || existing?.utm_source || undefined,
    utm_medium: data.utm_medium || existing?.utm_medium || undefined,
    utm_campaign: data.utm_campaign || existing?.utm_campaign || undefined,
    fbclid: data.fbclid || existing?.fbclid || undefined,
    referrer: data.referrer || existing?.referrer || undefined,
  };

  // Only overwrite if we have new data
  if (data.utm_source || data.fbclid) {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  }

  return merged;
}

export function getAttribution(): AttributionData | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAttribution() {
  sessionStorage.removeItem(STORAGE_KEY);
}

/**
 * Returns a human-readable source label for display in admin.
 */
export function getSourceLabel(data: AttributionData | null): string | null {
  if (!data) return null;
  const src = (data.utm_source || '').toLowerCase();
  const ref = (data.referrer || '').toLowerCase();
  if (src.includes('facebook') || src.includes('fb') || data.fbclid || ref.includes('facebook.com') || ref.includes('fb.com')) return 'Facebook';
  if (src.includes('instagram') || ref.includes('instagram.com')) return 'Instagram';
  if (src.includes('tiktok') || ref.includes('tiktok.com')) return 'TikTok';
  if (src.includes('google') || ref.includes('google.')) return 'Google';
  if (src.includes('snapchat') || ref.includes('snapchat.com')) return 'Snapchat';
  if (data.utm_source) return data.utm_source;
  if (data.referrer) {
    try {
      const url = new URL(data.referrer);
      if (url.hostname && !url.hostname.includes(window.location.host)) return url.hostname.replace(/^www\./, '');
    } catch { /* ignore */ }
  }
  return 'Direct';
}
