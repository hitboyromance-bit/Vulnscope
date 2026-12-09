"use client";

import type { ComponentProps } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { chatbotHref } from "@/lib/models/research";

type ChatbotLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
  cves?: string | string[];
  question?: string;
};

export default function ChatbotLink({ cves = "", question, ...props }: ChatbotLinkProps) {
  const pathname = usePathname();
  const params = useSearchParams();
  const ids = Array.isArray(cves) ? cves.join(",") : cves;
  const href = chatbotHref(new URLSearchParams(params.toString()), ids, question, pathname);
  return <Link {...props} href={href} scroll={false} prefetch={false} />;
}
