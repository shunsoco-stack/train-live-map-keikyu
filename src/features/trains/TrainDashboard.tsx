"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Loader2, MapPinOff } from "lucide-react";
import { NinjaAdMaxSlot } from "@/components/ninja-admax-slot";
import { AppHeader } from "@/components/AppHeader";
import { BrowserGuidance } from "@/components/BrowserGuidance";
import { DataSourceNotice } from "@/components/DataSourceNotice";
import { ErrorNotice } from "@/components/ErrorNotice";
import { defaultVisibleRailwayIds } from "@/data/railwayCatalog";
import { CommunityReportSheet } from "@/features/community/CommunityReportSheet";
import { MapPanel } from "@/features/map/MapPanel";
import { RailwayFilterSheet } from "@/features/railways/RailwayFilterSheet";
import { useRailwayNetwork } from "@/features/railways/useRailwayNetwork";
import { ServiceStatusFooter } from "@/features/service-status/ServiceStatusFooter";
import { TrainDetailPanel } from "@/features/trains/TrainDetailPanel";
import { TrainFilterBar } from "@/features/trains/TrainFilterBar";
import { useTrainData } from "@/features/trains/useTrainData";
import { isFlipRectVisible, type FlipRect } from "@/lib/flip";
import { useNow } from "@/lib/useNow";
import { serviceStatusesForVisibleLines } from "@/lib/serviceStatus";
import {
  restoreVisibleRailwayIds,
  SELECTION_DEFAULT_VERSION,
  SELECTION_DEFAULT_VERSION_KEY,
  VISIBLE_LINES_STORAGE_KEY,
} from "@/lib/railwayPreferences";
import {
  matchesFilter,
  TRAIN_FILTERS,
  type TrainFilterKey,
} from "@/lib/trainStatus";

const HEADER_REVEAL_DELAY_MS = 3000;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
  const preference = window.matchMedia(REDUCED_MOTION_QUERY);
  preference.addEventListener("change", onChange);
  return () => preference.removeEventListener("change", onChange);
}

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function serverPrefersReducedMotion() {
  return false;
}

interface TrainSelection {
  id: string;
  /** FLIP の First。画面外・取得不可・動きを減らす設定では null。 */
  firstRect: FlipRect | null;
}

/**
 * アプリ全体を束ねるクライアントコンポーネント。
 * データ取得・状態管理・レイアウトを担う。
 */
export function TrainDashboard() {
  const {
    trains,
    serviceStatuses,
    source,
    fallback,
    notice,
    loading,
    error,
    lastUpdatedAt,
    dataUpdatedAt,
    refresh,
  } = useTrainData();
  const {
    lines: railwayLines,
    options: railwayOptions,
    loading: railwayLoading,
    error: railwayError,
    retry: retryRailways,
  } = useRailwayNetwork();
  const now = useNow(1000);

  const [filter, setFilter] = useState<TrainFilterKey>("all");
  const [selection, setSelection] = useState<TrainSelection | null>(null);
  const selectedId = selection?.id ?? null;
  const [visibleLineIds, setVisibleLineIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [railwaySelectionReady, setRailwaySelectionReady] = useState(false);
  const railwaySelectionInitializedRef = useRef(false);
  const [headerCompact, setHeaderCompact] = useState(false);
  const headerRevealTimer = useRef<number | null>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeToReducedMotion,
    prefersReducedMotion,
    serverPrefersReducedMotion,
  );
  const compact = headerCompact && !reducedMotion;

  const clearHeaderRevealTimer = useCallback(() => {
    if (headerRevealTimer.current === null) return;
    window.clearTimeout(headerRevealTimer.current);
    headerRevealTimer.current = null;
  }, []);

  const revealHeader = useCallback(() => {
    clearHeaderRevealTimer();
    setHeaderCompact(false);
  }, [clearHeaderRevealTimer]);

  // 地図を指やマウスで動かしている間だけヘッダーを縮め、止まって約3秒で戻す。
  const handleMapInteraction = useCallback(
    (interacting: boolean) => {
      clearHeaderRevealTimer();
      if (!interacting) {
        headerRevealTimer.current = window.setTimeout(
          revealHeader,
          HEADER_REVEAL_DELAY_MS,
        );
        return;
      }
      // 2段目にフォーカスがある間は、inert でフォーカスを見失わないよう縮めない。
      if (
        prefersReducedMotion() ||
        document.activeElement?.closest(".app-header-status")
      ) {
        revealHeader();
        return;
      }
      setHeaderCompact(true);
    },
    [clearHeaderRevealTimer, revealHeader],
  );

  useEffect(() => clearHeaderRevealTimer, [clearHeaderRevealTimer]);

  useEffect(
    () =>
      subscribeToReducedMotion(() => {
        if (prefersReducedMotion()) revealHeader();
      }),
    [revealHeader],
  );

  const selectTrain = useCallback(
    (id: string, source?: HTMLElement) => {
      if (id === selectedId) return;
      const rect =
        source?.isConnected && !prefersReducedMotion()
          ? source.getBoundingClientRect()
          : null;
      setSelection({
        id,
        firstRect:
          rect &&
          isFlipRectVisible(rect, window.innerWidth, window.innerHeight)
            ? rect
            : null,
      });
    },
    [selectedId],
  );

  useEffect(() => {
    if (
      railwayLoading || railwayError || railwaySelectionInitializedRef.current
    ) return;
    const availableIds = new Set(
      railwayOptions
        .filter((option) => option.available)
        .map((option) => option.id),
    );
    const defaultIds = defaultVisibleRailwayIds(railwayOptions);

    let next = new Set(defaultIds);
    try {
      const stored = window.localStorage.getItem(VISIBLE_LINES_STORAGE_KEY);
      next = restoreVisibleRailwayIds({
        stored,
        storedDefaultVersion: window.localStorage.getItem(
          SELECTION_DEFAULT_VERSION_KEY,
        ),
        availableIds,
        defaultIds,
      });
    } catch {
      // 保存値が壊れている場合は、各方面の先頭路線で開始する。
    }

    setVisibleLineIds(next);
    railwaySelectionInitializedRef.current = true;
    setRailwaySelectionReady(true);
  }, [railwayLoading, railwayError, railwayOptions]);

  useEffect(() => {
    if (!railwaySelectionReady) return;
    try {
      window.localStorage.setItem(
        VISIBLE_LINES_STORAGE_KEY,
        JSON.stringify([...visibleLineIds]),
      );
      window.localStorage.setItem(
        SELECTION_DEFAULT_VERSION_KEY,
        SELECTION_DEFAULT_VERSION,
      );
    } catch {
      // Storage can be blocked in private or embedded browsing contexts.
    }
  }, [railwaySelectionReady, visibleLineIds]);

  const trainsOnVisibleLines = useMemo(
    () => trains.filter((train) => visibleLineIds.has(train.lineId)),
    [trains, visibleLineIds],
  );

  const counts = useMemo(() => {
    const result = {} as Record<TrainFilterKey, number>;
    for (const f of TRAIN_FILTERS) {
      result[f.key] = trainsOnVisibleLines.filter((t) =>
        matchesFilter(t, f.key, now),
      ).length;
    }
    return result;
  }, [trainsOnVisibleLines, now]);

  const filteredTrains = useMemo(
    () => trainsOnVisibleLines.filter((t) => matchesFilter(t, filter, now)),
    [trainsOnVisibleLines, filter, now],
  );

  // 重大な順に並び、すべて平常なら1件へまとめた運行情報。
  const visibleServiceStatuses = useMemo(
    () =>
      serviceStatusesForVisibleLines(
        serviceStatuses,
        visibleLineIds,
      ),
    [serviceStatuses, visibleLineIds],
  );

  const selectedTrain = useMemo(
    () => trains.find((t) => t.id === selectedId) ?? null,
    [trains, selectedId],
  );
  // 初回取得が終わってから運行情報フッターを下から出す。
  const hasStatusData = lastUpdatedAt !== null;
  const serviceStatusReady = !loading && hasStatusData;

  return (
    <div
      className="train-dashboard flex h-[100dvh] flex-col overflow-hidden bg-[#ebe6e8]"
      data-header-compact={compact}
    >
      <AppHeader
        lastUpdatedAt={lastUpdatedAt}
        dataUpdatedAt={dataUpdatedAt}
        source={source}
        compact={compact}
        onReveal={revealHeader}
      />

      <main className="relative min-h-0 flex-1">
        {/* 地図を画面の主役として、操作面は上下に一枚ずつだけ重ねる。 */}
        <MapPanel
          trains={filteredTrains}
          railwayLines={railwayLines}
          visibleLineIds={visibleLineIds}
          selectedId={selectedId}
          onSelect={selectTrain}
          onInteractionChange={handleMapInteraction}
          now={now}
        />

        {/*
          上部: 提供範囲と信頼情報だけを表示する。ヘッダー2段目の下に置き、
          ヘッダーが縮んだときは同じ量だけ transform で上げる。
          右側は地図のズームボタンと重ならないよう空ける。
        */}
        <div className="app-map-top-overlay safe-inline pointer-events-none absolute inset-x-0 top-[var(--app-header-status-height)] z-10">
          <div className="flex flex-col gap-2 py-3 pr-14">
            <div className="flex flex-wrap gap-2">
              <div className="app-material pointer-events-auto inline-flex min-h-9 items-center gap-1.5 self-start rounded-full border px-3 text-xs font-bold text-[#6f1830]">
                <MapPinOff className="h-3.5 w-3.5 text-rail-accent" aria-hidden />
                <span>品川〜泉岳寺</span>
                <span className="font-semibold text-rail-muted">対象外・列車非表示</span>
              </div>
              {fallback && (
                <DataSourceNotice notice={notice} fallback={fallback} />
              )}
            </div>
            {error && <ErrorNotice message={error} onRetry={refresh} />}
            {railwayError && (
              <ErrorNotice
                message="路線情報を取得できませんでした"
                onRetry={retryRailways}
              />
            )}
          </div>
        </div>

        {/*
          下部: 案内カード・運行情報フッター・操作ドックを一つのスタックへ積み、
          互いに重ならないようにする。広告枠は main の外(下)に置かれる。
        */}
        <div className="safe-bottom safe-inline pointer-events-none absolute inset-x-0 bottom-0 z-20 flex max-h-full flex-col gap-2">
          <BrowserGuidance
            hideSafariInstallGuidance={loading || selectedTrain !== null}
          />
          <div className="mx-auto flex min-h-0 w-full max-w-lg">
            <ServiceStatusFooter
              statuses={visibleServiceStatuses}
              ready={serviceStatusReady}
              hasStatusData={hasStatusData}
              reducedMotion={reducedMotion}
            />
          </div>
          {/* 絞り込みと主要操作を一つのコントロールアイランドへ統合。 */}
          <div className="app-material map-control-dock pointer-events-auto mx-auto w-full max-w-lg shrink-0">
            <TrainFilterBar value={filter} onChange={setFilter} counts={counts} />
            <div className="map-control-divider mt-2 grid grid-cols-2 gap-2 pt-2">
              <CommunityReportSheet
                options={railwayOptions}
                visibleLineIds={visibleLineIds}
              />
              <RailwayFilterSheet
                options={railwayOptions}
                visibleIds={visibleLineIds}
                onChange={setVisibleLineIds}
                loading={railwayLoading}
              />
            </div>
          </div>
        </div>

        {!railwayLoading &&
          railwaySelectionReady &&
          visibleLineIds.size === 0 && (
            <div className="pointer-events-none absolute inset-0 z-[5] grid place-items-center px-6 pb-32 pt-24">
              <div className="app-material max-w-xs rounded-3xl border p-5 text-center">
                <MapPinOff
                  className="mx-auto h-7 w-7 text-rail-accent"
                  aria-hidden
                />
                <p className="mt-2 text-base font-extrabold text-rail-text">
                  表示する路線がありません
                </p>
                <p className="mt-1 text-sm leading-6 text-rail-muted">
                  下の「路線」から、地図に表示する路線を選んでください。
                </p>
              </div>
            </div>
          )}

        {/* 初回ロード表示 */}
        {loading && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/75 backdrop-blur-sm">
            <div className="app-material flex items-center gap-2 rounded-full border px-4 py-3 text-rail-muted">
              <Loader2 className="h-5 w-5 animate-spin text-rail-accent" aria-hidden />
              <span className="text-sm font-bold">京急線の列車情報を読み込み中…</span>
            </div>
          </div>
        )}
      </main>

      <NinjaAdMaxSlot />

      {/* 詳細ボトムシート */}
      <TrainDetailPanel
        train={selectedTrain}
        firstRect={selection?.firstRect}
        onClose={() => setSelection(null)}
      />
    </div>
  );
}
