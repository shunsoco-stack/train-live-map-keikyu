"use client";

import { useCallback, useEffect, useState } from "react";
import { RAILWAY_CATALOG, railwayFilterOptions } from "@/data/railwayCatalog";
import { fetchRailways } from "@/lib/apiClient";
import type {
  RailwayFilterOption,
  RailwayMapLine,
} from "@/types/railway";

interface RailwayNetworkState {
  lines: RailwayMapLine[];
  options: RailwayFilterOption[];
  loading: boolean;
  error: boolean;
}

interface RailwayNetworkResult extends RailwayNetworkState {
  retry: () => void;
}

export function useRailwayNetwork(): RailwayNetworkResult {
  const [state, setState] = useState<RailwayNetworkState>({
    lines: [],
    options: railwayFilterOptions(new Set()),
    loading: true,
    error: false,
  });
  const [attempt, setAttempt] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    try {
      const response = await fetchRailways(signal);
      if (signal.aborted) return;
      setState({
        lines: response.lines,
        options: response.options,
        loading: false,
        error: false,
      });
    } catch {
      if (signal.aborted) return;
      setState((previous) => ({ ...previous, loading: false, error: true }));
    }
  }, []);

  const retry = useCallback(() => {
    setState((previous) => ({ ...previous, loading: true, error: false }));
    setAttempt((previous) => previous + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const frame = window.requestAnimationFrame(() => {
      void load(controller.signal);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      controller.abort();
    };
  }, [attempt, load]);

  return { ...state, retry };
}

export const ALL_RAILWAY_IDS = RAILWAY_CATALOG.map((line) => line.id);
