import { expect, test, type Page } from "@playwright/test";
import { problem } from "./content";

const ID = "rt-13-parking-fee-rate-band";
const docText = (page: Page) => page.locator(".cm-content").evaluate((el) => Array.from(el.querySelectorAll(".cm-line")).map((l) => (l as HTMLElement).innerText).join("\n"));

const fresh = async (page: Page, sql: string) => {
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Backspace");
  await page.keyboard.insertText(sql);
};

test.beforeEach(async ({ page }) => {
  await page.goto(`/problems/${ID}`);
  await expect(page.locator(".cm-content")).toBeVisible();
});

test("편집기: Cmd+/ 주석 토글, 한글 입력처럼 key 가 / 가 아니어도 슬래시 자리 키면 토글", async ({ page }) => {
  await fresh(page, "SELECT 1\nFROM t");
  await page.keyboard.press("ControlOrMeta+/");
  expect(await docText(page)).toBe("SELECT 1\n-- FROM t");
  await page.keyboard.press("ControlOrMeta+/");
  expect(await docText(page)).toBe("SELECT 1\nFROM t");
  await page.locator(".cm-content").evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", code: "Slash", keyCode: 229, metaKey: true, bubbles: true, cancelable: true })));
  expect(await docText(page)).toBe("SELECT 1\n-- FROM t");
});

test("편집기: Tab 은 자동완성을 고르고, 아니면 커서 자리에 들여쓰기, 여러 줄 선택은 줄 들이기", async ({ page }) => {
  await fresh(page, "");
  await page.keyboard.type("SELE");
  await expect(page.locator(".cm-tooltip-autocomplete")).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await docText(page)).toBe("SELECT");
  await expect(page.locator(".cm-tooltip-autocomplete")).toHaveCount(0);

  await fresh(page, "SELECT a,b");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Tab");
  expect(await docText(page)).toBe("SELECT a,  b");
  expect(await page.evaluate(() => !!document.activeElement?.closest(".cm-editor"))).toBe(true);

  await fresh(page, "SELECT 1\nFROM t");
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Tab");
  expect(await docText(page)).toBe("  SELECT 1\n  FROM t");
  await page.keyboard.press("Shift+Tab");
  expect(await docText(page)).toBe("SELECT 1\nFROM t");
});

test("편집기: 여러 문장을 쓰면 커서가 놓인 문장만 실행하고 그 문장으로 채점한다", async ({ page }) => {
  const run = page.getByRole("button", { name: /실행/ }).first();
  await fresh(page, "SELECT 1 AS a;\nSELECT 2 AS b");
  await expect(run).toBeEnabled({ timeout: 90_000 });
  await page.locator(".cm-line").nth(0).click();
  await run.click();
  await expect(page.getByRole("columnheader", { name: "a", exact: true })).toBeVisible();

  await page.locator(".cm-line").nth(1).click();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByRole("columnheader", { name: "b", exact: true })).toBeVisible();

  const sol = problem(ID).solutions!.postgres!.trim().replace(/;?$/, ";");
  await fresh(page, `${sol}\nSELECT * FROM t_scratch_none`);
  await page.locator(".cm-line").nth(0).click();
  await run.click();
  await expect(page.getByText("정답", { exact: true })).toBeVisible();
  await page.locator(".cm-line").last().click();
  await run.click();
  await expect(page.locator("pre").filter({ hasText: /t_scratch_none/ })).toBeVisible();
});
