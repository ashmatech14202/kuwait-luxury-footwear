import type { CapacitorConfig } from '@capacitor/cli';

const liveReloadEnabled = process.env['CAP_LIVE_RELOAD'] === 'true';

const config: CapacitorConfig = {
  appId: 'app.lovable.afa9a42f0b8447af880f388992caa5f8',
  appName: 'kuwait-kicks-chic',
  webDir: 'dist',
  ...(liveReloadEnabled
    ? {
        server: {
          url: 'https://afa9a42f-0b84-47af-880f-388992caa5f8.lovableproject.com?forceHideBadge=true',
          cleartext: true,
        },
      }
    : {}),
};

export default config;
