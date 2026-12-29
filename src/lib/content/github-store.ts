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

export interface GitHubStoreConfig {
  owner: string;
  repo: string;
  token: string;
  branch?: string;
  /** 可选仓库子目录前缀（用于沙盒隔离，如 "sandbox-mcp-test"） */
  pathPrefix?: string;
  apiBaseUrl?: string;
  fetchImpl?: typeof fetch;
}

interface GitHubContentItem {
  type: "file" | "dir" | string;
  name: string;
  path: string;
  sha: string;
  content?: string;
  encoding?: string;
}

interface GitHubBlobResponse {
  content: string;
  encoding: string;
}

function encodeGitHubPath(repoPath: string): string {
  return repoPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (nextIndex < items.length) {
        const current = nextIndex++;
        results[current] = await worker(items[current]);
      }
    },
  );

  await Promise.all(runners);
  return results;
}

/**
 * GitHub 私有仓库存储实现：通过 GitHub REST API 直接读写 .md、图片与主页配置。
 * 无需数据库，永不休眠，每一次增删改都会自动留存 Git 提交历史。
 */
export class GitHubContentRepository implements ContentRepository {
  private readonly owner: string;
  private readonly repo: string;
  private readonly token: string;
  private readonly branch?: string;
  private readonly pathPrefix: string;
  private readonly apiBaseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: GitHubStoreConfig) {
    if (!config.owner || !config.repo || !config.token) {
      throw new Error(
        "GitHub 内容仓库配置不完整：请检查 GITHUB_OWNER、GITHUB_CONTENT_REPO 与 GITHUB_TOKEN。",
      );
    }
    this.owner = config.owner;
    this.repo = config.repo;
    this.token = config.token;
    this.branch = config.branch;
    this.pathPrefix = normalizePathPrefix(config.pathPrefix);
    this.apiBaseUrl = (config.apiBaseUrl ?? "https://api.github.com").replace(
      /\/+$/,
      "",
    );
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private withPrefix(relativeRepoPath: string): string {
    return this.pathPrefix
      ? `${this.pathPrefix}/${relativeRepoPath}`
      : relativeRepoPath;
  }

  private get headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "gewu-zhaji-blog",
    };
  }

  private contentsUrl(repoPath: string): string {
    const encoded = encodeGitHubPath(repoPath);
    const base = `${this.apiBaseUrl}/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/contents/${encoded}`;
    return this.branch ? `${base}?ref=${encodeURIComponent(this.branch)}` : base;
  }

  private async request(url: string, init?: RequestInit): Promise<Response> {
    return this.fetchImpl(url, {
      ...init,
      headers: {
        ...this.headers,
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  }

  private async readFileItem(repoPath: string): Promise<{
    sha: string;
    buffer: Buffer;
  } | null> {
    const res = await this.request(this.contentsUrl(repoPath));
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`读取 GitHub 文件失败 (${res.status})：${repoPath}`);
    }

    const item = (await res.json()) as GitHubContentItem;
    if (item.type !== "file") return null;

    if (item.content && item.encoding === "base64") {
      const clean = item.content.replace(/\s+/g, "");
      return { sha: item.sha, buffer: Buffer.from(clean, "base64") };
    }

    // 超过 1MB 的文件（如高清图片）GitHub Contents API 不内联 content，需改读 Git Blob API
    const blobUrl = `${this.apiBaseUrl}/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/git/blobs/${encodeURIComponent(item.sha)}`;
    const blobRes = await this.request(blobUrl);
    if (!blobRes.ok) {
      throw new Error(`读取 GitHub 大文件 Blob 失败 (${blobRes.status})：${repoPath}`);
    }
    const blob = (await blobRes.json()) as GitHubBlobResponse;
    const clean = blob.content.replace(/\s+/g, "");
    return { sha: item.sha, buffer: Buffer.from(clean, "base64") };
  }

  private async readFileSha(repoPath: string): Promise<string | null> {
    const res = await this.request(this.contentsUrl(repoPath));
    if (res.status === 404) return null;
    if (!res.ok) {
      throw new Error(`查询 GitHub 文件状态失败 (${res.status})：${repoPath}`);
    }
    const item = (await res.json()) as GitHubContentItem;
    return item.type === "file" ? item.sha : null;
  }

  private async putFile(
    repoPath: string,
    buffer: Buffer,
    message: string,
    existingSha?: string | null,
  ): Promise<void> {
    const sha =
      existingSha !== undefined ? existingSha : await this.readFileSha(repoPath);

    const payload: Record<string, string> = {
      message,
      content: buffer.toString("base64"),
    };
    if (sha) payload.sha = sha;
    if (this.branch) payload.branch = this.branch;

    const encoded = encodeGitHubPath(repoPath);
    const url = `${this.apiBaseUrl}/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/contents/${encoded}`;
    const res = await this.request(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`写入 GitHub 文件失败 (${res.status})：${repoPath} ${detail}`);
    }
  }

  private async removeFile(repoPath: string, message: string): Promise<boolean> {
    const sha = await this.readFileSha(repoPath);
    if (!sha) return false;

    const payload: Record<string, string> = { message, sha };
    if (this.branch) payload.branch = this.branch;

    const encoded = encodeGitHubPath(repoPath);
    const url = `${this.apiBaseUrl}/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}/contents/${encoded}`;
    const res = await this.request(url, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status === 404) return false;
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`删除 GitHub 文件失败 (${res.status})：${repoPath} ${detail}`);
    }
    return true;
  }

  private postRepoPath(slug: string, visibility: PostVisibility): string {
    const validSlug = assertValidSlug(slug);
    return this.withPrefix(`${VISIBILITY_DIR_MAP[visibility]}/${validSlug}.md`);
  }

  async listPostsWithContent(
    visibilities: readonly PostVisibility[],
  ): Promise<Post[]> {
    const results: Post[] = [];
    const uniqueVisibilities = [...new Set(visibilities)];

    for (const visibility of uniqueVisibilities) {
      const dirPath = this.withPrefix(VISIBILITY_DIR_MAP[visibility]);
      const res = await this.request(this.contentsUrl(dirPath));
      if (res.status === 404) continue;
      if (!res.ok) {
        throw new Error(`读取 GitHub 目录失败 (${res.status})：${dirPath}`);
      }

      const items = (await res.json()) as GitHubContentItem[];
      if (!Array.isArray(items)) continue;

      const mdFiles = items.filter((item) => {
        if (item.type !== "file" || !item.name.endsWith(".md")) return false;
        try {
          assertValidSlug(item.name.slice(0, -3));
          return true;
        } catch {
          return false;
        }
      });

      const loaded = await mapWithConcurrency(mdFiles, 6, async (file) => {
        const slug = file.name.slice(0, -3);
        const fileData = await this.readFileItem(file.path);
        if (!fileData) return null;
        return parseMarkdownPost(
          fileData.buffer.toString("utf8"),
          slug,
          visibility,
        );
      });

      for (const post of loaded) {
        if (post) results.push(post);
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
      const fileData = await this.readFileItem(
        this.postRepoPath(validSlug, visibility),
      );
      if (fileData) {
        return parseMarkdownPost(
          fileData.buffer.toString("utf8"),
          validSlug,
          visibility,
        );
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

    // 幂等校验：新建请求若携带相同的 idempotencyKey，直接返回已保存的文章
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

    let targetExistingSha: string | null = null;

    for (const vis of ALL_POST_VISIBILITIES) {
      const repoPath = this.postRepoPath(targetSlug, vis);
      const sha = await this.readFileSha(repoPath);
      if (!sha) continue;

      if (input.createOnly) {
        throw new SlugConflictError(targetSlug, vis);
      }

      if (vis === targetVisibility) {
        targetExistingSha = sha;
        if (isMoving) {
          throw new SlugConflictError(targetSlug, vis);
        }
      } else {
        const isSelfPrevious =
          Boolean(prevSlug && prevVisibility) &&
          vis === prevVisibility &&
          targetSlug === prevSlug;
        if (!isSelfPrevious) {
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

    const targetPath = this.postRepoPath(targetSlug, targetVisibility);
    const actionLabel = targetExistingSha ? "更新文章" : "新增文章";
    await this.putFile(
      targetPath,
      Buffer.from(serialized, "utf8"),
      `${actionLabel}：${input.title.trim() || targetSlug} (${targetVisibility})`,
      targetExistingSha,
    );

    if (isMoving && prevSlug && prevVisibility) {
      const oldPath = this.postRepoPath(prevSlug, prevVisibility);
      await this.removeFile(
        oldPath,
        `移动文章：${prevSlug} (${prevVisibility} -> ${targetVisibility})`,
      );
    }

    return parseMarkdownPost(serialized, targetSlug, targetVisibility);
  }

  async deletePost(slug: string, visibility: PostVisibility): Promise<boolean> {
    const validSlug = assertValidSlug(slug);
    const repoPath = this.postRepoPath(validSlug, visibility);
    return this.removeFile(repoPath, `删除文章：${validSlug} (${visibility})`);
  }

  async saveImage(input: SaveImageInput): Promise<SaveImageResult> {
    const relativePath = buildSafeImageRelativePath(
      input.fileName,
      input.datePrefix,
    );
    const repoPath = this.withPrefix(
      `${IMAGE_DIR_MAP[input.visibility]}/${relativePath}`,
    );

    await this.putFile(
      repoPath,
      input.data,
      `上传图片：${relativePath} (${input.visibility})`,
      null,
    );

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
    const repoPath = this.withPrefix(
      `${IMAGE_DIR_MAP[visibility]}/${validRelPath}`,
    );
    const fileData = await this.readFileItem(repoPath);
    if (!fileData) return null;

    return {
      relativePath: validRelPath,
      visibility,
      mimeType: getMimeTypeFromPath(validRelPath),
      data: fileData.buffer,
    };
  }

  async getProfile(): Promise<SiteProfile> {
    const repoPath = this.withPrefix(PROFILE_REPO_PATH);
    const fileData = await this.readFileItem(repoPath);
    if (!fileData) return structuredClone(DEFAULT_SITE_PROFILE);
    try {
      return normalizeSiteProfile(JSON.parse(fileData.buffer.toString("utf8")));
    } catch {
      return structuredClone(DEFAULT_SITE_PROFILE);
    }
  }

  async saveProfile(profile: SiteProfile): Promise<SiteProfile> {
    const normalized = normalizeSiteProfile({
      ...profile,
      updatedAt: new Date().toISOString().slice(0, 10),
    });
    const repoPath = this.withPrefix(PROFILE_REPO_PATH);
    await this.putFile(
      repoPath,
      Buffer.from(`${JSON.stringify(normalized, null, 2)}\n`, "utf8"),
      `更新个人主页配置：${normalized.siteTitle}`,
    );
    return normalized;
  }

  private async readMomentsWithSha(): Promise<{
    items: MomentItem[];
    sha: string | null;
  }> {
    const repoPath = this.withPrefix(MOMENTS_REPO_PATH);
    const fileData = await this.readFileItem(repoPath);
    if (!fileData) return { items: [], sha: null };
    try {
      const parsed = JSON.parse(fileData.buffer.toString("utf8")) as unknown;
      return { items: normalizeMomentsList(parsed), sha: fileData.sha };
    } catch {
      return { items: [], sha: fileData.sha };
    }
  }

  async listMoments(
    visibilities: readonly MomentVisibility[],
  ): Promise<MomentItem[]> {
    const allowed = new Set(visibilities);
    const { items } = await this.readMomentsWithSha();
    return items.filter((m) => allowed.has(m.visibility));
  }

  async addMoment(input: CreateMomentInput): Promise<MomentItem> {
    const created = buildNewMoment(input);
    const { items, sha } = await this.readMomentsWithSha();
    const next = normalizeMomentsList([created, ...items]);
    const repoPath = this.withPrefix(MOMENTS_REPO_PATH);
    await this.putFile(
      repoPath,
      Buffer.from(`${JSON.stringify(next, null, 2)}\n`, "utf8"),
      `新增浮光短札 (${created.visibility})`,
      sha,
    );
    return created;
  }

  async deleteMoment(id: string): Promise<boolean> {
    const cleanId = id.trim();
    if (!cleanId) return false;
    const { items, sha } = await this.readMomentsWithSha();
    const next = items.filter((m) => m.id !== cleanId);
    if (next.length === items.length) return false;
    const repoPath = this.withPrefix(MOMENTS_REPO_PATH);
    await this.putFile(
      repoPath,
      Buffer.from(`${JSON.stringify(next, null, 2)}\n`, "utf8"),
      `删除浮光短札：${cleanId}`,
      sha,
    );
    return true;
  }
}
