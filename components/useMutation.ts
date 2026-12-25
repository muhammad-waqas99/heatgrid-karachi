"use client";

import { useRef, useState } from "react";
import { notify } from "./Feedback";
import type { Result } from "@/lib/errors";

export function useMutation() {
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();

  async function run<Data>(
    action: () => Promise<Result<Data>>,
    refresh: () => Promise<void>,
    success: string,
  ) {
    if (lock.current) return false;
    lock.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      const result = await action();
      if (result.ok || result.error.code === "conflict") await refresh();
      if (result.ok) notify(success, "success");
      else {
        notify(result.error.message, "error");
        setMessage({ text: result.error.message, error: true });
      }
      return result.ok;
    } catch {
      notify("The service is unavailable. Try again shortly.", "error");
      setMessage({ text: "The service is unavailable. Try again shortly.", error: true });
      return false;
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return { pending, message, run, clear: () => setMessage(undefined) };
}

export function useActionId() {
  const last = useRef<{ payload: string; id: string } | undefined>(undefined);
  return (input: object) => {
    const payload = JSON.stringify(input);
    if (last.current?.payload !== payload) last.current = { payload, id: crypto.randomUUID() };
    return last.current.id;
  };
}
