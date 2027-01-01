import {
  extractYearFromText,
  getPostTimelineInfo,
  sortPostSummaries,
} from "./markdown.ts";
import type {
  Post,
  SearchMatchField,
  SearchPostHit,
  SearchPostsOptions,
} from "./types.ts";

function stripMarkdownForSnippet(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " [代码] ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildContentSnippet(content: string, terms: string[]): string {
  const plain = stripMarkdownForSnippet(content);
  if (!plain) return "";
  const lower = plain.toLowerCase();

  let hitIndex = -1;
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx !== -1 && (hitIndex === -1 || idx < hitIndex)) {
      hitIndex = idx;
    }
  }

  if (hitIndex === -1) {
    return plain.length <= 120 ? plain : `${plain.slice(0, 120)}…`;
  }

  const start = Math.max(0, hitIndex - 32);
  const end = Math.min(plain.length, hitIndex + 96);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < plain.length ? "…" : "";
  return `${prefix}${plain.slice(start, end).trim()}${suffix}`;
}

/**
 * 统一文章检索算法（供网站搜索与 ChatGPT MCP search_posts 共用）：
 * 支持标题、摘要、分类、标签、事件日期、模糊时间与 Markdown 正文全文检索。
 */
export function filterAndRankPosts(
  posts: readonly Post[],
  options: Omit<SearchPostsOptions, "visibilities">,
): SearchPostHit[] {
  const ordered = sortPostSummaries(posts);
  const categoryFilter = options.category?.trim() || "";
  const tagFilter = options.tag?.trim() || "";
  const yearFilter = options.year?.trim() || "";
  const rawQuery = options.query?.trim() || "";
  const terms = rawQuery
    ? rawQuery
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
    : [];

  const scored: { hit: SearchPostHit; score: number }[] = [];

  for (const post of ordered) {
    if (categoryFilter && post.category !== categoryFilter) continue;
    if (tagFilter && !post.tags.includes(tagFilter)) continue;
    if (options.starredOnly && !post.starred) continue;

    const timeline = getPostTimelineInfo(post);
    if (yearFilter) {
      const eventYear = extractYearFromText(post.eventDate);
      const fuzzyYear = extractYearFromText(post.eventFuzzyDate);
      if (
        timeline.year !== yearFilter &&
        eventYear !== yearFilter &&
        fuzzyYear !== yearFilter
      ) {
        continue;
      }
    }

    const { content, ...summary } = post;

    if (terms.length === 0) {
      scored.push({
        hit: {
          post: summary,
          matchedIn: [],
          snippet: post.summary,
        },
        score: 0,
      });
      continue;
    }

    const titleLower = post.title.toLowerCase();
    const summaryLower = post.summary.toLowerCase();
    const categoryLower = post.category.toLowerCase();
    const tagsLower = post.tags.join(" ").toLowerCase();
    const dateLower = [
      post.date,
      post.eventDate ?? "",
      post.eventFuzzyDate ?? "",
      post.toldDate ?? "",
      timeline.year,
    ]
      .join(" ")
      .toLowerCase();
    const contentLower = content.toLowerCase();
    const combined = `${titleLower}\n${summaryLower}\n${categoryLower}\n${tagsLower}\n${dateLower}\n${contentLower}`;

    // 多关键词要求全部命中，保证精准找回回忆
    if (!terms.every((t) => combined.includes(t))) continue;

    const matchedIn = new Set<SearchMatchField>();
    let score = 0;

    for (const t of terms) {
      if (titleLower.includes(t)) {
        matchedIn.add("title");
        score += 10;
      }
      if (tagsLower.includes(t)) {
        matchedIn.add("tags");
        score += 6;
      }
      if (categoryLower.includes(t)) {
        matchedIn.add("category");
        score += 5;
      }
      if (dateLower.includes(t)) {
        matchedIn.add("date");
        score += 5;
      }
      if (summaryLower.includes(t)) {
        matchedIn.add("summary");
        score += 4;
      }
      if (contentLower.includes(t)) {
        matchedIn.add("content");
        score += 3;
      }
    }

    const snippet = matchedIn.has("content")
      ? buildContentSnippet(content, terms)
      : post.summary;

    scored.push({
      hit: {
        post: summary,
        matchedIn: [...matchedIn],
        snippet,
      },
      score,
    });
  }

  // 有搜索词时按相关性优先、同分按时间降序；无搜索词时保持时间降序
  if (terms.length > 0) {
    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const tA = getPostTimelineInfo(a.hit.post).sortDate;
      const tB = getPostTimelineInfo(b.hit.post).sortDate;
      return tB.localeCompare(tA);
    });
  }

  const limit =
    typeof options.limit === "number" && options.limit > 0
      ? Math.floor(options.limit)
      : undefined;

  const hits = scored.map((s) => s.hit);
  return limit ? hits.slice(0, limit) : hits;
}
