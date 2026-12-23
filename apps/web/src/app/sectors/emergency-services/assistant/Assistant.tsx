"use client";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Badge, Button, Callout, Card, ErrorState, Loading, cx } from "@atlas/ui";
import Link from "@/components/Link";
import { apiSend, useApi } from "@/lib/client";

type Passage = { n: number; title: string; type: string; route: string; heading: string | null; text: string; sources: { slug: string; name: string; url: string | null }[] };
type Answer = { question: string; mode: string; answer: string; passages: Passage[]; citations: { slug: string; name: string; publisher: string | null; url: string | null }[]; calculation: { label: string; value: any }[] | null; emergency: boolean; method: string; generated: boolean; declined: boolean; confidence: string; notice: string };
type Status = { mode: string; emergency_notice: string; generative: boolean; description: string; examples: string[] };

export function Assistant() {
  const status = useApi<Status>("/assistant/status");
  const [mode, setMode] = useState<"beginner" | "advanced">("beginner");
  const [q, setQ] = useState("");
  const [turns, setTurns] = useState<Answer[]>([]);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (box.current?.value) setQ(box.current.value); }, []);   // keep text typed before the page became interactive
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  async function ask(question: string) {
    const text = question.trim();
    if (text.length < 3 || busy) return;
    setBusy(true); setError(null);
    try { const a = await apiSend<Answer>("POST", "/assistant/ask", { question: text, mode }); setTurns((t) => [...t, a]); setQ((now) => (now.trim() === text ? "" : now)); setTimeout(() => endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        {status.data && <><Callout tone="caution" title="Not for emergencies">{status.data.emergency_notice}</Callout><Callout title={status.data.generative ? "Written answers, based on Atlas pages" : "Answers from Atlas pages"}>{status.data.description}</Callout></>}
        {status.error && <ErrorState message={status.error} onRetry={status.reload} />}
        {turns.length === 0 && !busy && status.data && (
          <Card>
            <h2 className="text-base font-semibold">Try a question</h2>
            <ul className="mt-2 flex flex-wrap gap-2">{status.data.examples.map((e) => <li key={e}><button type="button" className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-sm hover:border-accent" onClick={() => ask(e)}>{e}</button></li>)}</ul>
          </Card>
        )}
        <div className="space-y-4" aria-live="polite">
          {turns.map((t, i) => (
            <article key={i} className="space-y-3">
              <p className="ml-auto w-fit max-w-[85%] rounded-xl rounded-br-sm bg-accent px-4 py-2 text-sm text-accent-fg">{t.question}</p>
              <Card className={cx(t.declined && "!border-caution")}>
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  {t.emergency ? <Badge tone="danger">Emergency information</Badge> : t.declined ? <Badge tone="caution">The assistant cannot help with this</Badge> : <><Badge tone={t.generated ? "accent" : "neutral"}>{t.generated ? "Written by an AI model from Atlas passages" : t.calculation?.length ? "Checked calculation" : "Passages from the Atlas"}</Badge><Badge tone={t.confidence === "well covered" ? "positive" : "caution"}>Coverage: {t.confidence}</Badge></>}
                </div>
                <div className="max-w-[75ch] space-y-2 text-[0.95rem] leading-relaxed">{t.answer.split(/\n{2,}/).map((p, k) => <p key={k}>{p}</p>)}</div>
                {(t.calculation?.length ?? 0) > 0 && <dl className="mt-3 max-w-md text-sm">{t.calculation!.map((c) => <div key={c.label} className="flex justify-between gap-3 border-b border-line py-1"><dt className="text-muted">{c.label}</dt><dd className="num font-medium">{String(c.value)}</dd></div>)}</dl>}
                {t.passages.length > 0 && (
                  <details className="mt-3 text-sm" open={!t.generated}><summary className="cursor-pointer font-medium text-accent">Passages used ({t.passages.length})</summary>
                    <ol className="mt-2 space-y-2">{t.passages.map((p) => (
                      <li key={p.n} className="rounded-md border border-line p-3"><p className="text-xs text-muted">[{p.n}] {p.type}{p.heading ? ` · ${p.heading}` : ""}</p><p className="font-medium"><Link className="link" href={p.route}>{p.title}</Link></p><p className="mt-1 text-muted">{p.text}</p></li>
                    ))}</ol>
                  </details>
                )}
                {t.citations.length > 0 && <p className="mt-3 text-xs text-muted">Underlying sources: {t.citations.map((c, k) => <span key={c.slug}>{k > 0 && "; "}{c.url ? <a className="link" href={c.url} target="_blank" rel="noreferrer noopener">{c.name}</a> : c.name}</span>)}</p>}
                <p className="mt-3 text-xs text-muted">{t.notice}</p>
              </Card>
            </article>
          ))}
          {busy && <Loading label="Finding relevant passages" rows={1} />}
          {error && <ErrorState message={error} />}
          <div ref={endRef} />
        </div>
        <form className="no-print sticky bottom-3 flex items-end gap-2 rounded-xl border border-line bg-surface p-2 shadow-lg" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
          <label className="flex-1"><span className="sr-only">Your question. Do not include personal details.</span>
            <textarea ref={box} rows={2} maxLength={600} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q); } }} placeholder="Ask about a term, a figure, a service or a scenario…" className="w-full resize-none bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted" /></label>
          <Button type="submit" variant="primary" disabled={busy || q.trim().length < 3} aria-label="Ask"><Send size={15} aria-hidden />Ask</Button>
        </form>
      </div>
      <aside aria-label="Answer settings and limits" className="space-y-4">
        <Card>
          <h2 className="text-base font-semibold">Answer style</h2>
          <div role="radiogroup" aria-label="Answer style" className="mt-2 grid grid-cols-2 gap-2">
            {(["beginner", "advanced"] as const).map((m) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cx("rounded-md border px-3 py-2 text-sm font-medium capitalize", mode === m ? "border-transparent bg-accent text-accent-fg" : "border-line text-muted hover:text-fg")}>{m}</button>)}
          </div>
          <p className="mt-2 text-xs text-muted">Beginner gives short answers. Advanced shows more passages.</p>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">What it will not do</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>Take or pass on a call for help</li>
            <li>Send people, equipment or messages anywhere</li>
            <li>Give medical, legal or tactical advice</li>
            <li>Accept a report about an incident or a person</li>
            <li>Open private assessments or your account</li>
          </ul>
        </Card>
        {turns.length > 0 && <Button onClick={() => setTurns([])}>Clear conversation</Button>}
      </aside>
    </div>
  );
}
