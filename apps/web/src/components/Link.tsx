import NextLink from "next/link";
import type { ComponentProps } from "react";
import { withBase } from "@/lib/routes";

/** next/link for sector-relative addresses: "/services" becomes "/sectors/emergency-services/services". */
export default function Link({ href, ...rest }: Omit<ComponentProps<typeof NextLink>, "href"> & { href: string }) {
  return <NextLink href={withBase(href)} {...rest} />;
}
