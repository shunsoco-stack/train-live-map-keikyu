import type { Page, Route } from "@playwright/test";
import { railwayFilterOptions } from "../../src/data/railwayCatalog";
import type { CommunityReportsApiResponse } from "../../src/types/community";
import type { PushConfigResponse } from "../../src/types/push";
import type { RailwaysApiResponse } from "../../src/types/railway";
import type {
  ServiceStatus,
  ServiceStatusApiResponse,
  TrainLocation,
  TrainsApiResponse,
} from "../../src/types/train";

const timestamp = new Date().toISOString();

export const fixtureTrain: TrainLocation = {
  id: "main-101",
  lineId: "main",
  lineName: "京急本線",
  lineColor: "#e60012",
  trainNumber: "101",
  direction: "outbound",
  destination: "浦賀",
  trainType: "local",
  latitude: 35.56,
  longitude: 139.72,
  delayMinutes: 0,
  speedKmh: null,
  status: "running",
  lastUpdatedAt: timestamp,
  stoppedSince: null,
  dataAccuracy: "estimated",
  routeSegment: null,
};

export const fixtureStatus: ServiceStatus = {
  lineId: "main",
  lineName: "京急本線",
  severity: "normal",
  message: "平常運転",
  updatedAt: timestamp,
  dataAccuracy: "actual",
  provenance: "official",
  availability: "reported",
};

export const fixtureRailways: RailwaysApiResponse = {
  lines: [
    {
      id: "main",
      odptId: "fixture-main",
      name: "京急本線",
      color: "#e60012",
      coordinates: [[[139.74, 35.63], [139.72, 35.56], [139.61, 35.31]]],
    },
    {
      id: "airport",
      odptId: "fixture-airport",
      name: "空港線",
      color: "#e60012",
      coordinates: [[[139.72, 35.56], [139.77, 35.55]]],
    },
  ],
  options: railwayFilterOptions(new Set(["main", "airport"])),
  generatedAt: timestamp,
  source: "odpt",
};

const trainsResponse: TrainsApiResponse = {
  trains: [fixtureTrain],
  generatedAt: timestamp,
  dataUpdatedAt: timestamp,
  isMock: false,
  source: "odpt",
  fallback: false,
  notice: null,
};

const statusResponse: ServiceStatusApiResponse = {
  serviceStatus: fixtureStatus,
  serviceStatuses: [fixtureStatus],
  isMock: false,
  source: "odpt",
  fallback: false,
  notice: null,
};

const communityResponse: CommunityReportsApiResponse = {
  summaries: [],
  windowMinutes: 30,
  cooldownSeconds: 60,
  persistent: false,
  votingEnabled: false,
};

const pushResponse: PushConfigResponse = { enabled: false, publicKey: null };

type RouteHandler = (route: Route) => Promise<void>;

export async function mockDashboardApis(
  page: Page,
  overrides: {
    trains?: RouteHandler;
    serviceStatus?: RouteHandler;
    railways?: RouteHandler;
  } = {},
) {
  const transparentTile = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=",
    "base64",
  );

  await page.route((url) => url.hostname !== "127.0.0.1", (route) =>
    route.abort(),
  );

  await Promise.all([
    page.route(
      "**/api/trains",
      overrides.trains ?? ((route) => route.fulfill({ json: trainsResponse })),
    ),
    page.route(
      "**/api/service-status",
      overrides.serviceStatus ?? ((route) => route.fulfill({ json: statusResponse })),
    ),
    page.route(
      "**/api/railways",
      overrides.railways ?? ((route) => route.fulfill({ json: fixtureRailways })),
    ),
    page.route("**/api/community-reports", (route) =>
      route.fulfill({ json: communityResponse })),
    page.route("**/api/push/config", (route) =>
      route.fulfill({ json: pushResponse })),
    page.route(/https:\/\/[abc]\.basemaps\.cartocdn\.com\//, (route) =>
      route.fulfill({
        contentType: "image/png",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: transparentTile,
      })),
  ]);
}
