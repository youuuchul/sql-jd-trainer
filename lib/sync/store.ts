import "server-only";
import { Redis } from "@upstash/redis";
import { EMPTY_SYNC, mergeSync, type SyncData } from "./merge";

/**
 * 동기화 기록의 주인. 지금은 동기화 코드("code:ABCD-EFGH-JKMN")만 쓰고, 간편 로그인을 붙이면 계정("user:<id>")을 쓴다.
 */
export type Owner = `code:${string}` | `user:${string}`;

interface Doc extends SyncData {
  v: 1;
}
/** 다른 주인으로 옮겨 간 기록. 이 주인으로 들어온 요청은 alias 의 기록을 읽고 쓴다 */
interface Alias {
  v: 1;
  alias: Owner;
}

const TTL_SEC = 60 * 60 * 24 * 180;
export const MAX_CHARS = 900_000;
const redis = Redis.fromEnv();
const keyOf = (owner: Owner) => `sjt:sync:${owner}`;

const resolve = async (owner: Owner): Promise<{ owner: Owner; doc: Doc | null }> => {
  const stored = await redis.get<Doc | Alias>(keyOf(owner));
  if (stored && "alias" in stored) return { owner: stored.alias, doc: await redis.get<Doc>(keyOf(stored.alias)) };
  return { owner, doc: stored };
};

export type MergeResult = { ok: true; data: SyncData } | { ok: false; reason: "missing" | "too-large" };

/**
 * owner 의 기록에 data 를 합쳐 저장하고 합친 기록을 돌려준다. 별칭이면 옮겨 간 주인의 기록에 쓴다.
 *
 * Args:
 *   owner: 기록 주인.
 *   data: 이 기기의 기록.
 *   mustExist: true 면 저장된 기록이 없을 때 새로 만들지 않는다.
 */
export const mergeInto = async (owner: Owner, data: SyncData, mustExist = false): Promise<MergeResult> => {
  const target = await resolve(owner);
  if (!target.doc && mustExist) return { ok: false, reason: "missing" };
  const merged = mergeSync({ ...EMPTY_SYNC, ...target.doc }, data);
  if (JSON.stringify(merged).length > MAX_CHARS) return { ok: false, reason: "too-large" };
  const doc: Doc = { v: 1, ...merged };
  // 바뀐 게 없으면 다시 쓰지 않고 보관 기간만 늘린다
  const same = target.doc !== null && JSON.stringify(doc) === JSON.stringify(target.doc);
  if (same) await redis.expire(keyOf(target.owner), TTL_SEC);
  else await redis.set(keyOf(target.owner), doc, { ex: TTL_SEC });
  if (target.owner !== owner) await redis.expire(keyOf(owner), TTL_SEC);
  return { ok: true, data: merged };
};

/**
 * from 의 기록을 to 에 합치고 from 을 to 를 가리키는 별칭으로 바꾼다. 간편 로그인 때 코드 기록을 계정으로 옮기는 데 쓴다.
 * 별칭이 된 뒤에도 from 으로 동기화하는 기기는 to 의 기록을 읽고 쓴다.
 */
export const migrateOwner = async (from: Owner, to: Owner): Promise<MergeResult> => {
  const source = await resolve(from);
  if (source.owner === to) return mergeInto(to, EMPTY_SYNC);
  const result = await mergeInto(to, source.doc ?? EMPTY_SYNC);
  if (result.ok) await redis.set(keyOf(from), { v: 1, alias: to } satisfies Alias, { ex: TTL_SEC });
  return result;
};
