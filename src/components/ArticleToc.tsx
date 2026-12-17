"use client";

import { useEffect, useState } from "react";
import type { TocItem } from "@/lib/markdown-render";

interface ArticleTocProps {
  items: TocItem[];
}

/**
 * 文章目录：
 * - 宽屏（xl 及以上）固定悬浮在正文右侧，不影响正文居中阅读宽度；
 * - 手机及平板在正文上方提供可折叠目录，不占空间。
 */
export function ArticleToc({ items }: ArticleTocProps) {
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

  return (
    <>
      {/* 移动端与中屏：文章顶部可折叠目录 */}
      <details className="mb-8 rounded-lg border border-border bg-surface/60 px-4 py-3 xl:hidden">
        <summary className="cursor-pointer select-none text-xs font-medium tracking-wider text-muted">
          文章目录（{items.length} 节）
        </summary>
        <ul className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-sm">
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

      {/* 宽屏桌面端：悬浮于文章右侧 */}
      <aside
        aria-label="文章目录"
        className="pointer-events-auto hidden xl:block xl:fixed xl:top-28 xl:left-[calc(50%+25.5rem)] xl:w-52"
      >
        <p className="mb-3 text-xs font-medium tracking-widest text-muted">
          目录
        </p>
        <ul className="max-h-[calc(100vh-10rem)] space-y-1.5 overflow-y-auto border-l border-border pl-3 text-xs leading-6">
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
    </>
  );
}
