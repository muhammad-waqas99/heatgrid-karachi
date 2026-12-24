"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Result } from "@/lib/errors";

export function useOperation<Data>(load: () => Promise<Result<Data>>) {
  const sequence = useRef(0);
  const [snapshot, setSnapshot] = useState<{ loader: typeof load; result: Result<Data> }>();
  const result = snapshot?.loader === load ? snapshot.result : undefined;
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const next = await load();
    if (request === sequence.current) setSnapshot({ loader: load, result: next });
  }, [load]);

  useEffect(() => {
    void refresh();
    return () => { sequence.current += 1; };
  }, [refresh]);

  return { data: result?.ok ? result.data : undefined, error: result && !result.ok ? result.error.message : undefined, refresh };
}
