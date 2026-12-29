"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteConfig } from "@/lib/site";

/**
 * 顶栏主导航链接：当前选中项以 --ink-primary 与底部 1px --accent 细线标识。
 */
export function HeaderNavLinks() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") {
      return pathname === "/";
    }
    if (href === "/study") {
      return pathname === "/study" || pathname.startsWith("/posts/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      {siteConfig.nav.map((item) => {
        const active = isActive(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`relative py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
              active
                ? "font-medium text-foreground after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-accent"
                : "text-muted hover:text-foreground"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
