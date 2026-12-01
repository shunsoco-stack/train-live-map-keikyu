import { expect, test } from "@playwright/test";
import type { ServiceStatusApiResponse, TrainsApiResponse } from "@/types/train";
import { fixtureStatus, fixtureTrain, mockDashboardApis } from "./fixtures";

test.use({ reducedMotion: "reduce" });

test("newer train and service status results stay visible when older requests finish", async ({
  page,
}, testInfo) => {
  const startTime = new Date();
  const currentTime = new Date(startTime.getTime() + 30_000).toISOString();
  await page.clock.install({ time: startTime });

  const currentTrains: TrainsApiResponse = {
    trains: [{ ...fixtureTrain, lastUpdatedAt: currentTime }],
    generatedAt: currentTime,
    dataUpdatedAt: currentTime,
    isMock: false,
    source: "odpt",
    fallback: false,
    notice: null,
  };
  const delayedNotice = "京急本線に遅れが出ています。";
  const currentStatus: ServiceStatusApiResponse = {
    serviceStatus: {
      ...fixtureStatus,
      severity: "minor",
      message: delayedNotice,
      updatedAt: currentTime,
    },
    isMock: false,
    source: "odpt",
    fallback: false,
    notice: null,
  };
  const firstTrain = Promise.withResolvers<void>();
  const firstStatus = Promise.withResolvers<void>();
  const laterPolls = Promise.withResolvers<void>();
  let trainRequests = 0;
  let statusRequests = 0;

  await mockDashboardApis(page, {
    trains: async (route) => {
      if (++trainRequests === 1) {
        await firstTrain.promise;
        await route.fulfill({
          headers: { "x-test-snapshot": "older" },
          json: {
            ...currentTrains,
            trains: [],
            generatedAt: startTime.toISOString(),
            dataUpdatedAt: startTime.toISOString(),
            isMock: true,
            source: "mock",
            fallback: true,
            notice: "実データの取得に失敗したためモックデータを表示しています。",
          } satisfies TrainsApiResponse,
        });
        return;
      }
      if (trainRequests > 2) await laterPolls.promise;
      await route.fulfill({ json: currentTrains });
    },
    serviceStatus: async (route) => {
      if (++statusRequests === 1) {
        await firstStatus.promise;
        await route.fulfill({ status: 503, json: {} });
        return;
      }
      if (statusRequests > 2) await laterPolls.promise;
      await route.fulfill({ json: currentStatus });
    },
  });

  try {
    await page.goto("/");
    await expect.poll(() => [trainRequests, statusRequests]).toEqual([1, 1]);
    await page.clock.fastForward(30_000);

    const trainFilters = page.getByRole("group", { name: "列車の絞り込み" });
    const allTrains = trainFilters.getByRole("button", { name: /^すべて/ });
    const sourceBadge = page.getByText("ODPTライブ", { exact: true });
    const statusButton = page.getByRole("button", { name: /運行情報.*遅延あり/ });
    await expect(allTrains).toHaveText(/^すべて\s*1$/);
    await expect(sourceBadge).toBeVisible();
    await expect(statusButton).toBeVisible();

    const olderTrains = page.waitForResponse(
      (response) => response.headers()["x-test-snapshot"] === "older",
    );
    const olderStatus = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/service-status" &&
        response.status() === 503,
    );
    firstTrain.resolve();
    firstStatus.resolve();

    const [trainResponse, statusResponse] = await Promise.all([
      olderTrains,
      olderStatus,
    ]);
    expect(await Promise.all([
      trainResponse.finished(),
      statusResponse.finished(),
    ])).toEqual([null, null]);
    // Allow the browser to process the completed requests before checking the UI.
    await page.evaluate(() => new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));

    await expect(allTrains).toHaveText(/^すべて\s*1$/);
    await expect(sourceBadge).toBeVisible();
    await statusButton.click();
    await expect(
      page.getByRole("region", { name: "運行情報の一覧" }),
    ).toContainText(delayedNotice);
    await page.screenshot({
      path: testInfo.outputPath("train-refresh-390.png"),
      scale: "css",
      animations: "disabled",
    });
  } finally {
    firstTrain.resolve();
    firstStatus.resolve();
    laterPolls.resolve();
  }
});
