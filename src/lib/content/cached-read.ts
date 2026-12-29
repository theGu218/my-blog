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

export const CACHE_TAGS = {
  profile: "qiushui-public-profile",
  publicPosts: "qiushui-public-posts",
  ownerPrivatePosts: "qiushui-owner-private-posts",
  publicMoments: "qiushui-public-moments",
  ownerAllMoments: "qiushui-owner-all-moments",
} as const;

/** 服务端 Data Cache 短缓存时长（秒）；后台任何写操作都会立刻主动失效 */
const CACHE_REVALIDATE_SECONDS = 300;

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
    tags: [CACHE_TAGS.profile],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

const getCachedPublicPostsWithContent = unstable_cache(
  async (): Promise<Post[]> => {
    return getContentRepository().listPostsWithContent(["public"]);
  },
  ["qiushui", "public-posts-full"],
  {
    tags: [CACHE_TAGS.publicPosts],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

/**
 * 仅在服务端鉴权通过（调用方已通过 getViewerContext 校验为站长）后才允许调用。
 * 存放在 Vercel 服务端内部 Data Cache，与公开缓存使用完全独立的 key 与 tag，绝不会泄露给未登录访客。
 */
const getCachedOwnerNonPublicPostsWithContent = unstable_cache(
  async (): Promise<Post[]> => {
    return getContentRepository().listPostsWithContent(["private", "draft"]);
  },
  ["qiushui", "owner-nonpublic-posts-full"],
  {
    tags: [CACHE_TAGS.ownerPrivatePosts],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

const getCachedPublicMoments = unstable_cache(
  async (): Promise<MomentItem[]> => {
    return getContentRepository().listMoments(["public"]);
  },
  ["qiushui", "public-moments"],
  {
    tags: [CACHE_TAGS.publicMoments],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

const getCachedOwnerAllMoments = unstable_cache(
  async (): Promise<MomentItem[]> => {
    return getContentRepository().listMoments(["public", "private"]);
  },
  ["qiushui", "owner-all-moments"],
  {
    tags: [CACHE_TAGS.ownerAllMoments],
    revalidate: CACHE_REVALIDATE_SECONDS,
  },
);

/**
 * 读取站点与个人主页配置（生产 GitHub 模式走缓存，后台修改即刻失效）。
 */
export async function readProfile(): Promise<SiteProfile> {
  if (!isGithubStorageMode()) {
    return getContentRepository().getProfile();
  }
  return getCachedPublicProfile();
}

/**
 * 读取完整文章列表（含正文）。
 * 公开文章与站长私密/草稿文章分别走物理隔离的独立服务端缓存键，
 * 未登录访客仅传 ["public"]，绝不触碰站长私密缓存。
 */
export async function readPostsWithContent(
  visibilities: readonly PostVisibility[],
): Promise<Post[]> {
  if (!isGithubStorageMode()) {
    return getContentRepository().listPostsWithContent(visibilities);
  }
  const unique = Array.from(new Set(visibilities));
  const wantPublic = unique.includes("public");
  const wantPrivate = unique.includes("private");
  const wantDraft = unique.includes("draft");

  if (wantPublic && !wantPrivate && !wantDraft) {
    return getCachedPublicPostsWithContent();
  }

  const tasks: Promise<Post[]>[] = [];
  if (wantPublic) tasks.push(getCachedPublicPostsWithContent());
  if (wantPrivate || wantDraft) {
    tasks.push(
      getCachedOwnerNonPublicPostsWithContent().then((items) =>
        items.filter(
          (p) =>
            (wantPrivate && p.visibility === "private") ||
            (wantDraft && p.visibility === "draft"),
        ),
      ),
    );
  }

  const chunks = await Promise.all(tasks);
  return sortPostSummaries(chunks.flat());
}

/**
 * 读取文章摘要列表（直接复用完整文章缓存，避免重复拉取 GitHub 目录与文件）。
 */
export async function readPosts(
  visibilities: readonly PostVisibility[],
): Promise<PostSummary[]> {
  const full = await readPostsWithContent(visibilities);
  return full.map(({ content: _content, ...summary }) => {
    void _content;
    return summary;
  });
}

/**
 * 按 slug 与允许可见范围读取单篇文章（生产模式直接命中服务端文章缓存，文章页秒开）。
 */
export async function readPost(
  slug: string,
  allowedVisibilities: readonly PostVisibility[],
): Promise<Post | null> {
  if (!isGithubStorageMode()) {
    return getContentRepository().getPost(slug, allowedVisibilities);
  }
  const full = await readPostsWithContent(allowedVisibilities);
  for (const vis of allowedVisibilities) {
    const hit = full.find((p) => p.slug === slug && p.visibility === vis);
    if (hit) return hit;
  }
  return null;
}

/**
 * 读取浮光列表（公开与站长全量物理隔离使用独立服务端缓存键）。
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
  const all = await getCachedOwnerAllMoments();
  return all.filter((m) => unique.includes(m.visibility));
}

function safeExpireTag(tag: string): void {
  try {
    // Next.js 16 双参数签名：后台写操作后立即令缓存过期，零陈旧窗口
    revalidateTag(tag, { expire: 0 });
  } catch {
    // 非 Next.js 请求上下文（如单元测试）下安全忽略
  }
}

export function invalidateProfileCache(): void {
  safeExpireTag(CACHE_TAGS.profile);
}

export function invalidatePostsCache(): void {
  safeExpireTag(CACHE_TAGS.publicPosts);
  safeExpireTag(CACHE_TAGS.ownerPrivatePosts);
}

export function invalidateMomentsCache(): void {
  safeExpireTag(CACHE_TAGS.publicMoments);
  safeExpireTag(CACHE_TAGS.ownerAllMoments);
}
