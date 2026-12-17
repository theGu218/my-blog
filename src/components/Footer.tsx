import Link from "next/link";
import { getViewerContext } from "@/lib/auth/server";
import { ViewModeSwitch } from "./ViewModeSwitch";

/**
 * 极简页脚：仅在右下角保留低调的后台入口「札」；
 * 当站长处于游客预览模式时，在旁提供一键切回主人视角的快捷按钮。
 */
export async function Footer() {
  const { isVisitorPreview } = await getViewerContext();

  return (
    <footer className="mt-20 border-t border-border/80">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-end gap-4 px-6 py-6 text-xs text-muted">
        {isVisitorPreview && <ViewModeSwitch isVisitorPreview compact />}
        <Link
          href="/admin"
          className="text-muted/60 transition-colors hover:text-foreground"
          title="主人入口"
        >
          札
        </Link>
      </div>
    </footer>
  );
}
