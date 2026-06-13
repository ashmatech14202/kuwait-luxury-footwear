import { useEffect } from 'react';
import { useVisitorTracking } from '@/hooks/useVisitorTracking';
import { captureAttribution } from '@/lib/attribution';

const VisitorTracker = () => {
  useEffect(() => {
    captureAttribution();
  }, []);
  useVisitorTracking();
  return null;
};

export default VisitorTracker;
