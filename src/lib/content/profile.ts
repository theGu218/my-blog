import type {
  ProfileInterestItem,
  ProfileLink,
  ProfileSection,
  SiteProfile,
} from "./types.ts";

/**
 * 个人主页默认配置（在尚未保存过 content/profile.json 时使用）。
 * 兴趣条目默认留空，前台自动隐藏空分组，避免向外人展示虚构喜好；
 * 主人进入「编辑主页」时会直接看到这 4 个预设分组方便随时填写。
 */
export const DEFAULT_SITE_PROFILE: SiteProfile = {
  siteTitle: "格物札记",
  name: "顾梣",
  tagline: "记录思考、随笔与留迹的个人书房",
  bio: "你好，我是顾梣。这里叫「格物札记」，是一个安静用来记录思考过程、随笔与私人留迹的地方。所有文字均以纯文本 Markdown 长期保存在自己的仓库中，留给五年、十年后的自己回看。",
  nowDoing: "",
  avatarUrl: "",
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
};

function sanitizeExternalUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  return "";
}

function sanitizeAvatarUrl(raw: unknown): string {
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
  const bio =
    typeof obj.bio === "string"
      ? sanitizeText(obj.bio, 1200)
      : DEFAULT_SITE_PROFILE.bio;
  const nowDoing = sanitizeText(obj.nowDoing, 240);
  const avatarUrl = sanitizeAvatarUrl(obj.avatarUrl);
  const updatedAt = sanitizeText(obj.updatedAt, 32) || undefined;

  const links: ProfileLink[] = Array.isArray(obj.links)
    ? obj.links
        .slice(0, 20)
        .map((item): ProfileLink | null => {
          if (!item || typeof item !== "object") return null;
          const rec = item as Record<string, unknown>;
          const label = sanitizeText(rec.label, 40);
          const url = sanitizeExternalUrl(rec.url);
          const handle = sanitizeText(rec.handle, 60);
          if (!label || !url) return null;
          return {
            label,
            url,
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

  return {
    siteTitle,
    name,
    tagline,
    bio,
    ...(nowDoing ? { nowDoing } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    links,
    sections,
    ...(updatedAt ? { updatedAt } : {}),
  };
}
