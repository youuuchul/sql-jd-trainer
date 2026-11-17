"use client";
import { NoteForm, type SkillOption } from "@/components/notes/NoteForm";
import { Sheet } from "@/components/ui/Sheet";
import type { Problem } from "@/lib/content/types";
import { deleteNote, noteInput, problemNoteId, saveNote, useNoteStore, type NoteInput } from "@/lib/notes";
import type { SolveSession } from "@/lib/solve-log";

/** 가장 최근 오답과 그때의 쿼리. 쿼리가 앞 채점과 같아 비어 있으면 그 앞에서 찾는다 */
const latestWrong = (sessions?: SolveSession[]): { sql?: string; causes?: string[] } | undefined => {
  for (const s of [...(sessions ?? [])].reverse()) {
    const i = s.tries.findLastIndex((t) => !t.pass);
    if (i === -1) continue;
    const sql = s.tries.slice(0, i + 1).findLast((t) => t.sql !== undefined)?.sql;
    return { sql, causes: s.tries[i].causes };
  }
  return undefined;
};

/** 풀이 화면의 오답노트. 처음 쓸 때는 가장 최근 오답의 쿼리와 원인, 대표 유형을 채워 둔다 */
export function NoteSheet({ problem, sessions, skills, onClose }: { problem: Problem; sessions?: SolveSession[]; skills: SkillOption[]; onClose: () => void }) {
  const saved = useNoteStore()[problemNoteId(problem.id)];
  const live = saved && !saved.deleted ? saved : undefined;
  const wrong = latestWrong(sessions);
  const initial: NoteInput = live ? noteInput(live) : { problemId: problem.id, missed: "", wrongSql: wrong?.sql, causes: wrong?.causes, skills: problem.skills.slice(0, 1) };
  return (
    <Sheet label="오답노트" onClose={onClose} wide>
      <h2 className="text-xl font-extrabold tracking-[-0.03em]">오답노트</h2>
      <p className="mt-1 mb-4 truncate text-[13.5px] font-medium text-muted">{problem.title}</p>
      <NoteForm
        external={false}
        initial={initial}
        skills={skills}
        causes={initial.causes}
        onCancel={onClose}
        onSave={(n) => {
          saveNote({ ...n, problemId: problem.id, title: problem.title, causes: initial.causes });
          onClose();
        }}
        onDelete={
          live
            ? () => {
                deleteNote(live.id);
                onClose();
              }
            : undefined
        }
      />
    </Sheet>
  );
}
