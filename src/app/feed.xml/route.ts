import { DEFAULT_SITE_PROFILE, type Post } from "@/lib/content";
import { readPostsWithContent, readProfile } from "@/lib/content/cached-read";
import { renderMarkdown } from "@/lib/markdown-render";

export const dynamic = "force-dynamic";

const DEFAULT_SITE_URL = "https://myblog-kappa-two.vercel.app";
const MAX_FEED_ITEMS = 50;

// XML 1.0 非法控制字符（保留 \t、\n、\r）
const XML_INVALID_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    const withProtocol = /^https?:\/\//i.test(explicit)
      ? explicit
      : `https://${explicit}`;
    return withProtocol.replace(/\/+$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    const withProtocol = /^https?:\/\//i.test(vercelProd)
      ? vercelProd
      : `https://${vercelProd}`;
    return withProtocol.replace(/\/+$/, "");
  }

  return DEFAULT_SITE_URL;
}

function stripInvalidXmlChars(text: string): string {
  return text.replace(XML_INVALID_CHARS_RE, "");
}

function escapeXml(text: string): string {
  return stripInvalidXmlChars(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapCdata(text: string): string {
  const safe = stripInvalidXmlChars(text).replace(/]]>/g, "]]]]><![CDATA[>");
  return `<![CDATA[${safe}]]>`;
}

function parseRfc2822Date(raw?: string): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00+08:00`
    : value;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toUTCString();
}

function absolutizeRelativeUrls(html: string, siteUrl: string): string {
  return html.replace(
    /\b(src|href)="(\/(?!\/)[^"]*)"/g,
    (_match, attr: string, relPath: string) => `${attr}="${siteUrl}${relPath}"`,
  );
}

function buildPostContentHtml(post: Post, siteUrl: string): string {
  try {
    const { html } = renderMarkdown(post.content);
    return absolutizeRelativeUrls(html, siteUrl);
  } catch {
    return `<p>${escapeXml(post.summary || post.title)}</p>`;
  }
}

export async function GET(): Promise<Response> {
  const siteUrl = resolveSiteUrl();

  // 严格仅读取公开文章，绝不触碰任何 private/draft 内容
  const [profile, rawPosts] = await Promise.all([
    readProfile().catch(() => DEFAULT_SITE_PROFILE),
    readPostsWithContent(["public"]).catch(() => [] as Post[]),
  ]);

  const publicPosts = rawPosts
    .filter((post) => post.visibility === "public")
    .slice(0, MAX_FEED_ITEMS);

  const siteTitle = profile.siteTitle || DEFAULT_SITE_PROFILE.siteTitle;
  const siteDescription =
    profile.tagline || profile.bio || DEFAULT_SITE_PROFILE.tagline;
  const feedUrl = `${siteUrl}/feed.xml`;

  const lastBuildDate =
    publicPosts
      .map((post) => parseRfc2822Date(post.updatedAt || post.date))
      .find((dateStr): dateStr is string => Boolean(dateStr)) ??
    new Date().toUTCString();

  const itemsXml = publicPosts
    .map((post) => {
      const postUrl = `${siteUrl}/posts/${encodeURIComponent(post.slug)}`;
      const pubDate = parseRfc2822Date(post.date || post.updatedAt);
      const summary = post.summary?.trim() || post.title;
      const contentHtml = buildPostContentHtml(post, siteUrl);

      const categories = [post.category, ...post.tags]
        .map((c) => c.trim())
        .filter(Boolean);
      const uniqueCategories = Array.from(new Set(categories));

      const lines = [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(postUrl)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(postUrl)}</guid>`,
        ...(pubDate ? [`      <pubDate>${pubDate}</pubDate>`] : []),
        ...uniqueCategories.map(
          (cat) => `      <category>${escapeXml(cat)}</category>`,
        ),
        `      <description>${wrapCdata(summary)}</description>`,
        `      <content:encoded>${wrapCdata(contentHtml)}</content:encoded>`,
        "    </item>",
      ];
      return lines.join("\n");
    })
    .join("\n");

  const rssXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    "  <channel>",
    `    <title>${escapeXml(siteTitle)}</title>`,
    `    <link>${escapeXml(`${siteUrl}/`)}</link>`,
    `    <description>${escapeXml(siteDescription)}</description>`,
    "    <language>zh-CN</language>",
    `    <lastBuildDate>${lastBuildDate}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    ...(itemsXml ? [itemsXml] : []),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");

  return new Response(rssXml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control":
        "public, max-age=300, s-maxage=300, stale-while-revalidate=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
