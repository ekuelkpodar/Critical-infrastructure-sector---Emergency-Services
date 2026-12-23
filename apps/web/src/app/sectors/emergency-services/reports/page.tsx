import type { Metadata } from "next";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Reports } from "./Reports";

export const metadata: Metadata = { title: "Collections and reports", description: "Save pages, build a printable brief with sources and share a collection of public pages." };
export default function Page() {
  return (
    <div className="space-y-5">
      <PageHeader title="Collections and reports" question="How do I share what I found?" crumbs={crumbsFor("/reports")} actions={false} description="Save pages as you read. Then print them as a brief with sources, or publish them as a collection." />
      <Reports />
      <NextSteps items={[{ href: "/statistics", label: "Find a figure to save" }, { href: "/downloads", label: "Download data files" }]} />
    </div>
  );
}
