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

  const safeStem = rawStem
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "")
    .slice(0, 40) || "image";

  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const folder = datePrefix && /^\d{4}-\d{2}$/.test(datePrefix)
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
 * 即使手动放入缺少部分头信息的 .md 文件，也会安全补全默认值，保证 10 年可读。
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
  const category = getString("category") || "未分类";
  const tags = getTags();
  const summary = getString("summary") || extractFallbackSummary(body);

  return {
    slug: validSlug,
    visibility,
    title,
    date,
    ...(updatedAt ? { updatedAt } : {}),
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
  const trailingBody = normalizedBody.endsWith("\n") || normalizedBody === ""
    ? normalizedBody
    : `${normalizedBody}\n`;

  return `${lines.join("\n")}\n\n${trailingBody}`;
}

/**
 * 对文章列表按日期降序排列（日期相同按 slug 降序）。
 */
export function sortPostSummaries(posts: PostSummary[]): PostSummary[] {
  return [...posts].sort((a, b) => {
    const dateCompare = b.date.localeCompare(a.date);
    if (dateCompare !== 0) return dateCompare;
    return b.slug.localeCompare(a.slug);
  });
}
