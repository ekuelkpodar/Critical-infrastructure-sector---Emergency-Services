import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { detailMetadata, getDetail } from "@/components/content";
import { RecordView } from "@/components/records";
import { LIBRARY, isLibrary } from "@/lib/library";

type P = { params: Promise<{ section: string; slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { section, slug } = await params;
  return isLibrary(section) ? detailMetadata(LIBRARY[section].table, slug) : { title: "Not found" };
}
export default async function Page({ params }: P) {
  const { section, slug } = await params;
  if (!isLibrary(section)) notFound();
  const d = await getDetail(LIBRARY[section].table, slug);
  // A guidance topic belongs to one section. The same slug under another section is not a second page.
  if (!d || !String(d.route).startsWith(`/${section}/`)) notFound();
  return <RecordView section={section} d={d} />;
}
