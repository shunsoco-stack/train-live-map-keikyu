"use client";

import { useEffect, useRef } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  MapPin,
  Ticket,
  TrainFront,
  X,
} from "lucide-react";
import type { TrainLocation } from "@/types/train";
import { AccessibleSheet } from "@/components/AccessibleSheet";
import {
  dataAccuracyLabelJa,
  getStatusAppearance,
  statusLabelJa,
  trainTypeLabelJa,
} from "@/lib/trainStatus";
import { formatTimeJa } from "@/lib/time";
import { getFlipTransform, type FlipRect } from "@/lib/flip";
import { StoppedDuration } from "@/features/trains/StoppedDuration";
import { useNow } from "@/lib/useNow";

interface TrainDetailPanelProps {
  train: TrainLocation | null;
  /** 選択元(地図マーカー)の矩形。無い場合は通常のシート入場だけを行う。 */
  firstRect?: FlipRect | null;
  onClose: () => void;
}

const FLIP_TIMING = {
  duration: 320,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  fill: "both",
} satisfies KeyframeAnimationOptions;

/**
 * 列車の詳細を表示するパネル。
 * スマホでは画面下から開くボトムシート風に表示する。
 */
export function TrainDetailPanel({
  train,
  firstRect,
  onClose,
}: TrainDetailPanelProps) {
  const now = useNow(1000);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const identityRef = useRef<HTMLDivElement | null>(null);
  const consumedRect = useRef<FlipRect | null>(null);
  const trainId = train?.id ?? null;

  // FLIP: 地図マーカー(First)から、詳細ヘッダーの路線色バッジ+列車番号(Last)へ移す。
  // AccessibleSheet が子の effect で showModal() した後に測るため useEffect を使う。
  useEffect(() => {
    if (!trainId || !firstRect || consumedRect.current === firstRect) return;

    const identity = identityRef.current;
    const dialog = identity?.closest("dialog");
    const sheet = identity?.closest<HTMLElement>(".accessible-sheet__surface");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (
      !identity ||
      !dialog?.open ||
      !sheet ||
      typeof identity.animate !== "function" ||
      motion.matches
    ) {
      consumedRect.current = firstRect;
      return;
    }

    // 通常のシート入場(translate)を外し、表示が落ち着いた位置で共有要素を測る。
    sheet.style.animationName = "none";
    const lastRect = identity.getBoundingClientRect();
    const invert = getFlipTransform(firstRect, lastRect);
    if (!invert) {
      consumedRect.current = firstRect;
      sheet.style.removeProperty("animation-name");
      return;
    }

    // シートのスクロール領域の外を通る経路も見えるよう、装飾用の複製をダイアログ直下に重ねる。
    const preview = identity.cloneNode(true) as HTMLDivElement;
    preview.setAttribute("aria-hidden", "true");
    preview.removeAttribute("id");
    Object.assign(preview.style, {
      position: "fixed",
      left: `${lastRect.x}px`,
      top: `${lastRect.y}px`,
      width: `${lastRect.width}px`,
      height: `${lastRect.height}px`,
      margin: "0",
      zIndex: "1",
      pointerEvents: "none",
      transformOrigin: "top left",
    });
    dialog.appendChild(preview);
    identity.style.opacity = "0";

    const { translateX, translateY, scaleX, scaleY } = invert;
    const fade = sheet.animate([{ opacity: 0 }, { opacity: 1 }], FLIP_TIMING);
    const move = preview.animate(
      [
        {
          transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scaleX}, ${scaleY})`,
          opacity: 0.86,
        },
        { transform: "translate3d(0, 0, 0) scale(1, 1)", opacity: 1 },
      ],
      FLIP_TIMING,
    );

    // 一度再生した選択元は消費し、データ更新で同じ列車が戻っても再生しない。
    const frame = window.requestAnimationFrame(() => {
      consumedRect.current = firstRect;
    });

    function reveal() {
      move.removeEventListener("finish", reveal);
      motion.removeEventListener("change", onMotionChange);
      move.cancel();
      fade.cancel();
      identity?.style.removeProperty("opacity");
      preview.remove();
    }

    function onMotionChange(event: MediaQueryListEvent) {
      if (event.matches) reveal();
    }

    move.addEventListener("finish", reveal);
    motion.addEventListener("change", onMotionChange);

    return () => {
      window.cancelAnimationFrame(frame);
      reveal();
      sheet.style.removeProperty("animation-name");
    };
  }, [firstRect, trainId]);

  if (!train) return null;

  const appearance = getStatusAppearance(train, now);
  const delayMinutes =
    typeof train.delayMinutes === "number"
      ? Math.max(0, Math.round(train.delayMinutes))
      : null;
  const directionLabel =
    train.direction === "inbound"
      ? "上り"
      : train.direction === "outbound"
        ? "下り"
        : "情報なし";
  const DirectionIcon =
    train.direction === "inbound"
      ? ArrowUpRight
      : train.direction === "outbound"
        ? ArrowDownRight
        : MapPin;
  const destinationLabel = train.destination ?? "行先情報なし";

  return (
    <AccessibleSheet
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      labelledBy="train-detail-title"
      describedBy={
        train.dataAccuracy !== "actual"
          ? "train-detail-accuracy-note"
          : undefined
      }
      initialFocusRef={closeButtonRef}
      className="app-dialog"
      surfaceClassName="app-dialog-card app-sheet safe-bottom relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border sm:rounded-3xl"
      bodyClassName="pb-1"
    >
        {/* ヘッダー */}
        <div className="flex items-start justify-between gap-2 px-4 pt-5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div ref={identityRef} className="flex max-w-full items-center gap-2">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/40 text-white shadow-[0_6px_14px_rgba(72,37,46,0.16)]"
                style={{ backgroundColor: train.lineColor }}
                aria-hidden
              >
                <TrainFront className="h-5 w-5" />
              </span>
              <p className="truncate text-sm font-extrabold tabular-nums text-rail-text">
                <span className="sr-only">列車番号 </span>
                {train.trainNumber}
              </p>
            </div>
            <div className="min-w-0 leading-tight">
              <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-rail-muted">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: train.lineColor }}
                  aria-hidden
                />
                {train.lineName}
              </p>
              <h2 id="train-detail-title" className="text-base font-extrabold text-rail-text">
                {trainTypeLabelJa(train.trainType)}
                {train.destination ? `・${train.destination}行` : ""}
              </h2>
              <p className="text-xs text-rail-muted">{directionLabel}</p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="詳細を閉じる"
            className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-rail-muted hover:bg-black/5 focus-visible:outline-none"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        {/* 状態バッジ */}
        <div className="px-4 pt-3">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold"
            style={{
              backgroundColor: appearance.color,
              color: appearance.foreground,
            }}
          >
            {statusLabelJa(train.status)}
            {delayMinutes !== null &&
              delayMinutes > 0 &&
              train.status !== "suspended" && (
                <span>／{delayMinutes}分遅れ</span>
            )}
          </span>
          {train.stoppedSince && (
            <span className="ml-2 text-sm font-bold text-amber-900">
              <StoppedDuration stoppedSince={train.stoppedSince} />
            </span>
          )}
        </div>

        {/* 詳細項目 */}
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 px-4 py-4 text-sm min-[375px]:grid-cols-2">
          <DetailItem icon={Ticket} label="列車種別">
            {trainTypeLabelJa(train.trainType)}
          </DetailItem>
          <DetailItem icon={TrainFront} label="路線">
            {train.lineName}
          </DetailItem>
          <DetailItem icon={TrainFront} label="行先">
            {destinationLabel}
          </DetailItem>
          <DetailItem icon={DirectionIcon} label="上り・下り">
            {directionLabel}
          </DetailItem>
          <DetailItem icon={Clock} label="遅延時間">
            {delayMinutes === null
              ? "情報なし"
              : delayMinutes > 0
                ? `${delayMinutes}分`
                : "遅れなし"}
          </DetailItem>
          <DetailItem icon={Clock} label="停止時間">
            {train.stoppedSince ? (
              <StoppedDuration stoppedSince={train.stoppedSince} prefix="" />
            ) : (
              "—"
            )}
          </DetailItem>
          <DetailItem icon={Clock} label="最終更新">
            {formatTimeJa(train.lastUpdatedAt)}
          </DetailItem>
          <DetailItem icon={MapPin} label="位置情報" full>
            <span>
              {train.dataAccuracy === "actual"
                ? "取得座標"
                : "駅間情報からの推定位置"}
            </span>
            <span className="mt-0.5 block text-xs font-normal tabular-nums text-rail-muted">
              緯度 {train.latitude.toFixed(5)} ／ 経度{" "}
              {train.longitude.toFixed(5)}
            </span>
          </DetailItem>
          <DetailItem icon={MapPin} label="データ精度" full>
            {dataAccuracyLabelJa(train.dataAccuracy)}
          </DetailItem>
        </dl>

        {/* 注意書き */}
        {train.dataAccuracy !== "actual" && (
          <p
            id="train-detail-accuracy-note"
            className="border-t border-rail-border px-4 py-3 text-xs leading-5 text-rail-muted"
          >
            ※ ODPTの位置情報は駅間から線路上へ推定したもので、GPSによる実測位置ではありません。
          </p>
        )}
    </AccessibleSheet>
  );
}

interface DetailItemProps {
  icon: typeof Clock;
  label: string;
  children: React.ReactNode;
  full?: boolean;
}

function DetailItem({ icon: Icon, label, children, full }: DetailItemProps) {
  return (
    <div className={full ? "min-[375px]:col-span-2" : ""}>
      <dt className="flex items-center gap-1 text-xs text-rail-muted">
        <Icon className="h-3 w-3" aria-hidden />
        {label}
      </dt>
      <dd className="mt-0.5 font-medium text-rail-text">{children}</dd>
    </div>
  );
}
