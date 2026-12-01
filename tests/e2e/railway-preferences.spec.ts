import { expect, test } from "@playwright/test";
import {
  SELECTION_DEFAULT_VERSION,
  SELECTION_DEFAULT_VERSION_KEY,
  VISIBLE_LINES_STORAGE_KEY,
} from "../../src/lib/railwayPreferences";
import { fixtureRailways, mockDashboardApis } from "./fixtures";

test("retains saved railway choices when the first request fails", async ({ page }, testInfo) => {
  const savedChoice = JSON.stringify(["airport"]);
  await page.addInitScript(
    ({ choiceKey, versionKey, choice, version }) => {
      localStorage.setItem(choiceKey, choice);
      localStorage.setItem(versionKey, version);
    },
    {
      choiceKey: VISIBLE_LINES_STORAGE_KEY,
      versionKey: SELECTION_DEFAULT_VERSION_KEY,
      choice: savedChoice,
      version: SELECTION_DEFAULT_VERSION,
    },
  );

  let railwayRequests = 0;
  await mockDashboardApis(page, {
    railways: (route) => {
      railwayRequests += 1;
      return railwayRequests === 1
        ? route.fulfill({ status: 503, json: { error: "unavailable" } })
        : route.fulfill({ json: fixtureRailways });
    },
  });

  await page.goto("/");

  const alert = page.getByRole("alert").filter({
    hasText: "路線情報を取得できませんでした",
  });
  const storedChoice = () =>
    page.evaluate((key) => localStorage.getItem(key), VISIBLE_LINES_STORAGE_KEY);

  await expect(alert).toBeVisible();
  await expect(page.getByRole("button", { name: /^運行情報/ })).toBeVisible();
  await expect(page.getByText("表示する路線がありません")).toBeHidden();
  expect(await storedChoice()).toBe(savedChoice);
  await page.screenshot({
    path: testInfo.outputPath("railway-network-error-390.png"),
    animations: "disabled",
    scale: "css",
  });

  await alert.getByRole("button", { name: "再取得" }).click();
  await expect(alert).toBeHidden();

  await page.getByRole("button", { name: "表示路線を選ぶ。1路線を表示中" }).click();
  const sheet = page.getByRole("dialog", { name: "表示する路線" });
  await expect(sheet.getByRole("button", { name: "空港線", exact: true }))
    .toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("button", { name: /^京急本線 品川/ }))
    .toHaveAttribute("aria-pressed", "false");
  expect(await storedChoice()).toBe(savedChoice);
  expect(railwayRequests).toBe(2);
  await page.screenshot({
    path: testInfo.outputPath("railway-network-recovered-390.png"),
    animations: "disabled",
    scale: "css",
  });
});
