/**
 * 格物札记核心内容类型定义。
 * 所有文章均以纯文本 Markdown (.md) 存储，不依赖任何数据库。
 */

export type PostVisibility = "public" | "private" | "draft";

export type ImageVisibility = "public" | "private";

export const ALL_POST_VISIBILITIES: readonly PostVisibility[] = [
  "public",
  "private",
  "draft",
] as const;

export const VISIBILITY_DIR_MAP: Record<PostVisibility, string> = {
  public: "content/public",
  private: "content/private",
  draft: "content/drafts",
};

export const IMAGE_DIR_MAP: Record<ImageVisibility, string> = {
  public: "images/public",
  private: "images/private",
};

export interface PostFrontmatter {
  title: string;
  /** 发布或创建日期，推荐 YYYY-MM-DD */
  date: string;
  /** 最近修改日期，推荐 YYYY-MM-DD */
  updatedAt?: string;
  /** 分类名称，如“思考”“随笔”“自动化笔记” */
  category: string;
  /** 标签列表 */
  tags: string[];
  /** 文章简短摘要 */
  summary: string;
}

export interface PostSummary extends PostFrontmatter {
  /** 文件标识（不含 .md 后缀），同时作为文章网址路径 */
  slug: string;
  visibility: PostVisibility;
  /** 估算阅读时长（分钟） */
  readingMinutes: number;
}

export interface Post extends PostSummary {
  /** Markdown 正文（不含头部 frontmatter） */
  content: string;
}

export interface SavePostInput {
  slug: string;
  visibility: PostVisibility;
  /** 修改已有文章时，用于支持跨状态移动或重命名 */
  previousSlug?: string;
  previousVisibility?: PostVisibility;
  title: string;
  date: string;
  updatedAt?: string;
  category: string;
  tags: string[];
  summary: string;
  content: string;
}

export interface SaveImageInput {
  visibility: ImageVisibility;
  fileName: string;
  data: Buffer;
  /** 可选年月子目录（YYYY-MM），默认按当前时间生成 */
  datePrefix?: string;
}

export interface SaveImageResult {
  /** 相对于 images/{visibility}/ 的路径，如 2026-12/xxx.png */
  relativePath: string;
  /** 写入 Markdown 的相对路径（10 年后用本地软件打开也能直接看到图） */
  markdownPath: string;
  /** 网站访问该图片的门卫接口地址 */
  apiUrl: string;
}

export interface StoredImage {
  relativePath: string;
  visibility: ImageVisibility;
  mimeType: string;
  data: Buffer;
}
