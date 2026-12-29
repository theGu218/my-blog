import type {
  ProfileGiscusConfig,
  ProfileInterestItem,
  ProfileLink,
  ProfilePhoto,
  ProfileProject,
  ProfileSection,
  SiteProfile,
} from "./types.ts";

/**
 * 个人主页默认配置（在尚未保存过 content/profile.json 时使用）。
 * 兴趣条目、相纸与项目默认留空，前台自动隐藏空分组，避免向外人展示虚构内容；
 * 主人进入后台编辑时会直接看到预设分组方便随时填写。
 */
export const DEFAULT_SITE_PROFILE: SiteProfile = {
  siteTitle: "秋水记",
  name: "顾梣",
  tagline: "自动化大三在读，深度思考中",
  heroTitle: "保持好奇，持续探索，\n慢慢成为自己想成为的人。",
  bio: "你好，我是顾梣（秋水揽星河）。这里叫「秋水记」，是一个安静用来记录思考过程、随笔与私人留迹的地方。所有文字均以纯文本 Markdown 长期保存在自己的仓库中，留给五年、十年后的自己回看。",
  nowDoing: "",
  avatarUrl: "",
  bannerUrl: "",
  links: [
    {
      label: "GitHub",
      url: "https://github.com/theGu218",
      handle: "@theGu218",
    },
  ],
  sections: [
    { id: "singers", icon: "♪", title: "喜欢的歌手 / 乐队", items: [] },
    { id: "anime", icon: "✦", title: "喜欢的动漫", items: [] },
    { id: "writers", icon: "✎", title: "喜欢的作家", items: [] },
    { id: "games", icon: "◈", title: "常玩的游戏", items: [] },
  ],
  photos: [],
  projects: [],
};

const BARE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DANGEROUS_SCHEME_RE = /^(?:javascript|vbscript|data|file):/i;
const BENIGN_CONTACT_PREFIX_RE = /^(?:qq|wechat|weixin|wx)\s*[:：]\s*/i;

function sanitizeExternalUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return "";
}

function sanitizePublicImageUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (
    /^(?:\.\.\/|\.\/|\/)*images\/public\/.+/.test(trimmed) ||
    trimmed.startsWith("/api/images/public/") ||
    /^https?:\/\//i.test(trimmed)
  ) {
    return trimmed.slice(0, 500);
  }
  return "";
}

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, maxLen);
}

function sanitizeGiscusConfig(raw: unknown): ProfileGiscusConfig | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  const repo = sanitizeText(rec.repo, 120);
  const repoId = sanitizeText(rec.repoId, 80);
  const category = sanitizeText(rec.category, 80);
  const categoryId = sanitizeText(rec.categoryId, 80);
  if (!repo || !repoId || !category || !categoryId) return undefined;
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo)) return undefined;
  if (!/^[a-zA-Z0-9_=-]+$/.test(repoId) || !/^[a-zA-Z0-9_=-]+$/.test(categoryId)) {
    return undefined;
  }
  return { repo, repoId, category, categoryId };
}

function sanitizePostSlugRef(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let trimmed = raw.trim();
  if (!trimmed) return "";
  const postsPathMatch = trimmed.match(/(?:^|\/)posts\/([^/?#]+)/);
  if (postsPathMatch?.[1]) {
    try {
      trimmed = decodeURIComponent(postsPathMatch[1]).trim();
    } catch {
      trimmed = postsPathMatch[1].trim();
    }
  }
  if (
    !trimmed ||
    trimmed.length > 120 ||
    trimmed.startsWith(".") ||
    trimmed.includes("..") ||
    /[<>:"/\\|?*\u0000-\u001f]/.test(trimmed)
  ) {
    return "";
  }
  return trimmed;
}

/**
 * 清洗并规范化个人主页 JSON，防止非法链接或残缺手工编辑导致页面异常。
 */
export function normalizeSiteProfile(raw: unknown): SiteProfile {
  if (!raw || typeof raw !== "object") {
    return structuredClone(DEFAULT_SITE_PROFILE);
  }

  const obj = raw as Record<string, unknown>;

  const siteTitle =
    sanitizeText(obj.siteTitle, 60) || DEFAULT_SITE_PROFILE.siteTitle;
  const name = sanitizeText(obj.name, 40) || DEFAULT_SITE_PROFILE.name;
  const tagline =
    typeof obj.tagline === "string"
      ? sanitizeText(obj.tagline, 120)
      : DEFAULT_SITE_PROFILE.tagline;
  const heroTitle =
    typeof obj.heroTitle === "string" ? sanitizeText(obj.heroTitle, 140) : "";
  const bio =
    typeof obj.bio === "string"
      ? sanitizeText(obj.bio, 1200)
      : DEFAULT_SITE_PROFILE.bio;
  const nowDoing = sanitizeText(obj.nowDoing, 240);
  const avatarUrl = sanitizePublicImageUrl(obj.avatarUrl);
  const bannerUrl = sanitizePublicImageUrl(obj.bannerUrl);
  const updatedAt = sanitizeText(obj.updatedAt, 32) || undefined;

  const links: ProfileLink[] = Array.isArray(obj.links)
    ? obj.links
        .slice(0, 20)
        .map((item): ProfileLink | null => {
          if (!item || typeof item !== "object") return null;
          const rec = item as Record<string, unknown>;
          const label = sanitizeText(rec.label, 40);
          if (!label) return null;

          const rawUrlText = sanitizeText(rec.url, 500);
          const url = sanitizeExternalUrl(rawUrlText);
          let handle = sanitizeText(rec.handle, 80);

          // 邮箱（无论裸邮箱还是历史 mailto: 写法）统一归入纯文本 handle，前台点击一键复制，不再触发失败的桌面邮件跳转
          if (!url && rawUrlText) {
            if (/^mailto:/i.test(rawUrlText)) {
              const email = rawUrlText.slice(7).trim();
              if (email && (!handle || !BARE_EMAIL_RE.test(handle))) {
                handle = email.slice(0, 80);
              }
            } else if (BARE_EMAIL_RE.test(rawUrlText)) {
              if (!handle || !BARE_EMAIL_RE.test(handle)) {
                handle = rawUrlText.slice(0, 80);
              }
            } else if (!DANGEROUS_SCHEME_RE.test(rawUrlText)) {
              // 容错：若用户把 QQ 号、微信号（含 QQ:123456 等前缀）误填进网址栏，自动抢救到 handle 绝不丢弃
              const rescued = rawUrlText
                .replace(BENIGN_CONTACT_PREFIX_RE, "")
                .trim()
                .slice(0, 80);
              if (rescued) {
                if (!handle) {
                  handle = rescued;
                } else if (!handle.includes(rescued) && !rescued.includes(handle)) {
                  handle = `${rescued} (${handle})`.slice(0, 80);
                }
              }
            }
          }

          if (!url && !handle) return null;
          return {
            label,
            ...(url ? { url } : {}),
            ...(handle ? { handle } : {}),
          };
        })
        .filter((x): x is ProfileLink => x !== null)
    : structuredClone(DEFAULT_SITE_PROFILE.links);

  const sections: ProfileSection[] = Array.isArray(obj.sections)
    ? obj.sections
        .slice(0, 16)
        .map((sec, idx): ProfileSection | null => {
          if (!sec || typeof sec !== "object") return null;
          const rec = sec as Record<string, unknown>;
          const title = sanitizeText(rec.title, 40);
          if (!title) return null;
          const id =
            sanitizeText(rec.id, 40).replace(/[^a-zA-Z0-9_-]/g, "") ||
            `section-${idx + 1}`;
          const icon = sanitizeText(rec.icon, 4) || "·";
          const items: ProfileInterestItem[] = Array.isArray(rec.items)
            ? rec.items
                .slice(0, 40)
                .map((it): ProfileInterestItem | null => {
                  if (!it || typeof it !== "object") return null;
                  const itemRec = it as Record<string, unknown>;
                  const itemName = sanitizeText(itemRec.name, 80);
                  const note = sanitizeText(itemRec.note, 120);
                  if (!itemName) return null;
                  return {
                    name: itemName,
                    ...(note ? { note } : {}),
                  };
                })
                .filter((x): x is ProfileInterestItem => x !== null)
            : [];

          return { id, icon, title, items };
        })
        .filter((x): x is ProfileSection => x !== null)
    : structuredClone(DEFAULT_SITE_PROFILE.sections);

  const photos: ProfilePhoto[] = Array.isArray(obj.photos)
    ? obj.photos
        .slice(0, 30)
        .map((item, idx): ProfilePhoto | null => {
          if (!item || typeof item !== "object") return null;
          const rec = item as Record<string, unknown>;
          const url = sanitizePublicImageUrl(rec.url);
          if (!url) return null;
          const id =
            sanitizeText(rec.id, 40).replace(/[^a-zA-Z0-9_-]/g, "") ||
            `photo-${idx + 1}`;
          const caption = sanitizeText(rec.caption, 120) || "留存瞬间";
          const date = sanitizeText(rec.date, 32);
          return {
            id,
            url,
            caption,
            ...(date ? { date } : {}),
          };
        })
        .filter((x): x is ProfilePhoto => x !== null)
    : [];

  const projects: ProfileProject[] = Array.isArray(obj.projects)
    ? obj.projects
        .slice(0, 30)
        .map((item, idx): ProfileProject | null => {
          if (!item || typeof item !== "object") return null;
          const rec = item as Record<string, unknown>;
          const projectName = sanitizeText(rec.name, 80);
          if (!projectName) return null;
          const id =
            sanitizeText(rec.id, 40).replace(/[^a-zA-Z0-9_-]/g, "") ||
            `project-${idx + 1}`;
          const status = sanitizeText(rec.status, 24);
          const period = sanitizeText(rec.period, 40);
          const summary = sanitizeText(rec.summary, 400);
          const tags = Array.isArray(rec.tags)
            ? rec.tags
                .slice(0, 12)
                .map((t) => sanitizeText(t, 28))
                .filter(Boolean)
            : [];
          const coverUrl = sanitizePublicImageUrl(rec.coverUrl);
          const postSlug = sanitizePostSlugRef(rec.postSlug);
          const repoUrl = sanitizeExternalUrl(rec.repoUrl);
          const demoUrl = sanitizeExternalUrl(rec.demoUrl);
          return {
            id,
            name: projectName,
            ...(status ? { status } : {}),
            ...(period ? { period } : {}),
            summary,
            tags,
            ...(coverUrl ? { coverUrl } : {}),
            ...(postSlug ? { postSlug } : {}),
            ...(repoUrl ? { repoUrl } : {}),
            ...(demoUrl ? { demoUrl } : {}),
          };
        })
        .filter((x): x is ProfileProject => x !== null)
    : [];

  const giscus = sanitizeGiscusConfig(obj.giscus);

  return {
    siteTitle,
    name,
    tagline,
    ...(heroTitle ? { heroTitle } : {}),
    bio,
    ...(nowDoing ? { nowDoing } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(bannerUrl ? { bannerUrl } : {}),
    links,
    sections,
    photos,
    projects,
    ...(giscus ? { giscus } : {}),
    ...(updatedAt ? { updatedAt } : {}),
  };
}
