import fs from "node:fs/promises";
import path from "node:path";
import {
  assertValidImageRelativePath,
  assertValidSlug,
  buildSafeImageRelativePath,
  getMimeTypeFromPath,
  normalizePathPrefix,
  parseMarkdownPost,
  serializeMarkdownPost,
  sortPostSummaries,
} from "./markdown.ts";
import { buildNewMoment, normalizeMomentsList } from "./moments.ts";
import { DEFAULT_SITE_PROFILE, normalizeSiteProfile } from "./profile.ts";
import { SlugConflictError, type ContentRepository } from "./repository.ts";
import { filterAndRankPosts } from "./search.ts";
import {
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
  type PostSummary,
  type PostVisibility,
  type SaveImageInput,
  type SaveImageResult,
  type SavePostInput,
  type SearchPostHit,
  type SearchPostsOptions,
  type SiteProfile,
  type StoredImage,
} from "./types.ts";

function isEnoent(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "ENOENT"
  );
}

/**
 * 本地目录存储实现：用于本地开发与自动化测试，目录结构与 GitHub 内容仓库完全一致。
 * 支持可选 pathPrefix 将读写限定在独立子目录（沙盒隔离）。
 */
export class LocalContentRepository implements ContentRepository {
  private readonly rootDir: string;

  constructor(rootDir: string, pathPrefix?: string) {
    const cleanPrefix = normalizePathPrefix(pathPrefix);
    this.rootDir = cleanPrefix
      ? path.resolve(rootDir, ...cleanPrefix.split("/"))
      : path.resolve(rootDir);
  }

  private resolveSafePath(...segments: string[]): string {
    const resolved = path.resolve(this.rootDir, ...segments);
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (resolved !== this.rootDir && !resolved.startsWith(rootWithSep)) {
      throw new Error("非法路径：禁止访问内容根目录之外的文件。");
    }
    return resolved;
  }

  private getPostFilePath(slug: string, visibility: PostVisibility): string {
    const validSlug = assertValidSlug(slug);
    return this.resolveSafePath(VISIBILITY_DIR_MAP[visibility], `${validSlug}.md`);
  }

  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async listPostsWithContent(
    visibilities: readonly PostVisibility[],
  ): Promise<Post[]> {
    const results: Post[] = [];
    const uniqueVisibilities = [...new Set(visibilities)];

    for (const visibility of uniqueVisibilities) {
      const dirPath = this.resolveSafePath(VISIBILITY_DIR_MAP[visibility]);
      let entries;
      try {
        entries = await fs.readdir(dirPath, { withFileTypes: true });
      } catch (err) {
        if (isEnoent(err)) continue;
        throw err;
      }

      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
        const slug = entry.name.slice(0, -3);
        try {
          assertValidSlug(slug);
        } catch {
          continue;
        }
        const raw = await fs.readFile(path.join(dirPath, entry.name), "utf8");
        results.push(parseMarkdownPost(raw, slug, visibility));
      }
    }

    return sortPostSummaries(results);
  }

  async listPosts(visibilities: readonly PostVisibility[]): Promise<PostSummary[]> {
    const full = await this.listPostsWithContent(visibilities);
    return full.map(({ content: _content, ...summary }) => {
      void _content;
      return summary;
    });
  }

  async searchPosts(options: SearchPostsOptions): Promise<SearchPostHit[]> {
    const full = await this.listPostsWithContent(options.visibilities);
    return filterAndRankPosts(full, options);
  }

  async getPost(
    slug: string,
    allowedVisibilities: readonly PostVisibility[],
  ): Promise<Post | null> {
    const validSlug = assertValidSlug(slug);

    for (const visibility of allowedVisibilities) {
      const filePath = this.getPostFilePath(validSlug, visibility);
      try {
        const raw = await fs.readFile(filePath, "utf8");
        return parseMarkdownPost(raw, validSlug, visibility);
      } catch (err) {
        if (isEnoent(err)) continue;
        throw err;
      }
    }

    return null;
  }

  async savePost(input: SavePostInput): Promise<Post> {
    const targetSlug = assertValidSlug(input.slug);
    const targetVisibility = input.visibility;
    const prevSlug = input.previousSlug
      ? assertValidSlug(input.previousSlug)
      : undefined;
    const prevVisibility = input.previousVisibility;
    const idempotencyKey = input.idempotencyKey?.trim() || undefined;

    // 幂等校验：新建请求若携带相同的 idempotencyKey，直接返回已保存的文章，绝不建第二份
    if (idempotencyKey && !prevSlug) {
      const existingAll = await this.listPostsWithContent(ALL_POST_VISIBILITIES);
      const duplicate = existingAll.find(
        (p) => p.idempotencyKey === idempotencyKey,
      );
      if (duplicate) {
        return duplicate;
      }
    }

    const isMoving =
      Boolean(prevSlug && prevVisibility) &&
      (prevSlug !== targetSlug || prevVisibility !== targetVisibility);

    // 防止同 slug 冲突；createOnly=true 时连同目录已有文章也严格禁止覆盖
    for (const vis of ALL_POST_VISIBILITIES) {
      if (!input.createOnly) {
        const isSelfTarget =
          vis === targetVisibility && !isMoving && Boolean(prevSlug);
        const isSelfPrevious =
          Boolean(prevSlug && prevVisibility) &&
          vis === prevVisibility &&
          targetSlug === prevSlug;

        if (isSelfTarget || isSelfPrevious) continue;
      }

      const candidatePath = this.getPostFilePath(targetSlug, vis);
      if (await this.fileExists(candidatePath)) {
        if (input.createOnly || vis !== targetVisibility || isMoving) {
          throw new SlugConflictError(targetSlug, vis);
        }
      }
    }

    const serialized = serializeMarkdownPost(
      {
        title: input.title,
        date: input.date,
        updatedAt: input.updatedAt,
        eventDate: input.eventDate,
        eventFuzzyDate: input.eventFuzzyDate,
        toldDate: input.toldDate,
        source: input.source,
        starred: input.starred,
        idempotencyKey,
        category: input.category,
        tags: input.tags,
        summary: input.summary,
      },
      input.content,
    );

    const targetPath = this.getPostFilePath(targetSlug, targetVisibility);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, serialized, "utf8");

    // 跨状态移动或重命名时：先写新文件再删旧文件，保证异常时内容不丢
    if (isMoving && prevSlug && prevVisibility) {
      const oldPath = this.getPostFilePath(prevSlug, prevVisibility);
      try {
        await fs.unlink(oldPath);
      } catch (err) {
        if (!isEnoent(err)) throw err;
      }
    }

    return parseMarkdownPost(serialized, targetSlug, targetVisibility);
  }

  async deletePost(slug: string, visibility: PostVisibility): Promise<boolean> {
    const filePath = this.getPostFilePath(slug, visibility);
    try {
      await fs.unlink(filePath);
      return true;
    } catch (err) {
      if (isEnoent(err)) return false;
      throw err;
    }
  }

  async saveImage(input: SaveImageInput): Promise<SaveImageResult> {
    const relativePath = buildSafeImageRelativePath(
      input.fileName,
      input.datePrefix,
    );
    const fullPath = this.resolveSafePath(
      IMAGE_DIR_MAP[input.visibility],
      ...relativePath.split("/"),
    );

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, input.data);

    return {
      relativePath,
      markdownPath: `../../images/${input.visibility}/${relativePath}`,
      apiUrl: `/api/images/${input.visibility}/${relativePath}`,
    };
  }

  async getImage(
    visibility: ImageVisibility,
    relativePath: string,
  ): Promise<StoredImage | null> {
    const validRelPath = assertValidImageRelativePath(relativePath);
    const fullPath = this.resolveSafePath(
      IMAGE_DIR_MAP[visibility],
      ...validRelPath.split("/"),
    );

    try {
      const data = await fs.readFile(fullPath);
      return {
        relativePath: validRelPath,
        visibility,
        mimeType: getMimeTypeFromPath(validRelPath),
        data,
      };
    } catch (err) {
      if (isEnoent(err)) return null;
      throw err;
    }
  }

  async getProfile(): Promise<SiteProfile> {
    const filePath = this.resolveSafePath(...PROFILE_REPO_PATH.split("/"));
    try {
      const raw = await fs.readFile(filePath, "utf8");
      return normalizeSiteProfile(JSON.parse(raw));
    } catch (err) {
      if (isEnoent(err)) return structuredClone(DEFAULT_SITE_PROFILE);
      return structuredClone(DEFAULT_SITE_PROFILE);
    }
  }

  async saveProfile(profile: SiteProfile): Promise<SiteProfile> {
    const normalized = normalizeSiteProfile({
      ...profile,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    const filePath = this.resolveSafePath(...PROFILE_REPO_PATH.split("/"));
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(
      filePath,
      `${JSON.stringify(normalized, null, 2)}\n`,
      "utf8",
    );
    return normalized;
  }

  private async readAllMoments(): Promise<MomentItem[]> {
    const filePath = this.resolveSafePath(...MOMENTS_REPO_PATH.split("/"));
    try {
      const raw = await fs.readFile(filePath, "utf8");
      return normalizeMomentsList(JSON.parse(raw));
    } catch (err) {
      if (isEnoent(err)) return [];
      return [];
    }
  }

  private async writeAllMoments(items: MomentItem[]): Promise<void> {
    const normalized = normalizeMomentsList(items);
    const filePath = this.resolveSafePath(...MOMENTS_REPO_PATH.split("/"));
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(
      filePath,
      `${JSON.stringify(normalized, null, 2)}\n`,
      "utf8",
    );
  }

  async listMoments(
    visibilities: readonly MomentVisibility[],
  ): Promise<MomentItem[]> {
    const allowed = new Set(visibilities);
    const all = await this.readAllMoments();
    return all.filter((m) => allowed.has(m.visibility));
  }

  async addMoment(input: CreateMomentInput): Promise<MomentItem> {
    const created = buildNewMoment(input);
    const existing = await this.readAllMoments();
    await this.writeAllMoments([created, ...existing]);
    return created;
  }

  async deleteMoment(id: string): Promise<boolean> {
    const cleanId = id.trim();
    if (!cleanId) return false;
    const existing = await this.readAllMoments();
    const next = existing.filter((m) => m.id !== cleanId);
    if (next.length === existing.length) return false;
    await this.writeAllMoments(next);
    return true;
  }
}
