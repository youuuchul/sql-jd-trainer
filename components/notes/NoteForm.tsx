"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { NoteInput } from "@/lib/notes";

export interface SkillOption {
  id: string;
  title: string;
  /** 묶음 이름. 주면 묶음별로 나눠 보인다 */
  group?: string;
}

const FIELD =
  "w-full rounded-xl bg-surface px-3 text-[16px] text-fg shadow-[inset_0_0_0_1.5px_var(--color-line)] outline-none placeholder:text-faint focus:shadow-[inset_0_0_0_2px_var(--color-accent)] lg:text-[14.5px]";
const SQL_FIELD = `${FIELD} min-h-[7.5rem] py-2.5 font-mono !text-[13px] leading-[1.55]`;
const LABEL = "mb-1.5 block text-[13px] font-bold text-fg-2";

/**
 * 오답노트 입력. 외부 문제면 이름·링크·고친 쿼리 칸이 더 있다.
 *
 * Args:
 *   external: 외부 문제 노트인지.
 *   initial: 처음 값.
 *   skills: 고를 수 있는 유형.
 *   causes: 진단된 오답 원인(읽기 전용).
 *   onDelete: 주면 삭제 버튼을 보인다.
 */
export function NoteForm({
  external,
  initial,
  skills,
  causes,
  onSave,
  onCancel,
  onDelete,
}: {
  external: boolean;
  initial: NoteInput;
  skills: SkillOption[];
  causes?: string[];
  onSave: (note: NoteInput) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const id = useId();
  const [note, setNote] = useState<NoteInput>(initial);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (patch: Partial<NoteInput>) => setNote((n) => ({ ...n, ...patch }));
  const toggle = (skill: string) => set({ skills: note.skills.includes(skill) ? note.skills.filter((s) => s !== skill) : [...note.skills, skill] });
  const valid = note.missed.trim() && (!external || note.title?.trim());
  const groups = [...new Set(skills.map((s) => s.group ?? ""))];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        const clean = (v?: string) => (v?.trim() ? v.trim() : undefined);
        onSave({ ...note, missed: note.missed.trim(), title: clean(note.title), url: clean(note.url), wrongSql: clean(note.wrongSql), fixedSql: clean(note.fixedSql) });
      }}
    >
      {external && (
        <>
          <div>
            <label htmlFor={`${id}-title`} className={LABEL}>
              문제 이름
            </label>
            <input id={`${id}-title`} required value={note.title ?? ""} onChange={(e) => set({ title: e.target.value })} className={`${FIELD} h-11`} />
          </div>
          <div>
            <label htmlFor={`${id}-url`} className={LABEL}>
              링크
            </label>
            <input id={`${id}-url`} type="url" inputMode="url" value={note.url ?? ""} onChange={(e) => set({ url: e.target.value })} placeholder="https://" className={`${FIELD} h-11`} />
          </div>
        </>
      )}
      {causes && causes.length > 0 && (
        <div>
          <p className={LABEL}>오답 원인</p>
          <ul className="flex flex-wrap gap-1.5">
            {causes.map((c) => (
              <li key={c} className="inline-flex min-h-6 items-center rounded-[7px] bg-note px-[9px] text-[12.5px] font-bold text-[#3e3000]">
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <label htmlFor={`${id}-missed`} className={LABEL}>
          놓친 점
        </label>
        <textarea id={`${id}-missed`} required rows={3} value={note.missed} onChange={(e) => set({ missed: e.target.value })} className={`${FIELD} py-2.5 leading-[1.55]`} />
      </div>
      <div>
        <label htmlFor={`${id}-wrong`} className={LABEL}>
          틀린 쿼리
        </label>
        <textarea id={`${id}-wrong`} spellCheck={false} value={note.wrongSql ?? ""} onChange={(e) => set({ wrongSql: e.target.value })} className={SQL_FIELD} />
      </div>
      {external && (
        <div>
          <label htmlFor={`${id}-fixed`} className={LABEL}>
            고친 쿼리
          </label>
          <textarea id={`${id}-fixed`} spellCheck={false} value={note.fixedSql ?? ""} onChange={(e) => set({ fixedSql: e.target.value })} className={SQL_FIELD} />
        </div>
      )}
      {skills.length > 0 && (
        <fieldset>
          <legend className={LABEL}>유형</legend>
          <div className={`space-y-2.5 ${groups.length > 1 ? "max-h-64 overflow-y-auto rounded-xl p-0.5" : ""}`}>
            {groups.map((g) => (
              <div key={g}>
                {g && <p className="mb-1 text-[12px] font-bold text-muted">{g}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {skills
                    .filter((s) => (s.group ?? "") === g)
                    .map((s) => {
                      const on = note.skills.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle(s.id)}
                          className={`h-8 rounded-full px-3 text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${on ? "bg-accent text-on-accent" : "bg-surface-2 text-fg-2 hover:bg-surface-3"}`}
                        >
                          {s.title}
                        </button>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      )}
      <div className="flex items-center gap-2.5 pt-1">
        {onDelete && (
          <Button type="button" tone="ghost" size="sm" onClick={confirmDelete ? onDelete : () => setConfirmDelete(true)} className="text-fail-ink">
            {confirmDelete ? "정말 삭제" : "삭제"}
          </Button>
        )}
        <Button type="button" tone="ghost" size="sm" onClick={onCancel} className="ml-auto">
          취소
        </Button>
        <Button type="submit" size="sm" disabled={!valid}>
          저장
        </Button>
      </div>
    </form>
  );
}
