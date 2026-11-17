"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BackButton } from "@/components/practice/SolveHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { FORMAT_ICON, Icon } from "@/components/ui/icons";
import { ProgressRing } from "@/components/ui/ProgressRing";
import type { Dialect, Problem, ProblemSet, SchemaDef } from "@/lib/content/types";
import { useHydrated } from "@/lib/json-store";
import { discardActive, finishRun, newRun, runsOf, saveActive, useActiveRuns, useDoneRuns, type MockItem, type MockRun } from "@/lib/mock-run";
import { fmtDuration } from "@/lib/solve-log";
import { Workspace } from "./Workspace";

const NO_DRAFT: Partial<Record<Dialect, string>> = {};
const when = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
const passedCount = (run: MockRun) => run.problemIds.filter((id) => run.items[id]?.passed).length;

/** 문제 하나에 쓴 시간. 정답이면 정답까지, 아니면 머문 시간 */
const itemTime = (item?: MockItem) => (item?.passMs ?? item?.ms ?? 0);

/** schemas: 문제들이 쓰는 스키마. 문제마다 problem.schema 로 고른다. backHref: 결과 화면의 "문제 목록으로" 링크 */
export function MockExam({
  set,
  problems,
  schemas,
  backHref = `/sets/${set.id}`,
}: {
  set: Pick<ProblemSet, "id" | "title" | "description" | "timeLimitMin">;
  problems: Problem[];
  schemas: SchemaDef[];
  backHref?: string;
}) {
  const limitMs = (set.timeLimitMin ?? problems.reduce((a, p) => a + (p.timeLimitMin ?? 10), 0)) * 60_000;
  const ids = problems.map((p) => p.id);
  const hydrated = useHydrated();
  const saved = useActiveRuns()[set.id];
  const resumable = saved && sameIds(saved.problemIds, ids) ? saved : undefined;
  const past = runsOf(useDoneRuns(), set.id);
  const [run, setRun] = useState<MockRun | null>(null);
  const [result, setResult] = useState<MockRun | null>(null);

  // 푸는 중인 시험은 바뀔 때마다 이 기기에 남겨, 화면을 떠났다 와도 이어 푼다
  useEffect(() => {
    if (run) saveActive(run);
  }, [run]);

  const finish = useCallback((r: MockRun) => {
    setResult(finishRun(r));
    setRun(null);
  }, []);

  // 시간이 다 되면 다음 틱에 끝낸다
  useEffect(() => {
    if (!run || run.usedMs < run.limitMs) return;
    const t = window.setTimeout(() => finish(run), 0);
    return () => window.clearTimeout(t);
  }, [run, finish]);

  const problem = run ? problems[run.idx] : undefined;
  const problemId = problem?.id ?? "";

  const onTick = useCallback(
    (ms: number) =>
      setRun((r) => {
        if (!r || r.paused) return r;
        const item = r.items[problemId] ?? { ms: 0, tries: 0, passed: false };
        return { ...r, usedMs: r.usedMs + ms, items: { ...r.items, [problemId]: { ...item, ms: item.ms + ms } } };
      }),
    [problemId],
  );

  const onGraded = useCallback(
    (passed: boolean) =>
      setRun((r) => {
        if (!r) return r;
        const item = r.items[problemId] ?? { ms: 0, tries: 0, passed: false };
        const first = passed && !item.passed;
        return { ...r, items: { ...r.items, [problemId]: { ...item, tries: item.tries + 1, passed: item.passed || passed, ...(first ? { passMs: item.ms } : {}) } } };
      }),
    [problemId],
  );

  const onDraft = useCallback(
    (d: Dialect, sql: string) => setRun((r) => (r ? { ...r, drafts: { ...r.drafts, [problemId]: { ...r.drafts?.[problemId], [d]: sql } } } : r)),
    [problemId],
  );

  const go = (idx: number) => setRun((r) => (r ? { ...r, idx } : r));
  const setPaused = (paused: boolean) => setRun((r) => (r ? { ...r, paused } : r));

  if (result) return <MockResult run={result} problems={problems} backHref={backHref} onAgain={() => setResult(null)} />;

  if (!run || !problem) {
    return (
      <div className="mx-auto w-full max-w-2xl px-5 py-6 lg:py-10">
        <BackHeader href={backHref} />
        <Chip tone="accent" size="sm" className="mt-5">
          모의 시험
        </Chip>
        <h1 className="mt-3 text-2xl leading-[1.3] font-extrabold tracking-[-0.03em]">{set.title}</h1>
        {set.description && <p className="mt-2 text-[15px] leading-[1.6] font-medium text-fg-2">{set.description}</p>}
        <Card flat className="mt-5 flex items-center gap-3 px-4 py-3.5">
          <Icon name="timer" size={20} className="text-accent" />
          <div className="min-w-0">
            <p className="text-[15px] font-extrabold">
              문제 {problems.length}개, 제한 시간 {Math.round(limitMs / 60_000)}분
            </p>
            <p className="text-[12.5px] font-medium text-muted">시간이 끝나면 자동으로 종료되고, 시험 중에는 해설과 기대 결과가 보이지 않습니다.</p>
          </div>
        </Card>
        <ol className="mt-4 space-y-2">
          {problems.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 ring-1 ring-line ring-inset">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-surface-2 font-mono text-[13px] font-bold text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1 text-[14.5px] font-bold">{p.title}</span>
              <span className="shrink-0 font-mono text-xs font-semibold text-muted">{p.timeLimitMin ?? 10}분</span>
            </li>
          ))}
        </ol>
        {hydrated && resumable ? (
          <div className="mt-7">
            <Card flat className="flex items-center gap-3 px-4 py-3.5">
              <Icon name="pause" size={20} className="text-accent" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-extrabold">풀던 시험이 있습니다</p>
                <p className="text-[12.5px] font-medium text-muted tabular-nums">
                  {when.format(resumable.startedAt)} 시작 · 남은 시간 {fmtDuration(resumable.limitMs - resumable.usedMs)} · {problems.length}문제 중 {passedCount(resumable)}문제 정답
                </p>
              </div>
            </Card>
            <Button className="mt-3" full onClick={() => setRun({ ...resumable, paused: false })}>
              이어서 풀기
            </Button>
            <Button
              className="mt-2.5"
              full
              tone="ghost"
              onClick={() => {
                discardActive(set.id);
                setRun(newRun(set.id, set.title, ids, limitMs, Date.now()));
              }}
            >
              처음부터 다시
            </Button>
          </div>
        ) : (
          <Button className="mt-7" full onClick={() => setRun(newRun(set.id, set.title, ids, limitMs, Date.now()))}>
            시작
          </Button>
        )}
        {hydrated && past.length > 0 && <PastRuns runs={past} onOpen={setResult} />}
      </div>
    );
  }

  const remaining = Math.max(0, run.limitMs - run.usedMs);
  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <div className="sticky top-[env(safe-area-inset-top)] z-20 shrink-0 border-b border-line bg-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 lg:px-5">
          <div className="flex items-center gap-1.5">
            {problems.map((p, i) => {
              const a = run.items[p.id];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => go(i)}
                  disabled={run.paused}
                  aria-current={i === run.idx ? "step" : undefined}
                  className={`h-8 min-w-8 rounded-[10px] px-2 font-mono text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${i === run.idx ? "bg-accent text-on-accent shadow-[0_2px_0_var(--color-accent-deep)]" : a?.passed ? "bg-pass-soft text-pass-ink" : a?.tries ? "bg-fail-soft text-fail-ink" : "bg-surface-2 text-fg-2 hover:bg-surface-3"}`}
                >
                  {i + 1}
                </button>
              );
            })}
            <span className="ml-1.5 font-mono text-[12.5px] text-muted">
              {run.idx + 1} / {problems.length}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className={`flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${remaining < 300_000 ? "text-fail" : "text-fg"}`}>
              <Icon name="timer" size={17} />
              <span>남은 시간 {fmtDuration(remaining)}</span>
            </span>
            {!run.paused && (
              <Button size="xs" tone="ghost" onClick={() => setPaused(true)}>
                <Icon name="pause" size={14} />
                일시정지
              </Button>
            )}
            <Button size="xs" tone="ghost" onClick={() => finish(run)}>
              시험 종료
            </Button>
          </div>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div inert={run.paused} className={`flex min-h-0 flex-1 flex-col ${run.paused ? "invisible" : ""}`}>
          <Workspace
            key={problem.id}
            problem={problem}
            schema={schemas.find((s) => s.id === problem.schema)!}
            mode="mock"
            mockRun={{ id: run.id, title: set.title }}
            paused={run.paused}
            onTick={onTick}
            onGraded={onGraded}
            draftSql={run.drafts?.[problem.id] ?? NO_DRAFT}
            onDraft={onDraft}
            footer={
              <div className="flex justify-between">
                <Button size="sm" tone="ghost" disabled={run.idx === 0} onClick={() => go(run.idx - 1)}>
                  이전 문제
                </Button>
                {run.idx < problems.length - 1 ? (
                  <Button size="sm" tone="ghost" onClick={() => go(run.idx + 1)}>
                    다음 문제
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => finish(run)}>
                    제출하고 종료
                  </Button>
                )}
              </div>
            }
          />
        </div>
        {run.paused && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-5 text-center">
            <Icon name="pause" size={32} className="text-accent" />
            <p className="text-xl font-extrabold tracking-[-0.03em]">일시정지</p>
            <Button onClick={() => setPaused(false)}>이어서 풀기</Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** 끝난 시험 결과. 문제마다 결과·시도 수·걸린 시간 */
function MockResult({ run, problems, backHref, onAgain }: { run: MockRun; problems: Problem[]; backHref: string; onAgain: () => void }) {
  const byId = new Map(problems.map((p) => [p.id, p]));
  const passed = passedCount(run);
  const total = run.problemIds.length;
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-6 lg:py-10">
      <BackHeader href={backHref} />
      <Card className="mt-5 flex items-center gap-5 p-5">
        <ProgressRing value={total ? passed / total : 0} size={88} stroke={10} label="정답 비율">
          <span className="font-mono text-lg font-extrabold">
            {passed}/{total}
          </span>
        </ProgressRing>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-[-0.03em]">결과</h1>
          <p className="mt-1 text-[15px] font-medium text-fg-2">
            {total}문제 중 {passed}문제 정답. 소요 {fmtDuration(run.usedMs)}.
          </p>
          <p className="mt-0.5 text-[12.5px] font-medium text-muted">{when.format(run.startedAt)}</p>
        </div>
      </Card>
      <ol className="mt-4 space-y-2">
        {run.problemIds.map((id, i) => {
          const p = byId.get(id);
          const a = run.items[id];
          return (
            <li key={id} className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 ring-1 ring-line ring-inset">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${a?.passed ? "bg-pass-soft text-pass-ink" : a?.tries ? "bg-fail-soft text-fail-ink" : "bg-surface-2 text-muted"}`}>
                <Icon name={a?.passed ? "check" : p ? FORMAT_ICON[p.format] : "write"} size={17} strokeWidth={a?.passed ? 2.6 : 1.85} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-bold">
                  <span className="mr-2 font-mono text-xs text-muted">{i + 1}</span>
                  {p ? (
                    <Link href={`/problems/${id}`} className="hover:underline">
                      {p.title}
                    </Link>
                  ) : (
                    id
                  )}
                </p>
                <p className="text-xs font-medium text-muted tabular-nums">
                  시도 {a?.tries ?? 0}회{a?.passed ? ` · 정답까지 ${fmtDuration(itemTime(a))}` : a?.ms ? ` · ${fmtDuration(a.ms)} 사용` : ""}
                  {p?.timeLimitMin ? ` · 권장 ${p.timeLimitMin}분` : ""}
                </p>
              </div>
              <Chip tone={a?.passed ? "pass" : a?.tries ? "fail" : "neutral"} size="sm">
                {a?.passed ? "정답" : a?.tries ? "오답" : "미제출"}
              </Chip>
            </li>
          );
        })}
      </ol>
      <div className="mt-7 flex gap-3">
        <Button tone="ghost" onClick={onAgain}>
          다시 보기
        </Button>
        <Button href={backHref} tone="ghost" className="border-0">
          문제 목록으로
        </Button>
      </div>
    </div>
  );
}

/** 이 시험의 지난 기록. 누르면 그때 결과를 다시 본다 */
function PastRuns({ runs, onOpen }: { runs: MockRun[]; onOpen: (run: MockRun) => void }) {
  return (
    <section className="mt-8" aria-labelledby="past-runs">
      <h2 id="past-runs" className="mx-0.5 mb-2.5 text-[15px] font-extrabold tracking-[-0.02em]">
        지난 기록
      </h2>
      <ol className="space-y-2">
        {runs.slice(0, 10).map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onOpen(r)} className="flex w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-left ring-1 ring-line ring-inset transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent">
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold">{when.format(r.startedAt)}</span>
                <span className="block text-xs font-medium text-muted tabular-nums">
                  {r.problemIds.length}문제 중 {passedCount(r)}문제 정답 · 소요 {fmtDuration(r.usedMs)}
                </span>
              </span>
              <Icon name="chevron" size={16} className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function BackHeader({ href }: { href: string }) {
  return (
    <div className="flex">
      <BackButton href={href} />
    </div>
  );
}
