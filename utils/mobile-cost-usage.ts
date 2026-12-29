import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { Platform } from "react-native";
import { installObservation, type Operation, type Outcome } from "./cost-observation";
import { supabase } from "./supabase";

type Receipt = { key: string; at: string; operation: Operation; outcome: Outcome; units: number };
const build = __DEV__ ? "dev" : "release";
const platform = Platform.OS;
const maxAge = 29 * 86400000;
let writes = Promise.resolve();

// Serialize storage changes only. Network timeouts must not block a new receipt.
function update(user: string, change: (items: Receipt[]) => Receipt[]) {
  const task = writes.then(async () => {
    const key = `freightiq:cost:v1:${platform}:${build}:${user}`;
    const raw = await AsyncStorage.getItem(key);
    let items: Receipt[] = [];
    try { if (raw) items = JSON.parse(raw); } catch { /* Drop unreadable cache. */ }
    const now = Date.now();
    const kept = Array.isArray(items) ? items.filter(i => i && Date.parse(i.at) > now - maxAge &&
      Date.parse(i.at) <= now + 600000 && /^[a-f0-9]{64}$/.test(i.key)) : [];
    const next = change(kept).slice(-500);
    const encoded = JSON.stringify(next);
    if (next.length && raw !== encoded) await AsyncStorage.setItem(key, encoded);
    else if (!next.length && raw) await AsyncStorage.removeItem(key);
    return next;
  });
  writes = task.then(() => {}, () => {});
  return task;
}

async function send(user: string) {
  let items = await update(user, rows => rows);
  while (items.length) {
    const item = items[0];
    if ((await supabase.auth.getSession()).data.session?.user.id !== user) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const { data, error } = await supabase.rpc("record_mobile_cost", {
        p_user_id: user, p_key: item.key, p_when: item.at, p_platform: platform,
        p_build: build, p_operation: item.operation, p_outcome: item.outcome, p_units: item.units,
      }).abortSignal(controller.signal);
      if (error || data !== true) return;
    } finally {
      clearTimeout(timer);
    }
    items = await update(user, rows => rows.filter(row => row.key !== item.key));
  }
}

const sending = new Map<string, Promise<void>>();
export function flushCosts(user: string) {
  const active = sending.get(user);
  if (active) return active;
  const task = send(user).catch(() => {}).finally(() => sending.delete(user));
  sending.set(user, task);
  return task;
}

export function observeCosts(user: string) {
  return installObservation({ platform, build, record(operation, outcome, units) {
    const key = (Crypto.randomUUID() + Crypto.randomUUID()).replace(/-/g, "");
    const at = new Date().toISOString();
    void update(user, items => [...items, { key, at, operation, outcome, units }])
      .then(() => flushCosts(user)).catch(() => {});
  } });
}
