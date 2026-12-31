"use client";

import { useEffect, useRef, useState } from "react";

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
  /** 可选多图模式（正文配图 ← → 切换）；传入时优先于 item */
  items?: LightboxImageItem[];
  index?: number;
  onIndexChange?: (next: number) => void;
}

/**
 * 无障碍高清灯箱（共享组件）：
 * - 打开时自动锁定 body 滚动并聚焦关闭按钮；
 * - 支持 Escape 关闭、点击遮罩关闭与 Tab 焦点陷阱；
 * - 多图模式支持 ← → 方向键与上一张/下一张按钮；
 * - 关闭时自动解除滚锁并将焦点归还原触发按钮。
 */
export function VerticalLightbox({
  item,
  onClose,
  returnFocusTo,
  items,
  index = 0,
  onIndexChange,
}: VerticalLightboxProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);

  const list = items && items.length > 0 ? items : item ? [item] : [];
  const open = list.length > 0;
  const [idx, setIdx] = useState(index);
  // 渲染期按来源调整 state（React 认可模式）：换图/换来源时重置索引，避免 effect 级联渲染
  const source = items ?? item;
  const [prevSource, setPrevSource] = useState(source);
  if (source !== prevSource) {
    setPrevSource(source);
    setIdx(index);
  }

  const current = list[Math.min(idx, list.length - 1)] ?? null;
  const multi = list.length > 1;

  const go = (next: number) => {
    const wrapped = (next + list.length) % list.length;
    setIdx(wrapped);
    onIndexChange?.(wrapped);
  };

  // 滚锁 + 初始焦点 + 关闭回焦（仅开关边界执行，切换图片不重复锁滚）
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtnRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      returnFocusTo?.focus?.();
    };
  }, [open, returnFocusTo]);

  // 键盘：Esc 关闭、← → 切换、Tab 焦点陷阱
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (multi && e.key === "ArrowLeft") {
        e.preventDefault();
        go(idx - 1);
        return;
      }
      if (multi && e.key === "ArrowRight") {
        e.preventDefault();
        go(idx + 1);
        return;
      }
      if (e.key === "Tab") {
        const focusables = [
          prevBtnRef.current,
          nextBtnRef.current,
          closeBtnRef.current,
        ].filter((b): b is HTMLButtonElement => Boolean(b));
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, multi, idx, onClose]);

  if (!current) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.caption || "图片放大预览"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="qs-lightbox-overlay fixed inset-0 z-50 flex items-center justify-center bg-[rgba(10,10,9,0.78)] p-5 overscroll-contain"
    >
      <div className="qs-lightbox-card w-full max-w-[680px] overflow-hidden rounded-[4px] border border-line-strong bg-background shadow-2xl">
        <div className="flex max-h-[66vh] items-center justify-center bg-surface-subtle p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={current.src}
            alt={current.caption}
            className="max-h-[62vh] max-w-full rounded-[2px] object-contain"
          />
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-border px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-serif text-sm text-foreground">
              {current.caption}
              {multi ? `（${idx + 1}/${list.length}）` : ""}
            </p>
            {current.date && (
              <span className="font-mono text-[11px] text-ink-muted">
                {current.date}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {multi && (
              <>
                <button
                  ref={prevBtnRef}
                  type="button"
                  onClick={() => go(idx - 1)}
                  aria-label="上一张"
                  className="border border-line-strong bg-transparent px-2.5 py-1 text-xs text-muted transition-colors hover:border-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                >
                  ←
                </button>
                <button
                  ref={nextBtnRef}
                  type="button"
                  onClick={() => go(idx + 1)}
                  aria-label="下一张"
                  className="border border-line-strong bg-transparent px-2.5 py-1 text-xs text-muted transition-colors hover:border-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                >
                  →
                </button>
              </>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="shrink-0 border border-line-strong bg-transparent px-3 py-1 text-xs text-muted transition-colors hover:border-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
            >
              关闭 ESC
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}