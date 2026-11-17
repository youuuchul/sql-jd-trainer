import { notFound } from "next/navigation";
import { JdMockExam } from "@/components/JdMockExam";
import { LockGate } from "@/components/LockGate";
import { MockExam } from "@/components/workspace/MockExam";
import { getSchema, getSet, listSets, setProblems } from "@/lib/content/loader";
import { JD_MOCK_SET_ID } from "@/lib/jd/mock-set";

export const generateStaticParams = async () => [...(await listSets()).filter((s) => s.mode === "mock").map((s) => ({ set: s.id })), { set: JD_MOCK_SET_ID }];

export default async function MockPage({ params }: PageProps<"/mock/[set]">) {
  const { set: setId } = await params;
  if (setId === JD_MOCK_SET_ID) return <JdMockExam />;
  const set = await getSet(setId);
  if (!set) notFound();
  const schema = await getSchema(set.schema);
  if (!schema) notFound();
  const problems = await setProblems(set);
  // 원문 그대로 옮긴 세트는 문제마다 테이블이 달라 스키마가 여럿이다
  const others = await Promise.all([...new Set(problems.map((p) => p.schema))].filter((id) => id !== schema.id).map(getSchema));
  const schemas = [schema, ...others.filter((s) => s !== undefined)];
  return <LockGate locked={schemas.some((s) => s.locked)} title={set.title} render={() => <MockExam set={set} problems={problems} schemas={schemas} />} />;
}
