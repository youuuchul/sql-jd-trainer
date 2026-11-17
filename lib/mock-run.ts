"use client";
import type { Dialect } from "@/lib/content/types";
import { createJsonStore } from "@/lib/json-store";

/** 시험 안에서 문제 하나의 기록 */
export interface MockItem {
  /** 이 문제를 띄워 두고 있던 시간(ms) */
  ms: number;
  tries: number;
  passed: boolean;
  /** 처음 정답을 낼 때까지 이 문제에 쓴 시간(ms) */
  passMs?: number;
}

/** 모의 시험 한 번. 푸는 중에는 이 기기에만, 끝나면 기기 동기화로 남긴다 */
export interface MockRun {
  id: string;
  setId: string;
  title: string;
  problemIds: string[];
  startedAt: number;
  updatedAt: number;
  limitMs: number;
  /** 시계가 흐른 시간. 일시정지·다른 화면에 가 있던 시간은 빠진다 */
  usedMs: number;
  idx: number;
  paused: boolean;
  finishedAt?: number;
  items: Record<string, MockItem>;
  /** 시험 중 작성한 쿼리(문제 → 방언 → 쿼리). 끝나면 지운다 */
  drafts?: Record<string, Partial<Record<Dialect, string>>>;
}

export type MockRuns = Record<string, MockRun>;

/** 끝난 시험 기록을 이만큼만 남긴다 */
const MAX_DONE = 40;

export const MOCK_DONE_KEY = "sjt:mock:done:v1";
const active = createJsonStore<MockRuns>("sjt:mock:active:v1", {}, false);
const done = createJsonStore<MockRuns>(MOCK_DONE_KEY, {}, true);

export const useActiveRuns = active.useStore;
export const useDoneRuns = done.useStore;

export const newRun = (setId: string, title: string, problemIds: string[], limitMs: number, now: number): MockRun => ({
  id: `${setId}:${now.toString(36)}`,
  setId,
  title,
  problemIds,
  startedAt: now,
  updatedAt: now,
  limitMs,
  usedMs: 0,
  idx: 0,
  paused: false,
  items: {},
});

/** 푸는 중인 시험을 저장한다. 기기 동기화는 깨우지 않는다 */
export const saveActive = (run: MockRun) => active.write({ ...active.read(), [run.setId]: { ...run, updatedAt: Date.now() } });

export const discardActive = (setId: string) => {
  const rest = { ...active.read() };
  delete rest[setId];
  active.write(rest);
};

/** 시험을 끝내고 기록으로 옮긴다 */
export const finishRun = (run: MockRun): MockRun => {
  const now = Date.now();
  const finished: MockRun = { ...run, paused: false, finishedAt: now, updatedAt: now, usedMs: Math.min(run.usedMs, run.limitMs) };
  delete finished.drafts;
  discardActive(run.setId);
  const kept = Object.values({ ...done.read(), [finished.id]: finished })
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, MAX_DONE);
  done.write(Object.fromEntries(kept.map((r) => [r.id, r])));
  return finished;
};

/** 한 세트의 끝난 시험, 최근 순 */
export const runsOf = (runs: MockRuns, setId: string): MockRun[] =>
  Object.values(runs)
    .filter((r) => r.setId === setId)
    .sort((a, b) => b.startedAt - a.startedAt);
