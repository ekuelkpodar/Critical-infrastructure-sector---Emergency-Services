"use client";
import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** View state kept in the query string, so every view has a reproducible, shareable address and Back undoes a choice.
 *  Pass `{ replace: true }` for steps that should not each become a history entry (playback, for example). */
export function useUrlState<T extends Record<string, string>>(defaults: T): [T, (patch: Partial<T>, opts?: { replace?: boolean }) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = params.toString();
  const state = useMemo(() => {
    const out: Record<string, string> = { ...defaults };
    for (const k of Object.keys(defaults)) { const v = params.get(k); if (v !== null) out[k] = v; }
    return out as T;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((patch: Partial<T>, opts: { replace?: boolean } = {}) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || v === defaults[k]) next.delete(k); else next.set(k, v as string); }
    const qs = next.toString();
    if (qs === key) return;
    router[opts.replace ? "replace" : "push"](qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, pathname, router]);
  return [state, set];
}
