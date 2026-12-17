import Link from "next/link";
import { siteConfig } from "@/lib/site";

/**
 * 全站页脚：安静落款，在右下角保留一个极克制的后台入口。
 */
export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-border/80">
      <div className="mx-auto flex w-full max-w-3xl flex-col items-center justify-between gap-2 px-6 py-8 text-xs text-muted sm:flex-row">
        <p>
          © {year} {siteConfig.author} · {siteConfig.title}
        </p>
        <div className="flex items-center gap-3">
          <span>文字以纯文本长期留存</span>
          <span aria-hidden="true">·</span>
          <Link
            href="/admin"
            className="text-muted/60 transition-colors hover:text-foreground"
            title="主人入口"
          >
            札
          </Link>
        </div>
      </div>
    </footer>
  );
}
