import Image from "next/image";
import { DataSourceBadge } from "@/components/DataSourceBadge";
import { DataUsageNotice } from "@/components/DataUsageNotice";
import { UpdateStatus } from "@/components/UpdateStatus";
import type { ProviderSource } from "@/types/train";

interface AppHeaderProps {
  lastUpdatedAt: Date | null;
  dataUpdatedAt: Date | null;
  source: ProviderSource;
  /** 地図の操作中は2段目を引っ込め、アプリ名行だけにする。 */
  compact: boolean;
  onReveal: () => void;
}

/**
 * アプリ上部のヘッダー(アプリ名・データ元・更新状況)。
 *
 * 文書内の高さはアプリ名行だけで固定し、2段目は地図の上端へ重ねる。
 * 縮む・戻る動きは transform と opacity だけで行い、地図をリサイズしない。
 */
export function AppHeader({
  lastUpdatedAt,
  dataUpdatedAt,
  source,
  compact,
  onReveal,
}: AppHeaderProps) {
  return (
    <header
      className="pointer-events-auto relative z-40 shrink-0"
      onClick={onReveal}
      onFocusCapture={onReveal}
    >
      <div className="app-header safe-inline safe-top relative z-10 flex items-center justify-between gap-2 border-b pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <Image
            src="/icons/train-live-map-keikyu-192.png"
            alt=""
            width={36}
            height={36}
            className="h-9 w-9 shrink-0 rounded-[0.7rem] shadow-[0_5px_14px_rgba(104,32,49,0.2)]"
            aria-hidden
          />
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-[1.0625rem] font-extrabold leading-[1.15] tracking-[-0.02em] text-rail-text">
              Train Live Map
            </h1>
            <p className="mt-0.5 truncate text-xs font-bold tracking-[0.01em] text-rail-accent">
              京急線版（非公式）
            </p>
          </div>
        </div>
        {/* コンパクト表示でもデータ元が分かるよう、アプリ名行に置く。 */}
        <DataSourceBadge source={source} />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-full h-[var(--app-header-status-height)] overflow-hidden">
        <div
          className="app-header-status app-header safe-inline flex h-full items-start border-b pb-2 pt-1.5"
          data-compact={compact}
          inert={compact}
        >
          <div
            className={`flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-rail-border/70 bg-white/55 pl-3 pr-1 ${
              compact ? "" : "pointer-events-auto"
            }`}
          >
            <UpdateStatus
              lastUpdatedAt={lastUpdatedAt}
              dataUpdatedAt={dataUpdatedAt}
            />
            <DataUsageNotice source={source} />
          </div>
        </div>
      </div>
    </header>
  );
}
