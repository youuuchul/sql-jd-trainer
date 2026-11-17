"use client";
import { useState, useSyncExternalStore } from "react";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/icons";
import type { SolveClock } from "@/lib/solve-clock";
import { fmtDuration, lastSolved, type SolveSession, type SolveTry } from "@/lib/solve-log";

const when = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

/** 권장 시간 옆 풀이 시간. 푸는 중이면 흐르는 시간, 이미 푼 문제를 다시 보는 중이면 마지막 기록 */
export function SolveTime({ clock, sessions }: { clock: SolveClock; sessions?: SolveSession[] }) {
  const sec = useSyncExternalStore(
    clock.subscribe,
    () => {
      const ms = clock.liveMs();
      return ms === null ? -1 : Math.floor(ms / 1000);
    },
    () => -1,
  );
  if (sec >= 0)
    return (
      <span role="timer" aria-label="풀이 시간" className="inline-flex items-center gap-1 font-mono text-[12.5px] font-semibold text-fg-2 tabular-nums">
        <Icon name="timer" size={14} />
        {fmtDuration(sec * 1000)}
      </span>
    );
  const last = lastSolved(sessions);
  return last ? <span className="text-[12.5px] font-semibold text-pass-ink tabular-nums">내 기록 {fmtDuration(last.passMs!)}</span> : null;
}

/** 문제 칸 아래 풀이 기록. 세션마다 채점 순서와 그때의 쿼리를 펼쳐 본다 */
export function SolveHistory({ sessions, hasNote, onNote }: { sessions?: SolveSession[]; hasNote: boolean; onNote: () => void }) {
  const list = [...(sessions ?? [])].reverse();
  return (
    <section className="mt-6 border-t border-line pt-4" aria-labelledby="solve-history">
      <div className="flex items-center justify-between gap-3">
        <h2 id="solve-history" className="text-[12.5px] font-bold tracking-[0.01em] text-muted">
          풀이 기록
        </h2>
        <button type="button" onClick={onNote} className="inline-flex items-center gap-1 text-[13px] font-bold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          <Icon name="note" size={15} />
          {hasNote ? "노트 보기" : "노트 쓰기"}
        </button>
      </div>
      {list.length > 0 && (
        <ol className="mt-2.5 space-y-2">
          {list.map((s) => (
            <SessionItem key={s.id} session={s} />
          ))}
        </ol>
      )}
    </section>
  );
}

/** 세션 한 줄. 채점 순서는 눌러서 펼친다 */
function SessionItem({ session: s }: { session: SolveSession }) {
  const [open, setOpen] = useState(false);
  const passed = s.passMs !== undefined;
  return (
    <li className="rounded-[14px] bg-surface ring-1 ring-line ring-inset">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2.5 rounded-[14px] px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-bold">
            {when.format(s.startedAt)} · {s.mock ? s.mock.title : "연습"}
          </span>
          <span className="block text-[12px] font-medium text-muted tabular-nums">
            시도 {s.tries.length}회 · {passed ? `정답까지 ${fmtDuration(s.passMs!)}` : `${fmtDuration(s.activeMs)} 풀이`}
          </span>
        </span>
        <Chip size="sm" tone={passed ? "pass" : s.tries.length ? "fail" : "neutral"}>
          {passed ? "통과" : s.tries.length ? "미통과" : "채점 전"}
        </Chip>
        <Icon name="chevron" size={16} className={`shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && s.tries.length > 0 && (
        <ol className="space-y-2 border-t border-line px-3 py-2.5" aria-label="채점 순서">
          {s.tries.map((t, i) => (
            <TryRow key={`${t.at}-${i}`} t={t} />
          ))}
        </ol>
      )}
    </li>
  );
}

function TryRow({ t }: { t: SolveTry }) {
  const [show, setShow] = useState(false);
  return (
    <li>
      <div className="flex items-start gap-2 text-[12.5px] leading-[1.5]">
        <span className="w-11 shrink-0 font-mono font-semibold text-muted tabular-nums">{fmtDuration(t.ms)}</span>
        <Icon name={t.pass ? "ccircle" : "xcircle"} size={17} label={t.pass ? "정답" : "오답"} className={`mt-px shrink-0 ${t.pass ? "text-pass" : "text-fail"}`} />
        <span className="min-w-0 flex-1 font-medium text-fg-2">{t.pass ? "통과" : (t.causes?.join(" · ") ?? "결과가 다릅니다")}</span>
        {t.sql && (
          <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="shrink-0 font-bold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent">
            {show ? "접기" : "쿼리"}
          </button>
        )}
      </div>
      {show && t.sql && <pre className="mt-1.5 overflow-x-auto rounded-[10px] bg-surface-2 p-2.5 font-mono text-[11.5px] leading-[1.55] text-fg-2">{t.sql}</pre>}
    </li>
  );
}
