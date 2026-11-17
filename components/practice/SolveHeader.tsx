"use client";
import Link from "next/link";
import { CAT_CLASS, CAT_SHORT } from "@/components/ui/category";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import type { SetCategory } from "@/lib/content/types";
import { useProgressStore } from "@/lib/progress";
import { splitSetTitle } from "./setTitle";

/** 문제 풀이 화면이 속한 세트 정보. 풀이 헤더의 위치·이전·다음에 쓴다 */
export interface SetNav {
  setId: string;
  setTitle: string;
  category: SetCategory;
  domain: string;
  items: { id: string; title: string }[];
  index: number;
  /** 유형에서 들어온 풀이: 돌아갈 주소, 머리에 쓸 이름, 이전·다음 주소에 붙일 질의 */
  back?: string;
  label?: string;
  query?: string;
}

const backOf = (nav?: SetNav) => (nav ? (nav.back ?? `/sets/${nav.setId}`) : "/practice");
const hrefOf = (nav: SetNav, id: string) => `/problems/${id}${nav.query ?? ""}`;

/** 정답 뒤 이어 갈 곳: 세트 안 다음 문제, 마지막 문제면 목록 */
export function NextAction({ nav }: { nav: SetNav }) {
  const next = nav.index < nav.items.length - 1 ? nav.items[nav.index + 1] : null;
  return next ? (
    <Button href={hrefOf(nav, next.id)} size="xs">
      다음 문제
    </Button>
  ) : (
    <Button href={backOf(nav)} tone="ghost" size="xs">
      목록으로
    </Button>
  );
}
const kickerOf = (nav: SetNav) => nav.label ?? CAT_SHORT[nav.category];

/** 뒤로 버튼의 접근성 이름은 실제 목적지를 따른다 */
const backLabel = (href: string) => (href.startsWith("/sets/") ? "세트로 돌아가기" : href.startsWith("/practice") ? "코스로 돌아가기" : href.startsWith("/skills/notes") ? "오답노트로 돌아가기" : href.startsWith("/skills") ? "유형으로 돌아가기" : href.startsWith("/jd") ? "공고로 돌아가기" : "돌아가기");

export function BackButton({ href }: { href: string }) {
  return (
    <Link
      href={href}
      aria-label={backLabel(href)}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface text-fg-2 shadow-[inset_0_0_0_1.5px_var(--color-line-2),0_2px_0_var(--color-line-2)] focus-visible:outline-2 focus-visible:outline-accent dark:shadow-[inset_0_0_0_1px_var(--color-line-2)]"
    >
      <Icon name="back" size={21} />
    </Link>
  );
}

/** 모바일 풀이 머리: 뒤로 · 위치와 제목 · 스키마 버튼 */
export function SolveTopMobile({ nav, title, onSchema, schemaOpen }: { nav?: SetNav; title: string; onSchema: () => void; schemaOpen: boolean }) {
  return (
    <div className="flex h-[58px] items-center gap-2.5 pr-3.5 pl-3">
      <BackButton href={backOf(nav)} />
      <div className="min-w-0 flex-1">
        {nav && (
          <p className={`${CAT_CLASS[nav.category]} hq-catink text-xs font-bold`}>
            {kickerOf(nav)} · {nav.index + 1} / {nav.items.length}
          </p>
        )}
        <p className="truncate text-[16.5px] leading-[1.3] font-extrabold tracking-[-0.025em]">{title}</p>
      </div>
      <button
        type="button"
        onClick={onSchema}
        aria-label="스키마"
        aria-pressed={schemaOpen}
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-line-2 ring-inset focus-visible:outline-2 focus-visible:outline-accent ${schemaOpen ? "bg-accent-soft text-accent-ink" : "bg-surface text-fg-2"}`}
      >
        <Icon name="db" size={21} />
      </button>
    </div>
  );
}

/** 데스크톱 풀이 머리: 뒤로 · 분류와 세트 · 진행 막대 · 이전/다음 */
export function SolveTopDesktop({ nav }: { nav?: SetNav }) {
  const store = useProgressStore();
  const prev = nav && nav.index > 0 ? nav.items[nav.index - 1] : null;
  const next = nav && nav.index < nav.items.length - 1 ? nav.items[nav.index + 1] : null;
  return (
    <header className={`mb-3 flex h-11 shrink-0 items-center gap-3 ${nav ? CAT_CLASS[nav.category] : ""}`}>
      <BackButton href={backOf(nav)} />
      {nav && (
        <>
          <span className="hq-catink text-sm font-bold">
            {nav.label ?? `${CAT_SHORT[nav.category]} · ${splitSetTitle(nav.setTitle, nav.category).name}`}
          </span>
          <span className="ml-1.5 flex gap-1.5" aria-hidden="true">
            {nav.items.map((it, i) => {
              const pr = store[it.id];
              return <i key={it.id} className={`h-2 w-[26px] rounded border-0 ${pr?.passed ? "bg-[var(--cat)]" : pr?.attempts ? "bg-fail" : "bg-surface-3"} ${i === nav.index ? "ring-2 ring-fg-2/50 ring-offset-1 ring-offset-bg" : ""}`} />;
            })}
          </span>
          <span className="font-mono text-[12.5px] text-muted">
            {nav.index + 1} / {nav.items.length}
          </span>
          <span className="ml-auto flex gap-2">
            {prev ? (
              <Button href={hrefOf(nav, prev.id)} tone="ghost" size="xs">
                이전
              </Button>
            ) : (
              <Button tone="off" size="xs" disabled>
                이전
              </Button>
            )}
            {next ? (
              <Button href={hrefOf(nav, next.id)} tone="ghost" size="xs">
                다음
              </Button>
            ) : (
              <Button tone="off" size="xs" disabled>
                다음
              </Button>
            )}
          </span>
        </>
      )}
    </header>
  );
}
