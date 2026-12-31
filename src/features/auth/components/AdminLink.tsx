"use client";

import Link from "next/link";
import type { HTMLAttributes } from "react";
import { useCanManage } from "@/features/auth/components/Permissions";

export function AdminLink({
  href,
  fallback: TextElement = "span",
  ...props
}: HTMLAttributes<HTMLElement> & { href: string; fallback?: "span" | "div" | "article" }) {
  return useCanManage() ? (
    <Link href={href} prefetch={false} {...props} />
  ) : (
    <TextElement {...props} />
  );
}
