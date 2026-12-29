"use client";

import { Moon, Sun } from "lucide-react";
import { useThemeTransition } from "./vertical/useThemeTransition";

/**
 * 白天 / 黑夜主题切换按钮（复用共享圆形扩散 View Transitions Hook）。
 */
export function ThemeToggle() {
  const { toggleTheme } = useThemeTransition();

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e)}
      aria-label="切换白天或黑夜模式"
      title="切换白天 / 黑夜模式"
      className="inline-flex h-7 w-7 items-center justify-center text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
    >
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden="true" />
      <Moon className="block h-4 w-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}
