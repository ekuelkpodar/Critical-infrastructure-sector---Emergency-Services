import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@atlas/ui";
import { NextSteps } from "@/components/Notices";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { StatExplorer } from "@/components/StatExplorer";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Statistics explorer", description: "Published national and state statistics on emergency services, each with its definition, coverage and source edition." };
export default async function Page() {
  const [opts, reg] = await Promise.all([api<any>("/atlas/options"), api<any>("/data/registry")]);
  return (
    <div className="space-y-5">
      <PageHeader title="Statistics explorer" question="What is the published trend for a measure?" crumbs={crumbsFor("/statistics")} description="Choose a measure and an area. Every chart shows the unit, the years, the source edition and who is counted." />
      <Suspense fallback={<Loading />}><StatExplorer regions={opts.regions} sources={reg.datasets.map((d: any) => ({ dataset: d.slug, source: d.publisher }))} /></Suspense>
      <NextSteps items={[{ href: "/atlas", label: "See the same measures on a map" }, { href: "/comparison?mode=figures", label: "Test whether two figures can be compared" }, { href: "/coverage", label: "Check what is missing" }]} />
    </div>
  );
}
