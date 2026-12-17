import type {
  ImageVisibility,
  Post,
  PostSummary,
  PostVisibility,
  SaveImageInput,
  SaveImageResult,
  SavePostInput,
  StoredImage,
} from "./types.ts";

/**
 * 当目标 slug 已被另一篇文章占用时抛出。
 */
export class SlugConflictError extends Error {
  constructor(slug: string, existingVisibility: PostVisibility) {
    super(`文章标识「${slug}」已存在于 ${existingVisibility} 目录中，请更换标识。`);
    this.name = "SlugConflictError";
  }
}

/**
 * 统一内容仓库接口。
 * 开发阶段使用 LocalContentRepository，正式上线无缝切换为 GitHubContentRepository。
 */
export interface ContentRepository {
  /** 列出指定可见范围的文章摘要（未登录调用方仅传 ["public"]） */
  listPosts(visibilities: readonly PostVisibility[]): Promise<PostSummary[]>;

  /** 读取单篇文章；仅在 allowedVisibilities 范围内查找 */
  getPost(
    slug: string,
    allowedVisibilities: readonly PostVisibility[],
  ): Promise<Post | null>;

  /** 新建或保存文章；支持跨状态（草稿 / 私密 / 公开）移动及重命名 */
  savePost(input: SavePostInput): Promise<Post>;

  /** 删除指定状态下的文章，返回是否确实删除了文件 */
  deletePost(slug: string, visibility: PostVisibility): Promise<boolean>;

  /** 保存图片并返回 Markdown 相对路径与网站访问地址 */
  saveImage(input: SaveImageInput): Promise<SaveImageResult>;

  /** 读取指定可见范围的图片 */
  getImage(
    visibility: ImageVisibility,
    relativePath: string,
  ): Promise<StoredImage | null>;
}
