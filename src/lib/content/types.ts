/**
 * 格物札记核心内容类型定义。
 * 所有文章均以纯文本 Markdown (.md) 存储，个人主页配置存为纯文本 JSON，不依赖任何数据库。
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

export const PROFILE_REPO_PATH = "content/profile.json";

export const MOMENTS_REPO_PATH = "content/moments.json";

export type MomentVisibility = "public" | "private";

export interface MomentItem {
  id: string;
  /** 随手短动态正文（支持多行纯文本） */
  content: string;
  /** 记录时间（如 2026-12-29 21:10） */
  createdAt: string;
  /** 可见范围：公开或仅自己可见 */
  visibility: MomentVisibility;
  /** 可选配图路径列表（公开动态仅允许公开图，私密动态可含私密图） */
  images?: string[];
  /** 可选标签 */
  tags?: string[];
  /** 可选地点或当下状态短注（如 实验室 / 散步途中） */
  location?: string;
}

export interface CreateMomentInput {
  content: string;
  visibility?: MomentVisibility;
  images?: string[];
  tags?: string[] | string;
  location?: string;
  createdAt?: string;
}

export interface PostFrontmatter {
  title: string;
  /** 文章创建/发布/记录日期，推荐 YYYY-MM-DD */
  date: string;
  /** 最近修改日期，推荐 YYYY-MM-DD */
  updatedAt?: string;
  /** 事件确切发生日期（仅在确切知道年月日时填写 YYYY-MM-DD，模糊回忆留空） */
  eventDate?: string;
  /** 模糊发生时间（如“2026 年某个下午”，不伪造具体月日） */
  eventFuzzyDate?: string;
  /** 讲述或回忆起这件事的日期（如 YYYY-MM-DD） */
  toldDate?: string;
  /** 来源标识（如 "manual" / "chatgpt" / "notion"） */
  source?: string;
  /** 是否标记为特别珍藏 */
  starred?: boolean;
  /** 防重复写入的幂等键（用于安全重试） */
  idempotencyKey?: string;
  /** 分类名称，如“思考”“随笔”“留迹”“学习笔记” */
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
  /** 为 true 时禁止覆盖任何已存在的同名文章（用于 AI/草稿安全新建） */
  createOnly?: boolean;
  title: string;
  date: string;
  updatedAt?: string;
  eventDate?: string;
  eventFuzzyDate?: string;
  toldDate?: string;
  source?: string;
  starred?: boolean;
  idempotencyKey?: string;
  category: string;
  tags: string[];
  summary: string;
  content: string;
}

export interface SearchPostsOptions {
  visibilities: readonly PostVisibility[];
  /** 关键词（支持空格分隔多词，匹配标题、摘要、分类、标签、时间与正文全文） */
  query?: string;
  category?: string;
  tag?: string;
  /** 按年份筛选（优先匹配事件年份，兼容模糊时间中的四位年份） */
  year?: string;
  starredOnly?: boolean;
  limit?: number;
}

export type SearchMatchField =
  | "title"
  | "summary"
  | "tags"
  | "category"
  | "date"
  | "content";

export interface SearchPostHit {
  post: PostSummary;
  matchedIn: SearchMatchField[];
  /** 命中正文时展示上下文摘录，否则回退为摘要 */
  snippet: string;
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

export interface ProfileLink {
  label: string;
  /** 外部网址或 mailto: 邮箱链接；纯文本联系方式（如 QQ / 微信）可留空 */
  url?: string;
  /** 账号、QQ号、邮箱文本或简短备注 */
  handle?: string;
}

export interface ProfileInterestItem {
  name: string;
  note?: string;
}

export interface ProfileSection {
  id: string;
  icon?: string;
  title: string;
  items: ProfileInterestItem[];
}

export interface ProfilePhoto {
  id: string;
  /** 公开图片地址（支持仓库相对路径 ../../images/public/... 或 /api/images/public/...） */
  url: string;
  /** 相纸底部短注 */
  caption: string;
  /** 拍摄或留存日期（如 2026-12-28） */
  date?: string;
}

export interface ProfileProject {
  id: string;
  name: string;
  /** 状态标识（如 持续迭代 / 整理中 / 已归档） */
  status?: string;
  /** 起止时间（如 2026.12 — 至今） */
  period?: string;
  summary: string;
  tags: string[];
  /** 可选公开封面图或实验波形截图路径 */
  coverUrl?: string;
  /** 可选关联的站内复盘文章 slug */
  postSlug?: string;
  repoUrl?: string;
  demoUrl?: string;
}

export interface ProfileGiscusConfig {
  /** 公开评论所在的 GitHub 仓库（如 theGu218/my-blog-comments） */
  repo: string;
  repoId: string;
  category: string;
  categoryId: string;
}

export interface SiteProfile {
  /** 网站名称（可在后台随时修改，默认「秋水记」） */
  siteTitle: string;
  /** 站长署名 / 昵称（可在后台随时修改，默认「顾梣」） */
  name: string;
  /** 一句话身份标签 */
  tagline: string;
  /** 主页首屏左侧大号宋体主标语（留空时自动回退默认标语） */
  heroTitle?: string;
  /** 个人简介正文 */
  bio: string;
  /** 近况（留空时前台自动隐藏） */
  nowDoing?: string;
  /** 公开头像地址（支持仓库相对路径或 /api/images/public/...） */
  avatarUrl?: string;
  /** 主页中段 16:7 横幅图（留空时展示原生动态秋水星河水墨画幅） */
  bannerUrl?: string;
  /** 社交账号与外部跳转链接 */
  links: ProfileLink[];
  /** 可自由增删的兴趣板块（歌手、动漫、作家、游戏等） */
  sections: ProfileSection[];
  /** 纸质相纸手账照片列表 */
  photos?: ProfilePhoto[];
  /** 独立「项目」页展示的个人项目列表 */
  projects?: ProfileProject[];
  /** 可选 Giscus 评论与表情共鸣配置（仅作用于公开文章） */
  giscus?: ProfileGiscusConfig;
  updatedAt?: string;
}
