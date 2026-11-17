import { NotesList } from "@/components/notes/NotesPages";
import { listSkillViews } from "@/lib/content/skill-index";

export default async function NotesPage() {
  return <NotesList skills={await listSkillViews()} />;
}
