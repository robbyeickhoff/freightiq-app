import { useSyncExternalStore } from "react";
import { normalizeAddressText } from "./address-identity";
import type { FreightIqSearchScope } from "./search-query-readiness";

type Location = { name: string; address?: string; lat: number; lng: number };
type RecentStop = Location & { id: string };
type RecentAddress = { kind: "address"; key: string; pin: RecentStop };
type Recent = (RecentStop & { kind: "stop" }) | RecentAddress;

// Session only. Keep temporary address results out of device storage and saved stops.
const empty: readonly Recent[] = [];
const recentByAccount = new Map<string, readonly Recent[]>();
const listeners = new Set<() => void>();
const limit = 10;
// Older locally saved pins used a timestamp ID before server UUIDs.
const savedStopId = /^(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|[0-9]{13})$/i;

function validPoint(pin: Location) {
  return typeof pin.name === "string" && (pin.address == null || typeof pin.address === "string") &&
    Number.isFinite(pin.lat) && Math.abs(pin.lat) <= 90 && Number.isFinite(pin.lng) && Math.abs(pin.lng) <= 180;
}

function change(userId: string, edit: (items: readonly Recent[]) => Recent[]) {
  const entries = edit(recentByAccount.get(userId) ?? empty).slice(0, limit);
  if (entries.length) recentByAccount.set(userId, entries);
  else recentByAccount.delete(userId);
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useRecentStops(userId: string | null) {
  return useSyncExternalStore(subscribe, () => userId ? recentByAccount.get(userId) ?? empty : empty);
}

export function visibleRecents(entries: readonly Recent[], scope: FreightIqSearchScope) {
  return entries.filter(item => scope === "all" || (scope === "stops" && item.kind === "stop"));
}

type RecentsDiagnostics = typeof globalThis & { freightIqRecentsTrace?: object[] };

export function logRecentsDev(event: string, details: Record<string, string | number | boolean>) {
  if (!__DEV__) return;
  const diagnostic = { event, ...details };
  const runtime = globalThis as RecentsDiagnostics;
  runtime.freightIqRecentsTrace = [...(runtime.freightIqRecentsTrace ?? []).slice(-49), diagnostic];
  console.info("[FreightIQ Recents]", diagnostic);
}

export function rememberRecentStop(userId: string | null, stop: RecentStop) {
  if (!userId || !savedStopId.test(stop.id) || !validPoint(stop)) return;
  const { id, name, address, lat, lng } = stop;
  change(userId, items => [{ kind: "stop", id, name, address, lat, lng },
    ...items.filter(item => item.kind !== "stop" || item.id !== id)]);
}

export function rememberRecentAddress(userId: string | null, pin: RecentStop) {
  if (!userId || pin.id !== "temp-search-result" || !validPoint(pin) || !pin.address) return;
  const key = normalizeAddressText(pin.address);
  if (!key || key === "unknown") return;
  change(userId, items => [{ kind: "address", key, pin },
    ...items.filter(item => item.kind !== "address" || item.key !== key)]);
}

export function removeRecentStop(userId: string | null, stopId: string) {
  if (userId) change(userId, items => items.filter(item => item.kind !== "stop" || item.id !== stopId));
}

export function clearRecentStops(userId: string | null) {
  if (userId) change(userId, () => []);
}
