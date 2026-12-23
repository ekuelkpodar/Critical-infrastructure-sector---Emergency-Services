import { notFound, permanentRedirect } from "next/navigation";
import { SECTIONS } from "@/lib/nav";
import { resolveAlias } from "@/lib/routes";

export type AliasProps = { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
/** Old and short addresses redirect to the one canonical address. Anything else is a 404. */
export async function followAlias(prefix: string[], { params, searchParams }: AliasProps): Promise<never> {
  const to = resolveAlias([...prefix, ...((await params).path ?? []).map(decodeURIComponent)], (s) => SECTIONS.has(s));
  if (!to) notFound();
  const q = new URLSearchParams(Object.entries(await searchParams).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).filter((x): x is string => x !== undefined).map((x) => [k, x] as [string, string])));
  permanentRedirect(`${to.split("/").map(encodeURIComponent).join("/")}${q.size ? `?${q}` : ""}`);
}
