"use client";

import Link from "next/link";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * 全局友好错误页：例如 GitHub Token 过期或网络波动时，给出清晰提示而非生硬白屏。
 */
export default function GlobalErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <section className="mx-auto max-w-lg py-16 text-center space-y-4">
      <p className="font-mono text-xs tracking-widest text-muted">
        页面暂时无法加载
      </p>
      <h1 className="font-serif text-2xl font-semibold text-foreground">
        读取内容时遇到一点小状况
      </h1>
      <p className="text-sm leading-7 text-muted">
        可能是网络波动，或 GitHub 内容仓库的访问令牌（Token）已到期需要更新。
      </p>
      {error?.message && (
        <p className="rounded-lg border border-border bg-surface px-4 py-2.5 font-mono text-xs text-muted break-all">
          {error.message}
        </p>
      )}
      <div className="flex items-center justify-center gap-3 pt-2">
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-foreground px-4 py-2 text-xs font-medium text-background transition-opacity hover:opacity-90 cursor-pointer"
        >
          重试一次
        </button>
        <Link
          href="/"
          className="rounded-md border border-border px-4 py-2 text-xs text-muted transition-colors hover:text-foreground"
        >
          返回首页
        </Link>
      </div>
    </section>
  );
}
