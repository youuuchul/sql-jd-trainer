import type { Dialect } from "@/lib/content/types";

/** 채점 한 번 */
export interface SolveTry {
  /** 채점한 시각(ms) */
  at: number;
  /** 세션이 시작된 뒤 이 채점까지 문제 화면을 보고 있던 시간(ms) */
  ms: number;
  pass: boolean;
  dialect?: Dialect;
  /** 오답 원인 라벨. 진단이 없으면 결과가 다른 곳 한 줄 */
  causes?: string[];
  /** 채점한 쿼리. 바로 앞 채점과 같으면 비워 둔다 */
  sql?: string;
}

/** 문제 하나를 처음 열어 정답을 낼 때까지의 풀이 한 번 */
export interface SolveSession {
  /** 기기 사이에 같은 세션을 알아보는 키 */
  id: string;
  startedAt: number;
  /** 문제 화면을 보고 있던 시간 합(ms). 다른 탭·앱에 가 있던 시간과 일시정지는 빠진다 */
  activeMs: number;
  lastAt: number;
  /** 모의 시험 안에서 푼 세션이면 그 시험 */
  mock?: { runId: string; title: string };
  tries: SolveTry[];
  /** 처음 정답을 낸 때의 activeMs. 있으면 끝난 세션이다 */
  passMs?: number;
}

/** 시계가 붙는 자리. 모의 시험이면 시험마다 세션이 따로 생긴다 */
export interface SolveContext {
  mock?: { runId: string; title: string };
}

export const MAX_SESSIONS = 8;
export const MAX_TRIES = 30;
export const MAX_SQL = 3000;
/** 채점 없이 시간만으로 첫 세션을 만드는 최소 시간. 목록에서 잠깐 열어 본 것은 남기지 않는다 */
export const MIN_SESSION_MS = 15_000;

const sortSessions = (s: SolveSession[]) => [...s].sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id)).slice(-MAX_SESSIONS);

/**
 * 이번 방문이 이어 쓸 세션. 모의 시험은 그 시험의 세션, 연습은 가장 최근 연습 세션이 아직 정답 전일 때 그것이다.
 */
export const openSession = (sessions: SolveSession[] | undefined, ctx: SolveContext): SolveSession | undefined => {
  const list = sessions ?? [];
  if (ctx.mock) return list.find((s) => s.mock?.runId === ctx.mock!.runId);
  const last = [...list].reverse().find((s) => !s.mock);
  return last && last.passMs === undefined ? last : undefined;
};

export const newSession = (startedAt: number, activeMs: number, ctx: SolveContext): SolveSession => ({
  id: `${startedAt.toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  startedAt,
  activeMs,
  lastAt: startedAt + activeMs,
  ...(ctx.mock ? { mock: ctx.mock } : {}),
  tries: [],
});

/** id 가 같은 세션을 고쳐 쓰고, 없으면 붙인다 */
export const putSession = (sessions: SolveSession[] | undefined, session: SolveSession): SolveSession[] =>
  sortSessions([...(sessions ?? []).filter((s) => s.id !== session.id), session]);

/** 정답 전이면 시간을 더한다. 정답 뒤 시간은 걸린 시간에 넣지 않는다 */
export const addTime = (session: SolveSession, ms: number, now: number): SolveSession =>
  session.passMs !== undefined || ms <= 0 ? session : { ...session, activeMs: session.activeMs + ms, lastAt: now };

/** 채점 한 번을 붙인다. 처음 정답이면 그때까지의 시간을 걸린 시간으로 남긴다 */
export const addTry = (session: SolveSession, t: Omit<SolveTry, "ms">): SolveSession => {
  const prevSql = [...session.tries].reverse().find((x) => x.sql !== undefined)?.sql;
  const sql = t.sql === undefined ? undefined : t.sql.slice(0, MAX_SQL);
  const entry: SolveTry = { ...t, ms: session.activeMs, ...(sql === undefined || sql === prevSql ? { sql: undefined } : { sql }) };
  if (entry.sql === undefined) delete entry.sql;
  return {
    ...session,
    lastAt: t.at,
    tries: [...session.tries, entry].slice(-MAX_TRIES),
    ...(t.pass && session.passMs === undefined ? { passMs: session.activeMs } : {}),
  };
};

/** 같은 세션이 두 기기에 있으면 채점이 많은 쪽, 같으면 시간이 긴 쪽을 남긴다 */
const pickSession = (a: SolveSession, b: SolveSession) => {
  if (b.tries.length !== a.tries.length) return b.tries.length > a.tries.length ? b : a;
  if (b.activeMs !== a.activeMs) return b.activeMs > a.activeMs ? b : a;
  return b.lastAt >= a.lastAt ? b : a;
};

/** 두 기기의 세션 목록을 합친다. 몇 번을 합쳐도 결과가 같다 */
export const mergeSessions = (a: SolveSession[] | undefined, b: SolveSession[] | undefined): SolveSession[] | undefined => {
  if (!a?.length) return b;
  if (!b?.length) return a;
  const byId = new Map(a.map((s) => [s.id, s]));
  for (const s of b) byId.set(s.id, byId.has(s.id) ? pickSession(byId.get(s.id)!, s) : s);
  return sortSessions([...byId.values()]);
};

/** 가장 최근에 정답을 낸 연습·시험 세션 */
export const lastSolved = (sessions: SolveSession[] | undefined): SolveSession | undefined => [...(sessions ?? [])].reverse().find((s) => s.passMs !== undefined);

/**
 * 시간 표시. 1시간 미만은 m:ss, 넘으면 h:mm:ss.
 */
export const fmtDuration = (ms: number): string => {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

/** 문장 속 시간. 9분 5초, 1시간 2분 */
export const fmtDurationWords = (ms: number): string => {
  const sec = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return m ? `${h}시간 ${m}분` : `${h}시간`;
  if (m) return s ? `${m}분 ${s}초` : `${m}분`;
  return `${s}초`;
};
