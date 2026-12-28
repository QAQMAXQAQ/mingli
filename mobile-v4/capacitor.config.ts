import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.shushu.pocket.v4",
  appName: "术数口袋 V4",
  webDir: "dist",
  server: {
    // Allow cleartext HTTP so Android APK can connect directly to your local PC / LAN backend
    androidScheme: "http",
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
