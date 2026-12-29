import path from "node:path";
import { GitHubContentRepository } from "./github-store.ts";
import { LocalContentRepository } from "./local-store.ts";
import type { ContentRepository } from "./repository.ts";

export { GitHubContentRepository } from "./github-store.ts";
export { LocalContentRepository } from "./local-store.ts";
export { SlugConflictError, type ContentRepository } from "./repository.ts";
export {
  assertValidImageRelativePath,
  assertValidSlug,
  buildSafeImageRelativePath,
  estimateReadingMinutes,
  getMimeTypeFromPath,
  getPostTimelineInfo,
  matchOnThisDay,
  normalizePathPrefix,
  normalizeSlug,
  parseMarkdownPost,
  serializeMarkdownPost,
  sortPostSummaries,
  type PostTimelineInfo,
} from "./markdown.ts";
export { buildNewMoment, normalizeMomentsList } from "./moments.ts";
export { DEFAULT_SITE_PROFILE, normalizeSiteProfile } from "./profile.ts";
export { filterAndRankPosts } from "./search.ts";
export {
  ALL_POST_VISIBILITIES,
  IMAGE_DIR_MAP,
  MOMENTS_REPO_PATH,
  PROFILE_REPO_PATH,
  VISIBILITY_DIR_MAP,
  type CreateMomentInput,
  type ImageVisibility,
  type MomentItem,
  type MomentVisibility,
  type Post,
  type PostFrontmatter,
  type PostSummary,
  type PostVisibility,
  type ProfileGiscusConfig,
  type ProfileInterestItem,
  type ProfileLink,
  type ProfilePhoto,
  type ProfileProject,
  type ProfileSection,
  type SaveImageInput,
  type SaveImageResult,
  type SavePostInput,
  type SearchMatchField,
  type SearchPostHit,
  type SearchPostsOptions,
  type SiteProfile,
  type StoredImage,
} from "./types.ts";

export interface ContentRepositoryOptions {
  /** 可选子目录前缀（例如 MCP 沙盒隔离模式传 "sandbox-mcp-test"） */
  pathPrefix?: string;
}

/**
 * 根据环境变量返回当前使用的内容存储仓库：
 * - CONTENT_STORAGE_MODE=github -> 读取/写入 GitHub 私有内容仓库
 * - 其他（默认 local）-> 读取/写入本地 local-content 测试目录
 */
export function getContentRepository(
  options?: ContentRepositoryOptions,
): ContentRepository {
  const mode = (process.env.CONTENT_STORAGE_MODE ?? "local").trim().toLowerCase();
  const pathPrefix =
    options?.pathPrefix !== undefined
      ? options.pathPrefix
      : process.env.CONTENT_PATH_PREFIX || undefined;

  if (mode === "github") {
    return new GitHubContentRepository({
      owner: process.env.GITHUB_OWNER ?? "",
      repo: process.env.GITHUB_CONTENT_REPO ?? "",
      token: process.env.GITHUB_TOKEN ?? "",
      branch: process.env.GITHUB_CONTENT_BRANCH || undefined,
      pathPrefix,
    });
  }

  const localDir =
    process.env.LOCAL_CONTENT_DIR || path.join(process.cwd(), "local-content");
  return new LocalContentRepository(localDir, pathPrefix);
}
