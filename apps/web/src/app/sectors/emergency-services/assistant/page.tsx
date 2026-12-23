import type { Metadata } from "next";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Assistant } from "./Assistant";

export const metadata: Metadata = { title: "Assistant", description: "Ask a question and get an answer from published Atlas pages, with the passages it used." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Assistant" question="Can the Atlas answer my question?" crumbs={crumbsFor("/assistant")} actions={false} description="It reads published Atlas pages and nothing else. It shows the passages behind each answer and says when the Atlas does not cover a topic." />
      <Assistant />
      <NextSteps items={[{ href: "/glossary", label: "Look up a term" }, { href: "/methodology", label: "Read how figures are calculated" }]} />
    </div>
  );
}
