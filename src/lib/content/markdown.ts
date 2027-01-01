import crypto from "node:crypto";
import type {
  Post,
  PostFrontmatter,
  PostSummary,
  PostVisibility,
} from "./types.ts";

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
};

/** 不允许出现在文件名或 slug 中的危险字符（含 Windows 保留字符与控制字符） */
const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/;

/** 严格 YYYY-MM-DD 日期格式 */
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 校验并清洗可选的仓库子目录前缀（用于选项 A 沙盒隔离，如 "sandbox-mcp-test"）。
 */
export function normalizePathPrefix(rawPrefix?: string | null): string {
  const trimmed = (rawPrefix ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!trimmed) return "";
  if (trimmed.includes("\\") || trimmed.includes("..")) {
    throw new Error(`非法的仓库目录前缀：${rawPrefix}`);
  }
  const segments = trimmed.split("/");
  if (segments.length > 3) {
    throw new Error(`仓库目录前缀层级过深：${rawPrefix}`);
  }
  for (const seg of segments) {
    if (!seg || !/^[a-zA-Z0-9_-]+$/.test(seg)) {
      throw new Error(`仓库目录前缀包含非法字符：${rawPrefix}`);
    }
  }
  return segments.join("/");
}

/**
 * 校验文章 slug，防止路径穿越和非法文件名。
 * 支持中英文、数字、连字符和下划线，方便长期以纯文件形式浏览。
 */
export function assertValidSlug(slug: string): string {
  const trimmed = slug.trim();
  if (!trimmed || trimmed.length > 120) {
    throw new Error("文章标识（slug）长度必须在 1 到 120 个字符之间。");
  }
  if (
    trimmed.startsWith(".") ||
    trimmed.includes("..") ||
    INVALID_FILENAME_CHARS.test(trimmed)
  ) {
    throw new Error(`非法的文章标识（slug）：${slug}`);
  }
  return trimmed;
}

/**
 * 将用户输入的标题或标识整理为安全 slug。
 */
export function normalizeSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "")
    .replace(/\.+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);

  return assertValidSlug(cleaned);
}

/**
 * 校验图片相对路径（例如 2026-12/diagram.png），防止路径穿越并限制图片格式。
 */
export function assertValidImageRelativePath(relativePath: string): string {
  const normalized = relativePath.replace(/^\/+/, "").trim();
  if (!normalized || normalized.includes("\\")) {
    throw new Error(`非法的图片路径：${relativePath}`);
  }

  const segments = normalized.split("/");
  if (segments.length === 0 || segments.length > 3) {
    throw new Error(`图片路径层级不合法：${relativePath}`);
  }

  for (const seg of segments) {
    if (
      !seg ||
      seg === "." ||
      seg === ".." ||
      seg.includes("..") ||
      INVALID_FILENAME_CHARS.test(seg)
    ) {
      throw new Error(`图片路径包含非法片段：${relativePath}`);
    }
  }

  getMimeTypeFromPath(normalized);
  return normalized;
}

/**
 * 根据文件扩展名获取允许的图片 MIME 类型，不在白名单内则抛出错误。
 */
export function getMimeTypeFromPath(filePath: string): string {
  const lower = filePath.toLowerCase();
  const dotIndex = lower.lastIndexOf(".");
  if (dotIndex < 0) {
    throw new Error(`图片缺少扩展名：${filePath}`);
  }
  const ext = lower.slice(dotIndex);
  const mime = ALLOWED_IMAGE_MIME[ext];
  if (!mime) {
    throw new Error(
      `不支持的图片格式（${ext}），目前仅支持 PNG / JPG / WebP / GIF / AVIF。`,
    );
  }
  return mime;
}

/**
 * 为上传的图片生成安全、不易重名且可读的相对路径（如 2026-12/20261217-diagram-a1b2c3.png）。
 */
export function buildSafeImageRelativePath(
  originalFileName: string,
  datePrefix?: string,
): string {
  const baseName = originalFileName.split(/[/\\]/).pop() ?? "";
  getMimeTypeFromPath(baseName);

  const dotIndex = baseName.lastIndexOf(".");
  const ext = baseName.slice(dotIndex).toLowerCase();
  const rawStem = baseName.slice(0, dotIndex);

  const safeStem =
    rawStem
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "")
      .slice(0, 40) || "image";

  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const folder =
    datePrefix && /^\d{4}-\d{2}$/.test(datePrefix)
      ? datePrefix
      : `${yyyy}-${mm}`;

  const suffix = crypto.randomBytes(3).toString("hex");
  const relPath = `${folder}/${yyyy}${mm}${dd}-${safeStem}-${suffix}${ext}`;
  return assertValidImageRelativePath(relPath);
}

/**
 * 估算文章阅读分钟数（按中文约 300 字/分钟 + 英文约 200 词/分钟）。
 */
export function estimateReadingMinutes(markdown: string): number {
  const stripped = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_\-~]/g, " ");

  const cjkCount = (stripped.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) ?? []).length;
  const latinWords = (
    stripped
      .replace(/[\u4e00-\u9fff\u3400-\u4dbf]/g, " ")
      .match(/[a-zA-Z0-9]+/g) ?? []
  ).length;

  const minutes = cjkCount / 300 + latinWords / 200;
  return Math.max(1, Math.ceil(minutes));
}

function extractFallbackSummary(markdown: string): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\$\$[\s\S]*?\$\$/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>~-]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= 110) return plain;
  return `${plain.slice(0, 110).trim()}…`;
}

function extractDateFromSlug(slug: string): string {
  const match = slug.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

export function extractYearFromText(text?: string): string {
  if (!text) return "";
  const match = text.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/);
  return match ? match[1] : "";
}

function extractMonthFromDate(text?: string): string {
  if (!text) return "";
  const match = text.trim().match(/^(?:19|20)\d{2}-(\d{2})(?:-\d{2})?/);
  if (!match) return "";
  const num = Number(match[1]);
  if (!Number.isInteger(num) || num < 1 || num > 12) return "";
  return match[1];
}

export interface PostTimelineInfo {
  /** 归属年份（按发表 / 落笔日期优先，如 "2027" 或 "未标年份"） */
  year: string;
  /** 归属月份（两位 "01"~"12"，未标明确月份时为空字符串 ""） */
  month: string;
  /** 用于时间轴降序排列的日期键（发表日优先） */
  sortDate: string;
  /** 展示在时间轴节点上的主时间文字 */
  displayDate: string;
  /** 主时间本身是否为模糊时间（仅当无发表/讲述日且仅剩模糊时间时为 true） */
  isFuzzy: boolean;
  /** 附带时间说明（如“追忆 2026 年”或“讲述于 2026-12-27”） */
  subDateLabel?: string;
  /** 附带说明是否为追忆/历史事发时间（便于前台用斜体朱砂轻标） */
  isMemoryNote?: boolean;
}

/**
 * 统一解析文章在时间轴上的展示时间与归属年月（发表日优先）：
 * 1. 优先以发表 / 落笔日期（date，缺失时回退 toldDate）决定归属年份、月份与全站排序；
 * 2. 若文章填写了 eventFuzzyDate 或与发表日不同的 eventDate，保留为括号追忆附注，
 *    避免跨年总结或回忆文章穿越回往年或沉到列表底端；
 * 3. 若文章完全缺少 date / toldDate，再回退至 eventDate 或 eventFuzzyDate。
 */
export function getPostTimelineInfo(
  post: Pick<
    PostFrontmatter,
    "date" | "eventDate" | "eventFuzzyDate" | "toldDate"
  >,
): PostTimelineInfo {
  const recordDate = post.date?.trim() || "";
  const told = post.toldDate?.trim() || "";
  const exactEvent = post.eventDate?.trim() || "";
  const fuzzyEvent = post.eventFuzzyDate?.trim() || "";

  const publishDate = recordDate || told;

  if (publishDate) {
    const year = extractYearFromText(publishDate) || "未标年份";
    const month = extractMonthFromDate(publishDate);

    let subDateLabel: string | undefined;
    let isMemoryNote = false;

    if (exactEvent && exactEvent !== publishDate) {
      subDateLabel = `追忆 ${exactEvent}`;
      isMemoryNote = true;
    } else if (fuzzyEvent && fuzzyEvent !== publishDate) {
      subDateLabel = `追忆 ${fuzzyEvent}`;
      isMemoryNote = true;
    } else if (recordDate && told && told !== recordDate) {
      subDateLabel = `讲述于 ${told}`;
    }

    return {
      year,
      month,
      sortDate: publishDate,
      displayDate: publishDate,
      isFuzzy: false,
      subDateLabel,
      isMemoryNote,
    };
  }

  if (exactEvent) {
    return {
      year: extractYearFromText(exactEvent) || "未标年份",
      month: extractMonthFromDate(exactEvent),
      sortDate: exactEvent,
      displayDate: exactEvent,
      isFuzzy: false,
    };
  }

  if (fuzzyEvent) {
    const fuzzyYear = extractYearFromText(fuzzyEvent);
    return {
      year: fuzzyYear || "未标年份",
      month: "",
      sortDate: fuzzyYear ? `${fuzzyYear}-00-00` : "",
      displayDate: fuzzyEvent,
      isFuzzy: true,
    };
  }

  return {
    year: "未标年份",
    month: "",
    sortDate: "",
    displayDate: "未标日期",
    isFuzzy: false,
  };
}

/**
 * 「那年今日」严格匹配逻辑：
 * 只匹配发生日期确切（YYYY-MM-DD）且同月同日的往年记录；
 * 只有模糊发生时间（如“2026 年某个下午”）的回忆绝不会误命中。
 */
export function matchOnThisDay<T extends PostSummary>(
  posts: readonly T[],
  targetMonthDay: string,
  currentYear?: string,
): T[] {
  const cleanMd = targetMonthDay.trim();
  if (!/^\d{2}-\d{2}$/.test(cleanMd)) return [];

  return posts.filter((post) => {
    const exactEvent = post.eventDate?.trim() || "";
    const fuzzyEvent = post.eventFuzzyDate?.trim() || "";

    // 有确切事件日期时以 eventDate 为准
    if (ISO_DATE_RE.test(exactEvent)) {
      const y = exactEvent.slice(0, 4);
      const md = exactEvent.slice(5, 10);
      if (md !== cleanMd) return false;
      if (currentYear && y >= currentYear) return false;
      return true;
    }

    // 标明了模糊发生时间且无确切事件日期的记录，绝不拿讲述日或创建日充数
    if (fuzzyEvent) return false;

    // 普通非模糊文章回退使用确切的 date
    const recordDate = post.date?.trim() || "";
    if (!ISO_DATE_RE.test(recordDate)) return false;
    const y = recordDate.slice(0, 4);
    const md = recordDate.slice(5, 10);
    if (md !== cleanMd) return false;
    if (currentYear && y >= currentYear) return false;
    return true;
  });
}

function parseYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      return String(JSON.parse(trimmed));
    } catch {
      return trimmed.slice(1, -1);
    }
  }

  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }

  return trimmed;
}

function parseInlineYamlArray(raw: string): string[] {
  const inner = raw.trim().slice(1, -1).trim();
  if (!inner) return [];

  const items: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let escaped = false;

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }
    if (quote === '"' && ch === "\\") {
      current += ch;
      escaped = true;
      continue;
    }
    if (quote) {
      current += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === ",") {
      const parsed = parseYamlScalar(current);
      if (parsed) items.push(parsed);
      current = "";
      continue;
    }
    current += ch;
  }

  const last = parseYamlScalar(current);
  if (last) items.push(last);
  return items;
}

/**
 * 解析包含 YAML frontmatter 的 Markdown 原文。
 * 完全向后兼容旧文章；手动放入缺少部分头信息的 .md 也会安全补全默认值。
 */
export function parseMarkdownPost(
  rawInput: string,
  slug: string,
  visibility: PostVisibility,
): Post {
  const validSlug = assertValidSlug(slug);
  const normalized = rawInput.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");

  const meta: Record<string, string | string[]> = {};
  let body = normalized;

  if (normalized.startsWith("---\n") || normalized === "---") {
    const lines = normalized.split("\n");
    let closingIndex = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === "---") {
        closingIndex = i;
        break;
      }
    }

    if (closingIndex !== -1) {
      const fmLines = lines.slice(1, closingIndex);
      body = lines.slice(closingIndex + 1).join("\n").replace(/^\n+/, "");

      let activeArrayKey: string | null = null;
      for (const line of fmLines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;

        if (activeArrayKey && trimmed.startsWith("- ")) {
          const arr = meta[activeArrayKey];
          const item = parseYamlScalar(trimmed.slice(2));
          if (Array.isArray(arr) && item) {
            arr.push(item);
          }
          continue;
        }

        const colonIdx = line.indexOf(":");
        if (colonIdx <= 0) {
          activeArrayKey = null;
          continue;
        }

        const key = line.slice(0, colonIdx).trim();
        const rawVal = line.slice(colonIdx + 1).trim();

        if (rawVal === "") {
          meta[key] = [];
          activeArrayKey = key;
        } else if (rawVal.startsWith("[") && rawVal.endsWith("]")) {
          meta[key] = parseInlineYamlArray(rawVal);
          activeArrayKey = null;
        } else {
          meta[key] = parseYamlScalar(rawVal);
          activeArrayKey = null;
        }
      }
    }
  }

  const getString = (key: string): string => {
    const val = meta[key];
    return typeof val === "string" ? val.trim() : "";
  };

  const getBoolean = (key: string): boolean | undefined => {
    const val = getString(key).toLowerCase();
    if (val === "true") return true;
    if (val === "false") return false;
    return undefined;
  };

  const getTags = (): string[] => {
    const val = meta.tags;
    if (Array.isArray(val)) {
      return val.map((t) => t.trim()).filter(Boolean);
    }
    if (typeof val === "string" && val.trim()) {
      return val
        .split(/[,，]/)
        .map((t) => t.trim())
        .filter(Boolean);
    }
    return [];
  };

  const title = getString("title") || validSlug;
  const date = getString("date") || extractDateFromSlug(validSlug);
  const updatedAt = getString("updatedAt") || undefined;
  const eventDate = getString("eventDate") || undefined;
  const eventFuzzyDate = getString("eventFuzzyDate") || undefined;
  const toldDate = getString("toldDate") || undefined;
  const source = getString("source") || undefined;
  const starred = getBoolean("starred");
  const idempotencyKey = getString("idempotencyKey") || undefined;
  const category = getString("category") || "未分类";
  const tags = getTags();
  const summary = getString("summary") || extractFallbackSummary(body);

  return {
    slug: validSlug,
    visibility,
    title,
    date,
    ...(updatedAt ? { updatedAt } : {}),
    ...(eventDate ? { eventDate } : {}),
    ...(eventFuzzyDate ? { eventFuzzyDate } : {}),
    ...(toldDate ? { toldDate } : {}),
    ...(source ? { source } : {}),
    ...(starred !== undefined ? { starred } : {}),
    ...(idempotencyKey ? { idempotencyKey } : {}),
    category,
    tags,
    summary,
    readingMinutes: estimateReadingMinutes(body),
    content: body,
  };
}

function serializeYamlScalar(value: string): string {
  const needsQuotes =
    value === "" ||
    value.trim() !== value ||
    /[:#"'\\\n\r\[\]{},&*!|>%@`]/.test(value) ||
    /^(true|false|null|~|\d+(\.\d+)?)$/i.test(value);

  return needsQuotes ? JSON.stringify(value) : value;
}

/**
 * 将文章头信息与 Markdown 正文序列化为干净、标准的 .md 纯文本。
 * 仅写入存在值的可选扩展字段，保持文件简洁易读。
 */
export function serializeMarkdownPost(
  frontmatter: PostFrontmatter,
  content: string,
): string {
  const lines: string[] = ["---"];
  lines.push(`title: ${serializeYamlScalar(frontmatter.title.trim())}`);
  lines.push(`date: ${serializeYamlScalar(frontmatter.date.trim())}`);
  if (frontmatter.updatedAt?.trim()) {
    lines.push(
      `updatedAt: ${serializeYamlScalar(frontmatter.updatedAt.trim())}`,
    );
  }
  if (frontmatter.eventDate?.trim()) {
    lines.push(
      `eventDate: ${serializeYamlScalar(frontmatter.eventDate.trim())}`,
    );
  }
  if (frontmatter.eventFuzzyDate?.trim()) {
    lines.push(
      `eventFuzzyDate: ${serializeYamlScalar(frontmatter.eventFuzzyDate.trim())}`,
    );
  }
  if (frontmatter.toldDate?.trim()) {
    lines.push(
      `toldDate: ${serializeYamlScalar(frontmatter.toldDate.trim())}`,
    );
  }
  if (frontmatter.source?.trim()) {
    lines.push(`source: ${serializeYamlScalar(frontmatter.source.trim())}`);
  }
  if (frontmatter.starred) {
    lines.push("starred: true");
  }
  if (frontmatter.idempotencyKey?.trim()) {
    lines.push(
      `idempotencyKey: ${serializeYamlScalar(frontmatter.idempotencyKey.trim())}`,
    );
  }
  lines.push(
    `category: ${serializeYamlScalar(frontmatter.category.trim() || "未分类")}`,
  );

  const cleanTags = frontmatter.tags.map((t) => t.trim()).filter(Boolean);
  if (cleanTags.length === 0) {
    lines.push("tags: []");
  } else {
    lines.push(
      `tags: [${cleanTags.map((t) => serializeYamlScalar(t)).join(", ")}]`,
    );
  }

  lines.push(`summary: ${serializeYamlScalar(frontmatter.summary.trim())}`);
  lines.push("---");

  const normalizedBody = content.replace(/\r\n/g, "\n").replace(/^\n+/, "");
  const trailingBody =
    normalizedBody.endsWith("\n") || normalizedBody === ""
      ? normalizedBody
      : `${normalizedBody}\n`;

  return `${lines.join("\n")}\n\n${trailingBody}`;
}

/**
 * 对文章列表按时间轴日期降序排列（日期相同按 slug 降序）。
 */
export function sortPostSummaries<T extends PostSummary>(
  posts: readonly T[],
): T[] {
  return [...posts].sort((a, b) => {
    const timeA = getPostTimelineInfo(a).sortDate;
    const timeB = getPostTimelineInfo(b).sortDate;
    const dateCompare = timeB.localeCompare(timeA);
    if (dateCompare !== 0) return dateCompare;
    return b.slug.localeCompare(a.slug);
  });
}
