import { z } from "zod";
import { SYNC_CODE } from "@/lib/sync/code";
import type { SyncData } from "@/lib/sync/merge";
import { MAX_CHARS, mergeInto } from "@/lib/sync/store";

const DayLog = z.object({ answered: z.number(), correct: z.number() });
const Body = z.object({
  code: z.string().regex(SYNC_CODE),
  /** 다른 기기에서 만든 코드에 붙을 때. 저장된 기록이 없으면 404 */
  join: z.boolean().optional(),
  data: z.object({
    progress: z.record(z.string(), z.looseObject({ passed: z.boolean(), attempts: z.number(), sql: z.record(z.string(), z.string()) })),
    skills: z.record(z.string(), z.looseObject({ lastAt: z.number() })),
    cards: z.record(z.string(), z.looseObject({ lastAt: z.number() })),
    days: z.record(z.string(), z.record(z.string(), DayLog)),
    notes: z.record(z.string(), z.looseObject({ id: z.string(), updatedAt: z.number() })).default({}),
    mocks: z.record(z.string(), z.looseObject({ id: z.string(), updatedAt: z.number() })).default({}),
  }),
});

const TOO_LARGE = "기록이 너무 커서 동기화할 수 없습니다.";

/** 이 기기의 기록을 코드에 저장된 기록과 합쳐 저장하고, 합친 기록을 돌려준다 */
export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_CHARS) return Response.json({ error: TOO_LARGE }, { status: 413 });
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {}
  const parsed = Body.safeParse(json);
  if (!parsed.success) return Response.json({ error: "동기화 요청이 올바르지 않습니다." }, { status: 400 });
  const { code, join, data } = parsed.data;
  const result = await mergeInto(`code:${code}`, data as unknown as SyncData, join);
  if (!result.ok) return Response.json({ error: result.reason === "missing" ? "없는 코드입니다." : TOO_LARGE }, { status: result.reason === "missing" ? 404 : 413 });
  return Response.json(result.data);
}
