"use client";

import { useEffect, useState } from "react";
import type { TocItem } from "@/lib/markdown-render";

interface ArticleTocProps {
  items: TocItem[];
  /** 渲染模式：mobile 渲染顶部可折叠目录；sidebar 渲染书卷右侧粘性目录（绝不与右侧 76px 书脊重叠） */
  variant?: "both" | "mobile" | "sidebar";
}

/**
 * 文章目录：
 * - 窄屏与平板：文章顶部细线折叠目录；
 * - 宽屏：嵌入宣纸书卷右侧粘性边栏，与右侧常驻书脊安全隔开不重叠。
 */
export function ArticleToc({ items, variant = "both" }: ArticleTocProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");

  useEffect(() => {
    if (items.length === 0) return;

    const headingElements = items
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => el !== null);

    if (headingElements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top,
          );
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      {
        rootMargin: "-80px 0px -65% 0px",
        threshold: 0,
      },
    );

    for (const el of headingElements) {
      observer.observe(el);
    }

    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  const showMobile = variant === "both" || variant === "mobile";
  const showSidebar = variant === "both" || variant === "sidebar";

  return (
    <>
      {showMobile && (
        <details className="mb-8 border-y border-border py-3 lg:hidden">
          <summary className="cursor-pointer select-none font-mono text-xs tracking-wider text-muted">
            文章目录（{items.length} 节）
          </summary>
          <ul className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
            {items.map((item) => (
              <li
                key={item.id}
                className={item.level === 3 ? "pl-4" : ""}
              >
                <a
                  href={`#${item.id}`}
                  className="block py-0.5 text-muted transition-colors hover:text-accent"
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}

      {showSidebar && (
        <aside
          aria-label="文章目录"
          className="hidden lg:block sticky top-12 self-start"
        >
          <p className="mb-3 font-mono text-[11px] tracking-[0.14em] text-ink-muted">
            目录
          </p>
          <ul className="max-h-[calc(100vh-8rem)] space-y-1.5 overflow-y-auto border-l border-border pl-3 text-xs leading-6">
            {items.map((item) => {
              const isActive = activeId === item.id;
              return (
                <li
                  key={item.id}
                  className={item.level === 3 ? "pl-3" : ""}
                >
                  <a
                    href={`#${item.id}`}
                    onClick={() => setActiveId(item.id)}
                    className={`block transition-colors ${
                      isActive
                        ? "font-medium text-accent"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {item.text}
                  </a>
                </li>
              );
            })}
          </ul>
        </aside>
      )}
    </>
  );
}
