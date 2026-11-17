import { expect, test, type Page } from "@playwright/test";
import { problem } from "./content";

/** 오답노트: 풀이 화면에서 틀린 쿼리·원인을 채워 남기고, 유형 탭에서 모아 본다. 외부 문제 노트도 쓴다 */
const ID = "rt-28-room-available-7-nights-price";

const setEditor = async (page: Page, sql: string) => {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(sql);
};

test("앱 문제 노트: 오답 배너에서 열면 틀린 쿼리·원인이 채워지고, 유형 탭·유형 상세·노트 화면에서 본다", async ({ page }) => {
  const p = problem(ID);
  const wrong = p.wrongPatterns[0];
  await page.goto(`/problems/${ID}`);
  await expect(page.getByText("준비됨")).toBeVisible({ timeout: 90_000 });
  await setEditor(page, wrong.sql!.postgres!);
  await page.getByRole("button", { name: /실행/ }).first().click();
  await expect(page.getByText("오답", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "노트", exact: true }).click();

  const sheet = page.getByRole("dialog", { name: "오답노트" });
  await expect(sheet.getByLabel("틀린 쿼리")).toHaveValue(wrong.sql!.postgres!.trim());
  await expect(sheet.getByText(wrong.label)).toBeVisible();
  await expect(sheet.getByRole("button", { name: "기간 겹침", pressed: true })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "저장" })).toBeDisabled();
  await sheet.getByLabel("놓친 점").fill("숙박은 체크아웃 날이 비어 있어 등호를 넣지 않는다");
  await sheet.getByRole("button", { name: "저장" }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole("button", { name: "노트 보기" })).toBeVisible();

  await page.goto("/skills");
  const card = page.getByRole("region", { name: /오답노트/ });
  await card.getByRole("link", { name: new RegExp(p.title) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.title);
  await expect(page.getByText("숙박은 체크아웃 날이 비어 있어 등호를 넣지 않는다").filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "다시 풀기" })).toHaveAttribute("href", `/problems/${ID}`);

  await page.getByRole("button", { name: "고치기" }).click();
  await page.getByLabel("놓친 점").fill("체크아웃 날은 겹침이 아니다");
  await page.getByRole("button", { name: "저장" }).click();
  await expect(page.getByText("체크아웃 날은 겹침이 아니다").filter({ visible: true })).toBeVisible();

  await page.goto("/skills/p-overlap");
  await expect(page.getByRole("region", { name: /내 노트/ }).getByRole("link")).toContainText(p.title);
});

test("외부 문제 노트: 이름·쿼리·유형을 남기면 비슷한 앱 문제가 나오고, 지우면 목록에서 빠진다", async ({ page }) => {
  await page.goto("/skills/notes/new");
  await page.getByLabel("문제 이름").fill("대여 가능 차량 30일 요금");
  await page.getByLabel("링크").fill("https://example.com/problem");
  await page.getByLabel("놓친 점").fill("11월에 걸친 대여는 start <= 11-30 AND end >= 11-01");
  await page.getByLabel("틀린 쿼리").fill("SELECT 1");
  await page.getByLabel("고친 쿼리").fill("SELECT 2");
  await page.getByRole("button", { name: "기간 겹침" }).click();
  await page.getByRole("button", { name: "저장" }).click();

  await expect(page).toHaveURL(/\/skills\/notes\/view\?id=x/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("대여 가능 차량 30일 요금");
  await expect(page.getByRole("link", { name: "원래 문제" })).toHaveAttribute("href", "https://example.com/problem");
  await expect(page.getByRole("region", { name: "비슷한 문제" }).getByRole("link").first()).toBeVisible();

  await page.goto("/skills/notes");
  await expect(page.getByRole("link", { name: /대여 가능 차량 30일 요금/ })).toBeVisible();
  await page.getByRole("link", { name: /대여 가능 차량 30일 요금/ }).click();
  await page.getByRole("button", { name: "고치기" }).click();
  await page.getByRole("button", { name: "삭제" }).click();
  await page.getByRole("button", { name: "정말 삭제" }).click();
  await expect(page).toHaveURL(/\/skills\/notes$/);
  await expect(page.getByRole("link", { name: /대여 가능 차량 30일 요금/ })).toHaveCount(0);
});
