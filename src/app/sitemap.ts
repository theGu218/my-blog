import type { MetadataRoute } from "next";
import type { PostSummary } from "@/lib/content";
import { readPosts } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

const DEFAULT_SITE_URL = "https://myblog-kappa-two.vercel.app";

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

function parseValidDate(raw?: string): Date | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00+08:00`
    : value;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = resolveSiteUrl();

  // 严格只读取公开文章，严禁任何 private/draft 进入站点地图
  let publicPosts: PostSummary[] = [];
  try {
    const posts = await readPosts(["public"]);
    publicPosts = posts.filter((post) => post.visibility === "public");
  } catch {
    publicPosts = [];
  }

  const latestPostDate =
    publicPosts
      .map((post) => parseValidDate(post.updatedAt || post.date))
      .find((d): d is Date => Boolean(d)) ?? new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/study`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/moments`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/projects`,
      lastModified: latestPostDate,
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];

  const postEntries: MetadataRoute.Sitemap = publicPosts.map((post) => {
    const lastModified = parseValidDate(post.updatedAt || post.date);
    return {
      url: `${siteUrl}/posts/${encodeURIComponent(post.slug)}`,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: "monthly",
      priority: 0.7,
    };
  });

  return [...staticEntries, ...postEntries];
}
