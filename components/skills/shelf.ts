import { CAT_CLASS } from "@/components/ui/category";
import type { SetCategory, SkillShelf } from "@/lib/content/types";

/** 선반 색은 분류 색을 빌려 쓴다. 문법·값은 기초 색, 날짜·윈도우 함수는 리뷰 색, 분석 패턴은 직무 색 */
export const SHELF_CATEGORY: Record<SkillShelf, SetCategory> = {
  basics: "basics",
  value: "basics",
  date: "review",
  window: "review",
  pattern: "job",
};

export const SHELF_CLASS = Object.fromEntries(Object.entries(SHELF_CATEGORY).map(([shelf, cat]) => [shelf, CAT_CLASS[cat]])) as Record<SkillShelf, string>;
