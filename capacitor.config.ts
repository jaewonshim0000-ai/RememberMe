import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.familiarplace.app',
  appName: 'RememberMe',
  webDir: 'dist',
  android: {
    // Have a chat can reach a chat server on the home Wi-Fi at a plain http
    // address (e.g. http://192.168.x.x:8787). The app itself stays on https://localhost.
    allowMixedContent: true,
  },
};

export default config;
