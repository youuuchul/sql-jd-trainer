"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CodeBlock } from "@/components/practice/Explanation";
import { BackButton } from "@/components/practice/SolveHeader";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { FORMAT_ICON, Icon } from "@/components/ui/icons";
import { DIFFICULTY_LABEL, SKILL_SHELF_LABEL, SKILL_SHELVES } from "@/lib/content/types";
import { useHydrated } from "@/lib/json-store";
import { deleteNote, liveNotes, noteInput, saveNote, useNoteStore, type Note, type NoteInput } from "@/lib/notes";
import { useProgressStore } from "@/lib/progress";
import type { SkillView } from "@/lib/skills";
import { noteHref } from "./links";
import { NoteForm, type SkillOption } from "./NoteForm";

const day = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" });

const optionsOf = (skills: SkillView[]): SkillOption[] =>
  SKILL_SHELVES.flatMap((shelf) => skills.filter((s) => s.shelf === shelf).map((s) => ({ id: s.id, title: s.title, group: SKILL_SHELF_LABEL[shelf] })));

const titleOf = (n: Note) => n.title ?? n.problemId ?? "";

function PageHead({ back, title, action }: { back: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <BackButton href={back} />
      <h1 className="min-w-0 flex-1 truncate text-[19px] font-extrabold tracking-[-0.03em] lg:text-[22px]">{title}</h1>
      {action}
    </div>
  );
}

/** 오답노트 목록. 유형으로 거른다 */
export function NotesList({ skills }: { skills: SkillView[] }) {
  const hydrated = useHydrated();
  const notes = liveNotes(useNoteStore());
  const [filter, setFilter] = useState<string | null>(null);
  const titles = new Map(skills.map((s) => [s.id, s.title]));
  const used = [...new Set(notes.flatMap((n) => n.skills))].filter((id) => titles.has(id));
  const shown = filter ? notes.filter((n) => n.skills.includes(filter)) : notes;
  return (
    <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-8 lg:px-10 lg:py-8">
      <PageHead
        back="/skills"
        title="오답노트"
        action={
          <Button href="/skills/notes/new" size="sm" tone="ghost">
            <Icon name="plus" size={16} />
            외부 문제
          </Button>
        }
      />
      {hydrated && used.length > 0 && (
        <div className="-mx-5 mt-5 overflow-x-auto px-5 lg:mx-0 lg:px-0" role="group" aria-label="유형으로 거르기">
          <div className="flex w-max gap-2">
            {[null, ...used].map((id) => (
              <button
                key={id ?? "all"}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`h-9 rounded-full px-3.5 text-[13.5px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${filter === id ? "bg-accent text-on-accent" : "bg-surface-2 text-fg-2 hover:bg-surface-3"}`}
              >
                {id ? titles.get(id) : "전체"}
              </button>
            ))}
          </div>
        </div>
      )}
      {hydrated && (
        <ul className="mt-4 space-y-2.5">
          {shown.map((n) => (
            <li key={n.id}>
              <Link href={noteHref(n.id)} className="hq-card flat block px-4 py-3.5 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{titleOf(n)}</span>
                  <Chip size="sm" tone={n.problemId ? "accent" : "neutral"}>
                    {n.problemId ? "앱 문제" : "외부"}
                  </Chip>
                </span>
                <span className="mt-1 line-clamp-2 block text-[13.5px] leading-[1.55] font-medium text-fg-2">{n.missed}</span>
                <span className="mt-1.5 block truncate text-xs font-medium text-muted">
                  {[...n.skills.map((id) => titles.get(id)).filter(Boolean), day.format(n.updatedAt)].join(" · ")}
                </span>
              </Link>
            </li>
          ))}
          {!shown.length && <li className="py-10 text-center text-sm font-medium text-muted">노트가 없습니다.</li>}
        </ul>
      )}
    </div>
  );
}

/** 외부 문제(프로그래머스 등) 노트 쓰기 */
export function NoteNew({ skills }: { skills: SkillView[] }) {
  const router = useRouter();
  const empty: NoteInput = { title: "", url: "", missed: "", wrongSql: "", fixedSql: "", skills: [] };
  return (
    <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-8 lg:px-10 lg:py-8">
      <PageHead back="/skills/notes" title="외부 문제 노트" />
      <div className="mt-5">
        <NoteForm external initial={empty} skills={optionsOf(skills)} onCancel={() => router.push("/skills/notes")} onSave={(n) => router.replace(noteHref(saveNote(n)))} />
      </div>
    </div>
  );
}

/** 노트 한 장. 고치기, 앱 문제면 다시 풀기, 같은 유형의 비슷한 문제 */
export function NoteView({ skills }: { skills: SkillView[] }) {
  const router = useRouter();
  const id = useSearchParams().get("id") ?? "";
  const hydrated = useHydrated();
  const saved = useNoteStore()[id];
  const progress = useProgressStore();
  const [editing, setEditing] = useState(false);
  if (!hydrated) return <div className="flex-1" />;
  const note = saved && !saved.deleted ? saved : undefined;
  if (!note)
    return (
      <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-8 lg:px-10 lg:py-8">
        <PageHead back="/skills/notes" title="오답노트" />
        <p className="py-12 text-center text-sm font-medium text-muted">노트를 찾을 수 없습니다.</p>
      </div>
    );

  const byId = new Map(skills.map((s) => [s.id, s]));
  const related = note.skills
    .flatMap((sid) => byId.get(sid)?.problems.filter((p) => p.primary) ?? [])
    .filter((p, i, all) => p.id !== note.problemId && all.findIndex((x) => x.id === p.id) === i)
    .sort((a, b) => Number(Boolean(progress[a.id]?.passed)) - Number(Boolean(progress[b.id]?.passed)))
    .slice(0, 5);

  if (editing) {
    const input = noteInput(note);
    return (
      <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-8 lg:px-10 lg:py-8">
        <PageHead back="/skills/notes" title={titleOf(note)} />
        <div className="mt-5">
          <NoteForm
            external={!note.problemId}
            initial={input}
            causes={note.causes}
            skills={optionsOf(skills)}
            onCancel={() => setEditing(false)}
            onSave={(n) => {
              saveNote({ ...n, problemId: note.problemId, title: note.problemId ? note.title : n.title, causes: note.causes }, note.id);
              setEditing(false);
            }}
            onDelete={() => {
              deleteNote(note.id);
              router.replace("/skills/notes");
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 pt-3 pb-8 lg:px-10 lg:py-8">
      <PageHead
        back="/skills/notes"
        title={titleOf(note)}
        action={
          <Button size="sm" tone="ghost" onClick={() => setEditing(true)}>
            고치기
          </Button>
        }
      />
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Chip size="sm" tone={note.problemId ? "accent" : "neutral"}>
          {note.problemId ? "앱 문제" : "외부 문제"}
        </Chip>
        {note.skills.map((sid) =>
          byId.has(sid) ? (
            <Link key={sid} href={`/skills/${sid}`} className="hq-chip sm hover:underline">
              {byId.get(sid)!.title}
            </Link>
          ) : null,
        )}
        <span className="text-xs font-medium text-muted">{day.format(note.updatedAt)}</span>
      </div>
      <section className="mt-5 rounded-2xl bg-surface p-4 ring-1 ring-line ring-inset">
        <h2 className="text-[12.5px] font-bold text-muted">놓친 점</h2>
        <p className="mt-1.5 text-[15px] leading-[1.65] font-medium whitespace-pre-wrap">{note.missed}</p>
        {note.causes && note.causes.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {note.causes.map((c) => (
              <li key={c} className="inline-flex min-h-6 items-center rounded-[7px] bg-note px-[9px] text-[12.5px] font-bold text-[#3e3000]">
                {c}
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="mt-4 grid gap-3">
        {note.wrongSql && <CodeBlock title="틀린 쿼리" code={note.wrongSql} />}
        {note.fixedSql && <CodeBlock title="고친 쿼리" code={note.fixedSql} />}
      </div>
      <div className="mt-5 flex flex-wrap gap-2.5">
        {note.problemId && (
          <Button href={`/problems/${note.problemId}`} size="sm">
            다시 풀기
          </Button>
        )}
        {note.url && (
          <Button href={note.url} target="_blank" rel="noopener noreferrer" size="sm" tone="ghost">
            <Icon name="ext" size={15} />
            원래 문제
          </Button>
        )}
      </div>
      {related.length > 0 && (
        <section className="mt-7" aria-labelledby="related">
          <h2 id="related" className="mx-0.5 mb-2.5 text-[15px] font-extrabold tracking-[-0.02em]">
            비슷한 문제
          </h2>
          <ul className="space-y-2">
            {related.map((p) => (
              <li key={p.id}>
                <Link href={`/problems/${p.id}`} className="hq-card flat flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${progress[p.id]?.passed ? "bg-pass-soft text-pass-ink" : "bg-surface-2 text-fg-2"}`}>
                    <Icon name={progress[p.id]?.passed ? "check" : FORMAT_ICON[p.format]} size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold">{p.title}</span>
                    <span className="block text-xs font-medium text-muted">
                      {DIFFICULTY_LABEL[p.difficulty]}
                      {p.timeLimitMin ? ` · 권장 ${p.timeLimitMin}분` : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
