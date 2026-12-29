"use client";

import { useEffect, useState } from "react";

interface ArticleEnhancerProps {
  /** 包裹正文 HTML 的容器元素 ID */
  containerId: string;
}

/**
 * 文章阅读页交互增强层：
 * 1. 吸顶极细阅读进度条（紧贴顶栏底部 2px）；
 * 2. 代码块右上角「复制代码」一键复制；
 * 3. 正文配图点击全屏高清灯箱放大（支持 ESC 关闭）。
 */
export function ArticleEnhancer({ containerId }: ArticleEnhancerProps) {
  const [progress, setProgress] = useState(0);
  const [lightbox, setLightbox] = useState<{
    src: string;
    caption: string;
  } | null>(null);

  // 阅读进度监听
  useEffect(() => {
    let ticking = false;
    const updateProgress = () => {
      ticking = false;
      const el = document.getElementById(containerId);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const totalScrollable = rect.height - viewportH * 0.55;
      if (totalScrollable <= 0) {
        setProgress(rect.top < viewportH * 0.3 ? 100 : 0);
        return;
      }
      const scrolled = -rect.top + viewportH * 0.25;
      const pct = Math.max(0, Math.min(100, (scrolled / totalScrollable) * 100));
      setProgress(pct);
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [containerId]);

  // 事件委托：代码块一键复制 & 正文图片点击放大
  useEffect(() => {
    const container = document.getElementById(containerId);
    if (!container) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const copyBtn = target.closest<HTMLButtonElement>(
        "button[data-copy-code='true']",
      );
      if (copyBtn) {
        const block = copyBtn.closest(".code-block");
        const codeEl = block?.querySelector("pre code");
        const rawCode = codeEl?.textContent ?? "";
        if (!rawCode) return;

        void navigator.clipboard?.writeText(rawCode).then(() => {
          const original = copyBtn.textContent || "复制代码";
          copyBtn.textContent = "✓ 已复制";
          window.setTimeout(() => {
            copyBtn.textContent = original;
          }, 1500);
        });
        return;
      }

      const img = target.closest<HTMLImageElement>(
        "img[data-zoomable='true']",
      );
      if (img && img.src) {
        const fig = img.closest("figure");
        const caption =
          fig?.querySelector("figcaption")?.textContent?.trim() ||
          img.alt ||
          "正文配图";
        setLightbox({ src: img.src, caption });
      }
    };

    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, [containerId]);

  // ESC 关闭灯箱
  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightbox]);

  return (
    <>
      {/* 顶栏正下方的极细朱砂阅读进度条 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-16 right-0 left-0 z-30 h-[2px] bg-transparent"
      >
        <div
          className="h-full bg-accent transition-[width] duration-150 ease-out"
          style={{ width: `${progress.toFixed(1)}%` }}
        />
      </div>

      {/* 正文图片高清放大灯箱 */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.caption}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl overflow-hidden rounded-[6px] border border-line-strong bg-background"
          >
            <div className="flex max-h-[76vh] items-center justify-center bg-surface-subtle p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightbox.src}
                alt={lightbox.caption}
                className="max-h-[72vh] max-w-full rounded-[2px] object-contain"
              />
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-border px-5 py-3">
              <p className="truncate font-serif text-xs text-foreground sm:text-sm">
                {lightbox.caption}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="shrink-0 rounded-[3px] border border-line-strong px-3 py-1 font-mono text-xs text-muted transition-colors hover:text-foreground cursor-pointer"
              >
                关闭 ESC
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
