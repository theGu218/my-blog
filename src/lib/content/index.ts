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
  normalizeSlug,
  parseMarkdownPost,
  serializeMarkdownPost,
  sortPostSummaries,
} from "./markdown.ts";
export {
  ALL_POST_VISIBILITIES,
  IMAGE_DIR_MAP,
  VISIBILITY_DIR_MAP,
  type ImageVisibility,
  type Post,
  type PostFrontmatter,
  type PostSummary,
  type PostVisibility,
  type SaveImageInput,
  type SaveImageResult,
  type SavePostInput,
  type StoredImage,
} from "./types.ts";

/**
 * 根据环境变量返回当前使用的内容存储仓库：
 * - CONTENT_STORAGE_MODE=github -> 读取/写入 GitHub 私有内容仓库
 * - 其他（默认 local）-> 读取/写入本地 local-content 测试目录
 */
export function getContentRepository(): ContentRepository {
  const mode = (process.env.CONTENT_STORAGE_MODE ?? "local").trim().toLowerCase();

  if (mode === "github") {
    return new GitHubContentRepository({
      owner: process.env.GITHUB_OWNER ?? "",
      repo: process.env.GITHUB_CONTENT_REPO ?? "",
      token: process.env.GITHUB_TOKEN ?? "",
      branch: process.env.GITHUB_CONTENT_BRANCH || undefined,
    });
  }

  const localDir =
    process.env.LOCAL_CONTENT_DIR || path.join(process.cwd(), "local-content");
  return new LocalContentRepository(localDir);
}
