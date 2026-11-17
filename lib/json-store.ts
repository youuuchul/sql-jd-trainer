"use client";
import { useSyncExternalStore } from "react";
import { announceWrite, onSyncApplied } from "@/lib/sync/events";

/**
 * localStorage 한 키에 담는 JSON 저장소.
 *
 * Args:
 *   key: localStorage 키.
 *   synced: true 면 쓸 때 기기 동기화를 깨우고, 동기화가 값을 바꾸면 다시 읽는다.
 */
export function createJsonStore<T extends object>(key: string, empty: T, synced: boolean) {
  const listeners = new Set<() => void>();
  let cache: T | null = null;

  const read = (): T => {
    if (cache) return cache;
    if (typeof window === "undefined") return empty;
    try {
      cache = (JSON.parse(window.localStorage.getItem(key) ?? "null") as T | null) ?? empty;
    } catch {
      cache = empty;
    }
    return cache;
  };

  const write = (next: T) => {
    cache = next;
    window.localStorage.setItem(key, JSON.stringify(next));
    listeners.forEach((l) => l());
    if (synced) announceWrite();
  };

  if (synced)
    onSyncApplied(() => {
      cache = null;
      listeners.forEach((l) => l());
    });

  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };

  const useStore = (): T => useSyncExternalStore(subscribe, read, () => empty);
  return { read, write, useStore, subscribe };
}

const noop = () => () => {};
/** 하이드레이션이 끝났는지. 저장소 값이 비어 있는 것과 아직 읽지 않은 것을 가른다 */
export const useHydrated = (): boolean => useSyncExternalStore(noop, () => true, () => false);
