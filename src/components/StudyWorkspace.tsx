"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Shuffle, SlidersHorizontal, Star, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { PostSummary, PostTimelineInfo } from "@/lib/content";
import { RevealBlock, RevealHairline } from "./RevealMotion";
import { ViewModeSwitch } from "./ViewModeSwitch";

export interface StudyPostItem extends PostSummary {
  timeline: PostTimelineInfo;
  /** 去除 Markdown 标记后的纯文本正文，用于即时全文搜索 */
  plainBody: string;
}

interface StudyWorkspaceProps {
  posts: StudyPostItem[];
  isAuthenticatedOwner: boolean;
  isVisitorPreview: boolean;
  isOwner: boolean;
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  initialYear?: string;
}

type FilterKind =
  | { type: "all" }
  | { type: "starred" }
  | { type: "visibility"; value: "public" | "private" | "draft" }
  | { type: "category"; value: string }
  | { type: "year"; value: string }
  | { type: "tag"; value: string };

const VISIBILITY_LABEL = {
  public: { text: "公开", accent: false },
  private: { text: "私密", accent: true },
  draft: { text: "草稿", accent: false },
} as const;

function buildMatchedSnippet(plainBody: string, terms: string[]): string {
  if (!plainBody || terms.length === 0) return "";
  const lower = plainBody.toLowerCase();
  let hitIdx = -1;
  for (const t of terms) {
    const idx = lower.indexOf(t);
    if (idx !== -1 && (hitIdx === -1 || idx < hitIdx)) hitIdx = idx;
  }
  if (hitIdx === -1) return "";
  const start = Math.max(0, hitIdx - 28);
  const end = Math.min(plainBody.length, hitIdx + 92);
  return `${start > 0 ? "…" : ""}${plainBody.slice(start, end).trim()}${
    end < plainBody.length ? "…" : ""
  }`;
}

/**
 * 《秋水记》双栏书房：
 * - 左侧（230px）：去盒子化筛选栏，透明底搜索细线 + 2px 朱砂短竖标选中态；
 * - 右侧：纯文字细底线视图切换 + 大号宋体年份锚点 + 1px 细线去卡片文章行（Hover 标题右移 6px 浮现 →）。
 */
export function StudyWorkspace({
  posts,
  isAuthenticatedOwner,
  isVisitorPreview,
  isOwner,
  initialQuery = "",
  initialCategory = "",
  initialTag = "",
  initialYear = "",
}: StudyWorkspaceProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [viewMode, setViewMode] = useState<"timeline" | "compact">("timeline");
  const [filter, setFilter] = useState<FilterKind>(() => {
    if (initialCategory) return { type: "category", value: initialCategory };
    if (initialTag) return { type: "tag", value: initialTag };
    if (initialYear) return { type: "year", value: initialYear };
    return { type: "all" };
  });

  const stats = useMemo(() => {
    const categories = new Map<string, number>();
    const years = new Map<string, number>();
    let starred = 0;
    let publicCount = 0;
    let privateCount = 0;
    let draftCount = 0;

    for (const p of posts) {
      categories.set(p.category, (categories.get(p.category) ?? 0) + 1);
      years.set(p.timeline.year, (years.get(p.timeline.year) ?? 0) + 1);
      if (p.starred) starred++;
      if (p.visibility === "public") publicCount++;
      else if (p.visibility === "private") privateCount++;
      else draftCount++;
    }

    return {
      categories: [...categories.entries()].sort((a, b) => b[1] - a[1]),
      years: [...years.entries()].sort((a, b) => b[0].localeCompare(a[0])),
      starred,
      publicCount,
      privateCount,
      draftCount,
    };
  }, [posts]);

  const terms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query],
  );

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (filter.type === "starred" && !p.starred) return false;
      if (filter.type === "visibility" && p.visibility !== filter.value) {
        return false;
      }
      if (filter.type === "category" && p.category !== filter.value) {
        return false;
      }
      if (filter.type === "year" && p.timeline.year !== filter.value) {
        return false;
      }
      if (filter.type === "tag" && !p.tags.includes(filter.value)) {
        return false;
      }

      if (terms.length === 0) return true;

      const haystack = [
        p.title,
        p.summary,
        p.category,
        p.slug,
        p.date,
        p.eventDate ?? "",
        p.eventFuzzyDate ?? "",
        p.toldDate ?? "",
        p.timeline.year,
        ...p.tags,
        p.plainBody,
      ]
        .join(" ")
        .toLowerCase();

      return terms.every((t) => haystack.includes(t));
    });
  }, [posts, filter, terms]);

  const groupedByYear = useMemo(() => {
    const groups = new Map<string, StudyPostItem[]>();
    for (const post of filteredPosts) {
      const y = post.timeline.year;
      const list = groups.get(y) ?? [];
      list.push(post);
      groups.set(y, list);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredPosts]);

  const heading = useMemo(() => {
    switch (filter.type) {
      case "all":
        return "全部文章";
      case "starred":
        return "特别珍藏";
      case "visibility":
        return filter.value === "public"
          ? "仅看公开"
          : filter.value === "private"
            ? "仅看私密"
            : "仅看草稿";
      case "category":
        return `分类 · ${filter.value}`;
      case "year":
        return filter.value === "未标年份"
          ? "未标年份"
          : `${filter.value} 年`;
      case "tag":
        return `#${filter.value}`;
    }
  }, [filter]);

  const hasActiveFilter = filter.type !== "all" || query.trim() !== "";

  const handleRandomWalk = () => {
    const pool = filteredPosts.length > 0 ? filteredPosts : posts;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    router.push(`/posts/${encodeURIComponent(picked.slug)}`);
  };

  const renderSidebarMenu = () => {
    const itemBtn = (
      active: boolean,
      label: React.ReactNode,
      count: number,
      onClick: () => void,
    ) => (
      <button
        type="button"
        onClick={onClick}
        className={`flex w-full items-center justify-between border-l-2 py-1.5 pr-1 pl-3 text-left text-[13px] transition-colors cursor-pointer ${
          active
            ? "border-accent font-semibold text-foreground"
            : "border-transparent text-muted hover:border-line-strong hover:text-foreground"
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">{label}</span>
        <span className="font-mono text-xs text-ink-muted">{count}</span>
      </button>
    );

    return (
      <div className="space-y-6">
        <div className="space-y-1">
          {itemBtn(
            filter.type === "all",
            "全部文章",
            posts.length,
            () => setFilter({ type: "all" }),
          )}
          {isOwner &&
            itemBtn(
              filter.type === "starred",
              <>
                <Star
                  className="h-3.5 w-3.5 text-accent"
                  aria-hidden="true"
                />
                <span>特别珍藏</span>
              </>,
              stats.starred,
              () => setFilter({ type: "starred" }),
            )}
        </div>

        {isOwner && (
          <div className="space-y-1">
            <p className="pb-1 font-mono text-xs text-ink-muted">可见范围</p>
            {itemBtn(
              filter.type === "visibility" && filter.value === "public",
              "公开",
              stats.publicCount,
              () => setFilter({ type: "visibility", value: "public" }),
            )}
            {itemBtn(
              filter.type === "visibility" && filter.value === "private",
              "私密",
              stats.privateCount,
              () => setFilter({ type: "visibility", value: "private" }),
            )}
            {itemBtn(
              filter.type === "visibility" && filter.value === "draft",
              "草稿",
              stats.draftCount,
              () => setFilter({ type: "visibility", value: "draft" }),
            )}
          </div>
        )}

        {stats.categories.length > 0 && (
          <div className="space-y-1">
            <p className="pb-1 font-mono text-xs text-ink-muted">内容分类</p>
            {stats.categories.map(([cat, count]) => (
              <div key={cat}>
                {itemBtn(
                  filter.type === "category" && filter.value === cat,
                  cat,
                  count,
                  () => setFilter({ type: "category", value: cat }),
                )}
              </div>
            ))}
          </div>
        )}

        {stats.years.length > 0 && (
          <div className="space-y-1">
            <p className="pb-1 font-mono text-xs text-ink-muted">年份跳转</p>
            {stats.years.map(([year, count]) => (
              <div key={year}>
                {itemBtn(
                  filter.type === "year" && filter.value === year,
                  year === "未标年份" ? year : `${year} 年`,
                  count,
                  () => setFilter({ type: "year", value: year }),
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="study-wide grid grid-cols-1 gap-8 pt-2 md:grid-cols-[230px_1fr] md:gap-12">
      {/* 左侧去盒子化筛选栏 */}
      <aside className="space-y-6 md:sticky md:top-24 md:self-start">
        {/* 手机端视角切换（桌面端在顶栏） */}
        {isAuthenticatedOwner && (
          <div className="flex justify-end sm:hidden">
            <ViewModeSwitch isVisitorPreview={isVisitorPreview} />
          </div>
        )}

        {/* 透明底 + 底部 1px 细线搜索框 */}
        <div className="space-y-1.5">
          <label
            htmlFor="study-search-input"
            className="block font-mono text-xs text-ink-muted"
          >
            检索
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-0 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="study-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isOwner ? "标题、标签或正文句子…" : "搜索公开文章…"
              }
              aria-label="搜索札记"
              className="qs-search-input w-full py-1.5 pr-7 pl-5 text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="清空搜索"
                className="absolute top-1/2 right-0 -translate-y-1/2 p-1 text-ink-muted hover:text-foreground cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* 移动端顶部横向折叠筛选，桌面端常驻 */}
        <details className="border-y border-border py-2.5 md:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-ink-muted"
                aria-hidden="true"
              />
              筛选（{heading}）
            </span>
            <span className="font-mono text-ink-muted">
              {filteredPosts.length} 篇
            </span>
          </summary>
          <div className="mt-4 pt-1">{renderSidebarMenu()}</div>
        </details>

        <div className="hidden md:block">{renderSidebarMenu()}</div>
      </aside>

      {/* 右侧文章主区 */}
      <section className="min-w-0 space-y-8">
        <header className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="font-serif text-2xl font-semibold tracking-wide text-foreground sm:text-3xl">
                {heading}
              </h1>
              <span className="font-mono text-xs text-ink-muted">
                {filteredPosts.length} 篇
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setFilter({ type: "all" });
                    setQuery("");
                  }}
                  className="font-mono text-xs text-accent hover:underline underline-offset-4 cursor-pointer"
                >
                  清除筛选
                </button>
              )}
            </div>

            {/* 随机漫步 + 纯文字细底线视图切换（彻底去白灰盒子） */}
            <div
              role="group"
              aria-label="视图切换"
              className="flex items-center gap-5 text-xs"
            >
              {posts.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleRandomWalk}
                    className="inline-flex items-center gap-1 pb-1 font-mono text-accent transition-opacity hover:opacity-80 cursor-pointer"
                    title="随机翻阅一篇可见札记"
                  >
                    <Shuffle className="h-3 w-3" aria-hidden="true" />
                    <span>随机漫步</span>
                  </button>
                  <span className="h-3 w-px bg-border" aria-hidden="true" />
                </>
              )}
              <button
                type="button"
                onClick={() => setViewMode("timeline")}
                className={`border-b pb-1 transition-colors cursor-pointer ${
                  viewMode === "timeline"
                    ? "border-accent font-semibold text-foreground"
                    : "border-transparent text-ink-muted hover:text-foreground"
                }`}
              >
                时间轴
              </button>
              <button
                type="button"
                onClick={() => setViewMode("compact")}
                className={`border-b pb-1 transition-colors cursor-pointer ${
                  viewMode === "compact"
                    ? "border-accent font-semibold text-foreground"
                    : "border-transparent text-ink-muted hover:text-foreground"
                }`}
              >
                精简列表
              </button>
            </div>
          </div>
          <RevealHairline />
        </header>

        {groupedByYear.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-serif text-base text-foreground">
              {posts.length === 0 ? "书桌已摆好，尚待落笔。" : "没有找到匹配的札记"}
            </p>
            <p className="mt-2 text-xs text-muted">
              {posts.length === 0
                ? isOwner
                  ? "点击右上角「写文章」即可写下第一篇札记。"
                  : "目前还没有公开的札记，稍后再来看看吧。"
                : "试试换个关键词，或点击左侧「全部文章」重置筛选。"}
            </p>
          </div>
        ) : (
          <RevealBlock className="space-y-12">
            {groupedByYear.map(([year, yearPosts]) => (
              <div key={year} className="space-y-2">
                {/* 年份大号宋体章节锚点 */}
                <div className="flex items-baseline justify-between border-b border-line-strong pb-2">
                  <h2 className="font-serif text-2xl font-semibold text-foreground sm:text-3xl">
                    {year}
                  </h2>
                  <span className="font-mono text-xs text-ink-muted">
                    {yearPosts.length} 篇
                  </span>
                </div>

                {viewMode === "compact" ? (
                  <div>
                    {yearPosts.map((post) => {
                      const badge = isOwner
                        ? VISIBILITY_LABEL[post.visibility]
                        : null;
                      return (
                        <article
                          key={`${post.visibility}-${post.slug}`}
                          className="qs-row py-3.5"
                        >
                          <Link
                            href={`/posts/${encodeURIComponent(post.slug)}`}
                            className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                          >
                            <div className="flex min-w-0 flex-wrap items-baseline gap-2.5">
                              <span
                                className={`shrink-0 font-mono text-xs ${
                                  post.timeline.isFuzzy
                                    ? "italic text-accent"
                                    : "text-ink-muted"
                                }`}
                              >
                                {post.timeline.displayDate}
                              </span>
                              <h3 className="qs-row-title truncate font-serif text-base font-medium text-foreground">
                                {post.title}
                              </h3>
                              {badge && post.visibility !== "public" && (
                                <span
                                  className={`shrink-0 font-mono text-xs ${
                                    badge.accent
                                      ? "text-accent"
                                      : "text-ink-muted"
                                  }`}
                                >
                                  [{badge.text}]
                                </span>
                              )}
                              {isOwner && post.starred && (
                                <span
                                  className="text-xs text-accent"
                                  title="特别珍藏"
                                >
                                  ★
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-3 font-mono text-xs text-ink-muted">
                              <span>{post.category}</span>
                              <span
                                className="qs-row-arrow text-accent"
                                aria-hidden="true"
                              >
                                →
                              </span>
                            </div>
                          </Link>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div>
                    {yearPosts.map((post) => {
                      const badge = isOwner
                        ? VISIBILITY_LABEL[post.visibility]
                        : null;
                      const bodyHitSnippet =
                        terms.length > 0
                          ? buildMatchedSnippet(post.plainBody, terms)
                          : "";
                      const displayExcerpt = bodyHitSnippet || post.summary;

                      return (
                        <article
                          key={`${post.visibility}-${post.slug}`}
                          className="qs-row space-y-2.5 py-6"
                        >
                          {/* 顶部等宽元数据 */}
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-ink-muted">
                            <span
                              className={
                                post.timeline.isFuzzy
                                  ? "italic text-accent"
                                  : ""
                              }
                            >
                              {post.timeline.displayDate}
                            </span>
                            {post.timeline.subDateLabel && (
                              <span>({post.timeline.subDateLabel})</span>
                            )}
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() =>
                                setFilter({
                                  type: "category",
                                  value: post.category,
                                })
                              }
                              className="transition-colors hover:text-accent cursor-pointer"
                            >
                              {post.category}
                            </button>
                            <span aria-hidden="true">·</span>
                            <span>约 {post.readingMinutes} 分钟</span>

                            {badge && post.visibility !== "public" && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    badge.accent
                                      ? "text-accent"
                                      : "text-muted"
                                  }
                                >
                                  {badge.text}
                                </span>
                              </>
                            )}
                            {isOwner && post.source === "chatgpt" && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>来自 ChatGPT</span>
                              </>
                            )}
                            {isOwner && post.starred && (
                              <span className="text-accent">★ 珍藏</span>
                            )}
                          </div>

                          {/* 大号宋体标题 + Hover 右移 6px & 浮现 → */}
                          <Link
                            href={`/posts/${encodeURIComponent(post.slug)}`}
                            className="flex items-baseline justify-between gap-4"
                          >
                            <h3 className="qs-row-title font-serif text-lg font-semibold leading-snug text-foreground sm:text-xl">
                              {post.title}
                            </h3>
                            <span
                              className="qs-row-arrow shrink-0 font-mono text-sm text-accent"
                              aria-hidden="true"
                            >
                              →
                            </span>
                          </Link>

                          {displayExcerpt && (
                            <p className="line-clamp-2 text-sm leading-[1.8] text-muted">
                              {displayExcerpt}
                            </p>
                          )}

                          {post.tags.length > 0 && (
                            <div className="flex flex-wrap gap-3 pt-0.5 font-mono text-xs text-ink-muted">
                              {post.tags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() =>
                                    setFilter({ type: "tag", value: tag })
                                  }
                                  className="transition-colors hover:text-accent cursor-pointer"
                                >
                                  #{tag}
                                </button>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </RevealBlock>
        )}
      </section>
    </div>
  );
}
