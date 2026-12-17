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
 * 书房管理列表里的单行操作按钮（阅读 / 编辑 / 两步确认删除）。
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
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-red-700 dark:text-red-400">
          确认删除「{title.slice(0, 12)}
          {title.length > 12 ? "…" : ""}」？
        </span>
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="rounded-md bg-red-600 px-2.5 py-1 text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          {deleting ? "删除中…" : "确认删除"}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setError("");
          }}
          disabled={deleting}
          className="rounded-md border border-border px-2.5 py-1 text-muted hover:text-foreground cursor-pointer"
        >
          取消
        </button>
        {error && <span className="text-red-600">{error}</span>}
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-2 text-xs">
      <Link
        href={`/posts/${encodeURIComponent(slug)}`}
        className="rounded-md border border-border px-2.5 py-1 text-muted transition-colors hover:text-foreground"
      >
        阅读
      </Link>
      <Link
        href={`/admin/editor?slug=${encodeURIComponent(slug)}&visibility=${visibility}`}
        className="rounded-md border border-border px-2.5 py-1 text-muted transition-colors hover:border-accent hover:text-accent"
      >
        编辑
      </Link>
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="rounded-md border border-border px-2.5 py-1 text-muted transition-colors hover:border-red-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
      >
        删除
      </button>
    </div>
  );
}
