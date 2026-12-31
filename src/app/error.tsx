"use client";

import Link from "next/link";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * 全局友好错误页（入戏版）：朱砂「顿笔」印 + 宣纸细线，
 * 例如 GitHub Token 过期或网络波动时，给出清晰提示而非生硬白屏。
 */
export default function GlobalErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <section className="mx-auto max-w-lg space-y-4 py-16 text-center">
      <span
        aria-hidden="true"
        className="inline-flex h-[52px] w-[52px] -rotate-3 items-center justify-center bg-accent font-serif text-[17px] font-semibold tracking-[3px] text-background shadow-[0_1px_0_rgba(0,0,0,0.14)] [writing-mode:vertical-rl]"
      >
        顿笔
      </span>
      <h1 className="pt-3 font-serif text-2xl font-semibold tracking-[0.06em] text-foreground">
        读取内容时遇到一点小状况
      </h1>
      <p className="text-sm leading-7 text-muted">
        可能是网络波动，或 GitHub 内容仓库的访问令牌（Token）已到期需要更新。
      </p>
      {error?.message && (
        <p className="break-all border border-border bg-surface px-4 py-2.5 font-mono text-xs text-muted">
          {error.message}
        </p>
      )}
      <div className="flex items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={reset}
          className="cursor-pointer border border-line-strong px-5 py-2 font-serif text-sm text-foreground transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          重试一次
        </button>
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="border border-border px-5 py-2 font-serif text-sm text-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          回到卷首
        </Link>
      </div>
    </section>
  );
}