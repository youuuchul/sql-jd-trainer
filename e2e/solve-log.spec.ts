import { expect, test, type Page } from "@playwright/test";
import { problem } from "./content";

/** 풀이 기록: 문제를 연 뒤 채점마다 시간·결과·쿼리가 남고, 정답까지 걸린 시간을 보여 준다 */
const ID = "rt-13-parking-fee-rate-band";
const WRONG = "SELECT 1 AS parking_id";

const setEditor = async (page: Page, sql: string) => {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(sql);
};
const run = async (page: Page, sql: string) => {
  await setEditor(page, sql);
  await page.getByRole("button", { name: /실행/ }).first().click();
};
const timerSec = async (page: Page) => {
  const [m, s] = (await page.getByRole("timer", { name: "풀이 시간" }).innerText()).trim().split(":").map(Number);
  return m * 60 + s;
};
const history = (page: Page) => page.getByRole("region", { name: "풀이 기록" });

test("연습: 시도마다 기록이 남고 정답 배너에 걸린 시간·시도 수, 새로고침 뒤에도 기록과 내 기록이 남는다", async ({ page }) => {
  await page.goto(`/problems/${ID}`);
  await expect(page.getByText("준비됨")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole("timer", { name: "풀이 시간" })).toBeVisible();

  await run(page, WRONG);
  await expect(page.getByText("오답", { exact: true })).toBeVisible();
  await run(page, problem(ID).solutions!.postgres!);
  await expect(page.getByText("정답", { exact: true })).toBeVisible();
  await expect(page.getByText(/정답까지 \d+(분 )?\d*초? · 시도 2회/)).toBeVisible();
  // 정답 뒤에는 흐르는 시간 대신 내 기록
  await expect(page.getByRole("timer", { name: "풀이 시간" })).toHaveCount(0);
  await expect(page.getByText(/^내 기록 \d+:\d\d$/)).toBeVisible();

  const session = history(page).getByRole("listitem").first();
  await expect(session).toContainText("연습");
  await expect(session).toContainText("시도 2회");
  await expect(session).toContainText("통과");
  await history(page).getByRole("button", { name: /연습/ }).click();
  const tries = history(page).getByRole("list", { name: "채점 순서" }).getByRole("listitem");
  await expect(tries).toHaveCount(2);
  await expect(tries.nth(0).getByRole("img", { name: "오답" })).toBeVisible();
  await expect(tries.nth(1).getByRole("img", { name: "정답" })).toBeVisible();
  await tries.nth(0).getByRole("button", { name: "쿼리" }).click();
  await expect(tries.nth(0).locator("pre")).toHaveText(WRONG);

  await page.reload();
  await expect(history(page).getByRole("listitem").first()).toContainText("시도 2회");
  await expect(page.getByText(/^내 기록 \d+:\d\d$/)).toBeVisible();
  // 이미 푼 문제를 다시 열기만 하면 새 기록이 생기지 않는다
  await expect(history(page).getByRole("button", { name: /연습/ })).toHaveCount(1);
});

test("연습: 다른 탭에 가 있는 동안은 풀이 시간이 흐르지 않는다", async ({ page }) => {
  await page.goto(`/problems/${ID}`);
  await expect(page.getByRole("timer", { name: "풀이 시간" })).toBeVisible();
  await page.waitForTimeout(2200);
  const before = await timerSec(page);
  expect(before).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(3500);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(1200);
  const after = await timerSec(page);
  expect(after - before).toBeLessThanOrEqual(2);
});
