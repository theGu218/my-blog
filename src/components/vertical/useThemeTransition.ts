"use client";

import { useCallback } from "react";

const THEME_STORAGE_KEY = "gewu-theme";
const LIGHT_THEME_COLOR = "#F3F0E8";
const DARK_THEME_COLOR = "#131311";

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => {
    ready: Promise<void>;
    finished?: Promise<void>;
  };
};

function syncMetaThemeColor(isDark: boolean) {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) {
    meta.setAttribute("content", isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }
}

function applyThemeToDocument(nextDark: boolean) {
  const root = document.documentElement;
  root.classList.toggle("dark", nextDark);
  root.setAttribute("data-theme", nextDark ? "dark" : "light");
  syncMetaThemeColor(nextDark);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextDark ? "dark" : "light");
  } catch {
    // 忽略浏览器禁用本地存储时的异常
  }
}

/**
 * 共享昼夜切换 Hook：
 * - 以触发按钮中心为圆心，执行 560ms View Transitions 圆形扩散；
 * - 自动兼容 prefers-reduced-motion 与不支持 startViewTransition 的浏览器降级；
 * - 同步更新 <meta name="theme-color">。
 */
export function useThemeTransition() {
  const toggleTheme = useCallback(
    (event?: React.MouseEvent<HTMLElement> | HTMLElement | null) => {
      const root = document.documentElement;
      const nextDark = !root.classList.contains("dark");
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      const doc = document as DocumentWithViewTransition & {
        activeViewTransition?: unknown;
      };

      // 已有转场在进行（如路由衔接）时直接落主题，避免互相打断产生 AbortError
      if (doc.activeViewTransition) {
        applyThemeToDocument(nextDark);
        return;
      }

      if (typeof doc.startViewTransition !== "function" || reduced) {
        applyThemeToDocument(nextDark);
        return;
      }

      const targetEl =
        event && "currentTarget" in event
          ? event.currentTarget
          : event instanceof HTMLElement
            ? event
            : null;

      const rect = targetEl?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth - 38;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight - 44;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

      // 主题切换期间抬升 root 层级做圆形扩散；结束即还原，避免压住路由转场组
      root.classList.add("vt-theme");
      const transition = doc.startViewTransition(() => {
        applyThemeToDocument(nextDark);
      });
      const dropThemeClass = () => root.classList.remove("vt-theme");
      if (transition.finished) {
        transition.finished.then(dropThemeClass, dropThemeClass);
      } else {
        dropThemeClass();
      }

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
    },
    [],
  );

  return { toggleTheme };
}
