import type { CardState } from "@/lib/daily/srs";
import type { DayLog } from "@/lib/daily/store";
import type { MockRun } from "@/lib/mock-run";
import type { Note } from "@/lib/notes";
import type { ProblemProgress } from "@/lib/progress";
import type { SkillReview } from "@/lib/skills";
import { mergeSessions } from "@/lib/solve-log";

export type Days = Record<string, DayLog>;

/** 기기 사이에 맞추는 학습 기록. 방언·하루 목표 같은 기기 설정은 넣지 않는다 */
export interface SyncData {
  progress: Record<string, ProblemProgress>;
  skills: Record<string, SkillReview>;
  cards: Record<string, CardState>;
  /** 기기별 하루 기록. 같은 날 두 기기에서 푼 수를 더하려고 기기마다 나눠 둔다 */
  days: Record<string, Days>;
  /** 오답노트. 지운 노트도 deleted 로 남아 다른 기기에서 지워진다 */
  notes: Record<string, Note>;
  /** 끝난 모의 시험 */
  mocks: Record<string, MockRun>;
}

export const EMPTY_SYNC: SyncData = { progress: {}, skills: {}, cards: {}, days: {}, notes: {}, mocks: {} };

const mergeMap = <T>(a: Record<string, T>, b: Record<string, T>, pick: (x: T, y: T) => T): Record<string, T> => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k in a ? pick(a[k], v) : v;
  return out;
};

const rank = (p: ProblemProgress) => [p.updatedAt ?? 0, p.passed ? 1 : 0, p.attempts ?? 0];
const bWins = (a: ProblemProgress, b: ProblemProgress) => {
  const ra = rank(a);
  const rb = rank(b);
  const i = ra.findIndex((v, n) => v !== rb[n]);
  return i === -1 || rb[i] > ra[i];
};

/**
 * 한 문제의 두 기록을 합친다. 나중에 바뀐 기록의 답안을 쓰고, 통과 여부와 시도 수는 어느 쪽이든 큰 쪽을 남긴다.
 * 풀이 기록은 두 기기 것을 모두 남긴다. 시각이 같으면 b 를 쓴다.
 */
export const mergeProblem = (a: ProblemProgress, b: ProblemProgress): ProblemProgress => {
  const [lose, win] = bWins(a, b) ? [a, b] : [b, a];
  const passedAt = [a.passedAt, b.passedAt].filter((v): v is string => Boolean(v)).sort().at(-1);
  const sessions = mergeSessions(lose.sessions, win.sessions);
  return {
    ...lose,
    ...win,
    passed: a.passed || b.passed,
    attempts: Math.max(a.attempts ?? 0, b.attempts ?? 0),
    sql: { ...lose.sql, ...win.sql },
    ...(passedAt ? { passedAt } : {}),
    ...(sessions ? { sessions } : {}),
  };
};

const byLastAt = <T extends { lastAt: number }>(x: T, y: T) => (y.lastAt >= x.lastAt ? y : x);
const byUpdatedAt = <T extends { updatedAt: number }>(x: T, y: T) => (y.updatedAt >= x.updatedAt ? y : x);
const byAnswered = (x: DayLog, y: DayLog) => (y.answered >= x.answered ? y : x);

/** 두 기록을 합친다. 몇 번을 다시 합쳐도 결과가 같다 */
export const mergeSync = (a: SyncData, b: SyncData): SyncData => ({
  progress: mergeMap(a.progress, b.progress, mergeProblem),
  skills: mergeMap(a.skills, b.skills, byLastAt),
  cards: mergeMap(a.cards, b.cards, byLastAt),
  days: mergeMap(a.days, b.days, (x, y) => mergeMap(x, y, byAnswered)),
  notes: mergeMap(a.notes ?? {}, b.notes ?? {}, byUpdatedAt),
  mocks: mergeMap(a.mocks ?? {}, b.mocks ?? {}, byUpdatedAt),
});

export const mergeProgress = (a: SyncData["progress"], b: SyncData["progress"]) => mergeMap(a, b, mergeProblem);
export const mergeByLastAt = <T extends { lastAt: number }>(a: Record<string, T>, b: Record<string, T>) => mergeMap(a, b, byLastAt);
export const mergeByUpdatedAt = <T extends { updatedAt: number }>(a: Record<string, T>, b: Record<string, T>) => mergeMap(a, b, byUpdatedAt);

const combine = (a: Days, b: Days, sign: 1 | -1): Days => {
  const out: Days = { ...a };
  for (const [day, v] of Object.entries(b)) {
    const base = out[day] ?? { answered: 0, correct: 0 };
    out[day] = { answered: Math.max(0, base.answered + sign * v.answered), correct: Math.max(0, base.correct + sign * v.correct) };
  }
  return out;
};
export const addDays = (a: Days, b: Days) => combine(a, b, 1);
export const subtractDays = (a: Days, b: Days) => combine(a, b, -1);

/** device 를 뺀 나머지 기기의 하루 기록 합 */
export const othersDays = (days: SyncData["days"], device: string): Days =>
  Object.entries(days)
    .filter(([d]) => d !== device)
    .reduce<Days>((acc, [, v]) => addDays(acc, v), {});
