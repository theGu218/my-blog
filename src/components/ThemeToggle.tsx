"use client";

import { Moon, Sun } from "lucide-react";

const THEME_STORAGE_KEY = "gewu-theme";

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => {
    ready: Promise<void>;
  };
};

/**
 * 白天 / 黑夜主题切换按钮（开灯 / 关灯式圆形扩散 View Transitions，不支持时自动降级）。
 */
export function ThemeToggle() {
  const applyTheme = (nextDark: boolean) => {
    const root = document.documentElement;
    root.classList.toggle("dark", nextDark);
    root.setAttribute("data-theme", nextDark ? "dark" : "light");
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextDark ? "dark" : "light");
    } catch {
      // 忽略浏览器禁用存储时的异常
    }
  };

  const toggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement;
    const nextDark = !root.classList.contains("dark");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as DocumentWithViewTransition;

    if (typeof doc.startViewTransition !== "function" || reduced) {
      applyTheme(nextDark);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(() => {
      applyTheme(nextDark);
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 560,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        );
      })
      .catch(() => {
        // 降级静默处理
      });
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="切换白天或黑夜模式"
      title="切换白天 / 黑夜模式"
      className="inline-flex h-7 w-7 items-center justify-center rounded-[2px] border border-border text-muted transition-colors hover:border-line-strong hover:text-foreground cursor-pointer"
    >
      <Sun className="hidden h-3.5 w-3.5 dark:block" aria-hidden="true" />
      <Moon className="block h-3.5 w-3.5 dark:hidden" aria-hidden="true" />
    </button>
  );
}
