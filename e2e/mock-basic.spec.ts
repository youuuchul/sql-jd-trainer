import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import type { SchemaDef } from "../lib/content/types";
import { problem, set } from "./content";
import { unlock } from "./helpers";

/** 문제마다 테이블이 다른 모의 시험: 문제를 넘기면 그 문제의 스키마로 바뀌고, 각 문제 정답이 통과한다 */
const SETS = ["archive-mock-basic", "archive-mock-4"];
const schemaTitle = (id: string) => (JSON.parse(readFileSync(`content/schemas/${id}.json`, "utf-8")) as SchemaDef).title;

const setEditor = async (page: Page, sql: string) => {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(sql);
};

for (const SET of SETS) test(`${SET}: 문제마다 그 문제의 테이블로 실행되고, 모두 맞히면 결과에 전 문항 정답`, async ({ page }) => {
  test.setTimeout(300_000);
  const mock = set(SET);
  const problems = mock.problems.map((id) => problem(id));
  expect(new Set(problems.map((p) => p.schema)).size, "문제마다 스키마가 따로 있다").toBeGreaterThan(1);

  await unlock(page);
  await page.goto(`/mock/${SET}`);
  await page.getByRole("button", { name: "시작" }).click();

  for (const [i, p] of problems.entries()) {
    await expect(page.getByText(`${i + 1} / ${problems.length}`)).toBeVisible();
    await expect(page.getByRole("heading", { name: p.title })).toBeVisible();
    if (p.format === "mcq") {
      for (const key of p.choices!.answer) await page.getByRole("button", { name: new RegExp(`^${key}\\s`) }).click();
      await page.getByRole("button", { name: "채점" }).click();
    } else {
      await expect(page.getByRole("heading", { name: schemaTitle(p.schema), exact: true })).toBeVisible();
      await expect(page.getByText("준비됨")).toBeVisible({ timeout: 90_000 });
      await setEditor(page, p.solutions!.postgres!);
      await page.getByRole("button", { name: /실행/ }).first().click();
    }
    await expect(page.getByText("정답", { exact: true }).filter({ visible: true })).toBeVisible();
    if (i < problems.length - 1) await page.getByRole("button", { name: "다음 문제" }).click();
  }

  await page.getByRole("button", { name: "시험 종료" }).click();
  await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();
  for (const p of problems) await expect(page.getByRole("listitem").filter({ hasText: p.title })).toContainText(/정답까지 \d+:\d\d/);
});
