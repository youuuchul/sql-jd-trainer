"use client";
import { useCallback, useSyncExternalStore } from "react";
import { UI_DIALECTS, type Dialect, type ReviewCategory } from "@/lib/content/types";
import type { SolveSession } from "@/lib/solve-log";
import { announceWrite, onSyncApplied } from "@/lib/sync/events";

export interface ProblemProgress {
  passed: boolean;
  attempts: number;
  sql: Partial<Record<Dialect, string>>;
  passedAt?: string;
  mcqAnswer?: string[];
  /** 출력 예측 입력 텍스트 */
  predictAnswer?: string;
  /** 결과 이상 찾기에서 고른 행 인덱스 */
  spotRows?: number[];
  /** 쿼리 리뷰에서 표시한 줄(1부터)과 유형. 줄 번호가 방언마다 달라 방언별로 둔다 */
  reviewMarks?: Partial<Record<Dialect, ReviewMark[]>>;
  /** 마지막으로 바뀐 시각(ms). 기기 동기화에서 나중 기록을 고를 때 쓴다 */
  updatedAt?: number;
  /** 풀이 기록. 오래된 것부터, 최근 몇 번만 남긴다 */
  sessions?: SolveSession[];
}

export interface ReviewMark {
  line: number;
  category: ReviewCategory;
}

type Store = Record<string, ProblemProgress>;

const KEY = "sjt:progress:v1";
const DIALECT_KEY = "sjt:dialect";
const listeners = new Set<() => void>();
let cache: Store | null = null;
const EMPTY: Store = {};

const read = (): Store => {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Store;
  } catch {
    cache = {};
  }
  return cache;
};

const write = (next: Store) => {
  cache = next;
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
  announceWrite();
};

onSyncApplied(() => {
  cache = null;
  listeners.forEach((l) => l());
});

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useProgressStore = (): Store => useSyncExternalStore(subscribe, read, () => EMPTY);

const EMPTY_PROBLEM: ProblemProgress = { passed: false, attempts: 0, sql: {} };

/** 지금 저장된 한 문제 기록. 훅 밖(시계·시험)에서 읽는다 */
export const readProblem = (problemId: string): ProblemProgress => read()[problemId] ?? EMPTY_PROBLEM;

/** 한 문제 기록을 고친다. 훅 밖에서도 쓴다 */
export const patchProblem = (problemId: string, patch: Partial<ProblemProgress> | ((p: ProblemProgress) => Partial<ProblemProgress>)) => {
  const prev = readProblem(problemId);
  const next = typeof patch === "function" ? patch(prev) : patch;
  write({ ...read(), [problemId]: { ...prev, ...next, updatedAt: Date.now() } });
};

export const useProblemProgress = (problemId: string) => {
  const store = useProgressStore();
  const current = store[problemId] ?? EMPTY_PROBLEM;
  const update = useCallback((patch: Partial<ProblemProgress> | ((p: ProblemProgress) => Partial<ProblemProgress>)) => patchProblem(problemId, patch), [problemId]);
  return [current, update] as const;
};

const dialectListeners = new Set<() => void>();
const readDialect = (): Dialect => {
  const v = window.localStorage.getItem(DIALECT_KEY);
  // 화면에서 숨긴 방언이 저장돼 있으면 기본 방언으로 연다
  return UI_DIALECTS.find((d) => d === v) ?? "postgres";
};
const subscribeDialect = (l: () => void) => {
  dialectListeners.add(l);
  return () => dialectListeners.delete(l);
};

/** 마지막으로 고른 방언. 서버 렌더는 postgres로 두고 클라이언트에서 저장값으로 맞춘다. */
export const useDialect = () => {
  const dialect = useSyncExternalStore(subscribeDialect, readDialect, () => "postgres" as Dialect);
  const setDialect = useCallback((d: Dialect) => {
    window.localStorage.setItem(DIALECT_KEY, d);
    dialectListeners.forEach((l) => l());
  }, []);
  return [dialect, setDialect] as const;
};
