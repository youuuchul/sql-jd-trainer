"use client";
import type { Dialect } from "@/lib/content/types";
import { patchProblem, readProblem } from "@/lib/progress";
import { MIN_SESSION_MS, addTime, addTry, newSession, openSession, putSession, type SolveContext, type SolveSession } from "@/lib/solve-log";

const TICK_MS = 1000;
/** 한 번에 더하는 최대 시간. 잠자기에서 깨어난 첫 틱이 몇 시간씩 더해지지 않게 한다 */
const MAX_STEP_MS = 2000;
/** 시간만 쌓일 때 저장하는 간격. 저장할 때마다 기기 동기화가 돌아서 길게 둔다 */
const FLUSH_MS = 60_000;

export interface TryInput {
  pass: boolean;
  dialect?: Dialect;
  causes?: string[];
  sql?: string;
}

/**
 * 문제 화면 하나의 풀이 시계. 화면이 보이고 일시정지가 아닐 때만 시간이 간다.
 * 연습: 정답 전 세션이 있으면 이어 쓰고, 처음 푸는 문제는 15초가 지나면, 이미 푼 문제는 다시 채점할 때 새 세션을 만든다.
 * 모의 시험: 그 시험의 세션을 쓴다.
 */
export class SolveClock {
  private sessionId: string | null = null;
  private visitStart = 0;
  /** 아직 어느 세션에도 넣지 않은 이번 방문 시간 */
  private unassigned = 0;
  /** 세션에 넣었지만 아직 저장하지 않은 시간 */
  private pending = 0;
  private lastTick = 0;
  private paused = false;
  private timer: number | undefined;
  private listeners = new Set<() => void>();
  private onTick?: (ms: number) => void;

  constructor(
    private readonly problemId: string,
    private readonly ctx: SolveContext,
  ) {}

  private session(): SolveSession | undefined {
    return this.sessionId ? readProblem(this.problemId).sessions?.find((s) => s.id === this.sessionId) : undefined;
  }

  private save(session: SolveSession) {
    patchProblem(this.problemId, (p) => ({ sessions: putSession(p.sessions, session) }));
  }

  /** 시간만으로 세션을 만들어도 되는지. 모의 시험이거나, 기록이 없고 아직 통과하지 않은 문제 */
  private startsOnTime(): boolean {
    const p = readProblem(this.problemId);
    return Boolean(this.ctx.mock) || (!p.sessions?.length && !p.passed);
  }

  private attachNew(now: number) {
    const s = newSession(this.visitStart, this.unassigned, this.ctx);
    this.unassigned = 0;
    this.sessionId = s.id;
    this.save({ ...s, lastAt: now });
  }

  private tick = () => {
    const now = performance.now();
    const step = Math.min(now - this.lastTick, MAX_STEP_MS);
    this.lastTick = now;
    if (this.paused || document.visibilityState !== "visible" || step <= 0) return;
    this.onTick?.(step);
    if (this.sessionId) {
      if (this.session()?.passMs === undefined) this.pending += step;
    } else {
      this.unassigned += step;
      const need = this.ctx.mock ? 0 : MIN_SESSION_MS;
      if (this.unassigned >= need && this.startsOnTime()) this.attachNew(Date.now());
    }
    if (this.pending >= FLUSH_MS) this.flush();
    this.listeners.forEach((l) => l());
  };

  private onVisibility = () => {
    this.lastTick = performance.now();
    if (document.visibilityState !== "visible") this.flush();
  };

  private onPageHide = () => this.flush();

  start() {
    if (this.timer !== undefined) return;
    this.visitStart = Date.now();
    this.lastTick = performance.now();
    this.sessionId = openSession(readProblem(this.problemId).sessions, this.ctx)?.id ?? null;
    this.timer = window.setInterval(this.tick, TICK_MS);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
  }

  stop() {
    window.clearInterval(this.timer);
    this.timer = undefined;
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    this.flush();
  }

  /** 시간이 흐를 때마다 부를 함수(모의 시험 시계) */
  setOnTick(fn?: (ms: number) => void) {
    this.onTick = fn;
  }

  setPaused(paused: boolean) {
    if (paused && !this.paused) this.flush();
    this.paused = paused;
    this.lastTick = performance.now();
    this.listeners.forEach((l) => l());
  }

  /** 쌓인 시간을 세션에 저장한다 */
  flush() {
    if (!this.pending) return;
    const s = this.session();
    const ms = this.pending;
    this.pending = 0;
    if (s) this.save(addTime(s, ms, Date.now()));
  }

  /** 채점 한 번을 남긴다. 이 방문에 세션이 없으면 방문 시작부터의 시간으로 새로 만든다 */
  recordTry(t: TryInput) {
    if (this.timer === undefined) return;
    const now = Date.now();
    if (!this.session()) this.attachNew(now);
    const pending = this.pending;
    this.pending = 0;
    const s = addTime(this.session()!, pending, now);
    this.save(addTry(s, { at: now, pass: t.pass, ...(t.dialect ? { dialect: t.dialect } : {}), ...(t.causes?.length ? { causes: t.causes } : {}), ...(t.sql !== undefined ? { sql: t.sql } : {}) }));
    this.listeners.forEach((l) => l());
  }

  /** 지금 흐르는 풀이 시간. 이미 정답을 냈거나, 푼 문제를 다시 보기만 하는 중이면 null */
  liveMs(): number | null {
    const s = this.session();
    if (s) return s.passMs === undefined ? s.activeMs + this.pending : null;
    return this.startsOnTime() ? this.unassigned : null;
  }

  /** 이 방문이 붙은 세션. 정답 배너가 걸린 시간을 읽는다 */
  current(): SolveSession | undefined {
    return this.session();
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };
}
