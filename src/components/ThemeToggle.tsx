"use client";

import { Moon, Sun } from "lucide-react";

const THEME_STORAGE_KEY = "gewu-theme";

/**
 * 白天 / 黑夜主题切换按钮。
 * 图标显隐完全依赖 CSS 的 .dark 类，避免刷新时闪烁或水合不一致。
 */
export function ThemeToggle() {
  const toggleTheme = () => {
    const root = document.documentElement;
    const nextDark = !root.classList.contains("dark");
    root.classList.toggle("dark", nextDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextDark ? "dark" : "light");
    } catch {
      // 忽略浏览器禁用存储时的异常
    }
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="切换白天或黑夜模式"
      title="切换白天 / 黑夜模式"
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-foreground cursor-pointer"
    >
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden="true" />
      <Moon className="block h-4 w-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}
