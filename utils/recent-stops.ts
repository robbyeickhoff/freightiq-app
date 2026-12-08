import { useSyncExternalStore } from "react";

type RecentStop = { id: string; name: string; address?: string; lat: number; lng: number };

const empty: readonly RecentStop[] = [];
const recentByAccount = new Map<string, readonly RecentStop[]>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function update(userId: string, stops: readonly RecentStop[]) {
  if (stops.length) recentByAccount.set(userId, stops);
  else recentByAccount.delete(userId);
  listeners.forEach(listener => listener());
}

export function useRecentStops(userId: string | null) {
  return useSyncExternalStore(subscribe, () => userId ? recentByAccount.get(userId) ?? empty : empty);
}

export function rememberRecentStop(userId: string | null, stop: RecentStop) {
  if (!userId || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(stop.id) ||
      !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return;
  const { id, name, address, lat, lng } = stop;
  update(userId, [{ id, name, address, lat, lng },
    ...(recentByAccount.get(userId) ?? empty).filter(item => item.id !== id)].slice(0, 10));
}

export function removeRecentStop(userId: string | null, stopId: string) {
  if (!userId) return;
  update(userId, (recentByAccount.get(userId) ?? empty).filter(stop => stop.id !== stopId));
}

export function clearRecentStops(userId: string | null) {
  if (userId) update(userId, empty);
}
