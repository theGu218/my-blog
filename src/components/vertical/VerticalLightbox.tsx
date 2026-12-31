"use client";

import { useEffect, useRef } from "react";

export interface LightboxImageItem {
  src: string;
  caption: string;
  date?: string;
}

interface VerticalLightboxProps {
  item: LightboxImageItem | null;
  onClose: () => void;
  /** 关闭灯箱后焦点归还的触发元素 */
  returnFocusTo?: HTMLElement | null;
}

/**
 * 无障碍高清灯箱（共享组件）：
 * - 打开时自动锁定 body 滚动并聚焦关闭按钮；
 * - 支持 Escape 关闭、点击遮罩关闭与 Tab 焦点限制；
 * - 关闭时自动解除滚锁并将焦点归还原触发按钮。
 */
export function VerticalLightbox({
  item,
  onClose,
  returnFocusTo,
}: VerticalLightboxProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!item) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      // 灯箱内仅有一个交互控件（关闭按钮），Tab 时锁定焦点不逸出背景页面
      if (e.key === "Tab") {
        e.preventDefault();
        closeBtnRef.current?.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      returnFocusTo?.focus?.();
    };
  }, [item, onClose, returnFocusTo]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.caption || "图片放大预览"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="qs-lightbox-overlay fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,10,9,0.78)] p-5 overscroll-contain"
    >
      <div className="qs-lightbox-card w-full max-w-[680px] overflow-hidden rounded-[4px] border border-line-strong bg-background shadow-2xl">
        <div className="flex max-h-[66vh] items-center justify-center bg-surface-subtle p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.src}
            alt={item.caption}
            className="max-h-[62vh] max-w-full rounded-[2px] object-contain"
          />
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-serif text-sm text-foreground">
              {item.caption}
            </p>
            {item.date && (
              <span className="font-mono text-[11px] text-ink-muted">
                {item.date}
              </span>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="shrink-0 border border-line-strong bg-transparent px-3 py-1 text-xs text-muted transition-colors hover:border-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
