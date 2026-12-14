"use client";
import { usePathname } from "next/navigation";

/** Student-facing chrome (footer links) is not shown inside the admin area. */
export default function HideOnAdmin({ children }: { children: React.ReactNode }) {
  return usePathname().startsWith("/admin") ? null : <>{children}</>;
}
