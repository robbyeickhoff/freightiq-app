import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { supabase } from "./supabase";

type Feature = "manifest" | "sequence";
type Receipt = { feature: Feature; key: string; at: string };

const storageKey = (userId: string) =>
  `freightiq:usage:v1:${__DEV__ ? "dev" : "release"}:${userId}`;

// Serialize only local changes. A slow network must not delay saving another receipt.
let writes = Promise.resolve();
function update(userId: string, edit: (items: Receipt[]) => Receipt[]) {
  const next = writes.then(async () => {
    const key = storageKey(userId);
    const raw = await AsyncStorage.getItem(key);
    const items: Receipt[] = raw ? JSON.parse(raw) : [];
    const changed = edit(items);
    if (changed !== items) {
      if (changed.length) await AsyncStorage.setItem(key, JSON.stringify(changed));
      else await AsyncStorage.removeItem(key);
    }
    return changed;
  });
  writes = next.then(() => {}, () => {});
  return next;
}

const sending = new Map<string, Promise<void>>();
export function flushFeatureUsage(userId: string): Promise<void> {
  const active = sending.get(userId);
  if (active) return active;
  const task = sendPending(userId).catch(() => {
    // Keep pending items for a later foreground, sign-in or successful use.
  }).finally(() => sending.delete(userId));
  sending.set(userId, task);
  return task;
}

async function sendPending(userId: string) {
  let items = await update(userId, current => current);
  while (items.length) {
    const item = items[0];
    const session = await supabase.auth.getSession();
    if (session.data.session?.user.id !== userId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const { data, error } = await supabase.rpc("record_mobile_feature_usage", {
        p_user_id: userId, p_dev: __DEV__, p_feature: item.feature,
        p_item_key: item.key, p_occurred_at: item.at,
      }).abortSignal(controller.signal);
      if (error || data !== true) return;
    } finally {
      clearTimeout(timer);
    }
    items = await update(userId, current => current.filter(row => row.key !== item.key));
  }
}

// Use only the original route creation timestamp or manifest draft UUID. Never
// include stop details, route dates that change on carry-forward, or photos.
export async function recordFeatureUsage(userId: string, feature: Feature, identity: string) {
  if (!userId || !identity) return;
  try {
    const at = new Date().toISOString();
    const key = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,
      JSON.stringify([userId, feature, identity]));
    await update(userId, items => items.some(row => row.key === key)
      ? items : [...items, { feature, key, at }]);
    await flushFeatureUsage(userId);
  } catch {
    // Measurement is best effort. It must never change the driver's result.
  }
}
