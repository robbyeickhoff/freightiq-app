import { createClient } from "@supabase/supabase-js";
import "react-native-url-polyfill/auto";
import { createStartupRecovery, protectedDriverId } from "./offline-session";
import { authStorage } from "./auth-storage";
import { resolveSupabaseConfig as resolveConfig } from "./supabase-config";

export { resolveSupabaseConfig } from "./supabase-config";

const supabaseConfig = resolveConfig(__DEV__, {
  EXPO_PUBLIC_RECORDING_MODE: process.env.EXPO_PUBLIC_RECORDING_MODE,
  EXPO_PUBLIC_LOCAL_TEST_MODE: process.env.EXPO_PUBLIC_LOCAL_TEST_MODE,
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});

// Preserve the SDK's existing project key and the isolated test namespace.
const storageKey = supabaseConfig.localTestMode
  ? "freightiq-local-test-auth"
  : `sb-${new URL(supabaseConfig.url).hostname.split(".")[0]}-auth-token`;
export const startupRecovery = createStartupRecovery(supabaseConfig.url);
export async function readProtectedDriverId() {
  return protectedDriverId(await authStorage.getItem(storageKey));
}

export const supabase = createClient(supabaseConfig.url, supabaseConfig.anonKey, {
  global: { fetch: startupRecovery.fetch },
  auth: {
    storage: authStorage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export const isRecordingDemoMode = supabaseConfig.recordingMode;
