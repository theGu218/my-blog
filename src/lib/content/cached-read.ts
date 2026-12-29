import { revalidateTag, unstable_cache } from "next/cache";
import {
  getContentRepository,
  sortPostSummaries,
  type MomentItem,
  type MomentVisibility,
  type Post,
  type PostSummary,
  type PostVisibility,
  type SiteProfile,
} from "./index";

export const PUBLIC_CACHE_TAGS = {
  profile: "qiushui-public-profile",
  posts: "qiushui-public-posts",
  moments: "qiushui-public-moments",
} as const;

/** 公开内容服务端短缓存时长（秒）；站长后台保存/删除后会立刻主动清除 */
const PUBLIC_CACHE_REVALIDATE_SECONDS = 300;

function isGithubStorageMode(): boolean {
  return (
    (process.env.CONTENT_STORAGE_MODE ?? "local").trim().toLowerCase() ===
    "github"
  );
}

const getCachedPublicProfile = unstable_cache(
  async (): Promise<SiteProfile> => {
    return getContentRepository().getProfile();
  },
  ["qiushui", "public-profile"],
  {
    tags: [PUBLIC_CACHE_TAGS.profile],
    revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
  },
);

const getCachedPublicPosts = unstable_cache(
  async (): Promise<PostSummary[]> => {
    return getContentRepository().listPosts(["public"]);
  },
  ["qiushui", "public-posts-summary"],
  {
    tags: [PUBLIC_CACHE_TAGS.posts],
    revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
  },
);

const getCachedPublicPostsWithContent = unstable_cache(
  async (): Promise<Post[]> => {
    return getContentRepository().listPostsWithContent(["public"]);
  },
  ["qiushui", "public-posts-full"],
  {
    tags: [PUBLIC_CACHE_TAGS.posts],
    revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
  },
);

const getCachedPublicMoments = unstable_cache(
  async (): Promise<MomentItem[]> => {
    return getContentRepository().listMoments(["public"]);
  },
  ["qiushui", "public-moments"],
  {
    tags: [PUBLIC_CACHE_TAGS.moments],
    revalidate: PUBLIC_CACHE_REVALIDATE_SECONDS,
  },
);

/**
 * 读取站点与个人主页配置：
 * - 生产 GitHub 模式下走公开缓存（后台修改会即刻失效）；
 * - 本地开发模式直接读盘。
 */
export async function readProfile(): Promise<SiteProfile> {
  if (!isGithubStorageMode()) {
    return getContentRepository().getProfile();
  }
  return getCachedPublicProfile();
}

/**
 * 读取文章摘要列表（严格隐私隔离：private / draft 永不进入共享缓存）。
 */
export async function readPosts(
  visibilities: readonly PostVisibility[],
): Promise<PostSummary[]> {
  if (!isGithubStorageMode()) {
    return getContentRepository().listPosts(visibilities);
  }
  const unique = Array.from(new Set(visibilities));
  const wantPublic = unique.includes("public");
  const nonPublic = unique.filter((v) => v !== "public");

  if (wantPublic && nonPublic.length === 0) {
    return getCachedPublicPosts();
  }
  if (!wantPublic) {
    return getContentRepository().listPosts(nonPublic);
  }

  const [publicPosts, privateOrDraftPosts] = await Promise.all([
    getCachedPublicPosts(),
    getContentRepository().listPosts(nonPublic),
  ]);
  return sortPostSummaries([...publicPosts, ...privateOrDraftPosts]);
}

/**
 * 读取完整文章列表（含正文，严格隐私隔离：private / draft 永不进入共享缓存）。
 */
export async function readPostsWithContent(
  visibilities: readonly PostVisibility[],
): Promise<Post[]> {
  if (!isGithubStorageMode()) {
    return getContentRepository().listPostsWithContent(visibilities);
  }
  const unique = Array.from(new Set(visibilities));
  const wantPublic = unique.includes("public");
  const nonPublic = unique.filter((v) => v !== "public");

  if (wantPublic && nonPublic.length === 0) {
    return getCachedPublicPostsWithContent();
  }
  if (!wantPublic) {
    return getContentRepository().listPostsWithContent(nonPublic);
  }

  const [publicPosts, privateOrDraftPosts] = await Promise.all([
    getCachedPublicPostsWithContent(),
    getContentRepository().listPostsWithContent(nonPublic),
  ]);
  return sortPostSummaries([...publicPosts, ...privateOrDraftPosts]);
}

/**
 * 读取浮光列表（严格隐私隔离：仅纯公开访客走共享缓存；站长含私密动态直读仓库）。
 */
export async function readMoments(
  visibilities: readonly MomentVisibility[],
): Promise<MomentItem[]> {
  if (!isGithubStorageMode()) {
    return getContentRepository().listMoments(visibilities);
  }
  const unique = Array.from(new Set(visibilities));
  if (unique.length === 1 && unique[0] === "public") {
    return getCachedPublicMoments();
  }
  return getContentRepository().listMoments(unique);
}

function safeExpireTag(tag: string): void {
  try {
    // Next.js 16 双参数签名：在 Route Handler 写入后立即令缓存过期，避免陈旧窗口
    revalidateTag(tag, { expire: 0 });
  } catch {
    // 非 Next.js 请求上下文（如单元测试）下安全忽略
  }
}

export function invalidateProfileCache(): void {
  safeExpireTag(PUBLIC_CACHE_TAGS.profile);
}

export function invalidatePostsCache(): void {
  safeExpireTag(PUBLIC_CACHE_TAGS.posts);
}

export function invalidateMomentsCache(): void {
  safeExpireTag(PUBLIC_CACHE_TAGS.moments);
}
