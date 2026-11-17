import { expect, test, type Page } from "@playwright/test";
import { problem, set } from "./content";

/** 모의 시험: 일시정지, 화면을 떠났다 와서 이어 풀기, 문제별 시간과 지난 기록 */
const SET = "archive-mock-3";

const setEditor = async (page: Page, sql: string) => {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(sql);
};
const remaining = (page: Page) => page.getByText(/^남은 시간 \d+:\d\d(:\d\d)?$/).first().innerText();

test("모의 시험: 일시정지하면 시간이 멈추고 문제가 가려지며, 떠났다 와도 남은 시간·정답·작성 중 쿼리가 이어진다", async ({ page }) => {
  test.setTimeout(240_000);
  const mock = set(SET);
  const [first, second] = mock.problems.map((id) => problem(id));
  // 연습에서 써 둔 쿼리가 시험 편집기에 들어오지 않는다
  await page.addInitScript((id) => {
    if (!localStorage.getItem("sjt:progress:v1")) localStorage.setItem("sjt:progress:v1", JSON.stringify({ [id]: { passed: false, attempts: 0, sql: { postgres: "SELECT 'practice draft'" } } }));
  }, first.id);
  await page.goto(`/mock/${SET}`);
  await page.getByRole("button", { name: "시작" }).click();
  await expect(page.getByText("준비됨")).toBeVisible({ timeout: 90_000 });
  await expect(page.locator(".cm-content")).not.toContainText("practice draft");

  await setEditor(page, first.solutions!.postgres!);
  await page.getByRole("button", { name: /실행/ }).first().click();
  await expect(page.getByText("정답", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "일시정지" }).click();
  await expect(page.getByText("일시정지", { exact: true })).toBeVisible();
  await expect(page.locator(".cm-content")).toBeHidden();
  const paused = await remaining(page);
  await page.waitForTimeout(2500);
  expect(await remaining(page)).toBe(paused);
  await page.getByRole("button", { name: "이어서 풀기" }).click();
  await expect(page.locator(".cm-content")).toBeVisible();

  await page.getByRole("button", { name: "다음 문제" }).click();
  await expect(page.getByText(`2 / ${mock.problems.length}`)).toBeVisible();
  await setEditor(page, "SELECT 'draft for second'");
  await page.waitForTimeout(800);

  await page.goto("/skills");
  await page.goto(`/mock/${SET}`);
  await expect(page.getByText("풀던 시험이 있습니다")).toBeVisible();
  await expect(page.getByText(new RegExp(`${mock.problems.length}문제 중 1문제 정답`))).toBeVisible();
  await page.getByRole("button", { name: "이어서 풀기" }).click();
  await expect(page.getByText(`2 / ${mock.problems.length}`)).toBeVisible();
  await expect(page.locator(".cm-content")).toContainText("draft for second");
  await expect(page.getByRole("button", { name: "1", exact: true })).toHaveClass(/bg-pass-soft/);

  await page.getByRole("button", { name: "시험 종료" }).click();
  await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();
  const rows = page.getByRole("listitem");
  await expect(rows.filter({ hasText: first.title })).toContainText(/정답까지 \d+:\d\d/);
  await expect(rows.filter({ hasText: second.title })).toContainText(/\d+:\d\d 사용/);

  await page.getByRole("button", { name: "다시 보기" }).click();
  await expect(page.getByText("풀던 시험이 있습니다")).toHaveCount(0);
  const past = page.getByRole("region", { name: "지난 기록" }).getByRole("button");
  await expect(past).toHaveCount(1);
  await expect(past).toContainText(`${mock.problems.length}문제 중 1문제 정답`);
  await past.click();
  await expect(page.getByRole("heading", { name: "결과" })).toBeVisible();

  // 시험에서 푼 기록은 문제 풀이 기록에도 시험 이름으로 남는다
  await page.goto(`/problems/${first.id}`);
  await expect(page.getByRole("region", { name: "풀이 기록" }).getByRole("listitem").first()).toContainText(mock.title);
});
