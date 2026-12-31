"use client";

import { useEffect, useRef, useState } from "react";
import {
  VerticalLightbox,
  type LightboxImageItem,
} from "./vertical/VerticalLightbox";

interface ArticleEnhancerProps {
  /** 包裹正文 HTML 的容器元素 ID */
  containerId: string;
}

function legacyCopyText(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

/**
 * 文章阅读页交互增强层：
 * 1. 阅读进度条归位：桌面贴视口顶（无顶栏）、移动端贴 56px 顶栏底；
 *    以 ref 直写 transform: scaleX（GPU 合成，不触发每帧 setState 与 width 布局）；
 * 2. 代码块一键复制（clipboard 失败回退 execCommand，成功/失败均有反馈）；
 * 3. 正文配图统一走全站无障碍灯箱（焦点陷阱/滚锁/回焦/← → 切换）。
 */
export function ArticleEnhancer({ containerId }: ArticleEnhancerProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const [lightbox, setLightbox] = useState<{
    items: LightboxImageItem[];
    index: number;
    trigger: HTMLElement | null;
  } | null>(null);

  // 阅读进度：rAF 节流 + ref 直写 scaleX
  useEffect(() => {
    let ticking = false;
    const updateProgress = () => {
      ticking = false;
      const el = document.getElementById(containerId);
      const bar = barRef.current;
      if (!el || !bar) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const totalScrollable = rect.height - viewportH * 0.55;
      const pct =
        totalScrollable <= 0
          ? rect.top < viewportH * 0.3
            ? 1
            : 0
          : Math.max(
              0,
              Math.min(1, (-rect.top + viewportH * 0.25) / totalScrollable),
            );
      bar.style.transform = `scaleX(${pct.toFixed(4)})`;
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

  // 事件委托：代码块一键复制 & 正文图片点击放大（收集全文配图供 ← → 切换）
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

        const feedback = (ok: boolean) => {
          const original = copyBtn.dataset.copyLabel || "复制代码";
          copyBtn.textContent = ok ? "✓ 已复制" : "复制失败";
          window.setTimeout(() => {
            copyBtn.textContent = original;
          }, 1500);
        };
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(rawCode).then(
            () => feedback(true),
            () => feedback(legacyCopyText(rawCode)),
          );
        } else {
          feedback(legacyCopyText(rawCode));
        }
        return;
      }

      const img = target.closest<HTMLImageElement>("img[data-zoomable='true']");
      if (img && img.src) {
        const all = Array.from(
          container.querySelectorAll<HTMLImageElement>("img[data-zoomable='true']"),
        );
        const items: LightboxImageItem[] = all.map((node) => {
          const fig = node.closest("figure");
          return {
            src: node.src,
            caption:
              fig?.querySelector("figcaption")?.textContent?.trim() ||
              node.alt ||
              "正文配图",
          };
        });
        const index = Math.max(0, all.indexOf(img));
        setLightbox({ items, index, trigger: img });
      }
    };

    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, [containerId]);

  return (
    <>
      {/* 极细朱砂阅读进度条：桌面贴顶、移动端贴顶栏底；scaleX 合成不重排 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 right-[76px] z-30 h-[2px] max-sm:top-[56px] max-sm:right-0"
      >
        <div
          ref={barRef}
          className="h-full origin-left bg-accent will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* 正文图片高清放大（全站共享无障碍灯箱） */}
      <VerticalLightbox
        item={null}
        items={lightbox?.items}
        index={lightbox?.index ?? 0}
        onIndexChange={(next) =>
          setLightbox((curr) => (curr ? { ...curr, index: next } : curr))
        }
        returnFocusTo={lightbox?.trigger ?? null}
        onClose={() => setLightbox(null)}
      />
    </>
  );
}