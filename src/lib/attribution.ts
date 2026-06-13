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
  if (data.utm_source?.toLowerCase().includes('facebook') || data.utm_source?.toLowerCase().includes('fb') || data.fbclid) {
    return 'Facebook Ads';
  }
  if (data.utm_source?.toLowerCase().includes('instagram')) {
    return 'Instagram Ads';
  }
  if (data.utm_source?.toLowerCase().includes('google')) {
    return 'Google Ads';
  }
  if (data.utm_source) {
    return `Ads: ${data.utm_source}`;
  }
  if (data.referrer && !data.referrer.includes(window.location.host)) {
    try {
      const url = new URL(data.referrer);
      return url.hostname.replace(/^www\./, '');
    } catch {
      return 'External';
    }
  }
  return null;
}
