import type { CapacitorConfig } from '@capacitor/cli';

const SHARED = ['@capacitor-community/text-to-speech', '@capacitor/filesystem', '@capacitor/share'];

const config: CapacitorConfig = {
  appId: 'com.familiarplace.app',
  appName: 'RememberMe',
  webDir: 'dist',
  // Shows while the app opens, instead of a flash of white. The same cream as the first page.
  backgroundColor: '#fff8ef',
  android: {
    // Reminders are the app's own Java here, so the notifications plugin stays out.
    includePlugins: [...SHARED, '@capacitor-community/speech-recognition'],
    // Have a chat can reach a chat server on the home Wi-Fi at a plain http
    // address (e.g. http://192.168.x.x:8787). The app itself stays on https://localhost.
    allowMixedContent: true,
  },
  ios: {
    // No speech recognition: only Have a chat uses it, and store builds leave that out.
    includePlugins: [...SHARED, '@capacitor/local-notifications'],
  },
};

export default config;
