import { NoteNew } from "@/components/notes/NotesPages";
import { listSkillViews } from "@/lib/content/skill-index";

export default async function NewNotePage() {
  return <NoteNew skills={await listSkillViews()} />;
}
