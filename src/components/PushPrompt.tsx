import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { pushSupported, pushPermission, subscribeToPush } from '@/lib/push-client';

/**
 * Triggers the native browser permission prompt on first eligible visit.
 * - Skips admin routes
 * - Skips if already granted / denied
 * - Waits ~6s after first interaction or page load to avoid being intrusive
 */
const PushPrompt = () => {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname.startsWith('/admin')) return;
    if (!pushSupported()) return;
    if (pushPermission() !== 'default') return;
    if (localStorage.getItem('push_prompted') === '1') return;

    const fire = () => {
      localStorage.setItem('push_prompted', '1');
      subscribeToPush().catch(() => {});
    };

    const t = setTimeout(fire, 6000);
    return () => clearTimeout(t);
  }, [location.pathname]);

  return null;
};

export default PushPrompt;
