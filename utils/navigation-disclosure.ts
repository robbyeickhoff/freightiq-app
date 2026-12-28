import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "./supabase";

const key = (userId: string) => `freightiq:navigation-disclosure:v1:${userId}`;
const acknowledged = new Set<string>();

async function lookup(userId: string, acknowledge: boolean) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const { data, error } = await supabase.rpc("navigation_disclosure", {
      p_user_id: userId, p_acknowledge: acknowledge,
    }).abortSignal(controller.signal);
    return error ? null : data;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function sync(userId: string) {
  if (await lookup(userId, true) === "acknowledged") {
    await AsyncStorage.setItem(key(userId), "sent").catch(() => {});
  }
}

// A failed write is retried on a later preview without asking the driver again.
export function acknowledgeNavigationDisclosure(userId: string) {
  acknowledged.add(userId);
  void AsyncStorage.setItem(key(userId), "pending").catch(() => {}).then(() => sync(userId));
}

export async function needsNavigationDisclosure(userId: string) {
  const stored = await AsyncStorage.getItem(key(userId)).catch(() => null);
  if (stored === "sent") return false;
  if (stored === "pending" || acknowledged.has(userId)) {
    void sync(userId);
    return false;
  }
  const status = await lookup(userId, false);
  if (status === "acknowledged") {
    void AsyncStorage.setItem(key(userId), "sent").catch(() => {});
  }
  // Never infer free access from a missing session, a timeout or a failed request.
  return status === "show" && !acknowledged.has(userId);
}
