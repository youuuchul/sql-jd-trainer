"use client";
import { useSyncExternalStore } from "react";
import { newDeviceId, newSyncCode, normalizeSyncCode } from "./code";
import { LOCAL_WRITE, SYNC_APPLIED } from "./events";
import { MOCK_DONE_KEY } from "@/lib/mock-run";
import { NOTES_KEY } from "@/lib/notes";
import { addDays, mergeByLastAt, mergeByUpdatedAt, mergeProgress, othersDays, subtractDays, type Days, type SyncData } from "./merge";

const PROGRESS_KEY = "sjt:progress:v1";
const SKILLS_KEY = "sjt:skills:v1";
const DAILY_KEY = "sjt:daily:v1";
const STATE_KEY = "sjt:sync:v1";
const LAST_KEY = "sjt:sync:last:v1";
/** 브라우저마다 하나. 코드를 바꾸거나 나중에 로그인해도 같은 이름을 써서 하루 기록이 두 번 더해지지 않는다 */
const DEVICE_KEY = "sjt:sync:device:v1";
const DEBOUNCE_MS = 2000;
/** 화면이 켜져 있는 동안 다른 기기 기록을 받아 오는 간격 */
const POLL_MS = 30_000;
/** 창을 다시 누를 때 바로 받아 오되, 이 시간 안에 이미 맞췄으면 건너뛴다 */
const FOCUS_GAP_MS = 10_000;

interface LinkState {
  code: string;
  /** 지난 동기화 때 받은 다른 기기들의 하루 기록 합. 이 기기 몫을 가려내는 데 쓴다 */
  others: Days;
  lastAt?: number;
}

export interface SyncStatus {
  link: LinkState | null;
  phase: "idle" | "syncing" | "error";
  message?: string;
}

const readJson = <T>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(window.localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
};

/** 바뀐 키만 쓴다. 바꿨으면 true */
const writeJson = (key: string, value: unknown): boolean => {
  const next = JSON.stringify(value);
  if (window.localStorage.getItem(key) === next) return false;
  window.localStorage.setItem(key, next);
  return true;
};

let status: SyncStatus = { link: null, phase: "idle" };
const SERVER_STATUS: SyncStatus = { link: null, phase: "idle" };
const listeners = new Set<() => void>();
const setStatus = (patch: Partial<SyncStatus>) => {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
};
const saveLink = (link: LinkState | null) => {
  if (link) window.localStorage.setItem(STATE_KEY, JSON.stringify(link));
  else window.localStorage.removeItem(STATE_KEY);
  setStatus({ link });
};

interface DailyRaw {
  cards?: SyncData["cards"];
  days?: Days;
  [k: string]: unknown;
}

const deviceId = () => {
  const saved = window.localStorage.getItem(DEVICE_KEY);
  if (saved) return saved;
  const id = newDeviceId();
  window.localStorage.setItem(DEVICE_KEY, id);
  return id;
};

let running: Promise<void> | null = null;
let again = false;

const run = async (join: boolean): Promise<void> => {
  const link = status.link;
  if (!link) return;
  const device = deviceId();
  setStatus({ phase: "syncing", message: undefined });
  const daily = readJson<DailyRaw>(DAILY_KEY, {});
  const data: SyncData = {
    progress: readJson(PROGRESS_KEY, {}),
    skills: readJson(SKILLS_KEY, {}),
    cards: daily.cards ?? {},
    days: { [device]: subtractDays(daily.days ?? {}, link.others) },
    notes: readJson(NOTES_KEY, {}),
    mocks: readJson(MOCK_DONE_KEY, {}),
  };
  let res: Response;
  try {
    res = await fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: link.code, join, data }) });
  } catch {
    setStatus({ phase: "error", message: "연결이 끊겨 동기화하지 못했습니다" });
    return;
  }
  if (!res.ok) {
    const error = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `동기화 실패 ${res.status}`;
    if (join && res.status === 404) saveLink(null);
    setStatus({ phase: "error", message: error });
    return;
  }
  const merged = (await res.json()) as SyncData;
  // 요청 중에 이 기기에서 바뀐 기록을 잃지 않도록 지금 값과 한 번 더 합친다
  const nowDaily = readJson<DailyRaw>(DAILY_KEY, {});
  const others = othersDays(merged.days, device);
  const own = subtractDays(nowDaily.days ?? {}, link.others);
  const changed = [
    writeJson(PROGRESS_KEY, mergeProgress(merged.progress, readJson(PROGRESS_KEY, {}))),
    writeJson(SKILLS_KEY, mergeByLastAt(merged.skills, readJson(SKILLS_KEY, {}))),
    writeJson(DAILY_KEY, { ...nowDaily, cards: mergeByLastAt(merged.cards, nowDaily.cards ?? {}), days: addDays(own, others) }),
    writeJson(NOTES_KEY, mergeByUpdatedAt(merged.notes ?? {}, readJson(NOTES_KEY, {}))),
    writeJson(MOCK_DONE_KEY, mergeByUpdatedAt(merged.mocks ?? {}, readJson(MOCK_DONE_KEY, {}))),
  ].some(Boolean);
  if (status.link?.code === link.code) saveLink({ ...link, others, lastAt: Date.now() });
  setStatus({ phase: "idle" });
  if (changed) window.dispatchEvent(new Event(SYNC_APPLIED));
};

/** 지금 동기화한다. 이미 도는 중이면 끝난 뒤 한 번 더 돈다 */
export const syncNow = (join = false): Promise<void> => {
  if (running) {
    again = true;
    return running;
  }
  running = run(join).finally(() => {
    running = null;
    if (again) {
      again = false;
      void syncNow();
    }
  });
  return running;
};

/** 새 코드를 만들어 이 기기 기록을 올린다 */
export const createSync = () => {
  saveLink({ code: newSyncCode(), others: {} });
  return syncNow();
};

/**
 * 다른 기기에서 만든 코드에 붙는다. 코드 꼴이 아니면 false.
 * 전에 붙었던 코드면 그때 받은 다른 기기 몫을 되살려 하루 기록이 두 번 더해지지 않게 한다.
 */
export const joinSync = (input: string): boolean => {
  const code = normalizeSyncCode(input);
  if (!code) return false;
  const last = status.link ?? readJson<LinkState | null>(LAST_KEY, null);
  saveLink(last?.code === code ? last : { code, others: {} });
  void syncNow(true);
  return true;
};

export const leaveSync = () => {
  if (status.link) window.localStorage.setItem(LAST_KEY, JSON.stringify(status.link));
  saveLink(null);
};

let timer: number | undefined;
let started = false;

/** 앱을 열 때 한 번 부른다. 기록이 바뀌면 2초 뒤, 화면으로 돌아오거나 창을 누르면 바로, 화면이 켜져 있으면 30초마다 동기화한다 */
export const startSync = () => {
  if (started) return;
  started = true;
  status = { ...status, link: readJson<LinkState | null>(STATE_KEY, null) };
  listeners.forEach((l) => l());

  const hash = window.location.hash.match(/^#sync=([A-Za-z0-9-]+)$/);
  if (hash) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
    if (normalizeSyncCode(hash[1]) !== status.link?.code) joinSync(hash[1]);
    else void syncNow();
  } else void syncNow();

  window.addEventListener(LOCAL_WRITE, () => {
    if (!status.link) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = undefined;
      void syncNow();
    }, DEBOUNCE_MS);
  });
  document.addEventListener("visibilitychange", () => {
    if (!status.link) return;
    if (document.visibilityState === "visible" || timer !== undefined) {
      window.clearTimeout(timer);
      timer = undefined;
      void syncNow();
    }
  });
  window.addEventListener("focus", () => {
    if (status.link && Date.now() - (status.link.lastAt ?? 0) > FOCUS_GAP_MS) void syncNow();
  });
  window.setInterval(() => {
    if (status.link && document.visibilityState === "visible" && timer === undefined) void syncNow();
  }, POLL_MS);
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useSyncStatus = () => useSyncExternalStore(subscribe, () => status, () => SERVER_STATUS);
