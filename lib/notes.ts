"use client";
import { createJsonStore } from "@/lib/json-store";

/**
 * 오답노트 한 장. 앱 문제 노트는 문제마다 하나(id = p:문제id), 외부 문제(프로그래머스 등) 노트는 여러 장이다.
 * 지우면 기기 사이에 지운 것이 퍼지도록 deleted 로만 표시한다.
 */
export interface Note {
  id: string;
  /** 앱 문제 노트면 그 문제 */
  problemId?: string;
  /** 외부 문제 이름 */
  title?: string;
  url?: string;
  /** 놓친 점 */
  missed: string;
  wrongSql?: string;
  fixedSql?: string;
  /** 노트를 쓸 때 진단된 오답 원인 */
  causes?: string[];
  /** 이어진 유형(Skill.id) */
  skills: string[];
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export type NoteInput = Omit<Note, "id" | "createdAt" | "updatedAt" | "deleted">;
export type NoteStore = Record<string, Note>;

export const NOTES_KEY = "sjt:notes:v1";
const store = createJsonStore<NoteStore>(NOTES_KEY, {}, true);

export const useNoteStore = store.useStore;

export const problemNoteId = (problemId: string) => `p:${problemId}`;

/** 저장된 노트에서 입력 칸 값만 뽑는다 */
export const noteInput = (n: Note): NoteInput => ({
  problemId: n.problemId,
  title: n.title,
  url: n.url,
  missed: n.missed,
  wrongSql: n.wrongSql,
  fixedSql: n.fixedSql,
  causes: n.causes,
  skills: n.skills,
});

/** 지우지 않은 노트, 최근에 고친 순 */
export const liveNotes = (notes: NoteStore): Note[] =>
  Object.values(notes)
    .filter((n) => !n.deleted)
    .sort((a, b) => b.updatedAt - a.updatedAt);

/**
 * 노트를 저장한다. id 가 없으면 앱 문제 노트는 문제 id 로, 외부 문제 노트는 새 id 로 만든다.
 *
 * Returns:
 *   저장한 노트 id.
 */
export const saveNote = (input: NoteInput, id?: string): string => {
  const notes = store.read();
  const now = Date.now();
  const key = id ?? (input.problemId ? problemNoteId(input.problemId) : `x:${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`);
  const prev = notes[key];
  store.write({ ...notes, [key]: { ...input, id: key, createdAt: prev && !prev.deleted ? prev.createdAt : now, updatedAt: now } });
  return key;
};

export const deleteNote = (id: string) => {
  const notes = store.read();
  const prev = notes[id];
  if (!prev) return;
  store.write({ ...notes, [id]: { id, skills: [], missed: "", createdAt: prev.createdAt, updatedAt: Date.now(), deleted: true } });
};
