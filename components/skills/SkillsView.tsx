"use client";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Icon } from "@/components/ui/icons";
import { SKILL_SHELVES, SKILL_SHELF_LABEL } from "@/lib/content/types";
import { useNow } from "@/lib/daily/store";
import { useHydrated } from "@/lib/json-store";
import { liveNotes, useNoteStore } from "@/lib/notes";
import { useProgressStore } from "@/lib/progress";
import { useSkillStore, type SkillView } from "@/lib/skills";
import { noteHref } from "@/components/notes/links";

/** 유형 탭: 오답노트, 묶음 바로가기, 묶음(기본 문법·값 다루기·날짜·시간·윈도우 함수·분석 패턴)별 유형 목록. 문제가 없는 유형은 그리지 않는다 */
export function SkillsView({ skills }: { skills: SkillView[] }) {
  const progress = useProgressStore();
  const reviews = useSkillStore();
  const [now] = useNow();
  const shelves = SKILL_SHELVES.map((shelf) => ({ shelf, items: skills.filter((s) => s.shelf === shelf && s.problems.length > 0) })).filter((g) => g.items.length);
  return (
    <div className="mx-auto w-full max-w-[560px] px-5 pt-1 pb-8 lg:max-w-[1040px] lg:px-10 lg:pt-6">
      <header className="flex h-12 items-center">
        <h1 className="text-[19px] font-extrabold tracking-[-0.03em] lg:text-[24px]">유형</h1>
      </header>
      <NotesCard />
      <nav aria-label="유형 묶음" className="-mx-5 mt-5 overflow-x-auto px-5 lg:mx-0 lg:px-0">
        <ul className="flex w-max gap-2">
          {shelves.map(({ shelf }) => (
            <li key={shelf}>
              <a href={`#shelf-${shelf}`} className="inline-flex h-9 items-center rounded-full bg-surface-2 px-3.5 text-[13.5px] font-bold text-fg-2 transition-colors hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent">
                {SKILL_SHELF_LABEL[shelf]}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-5 lg:columns-2 lg:gap-8">
        {shelves.map(({ shelf, items }) => {
          return (
            <section key={shelf} id={`shelf-${shelf}`} className="mb-7 scroll-mt-4 break-inside-avoid" aria-labelledby={`shelf-${shelf}-title`}>
              <h2 id={`shelf-${shelf}-title`} className="mx-0.5 mb-2.5 text-[16px] font-extrabold tracking-[-0.02em]">
                {SKILL_SHELF_LABEL[shelf]}
              </h2>
              <ul className="rounded-[20px] bg-surface p-[1.5px] shadow-[inset_0_0_0_1.5px_var(--color-line),0_3px_0_var(--color-line)] dark:shadow-[inset_0_0_0_1px_var(--color-line)]">
                {items.map((s, i) => {
                  const done = s.problems.filter((p) => progress[p.id]?.passed).length;
                  const due = now > 0 && reviews[s.id] !== undefined && reviews[s.id].due <= now;
                  return (
                    <li key={s.id} className={i ? "border-t border-line" : ""}>
                      <Link
                        href={`/skills/${s.id}`}
                        className={`flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${i === 0 ? "rounded-t-[18.5px]" : ""} ${i === items.length - 1 ? "rounded-b-[18.5px]" : ""}`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-bold tracking-[-0.01em]">{s.title}</span>
                          <span className="block truncate text-[12.5px] font-medium text-muted">{s.summary}</span>
                        </span>
                        {due && (
                          <Chip tone="flame" size="sm">
                            복습
                          </Chip>
                        )}
                        <span className={`shrink-0 text-[12.5px] font-bold tabular-nums ${done && done === s.problems.length ? "text-pass-ink" : "text-muted"}`} aria-label={`${s.problems.length}문제 중 ${done}문제 통과`}>
                          {done} / {s.problems.length}
                        </span>
                        <Icon name="chevron" size={16} className="shrink-0 text-faint" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** 오답노트 요약: 최근 노트 세 장과 외부 문제 노트 추가 */
function NotesCard() {
  const hydrated = useHydrated();
  const notes = liveNotes(useNoteStore());
  return (
    <section aria-labelledby="notes-title" className="hq-card p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="notes-title" className="flex items-center gap-2 text-[16px] font-extrabold tracking-[-0.02em]">
          <Icon name="note" size={19} className="text-accent" />
          오답노트
          {hydrated && notes.length > 0 && <span className="text-[13px] font-bold text-muted tabular-nums">{notes.length}</span>}
        </h2>
        {hydrated && notes.length > 0 && (
          <Link href="/skills/notes" className="text-[13px] font-bold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent">
            전체 보기
          </Link>
        )}
      </div>
      {hydrated && notes.length > 0 ? (
        <ul className="mt-1.5">
          {notes.slice(0, 3).map((n, i) => (
            <li key={n.id} className={i ? "border-t border-line" : ""}>
              <Link href={noteHref(n.id)} className="block py-2.5 focus-visible:outline-2 focus-visible:outline-accent">
                <span className="block truncate text-[14px] font-bold">{n.title ?? n.problemId}</span>
                <span className="block truncate text-[12.5px] font-medium text-muted">{n.missed}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-[13px] font-medium text-muted">틀린 문제의 풀이 기록에서 남긴 노트가 여기에 모입니다.</p>
      )}
      <Button href="/skills/notes/new" tone="ghost" size="sm" full className="mt-3">
        <Icon name="plus" size={16} />
        외부 문제 노트
      </Button>
    </section>
  );
}
