"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PostVisibility } from "@/lib/content";

interface AdminPostActionsProps {
  slug: string;
  visibility: PostVisibility;
  title: string;
}

/**
 * 书房总目单行操作（去方框纯文字底线风格：阅读 / 编辑 / 两步确认删除）。
 */
export function AdminPostActions({
  slug,
  visibility,
  title,
}: AdminPostActionsProps) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleDelete = async () => {
    setDeleting(true);
    setError("");
    try {
      const res = await fetch("/api/admin/posts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, visibility }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "删除失败");
        setDeleting(false);
        return;
      }
      setConfirming(false);
      router.refresh();
    } catch {
      setError("网络异常，删除失败");
      setDeleting(false);
    }
  };

  if (confirming) {
    return (
      <div className="flex flex-wrap items-center gap-3 pl-[30px] font-mono text-xs sm:pl-0">
        <span className="text-red-700 dark:text-red-400">
          删除「{title.slice(0, 12)}
          {title.length > 12 ? "…" : ""}」？
        </span>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="bg-red-700 px-2.5 py-0.5 text-white transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
        >
          {deleting ? "删除中…" : "确认"}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setError("");
          }}
          disabled={deleting}
          className="border-b border-transparent pb-0.5 text-ink-muted hover:border-line-strong hover:text-foreground cursor-pointer"
        >
          取消
        </button>
        {error && <span className="text-red-600">{error}</span>}
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-4 pl-[30px] font-mono text-xs sm:pl-0">
      <Link
        href={`/posts/${encodeURIComponent(slug)}`}
        className="border-b border-transparent pb-0.5 text-ink-muted transition-colors hover:border-line-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        阅读
      </Link>
      <Link
        href={`/admin/editor?slug=${encodeURIComponent(slug)}&visibility=${visibility}`}
        className="border-b border-transparent pb-0.5 text-ink-muted transition-colors hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        编辑
      </Link>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="border-b border-transparent pb-0.5 text-ink-muted transition-colors hover:border-red-500 hover:text-red-600 dark:hover:text-red-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
      >
        删除
      </button>
    </div>
  );
}
