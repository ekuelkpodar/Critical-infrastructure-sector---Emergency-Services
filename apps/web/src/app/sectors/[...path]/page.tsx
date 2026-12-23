import { type AliasProps, followAlias } from "@/components/AliasPage";
export default async function Page(p: AliasProps) { return followAlias(["sectors"], p); }
