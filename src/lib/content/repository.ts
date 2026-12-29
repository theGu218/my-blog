import type {
  CreateMomentInput,
  ImageVisibility,
  MomentItem,
  MomentVisibility,
  Post,
  PostSummary,
  PostVisibility,
  SaveImageInput,
  SaveImageResult,
  SavePostInput,
  SearchPostHit,
  SearchPostsOptions,
  SiteProfile,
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

  /** 列出指定可见范围的完整文章（含正文，用于全文检索与受控服务端汇总） */
  listPostsWithContent(visibilities: readonly PostVisibility[]): Promise<Post[]>;

  /** 在指定可见范围内检索文章（覆盖标题、摘要、分类、标签、时间与正文全文） */
  searchPosts(options: SearchPostsOptions): Promise<SearchPostHit[]>;

  /** 读取单篇文章；仅在 allowedVisibilities 范围内查找 */
  getPost(
    slug: string,
    allowedVisibilities: readonly PostVisibility[],
  ): Promise<Post | null>;

  /** 新建或保存文章；支持跨状态移动、重命名、防覆盖（createOnly）与幂等重试（idempotencyKey） */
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

  /** 读取站点与个人主页配置（不存在时回退为默认配置） */
  getProfile(): Promise<SiteProfile>;

  /** 保存站点与个人主页配置到 content/profile.json */
  saveProfile(profile: SiteProfile): Promise<SiteProfile>;

  /** 列出指定可见范围的浮光短动态（未登录访客仅传 ["public"]） */
  listMoments(
    visibilities: readonly MomentVisibility[],
  ): Promise<MomentItem[]>;

  /** 新增一条浮光短动态并写入 content/moments.json */
  addMoment(input: CreateMomentInput): Promise<MomentItem>;

  /** 按 ID 删除一条浮光短动态，返回是否成功移除 */
  deleteMoment(id: string): Promise<boolean>;
}
