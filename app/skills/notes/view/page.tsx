import { Suspense } from "react";
import { NoteView } from "@/components/notes/NotesPages";
import { listSkillViews } from "@/lib/content/skill-index";

export default async function NoteViewPage() {
  const skills = await listSkillViews();
  return (
    <Suspense fallback={<div className="flex-1" />}>
      <NoteView skills={skills} />
    </Suspense>
  );
}
