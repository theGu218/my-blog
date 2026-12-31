"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PostSummary, PostTimelineInfo } from "@/lib/content";
import { VerticalPageHeader } from "./VerticalShell";

export interface VerticalStudyPostItem extends PostSummary {
  timeline: PostTimelineInfo;
  plainBody: string;
}

interface VerticalStudyViewProps {
  posts: VerticalStudyPostItem[];
  isOwner: boolean;
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  initialYear?: string;
  initialView?: string;
}

type StudyFilter =
  | { kind: "all" }
  | { kind: "starred" }
  | { kind: "visibility"; value: "public" | "private" | "draft" }
  | { kind: "cat"; value: string }
  | { kind: "year"; value: string }
  | { kind: "tag"; value: string };

const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";

function buildSnippet(plainBody: string, summary: string, terms: string[]): string {
  if (plainBody && terms.length > 0) {
    const lower = plainBody.toLowerCase();
    let hitIdx = -1;
    for (const term of terms) {
      const idx = lower.indexOf(term);
      if (idx !== -1 && (hitIdx === -1 || idx < hitIdx)) hitIdx = idx;
    }
    if (hitIdx !== -1) {
      const start = Math.max(0, hitIdx - 28);
      const end = Math.min(plainBody.length, hitIdx + 100);
      return `${start > 0 ? "…" : ""}${plainBody.slice(start, end).trim()}${
        end < plainBody.length ? "…" : ""
      }`;
    }
  }
  return summary || plainBody.slice(0, 120);
}

function HighlightedText({
  text,
  terms,
}: {
  text: string;
  terms: string[];
}) {
  if (!text || terms.length === 0) return <>{text}</>;
  // 全词全处标示（大小写不敏感），仍保持克制的下划线 sweep
  const pattern = terms
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  const re = new RegExp(`(${pattern})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark key={`${part}-${i}`} className="qs-v-mark">
            {part}
          </mark>
        ) : (
          <span key={`${part}-${i}`}>{part}</span>
        ),
      )}
    </>
  );
}

/**
 * 竖读 · 书房（/sandbox/study）：
 * 完整保留原版双栏骨架（抽屉计数 / 横排年份 / 两行预览 / 标签 / 时间轴与精简列表切换），
 * 融入检索细线写出、命中词下划线 sweep、随机漫步弹簧旋转与 URL 筛选同步。
 */
export function VerticalStudyView({
  posts,
  isOwner,
  initialQuery = "",
  initialCategory = "",
  initialTag = "",
  initialYear = "",
  initialView = "",
}: VerticalStudyViewProps) {
  const router = useRouter();
  const rowsRef = useRef<HTMLDivElement>(null);
  const walkIconRef = useRef<HTMLSpanElement>(null);

  const [query, setQuery] = useState(initialQuery);
  // 输入即时回显，检索/URL 同步防抖 180ms，避免每键全量过滤与列表闪动
  const [queryInput, setQueryInput] = useState(initialQuery);
  const [compact, setCompact] = useState(initialView === "compact");
  const [filter, setFilter] = useState<StudyFilter>(() => {
    if (initialCategory) return { kind: "cat", value: initialCategory };
    if (initialTag) return { kind: "tag", value: initialTag };
    if (initialYear) return { kind: "year", value: initialYear };
    return { kind: "all" };
  });

  // 检索防抖：输入停顿 180ms 后才落地到过滤与地址栏
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(queryInput), 180);
    return () => window.clearTimeout(timer);
  }, [queryInput]);

  // 将检索、筛选与视图态同步至地址栏，刷新不丢状态
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (query.trim()) url.searchParams.set("q", query.trim());
      else url.searchParams.delete("q");

      url.searchParams.delete("category");
      url.searchParams.delete("tag");
      url.searchParams.delete("year");
      if (filter.kind === "cat") url.searchParams.set("category", filter.value);
      if (filter.kind === "tag") url.searchParams.set("tag", filter.value);
      if (filter.kind === "year") url.searchParams.set("year", filter.value);

      if (compact) url.searchParams.set("view", "compact");
      else url.searchParams.delete("view");

      window.history.replaceState(null, "", url.toString());
    } catch {
      // 忽略异常环境
    }
  }, [query, filter, compact]);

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
      if (filter.kind === "starred" && !p.starred) return false;
      if (filter.kind === "visibility" && p.visibility !== filter.value)
        return false;
      if (filter.kind === "cat" && p.category !== filter.value) return false;
      if (filter.kind === "year" && p.timeline.year !== filter.value)
        return false;
      if (filter.kind === "tag" && !p.tags.includes(filter.value)) return false;

      if (terms.length === 0) return true;
      const hay = [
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
      return terms.every((t) => hay.includes(t));
    });
  }, [posts, filter, terms]);

  const groupedByYear = useMemo(() => {
    const map = new Map<string, VerticalStudyPostItem[]>();
    for (const p of filteredPosts) {
      const y = p.timeline.year;
      const list = map.get(y) ?? [];
      list.push(p);
      map.set(y, list);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredPosts]);

  // 列表变更时的轻量逐行 stagger：仅在筛选/视图切换时跑，检索防抖落地不重跑（避免打字闪动）
  useEffect(() => {
    const el = rowsRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.querySelectorAll<HTMLElement>(".qs-v-entry").forEach((row, idx) => {
      row.animate(
        [
          { opacity: 0, transform: "translateY(8px)" },
          { opacity: 1, transform: "none" },
        ],
        {
          duration: 200,
          delay: Math.min(idx * 4, 80),
          easing: "ease-out",
          fill: "backwards",
        },
      );
    });
  }, [compact, filter]);

  const headingLabel = useMemo(() => {
    if (terms.length > 0) return "检索结果";
    switch (filter.kind) {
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
      case "cat":
        return `分类 · ${filter.value}`;
      case "year":
        return filter.value === "未标年份" ? "未标年份" : `${filter.value} 年`;
      case "tag":
        return `#${filter.value}`;
    }
  }, [filter, terms.length]);

  const handleRandomWalk = () => {
    const pool = filteredPosts.length > 0 ? filteredPosts : posts;
    if (pool.length === 0) return;
    const picked = pool[Math.floor(Math.random() * pool.length)];

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!reduced && walkIconRef.current) {
      walkIconRef.current.animate(
        [{ transform: "rotate(0deg)" }, { transform: "rotate(180deg)" }],
        { duration: 320, easing: SPRING },
      );
      window.setTimeout(() => {
        router.push(`/posts/${encodeURIComponent(picked.slug)}`, {
          transitionTypes: ["nav-forward"],
        });
      }, 180);
      return;
    }

    router.push(`/posts/${encodeURIComponent(picked.slug)}`);
  };

  const resetFilters = () => {
    setQuery("");
    setQueryInput("");
    setFilter({ kind: "all" });
  };

  return (
    <div>
      <VerticalPageHeader title="书房" />

      <div className="qs-v-study-grid">
        {/* 左侧目录抽屉（严格 flex-start + 计数 margin-left:auto） */}
        <aside className="qs-v-drawer" aria-label="目录抽屉">
          <div className="qs-v-search-wrap">
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={isOwner ? "搜索标题、标签或正文…" : "搜索公开文章…"}
              aria-label="全文检索札记"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilter({ kind: "all" })}
            className={`qs-v-drawer-btn${filter.kind === "all" ? " is-sel" : ""}`}
          >
            <span>全部文章</span>
            <span className="n">{posts.length}</span>
          </button>

          {isOwner && (
            <button
              type="button"
              onClick={() => setFilter({ kind: "starred" })}
              className={`qs-v-drawer-btn${filter.kind === "starred" ? " is-sel" : ""}`}
            >
              <span>★ 特别珍藏</span>
              <span className="n">{stats.starred}</span>
            </button>
          )}

          {isOwner && (
            <>
              <p className="qs-v-drawer-grp">可见范围</p>
              {(
                [
                  { v: "public", label: "公开", count: stats.publicCount },
                  { v: "private", label: "私密", count: stats.privateCount },
                  { v: "draft", label: "草稿", count: stats.draftCount },
                ] as const
              ).map((item) => (
                <button
                  key={item.v}
                  type="button"
                  onClick={() => setFilter({ kind: "visibility", value: item.v })}
                  className={`qs-v-drawer-btn${
                    filter.kind === "visibility" && filter.value === item.v
                      ? " is-sel"
                      : ""
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="n">{item.count}</span>
                </button>
              ))}
            </>
          )}

          {stats.categories.length > 0 && (
            <>
              <p className="qs-v-drawer-grp">内容分类</p>
              {stats.categories.map(([cat, count]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter({ kind: "cat", value: cat })}
                  className={`qs-v-drawer-btn${
                    filter.kind === "cat" && filter.value === cat
                      ? " is-sel"
                      : ""
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span className="n">{count}</span>
                </button>
              ))}
            </>
          )}

          {stats.years.length > 0 && (
            <>
              <p className="qs-v-drawer-grp">年份跳转</p>
              {stats.years.map(([year, count]) => (
                <button
                  key={year}
                  type="button"
                  onClick={() => setFilter({ kind: "year", value: year })}
                  className={`qs-v-drawer-btn${
                    filter.kind === "year" && filter.value === year
                      ? " is-sel"
                      : ""
                  }`}
                >
                  <span>{year === "未标年份" ? year : `${year} 年`}</span>
                  <span className="n">{count}</span>
                </button>
              ))}
            </>
          )}
        </aside>

        {/* 右侧文章流 */}
        <section className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border pb-3">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-serif text-[26px] font-semibold tracking-[0.04em] text-foreground">
                {headingLabel}
              </h2>
              <span className="font-mono text-xs text-ink-muted">
                {filteredPosts.length} 篇
              </span>
              {(filter.kind !== "all" || query.trim() !== "") && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-mono text-xs text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                >
                  清除筛选
                </button>
              )}
            </div>

            <div className="flex items-baseline gap-4 font-mono text-xs">
              {posts.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleRandomWalk}
                    className="border-b border-transparent pb-0.5 text-accent transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                  >
                    <span
                      ref={walkIconRef}
                      className="mr-1 inline-block"
                      aria-hidden="true"
                    >
                      ⇆
                    </span>
                    随机漫步
                  </button>
                  <span className="text-line-strong" aria-hidden="true">
                    |
                  </span>
                </>
              )}

              <div role="group" aria-label="视图切换" className="flex gap-4">
                <button
                  type="button"
                  aria-pressed={!compact}
                  onClick={() => setCompact(false)}
                  className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                    !compact
                      ? "border-accent font-semibold text-foreground"
                      : "border-transparent text-ink-muted hover:text-foreground"
                  }`}
                >
                  时间轴
                </button>
                <button
                  type="button"
                  aria-pressed={compact}
                  onClick={() => setCompact(true)}
                  className={`border-b pb-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer ${
                    compact
                      ? "border-accent font-semibold text-foreground"
                      : "border-transparent text-ink-muted hover:text-foreground"
                  }`}
                >
                  精简列表
                </button>
              </div>
            </div>
          </div>

          <div
            ref={rowsRef}
            className={`qs-v-study-rows${compact ? " is-compact" : ""}`}
          >
            {groupedByYear.length === 0 ? (
              <p className="py-10 text-sm text-muted">
                {posts.length === 0
                  ? "书桌已摆好，尚待落笔。"
                  : "无命中札记。"}
                {posts.length > 0 && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="ml-2.5 border-b border-dashed border-line-strong pb-0.5 text-accent cursor-pointer"
                  >
                    清空检索与筛选
                  </button>
                )}
              </p>
            ) : (
              groupedByYear.map(([year, yearPosts]) => (
                <div key={year} className="mt-7">
                  <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
                    <h3 className="font-serif text-[30px] font-semibold tracking-[0.02em] text-foreground">
                      {year}
                    </h3>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {yearPosts.length} 篇
                    </span>
                  </div>

                  {yearPosts.map((post) => {
                    const preview = buildSnippet(
                      post.plainBody,
                      post.summary,
                      terms,
                    );
                    return (
                      <div
                        key={`${post.visibility}-${post.slug}`}
                        className="qs-v-entry"
                      >
                        <Link
                          href={`/posts/${encodeURIComponent(post.slug)}`}
                          transitionTypes={["nav-forward"]}
                          className="block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          <span className="qs-v-entry-go" aria-hidden="true">
                            →
                          </span>
                          <span className="qs-v-entry-meta">
                            <span
                              className={
                                post.timeline.isFuzzy
                                  ? "italic text-accent"
                                  : undefined
                              }
                            >
                              {post.timeline.displayDate}
                            </span>
                            {post.timeline.subDateLabel
                              ? ` (${post.timeline.subDateLabel})`
                              : ""}
                            {" · "}
                            {post.category}
                            {" · "}约 {post.readingMinutes} 分钟
                            {isOwner && post.visibility !== "public" && (
                              <span className="ml-1.5 text-accent">
                                [{post.visibility === "private" ? "私密" : "草稿"}]
                              </span>
                            )}
                            {isOwner && post.starred && (
                              <span className="ml-1.5 text-accent">★</span>
                            )}
                          </span>

                          <span
                            className="qs-v-entry-title"
                            style={
                              {
                                viewTransitionName: `post-title-${post.slug}`,
                                viewTransitionClass: "qs-title",
                              } as React.CSSProperties
                            }
                          >
                            <HighlightedText text={post.title} terms={terms} />
                          </span>

                          {preview && (
                            <p className="qs-v-entry-pv">
                              <HighlightedText text={preview} terms={terms} />
                            </p>
                          )}
                        </Link>

                        {post.tags.length > 0 && (
                          <div className="qs-v-entry-tags mt-2 flex flex-wrap gap-3 font-mono text-[11px] text-ink-muted">
                            {post.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  setFilter({ kind: "tag", value: tag })
                                }
                                className="transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
