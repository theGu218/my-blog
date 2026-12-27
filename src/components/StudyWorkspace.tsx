"use client";

import Link from "next/link";
import { Search, SlidersHorizontal, Star, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { PostSummary, PostTimelineInfo } from "@/lib/content";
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

const VISIBILITY_BADGE = {
  public: {
    text: "公开",
    className: "border-border text-muted",
  },
  private: {
    text: "私密",
    className: "border-accent/40 bg-accent/10 text-accent",
  },
  draft: {
    text: "草稿",
    className: "border-border bg-surface-subtle text-muted",
  },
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
 * 方案二：双栏个人书房（左侧固定目录树 + 右侧时间轴/精简列表）。
 * 手机端自动将目录树收拢为折叠筛选面板，保持阅读与搜索清爽。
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
        return isOwner ? "全部札记" : "全部文章";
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
  }, [filter, isOwner]);

  const hasActiveFilter = filter.type !== "all" || query.trim() !== "";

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
        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors cursor-pointer ${
          active
            ? "bg-accent/12 font-medium text-accent"
            : "text-muted hover:bg-surface-subtle hover:text-foreground"
        }`}
      >
        <span className="flex items-center gap-1.5 truncate">{label}</span>
        <span className="font-mono text-xs opacity-75">{count}</span>
      </button>
    );

    return (
      <div className="space-y-5">
        <div className="space-y-1">
          {itemBtn(
            filter.type === "all",
            isOwner ? "全部札记" : "全部文章",
            posts.length,
            () => setFilter({ type: "all" }),
          )}
          {isOwner &&
            itemBtn(
              filter.type === "starred",
              <>
                <Star
                  className="h-3.5 w-3.5 fill-amber-500/80 text-amber-600 dark:text-amber-400"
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
            <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted/80">
              按可见范围
            </p>
            {itemBtn(
              filter.type === "visibility" && filter.value === "public",
              "仅看公开",
              stats.publicCount,
              () => setFilter({ type: "visibility", value: "public" }),
            )}
            {itemBtn(
              filter.type === "visibility" && filter.value === "private",
              "仅看私密",
              stats.privateCount,
              () => setFilter({ type: "visibility", value: "private" }),
            )}
            {itemBtn(
              filter.type === "visibility" && filter.value === "draft",
              "仅看草稿",
              stats.draftCount,
              () => setFilter({ type: "visibility", value: "draft" }),
            )}
          </div>
        )}

        {stats.categories.length > 0 && (
          <div className="space-y-1">
            <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted/80">
              按内容分类
            </p>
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
            <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted/80">
              按年份跳转
            </p>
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
    <div className="study-wide grid grid-cols-1 gap-8 md:grid-cols-[230px_1fr] md:gap-10">
      {/* 左侧书房目录树 */}
      <aside className="space-y-5 md:sticky md:top-24 md:self-start">
        {/* 手机端视角切换（桌面端在顶部导航栏） */}
        {isAuthenticatedOwner && (
          <div className="flex justify-end md:hidden">
            <ViewModeSwitch isVisitorPreview={isVisitorPreview} />
          </div>
        )}

        {/* 正文全文搜索框 */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isOwner ? "搜索标题、标签或正文句子…" : "搜索公开文章…"
            }
            aria-label="搜索札记"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-8 pl-9 text-xs text-foreground placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="清空搜索"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* 移动端折叠目录，桌面端常驻展示 */}
        <details className="rounded-lg border border-border bg-surface/60 px-3.5 py-2.5 md:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-foreground">
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              书房目录与筛选（{heading}）
            </span>
            <span className="font-mono text-muted">{filteredPosts.length}</span>
          </summary>
          <div className="mt-3 border-t border-border/70 pt-3">
            {renderSidebarMenu()}
          </div>
        </details>

        <div className="hidden md:block">{renderSidebarMenu()}</div>
      </aside>

      {/* 右侧主时间轴 / 精简列表区 */}
      <section className="min-w-0 space-y-7">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-serif text-2xl font-semibold tracking-wide text-foreground">
              {heading}
            </h1>
            <span className="text-xs text-muted">
              {viewMode === "timeline" ? "按时间轴排列" : "精简列表"} · 共{" "}
              {filteredPosts.length} 篇
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={() => {
                  setFilter({ type: "all" });
                  setQuery("");
                }}
                className="text-xs text-accent hover:underline cursor-pointer"
              >
                清除筛选
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="视图切换"
            className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                viewMode === "timeline"
                  ? "bg-surface-subtle font-medium text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              时间轴
            </button>
            <button
              type="button"
              onClick={() => setViewMode("compact")}
              className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                viewMode === "compact"
                  ? "bg-surface-subtle font-medium text-foreground"
                  : "text-muted hover:text-foreground"
              }`}
            >
              精简列表
            </button>
          </div>
        </header>

        {groupedByYear.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-surface/60 px-6 py-14 text-center">
            <p className="font-serif text-base text-foreground">
              {posts.length === 0 ? "书桌已摆好，尚待落笔。" : "没有找到匹配的札记"}
            </p>
            <p className="mt-2 text-xs text-muted">
              {posts.length === 0
                ? isOwner
                  ? "点击右上角「写文章」即可写下第一篇札记。"
                  : "目前还没有公开的札记，稍后再来看看吧。"
                : "试试换个关键词，或点击左侧「全部札记」重置筛选。"}
            </p>
          </div>
        ) : (
          <div className="space-y-9">
            {groupedByYear.map(([year, yearPosts]) => (
              <div key={year} className="space-y-3.5">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="font-mono text-lg font-semibold text-foreground">
                    {year}
                  </h2>
                  <span className="text-xs text-muted">
                    {yearPosts.length} 篇
                  </span>
                </div>

                {viewMode === "compact" ? (
                  <ul className="divide-y divide-border/70 rounded-xl border border-border bg-surface/70 px-4">
                    {yearPosts.map((post) => {
                      const badge = isOwner
                        ? VISIBILITY_BADGE[post.visibility]
                        : null;
                      return (
                        <li
                          key={`${post.visibility}-${post.slug}`}
                          className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                        >
                          <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                            <span
                              className={`shrink-0 font-mono text-xs ${
                                post.timeline.isFuzzy
                                  ? "italic text-accent"
                                  : "text-muted"
                              }`}
                            >
                              {post.timeline.displayDate}
                            </span>
                            <Link
                              href={`/posts/${encodeURIComponent(post.slug)}`}
                              className="truncate font-serif text-base text-foreground transition-colors hover:text-accent"
                            >
                              {post.title}
                            </Link>
                            {badge && (
                              <span
                                className={`shrink-0 rounded border px-1.5 py-0.5 text-[11px] leading-none ${badge.className}`}
                              >
                                {badge.text}
                              </span>
                            )}
                            {isOwner && post.starred && (
                              <span
                                className="text-xs text-amber-600 dark:text-amber-400"
                                title="特别珍藏"
                              >
                                ★
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 text-xs text-muted">
                            {post.category}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="ml-1.5 space-y-4 border-l border-border">
                    {yearPosts.map((post) => {
                      const badge = isOwner
                        ? VISIBILITY_BADGE[post.visibility]
                        : null;
                      const bodyHitSnippet =
                        terms.length > 0
                          ? buildMatchedSnippet(post.plainBody, terms)
                          : "";
                      const displayExcerpt = bodyHitSnippet || post.summary;

                      return (
                        <article
                          key={`${post.visibility}-${post.slug}`}
                          className="relative pl-6"
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute top-5 left-0 h-2.5 w-2.5 -translate-x-[5.5px] rounded-full ${
                              isOwner && post.starred
                                ? "bg-accent ring-4 ring-accent/15"
                                : "border-2 border-muted/70 bg-background"
                            }`}
                          />

                          <div className="group rounded-xl border border-border bg-surface p-4 transition-colors hover:border-accent/50 sm:px-5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                              <span
                                className={
                                  post.timeline.isFuzzy
                                    ? "italic font-medium text-accent"
                                    : "font-mono"
                                }
                              >
                                {post.timeline.displayDate}
                              </span>
                              {post.timeline.subDateLabel && (
                                <span className="opacity-75">
                                  ({post.timeline.subDateLabel})
                                </span>
                              )}
                              <span>·</span>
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
                              <span>·</span>
                              <span>约 {post.readingMinutes} 分钟</span>

                              {badge && (
                                <span
                                  className={`rounded border px-1.5 py-0.5 text-[11px] leading-none ${badge.className}`}
                                >
                                  {badge.text}
                                </span>
                              )}
                              {isOwner && post.source === "chatgpt" && (
                                <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px] leading-none text-muted">
                                  来自 ChatGPT
                                </span>
                              )}
                              {isOwner && post.starred && (
                                <span className="text-amber-600 dark:text-amber-400">
                                  ★ 珍藏
                                </span>
                              )}
                            </div>

                            <h3 className="mt-2 font-serif text-lg font-semibold leading-snug text-foreground">
                              <Link
                                href={`/posts/${encodeURIComponent(post.slug)}`}
                                className="transition-colors group-hover:text-accent"
                              >
                                {post.title}
                              </Link>
                            </h3>

                            {displayExcerpt && (
                              <p className="mt-1.5 line-clamp-2 text-sm leading-7 text-muted">
                                {displayExcerpt}
                              </p>
                            )}

                            {post.tags.length > 0 && (
                              <div className="mt-2.5 flex flex-wrap gap-2">
                                {post.tags.map((tag) => (
                                  <button
                                    key={tag}
                                    type="button"
                                    onClick={() =>
                                      setFilter({ type: "tag", value: tag })
                                    }
                                    className="text-xs text-muted/80 transition-colors hover:text-accent cursor-pointer"
                                  >
                                    #{tag}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
