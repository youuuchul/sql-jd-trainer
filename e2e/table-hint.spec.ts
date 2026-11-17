import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { SchemaDef } from "../lib/content/types";
import { problem, set } from "./content";
import { unlock } from "./helpers";

/** 테이블 탭의 "쓰는 테이블 표시": 켜면 정답이 쓰는 테이블을 앞에 펼치고 나머지는 접는다. 켠 상태는 문제를 옮기고 새로고침해도 남는다 */
const tableTab = (page: Page) => page.getByRole("tab", { name: /^테이블/ });
const toggle = (page: Page) => page.getByRole("switch", { name: "쓰는 테이블 표시" });
const card = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`^${name}\\b`) });
const tableCount = (JSON.parse(readFileSync("content/schemas/job-applog.json", "utf-8")) as SchemaDef).tables.length;

test("쓰는 테이블 표시: 켜면 쓰는 테이블만 펼치고 나머지는 접힘, 다른 문제·새로고침에도 유지", async ({ page }) => {
  await page.goto("/problems/rt-13-parking-fee-rate-band");
  await tableTab(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "false");
  await expect(card(page, "movies")).toBeVisible();

  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
  const used = page.getByRole("list", { name: "쓰는 테이블" });
  await expect(used.getByRole("button", { expanded: true })).toHaveCount(2);
  await expect(card(page, "parking_logs")).toHaveAttribute("aria-expanded", "true");
  await expect(card(page, "hourly_rates")).toHaveAttribute("aria-expanded", "true");
  await expect(card(page, "movies")).toHaveCount(0);
  const rest = page.getByRole("button", { name: `안 쓰는 테이블 ${tableCount - 2}` });
  await expect(rest).toHaveAttribute("aria-expanded", "false");
  await rest.click();
  await expect(card(page, "movies")).toHaveAttribute("aria-expanded", "false");

  await page.goto("/problems/rt-17-movie-grade-rank-pivot");
  await tableTab(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("list", { name: "쓰는 테이블" }).getByRole("button", { expanded: true })).toHaveText([/^movies/]);
  await page.reload();
  await tableTab(page).click();
  await expect(card(page, "movies")).toHaveAttribute("aria-expanded", "true");

  await toggle(page).click();
  await expect(page.getByRole("list", { name: "쓰는 테이블" })).toHaveCount(0);
  await expect(card(page, "parking_logs")).toBeVisible();
});

test("쓰는 테이블 표시: 모의 시험(잠긴 세트)에서도 켤 수 있다", async ({ page }) => {
  const mock = set("archive-mock");
  const first = problem(mock.problems[0]);
  await unlock(page);
  await page.goto(`/mock/${mock.id}`);
  await page.getByRole("button", { name: "시작" }).click();
  await tableTab(page).click();
  await toggle(page).click();
  const names = await page.getByRole("list", { name: "쓰는 테이블" }).getByRole("button", { expanded: true }).evaluateAll((els) => els.map((e) => e.querySelector(".font-mono")?.textContent));
  const sql = first.solutions!.postgres!;
  expect(names.length).toBeGreaterThan(0);
  for (const n of names) expect(sql).toContain(n!);
});
