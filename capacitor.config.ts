// @author Praneet Bose (SplitPay)‍​‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌‌​‌​‌​​​​​‌​‌​​‌​​‌​​‌​​‌​‌​​​‌​‌​‌​‌​‌​​​‌​​​​​‌​‌​‌​​‌​​‌​‌‌​​‌​​‌​​​​​​‌​‌​‌‌‌​‌​​‌‌‌‌​‌​‌​​‌​​‌​​‌​‌‌​​‌​​​​​​‌​​‌‌‌‌​‌​​​‌‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​​​​‌​‌​​‌‌‌​​‌​​​‌​‌​‌​​​‌​‌​‌​‌​‌​​​​‌​​​​​​‌​​​​‌​​‌​​‌‌‌‌​‌​‌​​‌‌​‌​​​‌​‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​‌​​‌‌​‌​‌​​​​​‌​​‌‌​​​‌​​‌​​‌​‌​‌​‌​​​‌​‌​​​​​‌​​​​​‌​‌​‌‌​​‌​​‌​​​​​​‌​​​​‌‌​‌​​​​​‌​‌​‌​​​​​‌​​​​​‌​‌​​​​‌‌​‌​​‌​​‌​‌​‌​‌​​​‌​​‌‌‌‌​‌​‌​​‌​​​‌​​​​​​‌​​​​‌‌​‌​​‌‌‌‌​‌​​‌‌‌​​‌​​​‌‌​​‌​​‌​​‌​‌​​​‌‌‌​​‌​​​​​​​‌​‌‌​‌​​‌​​​​​​‌​​‌​​‌​‌​​​‌​​​​‌‌‌​‌​​​‌​​​​​​‌​‌​​​​​‌​‌​​‌​​‌​​‌‌‌​​​‌​‌‌​‌​‌​​​​​‌​‌​‌​‌​‌​‌​‌​‌​​​‌​​‌​​​​​‌​‌‌​‌​​‌‌​​‌​​​‌‌​​​​​​‌‌​​‌​​​‌‌​‌‌​​​‌​‌‌​‌​‌​‌‌​​​​​‌‌‌​​​​​‌‌‌​​​‌​‍
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.splitpay.app',
  appName: 'SplitPay',
  webDir: 'out',
  server: {
    cleartext: true,
    androidScheme: 'https',
    allowNavigation: [
      '10.130.0.240:*',
      'localhost:*',
      '*.supabase.co',
      'splitpay.app',
      '*.splitpay.app',
    ],
  },
  plugins: {
    App: {},
    LocalNotifications: {
      smallIcon: 'ic_stat_icon_config_sample',
      iconColor: '#FFB800',
      sound: 'notification.wav',
    },
    Haptics: {},
    StatusBar: {
      style: 'DARK',
      overlaysWebView: false,
      backgroundColor: '#0A0A0C',
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
};

export default config;
