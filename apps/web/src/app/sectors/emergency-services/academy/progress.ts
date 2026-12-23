"use client";
import { useCallback, useEffect } from "react";
import { useApp } from "@/components/Providers";
import { apiSend, useApi, useLocal } from "@/lib/client";

export type CourseProgress = { lessons: string[]; best?: number };
export type Progress = Record<string, CourseProgress>;
export const PASS = 70;
/** Guest progress stays in this browser. Signed-in progress lives on the server, belongs to the account and is not copied to the browser. */
export function useProgress() {
  const { me } = useApp();
  const signedIn = !!me?.authenticated;
  const [guest, setGuest, ready] = useLocal<Progress>("atlas.progress", {});
  const remote = useApi<{ items: { course: string; lessons_done: string[]; best_score: number | null }[] }>(signedIn ? "/me/progress" : null);
  useEffect(() => { if (signedIn) remote.reload(); }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const progress: Progress = signedIn ? Object.fromEntries((remote.data?.items ?? []).map((i) => [i.course, { lessons: i.lessons_done, best: i.best_score ?? undefined }])) : guest;
  const save = useCallback(async (course: string, lesson?: string, score?: number) => {
    if (signedIn) { await apiSend("PUT", `/me/progress/${course}`, { lessons_done: lesson ? [lesson] : [], score: score ?? null }); remote.reload(); }
    else setGuest((p) => { const c = p[course] ?? { lessons: [] }; return { ...p, [course]: { lessons: Array.from(new Set([...c.lessons, ...(lesson ? [lesson] : [])])), best: score === undefined ? c.best : Math.max(score, c.best ?? 0) } }; });
  }, [signedIn, setGuest, remote.reload]);
  return { progress, ready: me !== null && (signedIn ? !remote.loading : ready), signedIn, save, clearGuest: () => setGuest({}) };
}
