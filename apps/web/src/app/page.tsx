import { redirect } from "next/navigation";
import { BASE } from "@/lib/routes";

export default function Root() { redirect(BASE); }
