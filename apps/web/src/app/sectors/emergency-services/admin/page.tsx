import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { Admin } from "./Admin";

export const metadata: Metadata = { title: "Administration", robots: { index: false, follow: false } };
export default function Page() {
  return <div><PageHeader title="Administration" question="What is waiting for review?" crumbs={[{ href: "/", label: "Home" }, { label: "Administration" }]} actions={false} description="Restricted. Reviewers can check and reject. Only administrators can publish, correct, retract or change roles." /><Admin /></div>;
}
