"use client";

import Link from "next/link";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PostSummary } from "@/lib/content";

interface ArchiveBrowserProps {
  posts: PostSummary[];
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  autoFocusSearch?: boolean;
  showVisibilityBadge?: boolean;
}

/**
 * 归档、分类筛选与站内关键词搜索交互组件。
 */
export function ArchiveBrowser({
  posts,
  initialQuery = "",
  initialCategory = "",
  initialTag = "",
  autoFocusSearch = false,
  showVisibilityBadge = false,
}: ArchiveBrowserProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocusSearch) {
      inputRef.current?.focus();
    }
  }, [autoFocusSearch]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      counts.set(post.category, (counts.get(post.category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [posts]);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts) {
      for (const tag of post.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (selectedCategory && post.category !== selectedCategory) return false;
      if (selectedTag && !post.tags.includes(selectedTag)) return false;
      if (!keyword) return true;

      const haystack = [
        post.title,
        post.summary,
        post.category,
        post.slug,
        ...post.tags,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(keyword);
    });
  }, [posts, query, selectedCategory, selectedTag]);

  const groupedByYear = useMemo(() => {
    const groups = new Map<string, PostSummary[]>();
    for (const post of filteredPosts) {
      const year = post.date.slice(0, 4) || "未标年份";
      const list = groups.get(year) ?? [];
      list.push(post);
      groups.set(year, list);
    }
    return [...groups.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredPosts]);

  const hasFilters = Boolean(query.trim() || selectedCategory || selectedTag);

  const clearAll = () => {
    setQuery("");
    setSelectedCategory("");
    setSelectedTag("");
  };

  return (
    <div className="space-y-8">
      {/* 搜索框 */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索标题、摘要、分类或标签…"
          aria-label="搜索文章"
          className="w-full rounded-lg border border-border bg-surface py-2.5 pr-9 pl-10 text-sm text-foreground placeholder:text-muted/70 transition-colors focus:border-accent focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="清空搜索"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 分类筛选 */}
      {categories.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="mr-1 text-muted">分类</span>
            <button
              type="button"
              onClick={() => setSelectedCategory("")}
              className={`rounded-md border px-2.5 py-1 transition-colors cursor-pointer ${
                selectedCategory === ""
                  ? "border-accent bg-accent/10 font-medium text-accent"
                  : "border-border text-muted hover:border-foreground/30 hover:text-foreground"
              }`}
            >
              全部 ({posts.length})
            </button>
            {categories.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() =>
                  setSelectedCategory(selectedCategory === cat ? "" : cat)
                }
                className={`rounded-md border px-2.5 py-1 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? "border-accent bg-accent/10 font-medium text-accent"
                    : "border-border text-muted hover:border-foreground/30 hover:text-foreground"
                }`}
              >
                {cat} ({count})
              </button>
            ))}
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
              <span className="text-muted">标签</span>
              {tags.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setSelectedTag(selectedTag === tag ? "" : tag)
                  }
                  className={`transition-colors cursor-pointer ${
                    selectedTag === tag
                      ? "font-medium text-accent underline underline-offset-4"
                      : "text-muted/85 hover:text-foreground"
                  }`}
                >
                  #{tag}
                  <span className="ml-0.5 text-[11px] opacity-65">
                    {count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 筛选状态栏 */}
      <div className="flex items-center justify-between border-b border-border/80 pb-3 text-xs text-muted">
        <span>
          共找到 <strong className="text-foreground">{filteredPosts.length}</strong>{" "}
          篇札记
        </span>
        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="text-accent hover:underline cursor-pointer"
          >
            清除筛选
          </button>
        )}
      </div>

      {/* 按年份分组的时间线列表 */}
      {groupedByYear.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface/50 px-6 py-12 text-center">
          <p className="font-serif text-base text-foreground">
            没有找到匹配的札记
          </p>
          <p className="mt-1.5 text-xs text-muted">
            试试换个关键词，或清除当前的分类/标签筛选。
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {groupedByYear.map(([year, yearPosts]) => (
            <section key={year} className="space-y-3">
              <h2 className="font-serif text-lg font-semibold text-foreground">
                {year}
                <span className="ml-2 font-sans text-xs font-normal text-muted">
                  {yearPosts.length} 篇
                </span>
              </h2>
              <ul className="divide-y divide-border/60 border-t border-border/60">
                {yearPosts.map((post) => (
                  <li
                    key={`${post.visibility}-${post.slug}`}
                    className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                  >
                    <div className="flex min-w-0 items-baseline gap-2.5">
                      <span className="shrink-0 font-mono text-xs text-muted">
                        {post.date.slice(5) || "----"}
                      </span>
                      <Link
                        href={`/posts/${encodeURIComponent(post.slug)}`}
                        className="truncate font-serif text-base text-foreground transition-colors hover:text-accent"
                      >
                        {post.title}
                      </Link>
                      {showVisibilityBadge && post.visibility !== "public" && (
                        <span className="shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 text-[11px] leading-none text-muted">
                          {post.visibility === "private" ? "私密" : "草稿"}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-xs text-muted">
                      {post.category}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
