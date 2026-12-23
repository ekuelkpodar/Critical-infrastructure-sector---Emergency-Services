"use client";
import { CheckCircle2 } from "lucide-react";
import { Badge, EmptyState, cx } from "@atlas/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import Link from "@/components/Link";
import { useUrlState } from "@/lib/urlstate";
import { PASS, useProgress } from "./progress";

type Course = { slug: string; name: string; summary: string; route: string; level: string; track: string; lessons: number; questions: number; duration: string; audience: string[] };
const TRACKS = ["Foundations", "Service journeys", "Coordination", "Data literacy", "Protection", "Research and practice"];
const PATHS: { key: string; label: string; text: string; courses: string[] }[] = [
  { key: "students", label: "Students", text: "See how the sector fits together and what its numbers mean.", courses: ["sector-organization", "five-disciplines", "911-terminology", "incident-deduplication", "geographic-coverage"] },
  { key: "volunteers", label: "Volunteers", text: "Understand where volunteers fit and how teams share work.", courses: ["volunteer-service", "nims-ics-concepts", "mutual-aid-accounting", "accessible-information", "responder-wellbeing-basics"] },
  { key: "administrators", label: "Administrators", text: "Connect budgets, records and continuity.", courses: ["workforce-and-funding", "privacy-foundations", "cyber-governance", "continuity-basics", "after-action-learning"] },
  { key: "analysts", label: "Analysts", text: "Count the right thing and explain the limits.", courses: ["incident-deduplication", "ems-measures", "fire-reporting-transition", "geographic-coverage", "queue-models", "recovery-measures"] },
  { key: "defenders", label: "Defenders", text: "Protect information and keep services running.", courses: ["cyber-governance", "privacy-foundations", "continuity-basics", "network-science-basics", "after-action-learning"] },
];
export function CourseGrid({ courses }: { courses: Course[] }) {
  const { progress, ready, signedIn, clearGuest } = useProgress();
  const [u, set] = useUrlState({ path: "" });
  const path = PATHS.find((p) => p.key === u.path), by = new Map(courses.map((c) => [c.slug, c]));
  const passed = (s: string) => (progress[s]?.best ?? -1) >= PASS;
  const done = courses.filter((c) => passed(c.slug)).length;
  const resume = courses.find((c) => (progress[c.slug]?.lessons.length ?? 0) > 0 && !passed(c.slug));
  const card = (c: Course, n?: number) => { const p = progress[c.slug]; const ok = ready && passed(c.slug); return (
    <li key={c.slug}><Link href={c.route} className={cx("group flex h-full flex-col rounded-lg border bg-surface p-4 hover:border-accent", ok ? "border-positive" : "border-line")}><span className="flex items-start gap-2 font-semibold group-hover:text-accent">{n ? `${n}. ` : ""}{c.name}{ok && <CheckCircle2 size={16} aria-label="Completed" className="ml-auto mt-0.5 shrink-0 text-positive" />}</span><span className="mt-1 line-clamp-3 text-sm text-muted">{c.summary}</span><span className="mt-auto flex flex-wrap gap-1.5 pt-3"><Badge>{c.level}</Badge><Badge>{c.duration}</Badge>{ready && !ok && (p?.lessons.length ?? 0) > 0 && <Badge tone="accent">{p!.lessons.length} of {c.lessons} lessons read</Badge>}{ok && <Badge tone="positive">Quiz {p!.best}%</Badge>}</span></Link></li>); };
  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-surface p-4"><div className="min-w-48 flex-1"><p className="text-sm font-medium">{ready ? done : 0} of {courses.length} courses completed</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={courses.length} aria-valuenow={done} aria-label="Courses completed"><div className="h-full rounded-full bg-positive" style={{ width: `${(100 * done) / Math.max(1, courses.length)}%` }} /></div><p className="mt-1.5 text-xs text-muted">{signedIn ? "Saved to your account." : "Saved in this browser only."}</p></div>
        {ready && resume && <Link className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-fg" href={resume.route}>Resume: {resume.name}</Link>}{!signedIn && Object.keys(progress).length > 0 && <ConfirmButton confirmLabel="Clear all progress" onConfirm={clearGuest}>Clear my progress</ConfirmButton>}</div>
      <section aria-labelledby="paths"><h2 id="paths" className="text-lg font-semibold">Learning paths</h2><div role="group" aria-label="Learning path" className="no-print mt-2 flex flex-wrap gap-2">{PATHS.map((p) => <button key={p.key} type="button" aria-pressed={u.path === p.key} onClick={() => set({ path: u.path === p.key ? "" : p.key })} className={cx("rounded-md border px-3 py-1.5 text-sm font-medium", u.path === p.key ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface")}>{p.label}</button>)}</div>
        {path && <><p className="mt-3 text-sm text-muted">{path.text}</p><ol className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{path.courses.map((s, i) => by.get(s) && card(by.get(s)!, i + 1))}</ol></>}{u.path && !path && <EmptyState title="Unknown path">Choose one of the paths above.</EmptyState>}</section>
      {TRACKS.map((t) => { const cs = courses.filter((c) => c.track === t); return cs.length ? <section key={t} aria-labelledby={`t-${t[0]}${t.length}`}><h2 id={`t-${t[0]}${t.length}`} className="text-lg font-semibold">{t}</h2><ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cs.map((c) => card(c))}</ul></section> : null; })}
    </div>
  );
}
