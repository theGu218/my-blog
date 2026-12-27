import type { Metadata } from "next";
import Link from "next/link";
import { Lock, LogOut, PenLine } from "lucide-react";
import { AdminPostActions } from "@/components/AdminPostActions";
import { getAuthConfigStatus, getOwnerSession } from "@/lib/auth/server";
import {
  DEFAULT_SITE_PROFILE,
  getContentRepository,
  getPostTimelineInfo,
} from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "主人入口",
};

interface AdminPageProps {
  searchParams: Promise<{
    error?: string | string[];
    filter?: string | string[];
  }>;
}

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: "该 GitHub 账号不在站长白名单内，已拒绝进入。",
  state: "登录校验已过期或无效，请重新点击登录。",
  oauth: "GitHub 授权过程出现异常，请检查网络或 OAuth 回调地址配置后重试。",
  config: "尚未配置完整的登录环境变量，请先按下方提示填写 .env.local。",
};

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

const VISIBILITY_BADGE = {
  public: {
    label: "公开",
    className: "border-border text-muted",
  },
  private: {
    label: "私密",
    className: "border-accent/40 bg-accent/10 text-accent",
  },
  draft: {
    label: "草稿",
    className: "border-border bg-surface-subtle text-muted",
  },
} as const;

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const [session, sp] = await Promise.all([getOwnerSession(), searchParams]);
  const errorKey = firstParam(sp.error);
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] : undefined;

  const repo = getContentRepository();
  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  try {
    const profile = await repo.getProfile();
    siteTitle = profile.siteTitle || siteTitle;
  } catch {
    // 回退默认标题
  }

  // 未登录状态：仅显示极简 GitHub 一键登录卡片
  if (!session) {
    const configStatus = getAuthConfigStatus();

    return (
      <div className="mx-auto max-w-md space-y-6 py-8">
        <div className="rounded-xl border border-border bg-surface p-8 space-y-6">
          <div className="space-y-2 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-subtle text-accent">
              <Lock className="h-4 w-4" aria-hidden="true" />
            </div>
            <h1 className="font-serif text-xl font-semibold text-foreground">
              {siteTitle} · 主人入口
            </h1>
            <p className="text-xs leading-6 text-muted">
              仅限站长本人的 GitHub 账号验证进入，访客无需登录即可浏览公开札记。
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-300/60 bg-red-50/70 px-4 py-3 text-xs leading-6 text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
            >
              {errorMessage}
            </div>
          )}

          <a
            href="/api/auth/login"
            className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
              configStatus.ready
                ? "bg-foreground text-background hover:opacity-90"
                : "pointer-events-none bg-surface-subtle text-muted"
            }`}
            aria-disabled={!configStatus.ready}
          >
            使用 GitHub 一键登录
          </a>

          {!configStatus.ready && (
            <div className="rounded-lg border border-dashed border-border bg-surface-subtle/60 p-4 text-xs leading-6 text-muted">
              <p className="font-medium text-foreground">
                本地尚未填写登录环境变量
              </p>
              <p className="mt-1">
                请复制项目根目录的 <code className="font-mono">.env.example</code>{" "}
                为 <code className="font-mono">.env.local</code>，补齐以下项后重启服务：
              </p>
              <ul className="mt-2 list-disc space-y-0.5 pl-4 font-mono text-[11px]">
                {configStatus.missingKeys.map((key) => (
                  <li key={key}>{key}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-muted">
          <Link href="/" className="hover:text-accent">
            ← 返回前台首页
          </Link>
        </p>
      </div>
    );
  }

  // 已登录状态：主人工作台与全量文章管理列表
  const allPosts = await repo.listPosts(["public", "private", "draft"]);
  const filter = firstParam(sp.filter);
  const visiblePosts =
    filter === "public" || filter === "private" || filter === "draft"
      ? allPosts.filter((p) => p.visibility === filter)
      : allPosts;

  const counts = {
    all: allPosts.length,
    public: allPosts.filter((p) => p.visibility === "public").length,
    private: allPosts.filter((p) => p.visibility === "private").length,
    draft: allPosts.filter((p) => p.visibility === "draft").length,
  };

  const storageMode =
    (process.env.CONTENT_STORAGE_MODE ?? "local").trim().toLowerCase() === "github"
      ? "GitHub 私有仓库"
      : "本地测试目录";

  return (
    <div className="space-y-8">
      {/* 顶部栏：身份、存储模式、写文章、退出登录 */}
      <header className="flex flex-col gap-4 border-b border-border/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl font-semibold text-foreground">
            书房管理
          </h1>
          <p className="text-xs text-muted">
            已验证主人：<span className="font-mono text-foreground">{session.login}</span>
            <span className="mx-2">·</span>
            存储模式：<span>{storageMode}</span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/editor"
            className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-2 text-xs font-medium text-background transition-opacity hover:opacity-90"
          >
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            写新札记
          </Link>
          <form method="post" action="/api/auth/logout">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-muted transition-colors hover:border-foreground/40 hover:text-foreground cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              退出登录
            </button>
          </form>
        </div>
      </header>

      {/* 状态筛选标签 */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {[
          { key: "", label: `全部 (${counts.all})` },
          { key: "public", label: `公开 (${counts.public})` },
          { key: "private", label: `私密 (${counts.private})` },
          { key: "draft", label: `草稿 (${counts.draft})` },
        ].map((tab) => {
          const active = filter === tab.key;
          return (
            <Link
              key={tab.key || "all"}
              href={tab.key ? `/admin?filter=${tab.key}` : "/admin"}
              className={`rounded-md border px-3 py-1.5 transition-colors ${
                active
                  ? "border-accent bg-accent/10 font-medium text-accent"
                  : "border-border text-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* 文章管理列表 */}
      {visiblePosts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface/50 px-6 py-12 text-center text-sm text-muted">
          当前分组暂无札记。
        </div>
      ) : (
        <ul className="divide-y divide-border/70 border-y border-border/70">
          {visiblePosts.map((post) => {
            const badge = VISIBILITY_BADGE[post.visibility];
            const timeline = getPostTimelineInfo(post);
            return (
              <li
                key={`${post.visibility}-${post.slug}`}
                className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[11px] leading-none ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    <Link
                      href={`/posts/${encodeURIComponent(post.slug)}`}
                      className="truncate font-serif text-base font-medium text-foreground transition-colors hover:text-accent"
                    >
                      {post.title}
                    </Link>
                    {post.starred && (
                      <span className="text-xs text-amber-600 dark:text-amber-400">
                        ★
                      </span>
                    )}
                    {post.source === "chatgpt" && (
                      <span className="rounded border border-border px-1.5 py-0.5 text-[11px] leading-none text-muted">
                        ChatGPT
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted">
                    <span className={timeline.isFuzzy ? "italic text-accent" : "font-mono"}>
                      {timeline.displayDate}
                    </span>
                    <span className="mx-2">·</span>
                    <span>{post.category}</span>
                    <span className="mx-2">·</span>
                    <span className="font-mono opacity-75">{post.slug}</span>
                  </p>
                </div>

                <AdminPostActions
                  slug={post.slug}
                  visibility={post.visibility}
                  title={post.title}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
