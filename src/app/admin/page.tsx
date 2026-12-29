import type { Metadata } from "next";
import Link from "next/link";
import { Lock, LogOut, PenLine } from "lucide-react";
import { AdminPostActions } from "@/components/AdminPostActions";
import {
  VerticalPageHeader,
  VerticalShell,
} from "@/components/vertical/VerticalShell";
import {
  getAuthConfigStatus,
  getOwnerSession,
  getViewerContext,
} from "@/lib/auth/server";
import { DEFAULT_SITE_PROFILE, getPostTimelineInfo } from "@/lib/content";
import { readPosts, readProfile } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "书房总目",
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

const VISIBILITY_SEAL = {
  public: {
    label: "公",
    title: "公开文章",
    className: "border-border text-ink-muted",
  },
  private: {
    label: "私",
    title: "私密文章",
    className: "border-accent/55 text-accent",
  },
  draft: {
    label: "草",
    title: "草稿",
    className: "border-line-strong text-muted",
  },
} as const;

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const [session, viewer, sp] = await Promise.all([
    getOwnerSession(),
    getViewerContext(),
    searchParams,
  ]);
  const errorKey = firstParam(sp.error);
  const errorMessage = errorKey ? ERROR_MESSAGES[errorKey] : undefined;

  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  let authorName = DEFAULT_SITE_PROFILE.name;
  try {
    const profile = await readProfile();
    siteTitle = profile.siteTitle || siteTitle;
    authorName = profile.name || authorName;
  } catch {
    // 回退默认站点名
  }

  // 未登录状态：宣纸登录扉页（融入竖读书脊外壳）
  if (!session) {
    const configStatus = getAuthConfigStatus();

    return (
      <VerticalShell
        siteTitle={siteTitle}
        authorName={authorName}
        isAuthenticatedOwner={viewer.isAuthenticatedOwner}
        isVisitorPreview={viewer.isVisitorPreview}
        isOwner={viewer.isOwner}
      >
        <div>
          <VerticalPageHeader
            title="印鉴"
            lede="仅限站长本人的 GitHub 账号验证进入书房总目与写作台；访客无需登录，可随时在主页与书房翻阅公开札记。"
          />

          <section className="mt-10 max-w-md border-t border-border pt-8 space-y-6">
            <div className="flex items-center gap-3 text-sm text-foreground">
              <span className="inline-flex h-8 w-8 items-center justify-center border border-line-strong text-accent">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-serif text-base font-semibold">
                  {siteTitle} · 主人验证
                </p>
                <p className="font-mono text-[11px] text-ink-muted">
                  GitHub OAuth 单人白名单校验
                </p>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="border-l-2 border-red-600 pl-3 py-1 text-xs leading-6 text-red-700 dark:text-red-300"
              >
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-5 pt-1">
              <a
                href="/api/auth/login"
                className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium tracking-wider transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  configStatus.ready
                    ? "bg-accent text-background hover:opacity-90"
                    : "pointer-events-none border border-border text-muted"
                }`}
                aria-disabled={!configStatus.ready}
              >
                使用 GitHub 一键登录
              </a>

              <Link
                href="/"
                className="border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent"
              >
                ← 返回主页
              </Link>
            </div>

            {!configStatus.ready && (
              <div className="border-l-2 border-line-strong pl-4 text-xs leading-6 text-muted">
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
          </section>
        </div>
      </VerticalShell>
    );
  }

  // 已登录状态：线装书「总目」管理列表
  const allPosts = await readPosts(["public", "private", "draft"]);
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
    (process.env.CONTENT_STORAGE_MODE ?? "local").trim().toLowerCase() ===
    "github"
      ? "GitHub 私有仓库"
      : "本地测试目录";

  return (
    <VerticalShell
      siteTitle={siteTitle}
      authorName={authorName}
      isAuthenticatedOwner={viewer.isAuthenticatedOwner}
      isVisitorPreview={viewer.isVisitorPreview}
      isOwner={viewer.isOwner}
    >
      <div>
        <VerticalPageHeader
          title="总目"
          lede={`已验证主人 ${session.login} · 当前连接「${storageMode}」。在这里统管全部公开、私密与草稿札记，随时提笔或整理归档。`}
        />

        {/* 快捷操作与状态筛选条（去方框纯细线排布） */}
        <div className="mt-8 flex flex-col gap-4 border-b border-border pb-3 sm:flex-row sm:items-end sm:justify-between">
          <nav
            aria-label="按可见状态筛选"
            className="flex flex-wrap items-center gap-6 text-xs"
          >
            {[
              { key: "", label: "全部", count: counts.all },
              { key: "public", label: "公开", count: counts.public },
              { key: "private", label: "私密", count: counts.private },
              { key: "draft", label: "草稿", count: counts.draft },
            ].map((tab) => {
              const active = filter === tab.key;
              return (
                <Link
                  key={tab.key || "all"}
                  href={tab.key ? `/admin?filter=${tab.key}` : "/admin"}
                  aria-current={active ? "page" : undefined}
                  className={`-mb-[13px] border-b pb-3 font-mono transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                    active
                      ? "border-accent font-semibold text-foreground"
                      : "border-transparent text-ink-muted hover:text-foreground"
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 opacity-70">{tab.count}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <Link
              href="/admin/editor"
              className="inline-flex items-center gap-1.5 bg-accent px-3.5 py-1.5 font-serif text-xs font-medium tracking-wider text-background transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              落笔新篇
            </Link>
            <form method="post" action="/api/auth/logout">
              <button
                type="submit"
                className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-line-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                退出登录
              </button>
            </form>
          </div>
        </div>

        {/* 线装书总目文章列表 */}
        {visiblePosts.length === 0 ? (
          <div className="py-14 text-center text-sm text-muted">
            当前分组暂无札记。
          </div>
        ) : (
          <ul className="divide-y divide-border border-b border-border">
            {visiblePosts.map((post) => {
              const seal = VISIBILITY_SEAL[post.visibility];
              const timeline = getPostTimelineInfo(post);
              return (
                <li
                  key={`${post.visibility}-${post.slug}`}
                  className="group flex flex-col gap-2.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        title={seal.title}
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center border font-serif text-[11px] leading-none ${seal.className}`}
                      >
                        {seal.label}
                      </span>
                      <Link
                        href={`/posts/${encodeURIComponent(post.slug)}`}
                        className="truncate font-serif text-base font-medium text-foreground transition-transform duration-200 group-hover:translate-x-1 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {post.title}
                      </Link>
                      {post.starred && (
                        <span
                          title="特别珍藏"
                          className="text-xs text-accent"
                        >
                          ★
                        </span>
                      )}
                      {post.source === "chatgpt" && (
                        <span className="font-mono text-[11px] text-ink-muted">
                          · ChatGPT
                        </span>
                      )}
                    </div>
                    <p className="pl-[30px] text-xs text-ink-muted">
                      <span
                        className={
                          timeline.isFuzzy
                            ? "italic text-accent"
                            : "font-mono"
                        }
                      >
                        {timeline.displayDate}
                      </span>
                      <span className="mx-2 opacity-60">·</span>
                      <span>{post.category}</span>
                      <span className="mx-2 opacity-60">·</span>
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
    </VerticalShell>
  );
}
