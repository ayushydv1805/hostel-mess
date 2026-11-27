import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.ayushydv.messmate",
  appName: "MessMate",
  webDir: "dist",
  // The Android shell loads the same production app and shared Supabase backend.
  server: {
    url: "https://hostel-mess-ayush0018.vercel.app",
    cleartext: false,
  },
};

export default config;
