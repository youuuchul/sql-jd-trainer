import { stripComments } from "@/lib/engine/sql-utils";
import type { Problem, SchemaDef } from "./types";

/**
 * 정답 쿼리(모든 방언)에 이름이 나오는 스키마 테이블. 주석·문자열 안과 점 뒤(컬럼·데이터셋 경로) 이름은 세지 않는다.
 *
 * Returns:
 *   테이블 이름 집합. 정답 쿼리가 없는 문제(객관식 등)는 빈 집합.
 */
export const usedTables = (problem: Problem, schema: SchemaDef): Set<string> => {
  const sql = Object.values(problem.solutions ?? {})
    .map((s) => stripComments(s).replace(/'(?:[^'\\]|\\.|'')*'/g, "''"))
    .join("\n");
  return new Set(schema.tables.map((t) => t.name).filter((name) => new RegExp(`(?<![.\\w])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`, "i").test(sql)));
};
