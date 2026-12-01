"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchServiceStatus, fetchTrains } from "@/lib/apiClient";
import type { ProviderSource, ServiceStatus, TrainLocation } from "@/types/train";

/** データ再取得間隔(ミリ秒)。5〜10秒の範囲。 */
export const REFRESH_MS = 7000;

interface TrainDataState {
  trains: TrainLocation[];
  serviceStatuses: ServiceStatus[];
  isMock: boolean;
  /** 実際に使われたデータ取得元 */
  source: ProviderSource;
  /** 実データ失敗によるモックフォールバックか */
  fallback: boolean;
  /** モック表示中などの注意書き */
  notice: string | null;
  /** 初回ロード中か */
  loading: boolean;
  /** 直近の取得でエラーが発生したか */
  error: string | null;
  /** 最終データ更新時刻(クライアントで取得成功した時刻) */
  lastUpdatedAt: Date | null;
  /** 表示中データ自体の更新時刻。ODPT 利用時は dc:date が元になる。 */
  dataUpdatedAt: Date | null;
}

interface UseTrainDataResult extends TrainDataState {
  /** 手動再取得 */
  refresh: () => void;
}

/**
 * 列車データと運行情報を定期取得するフック。
 * - 列車位置: REFRESH_MS ごとにポーリング
 * - 運行情報: 初回 + 30 秒ごと
 * - 列車取得失敗時は直前位置を保持し、運行情報取得失敗時は古い告知を消す
 */
export function useTrainData(): UseTrainDataResult {
  const [state, setState] = useState<TrainDataState>({
    trains: [],
    serviceStatuses: [],
    isMock: true,
    source: "mock",
    fallback: false,
    notice: null,
    loading: true,
    error: null,
    lastUpdatedAt: null,
    dataUpdatedAt: null,
  });
  const controllerRef = useRef<AbortController | null>(null);
  const trainRequests = useRef({ started: 0, applied: 0 });
  const statusRequests = useRef({ started: 0, applied: 0 });

  const loadTrains = useCallback(async () => {
    const signal = controllerRef.current?.signal;
    if (!signal) return;

    const requests = trainRequests.current;
    const requestId = ++requests.started;
    let update: Partial<TrainDataState>;
    try {
      const data = await fetchTrains(signal);
      update = {
        trains: data.trains,
        isMock: data.isMock,
        source: data.source,
        fallback: data.fallback,
        notice: data.notice,
        loading: false,
        error: null,
        lastUpdatedAt: new Date(),
        dataUpdatedAt: new Date(data.dataUpdatedAt),
      };
    } catch (err) {
      update = {
        loading: false,
        error:
          err instanceof Error
            ? err.message
            : "列車情報の取得に失敗しました",
      };
    }

    // Accept slow responses until a newer request has already updated the UI.
    if (signal.aborted || requestId < requests.applied) return;
    requests.applied = requestId;
    setState((previous) => ({ ...previous, ...update }));
  }, []);

  const loadServiceStatus = useCallback(async () => {
    const signal = controllerRef.current?.signal;
    if (!signal) return;

    const requests = statusRequests.current;
    const requestId = ++requests.started;
    let serviceStatuses: ServiceStatus[];
    try {
      const data = await fetchServiceStatus(signal);
      serviceStatuses = data.serviceStatuses ?? [data.serviceStatus];
    } catch {
      serviceStatuses = [];
    }

    if (signal.aborted || requestId < requests.applied) return;
    requests.applied = requestId;
    setState((previous) => ({ ...previous, serviceStatuses }));
  }, []);

  const refresh = useCallback(() => {
    void loadTrains();
    void loadServiceStatus();
  }, [loadTrains, loadServiceStatus]);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;

    // 初回取得
    void loadTrains();
    void loadServiceStatus();

    // 列車位置のポーリング
    const trainTimer = setInterval(() => {
      void loadTrains();
    }, REFRESH_MS);

    // 運行情報のポーリング(30秒ごと)
    const statusTimer = setInterval(() => {
      void loadServiceStatus();
    }, 30000);

    return () => {
      controllerRef.current = null;
      controller.abort();
      clearInterval(trainTimer);
      clearInterval(statusTimer);
    };
  }, [loadTrains, loadServiceStatus]);

  return { ...state, refresh };
}
