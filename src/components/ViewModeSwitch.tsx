"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

interface ViewModeSwitchProps {
  isVisitorPreview: boolean;
  /** compact 用于页脚在游客预览模式下快速切回主人视角 */
  compact?: boolean;
}

/**
 * 站长专属的「主人视角 / 游客视角」一键切换按钮。
 */
export function ViewModeSwitch({
  isVisitorPreview,
  compact = false,
}: ViewModeSwitchProps) {
  const router = useRouter();
  const [switching, setSwitching] = useState(false);

  const switchTo = async (mode: "owner" | "visitor") => {
    if (switching) return;
    if ((mode === "visitor") === isVisitorPreview) return;

    setSwitching(true);
    try {
      const res = await fetch("/api/auth/view-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) {
        router.refresh();
      }
    } finally {
      setSwitching(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        disabled={switching}
        onClick={() => void switchTo("owner")}
        className="text-xs text-accent transition-colors hover:underline underline-offset-4 disabled:opacity-50 cursor-pointer"
      >
        {switching ? "切换中…" : "切回主人视角"}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="切换浏览视角"
      className="inline-flex items-center rounded-md border border-border bg-surface p-0.5 text-xs"
    >
      <button
        type="button"
        disabled={switching}
        onClick={() => void switchTo("owner")}
        className={`rounded px-2.5 py-1 transition-colors cursor-pointer disabled:opacity-60 ${
          !isVisitorPreview
            ? "bg-accent/15 font-medium text-accent"
            : "text-muted hover:text-foreground"
        }`}
      >
        主人视角
      </button>
      <button
        type="button"
        disabled={switching}
        onClick={() => void switchTo("visitor")}
        className={`rounded px-2.5 py-1 transition-colors cursor-pointer disabled:opacity-60 ${
          isVisitorPreview
            ? "bg-foreground font-medium text-background"
            : "text-muted hover:text-foreground"
        }`}
      >
        游客视角
      </button>
    </div>
  );
}
