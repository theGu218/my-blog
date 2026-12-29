import crypto from "node:crypto";
import type {
  CreateMomentInput,
  MomentItem,
  MomentVisibility,
} from "./types.ts";

function sanitizeMomentText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\r\n/g, "\n").trim().slice(0, maxLen);
}

function sanitizeMomentImageUrl(
  raw: unknown,
  visibility: MomentVisibility,
): string {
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

  // 私密浮光允许引用私密图片库；公开浮光禁止引用私密图防访客裂图或探测
  if (
    visibility === "private" &&
    (/^(?:\.\.\/|\.\/|\/)*images\/private\/.+/.test(trimmed) ||
      trimmed.startsWith("/api/images/private/"))
  ) {
    return trimmed.slice(0, 500);
  }

  return "";
}

function formatBeijingTimestamp(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const pick = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

function parseTagsInput(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .slice(0, 8)
      .map((t) => sanitizeMomentText(t, 24).replace(/^#+/, ""))
      .filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .split(/[,，\s]+/)
      .slice(0, 8)
      .map((t) => sanitizeMomentText(t, 24).replace(/^#+/, ""))
      .filter(Boolean);
  }
  return [];
}

/**
 * 清洗并按时间倒序规范化浮光短动态列表（content/moments.json）。
 */
export function normalizeMomentsList(raw: unknown): MomentItem[] {
  const list = Array.isArray(raw)
    ? raw
    : raw &&
        typeof raw === "object" &&
        Array.isArray((raw as { moments?: unknown }).moments)
      ? ((raw as { moments: unknown[] }).moments)
      : [];

  const normalized: MomentItem[] = [];

  for (let i = 0; i < Math.min(list.length, 500); i++) {
    const item = list[i];
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;

    const content = sanitizeMomentText(rec.content, 1500);
    if (!content) continue;

    const visibility: MomentVisibility =
      rec.visibility === "private" ? "private" : "public";

    const rawId = sanitizeMomentText(rec.id, 64).replace(
      /[^a-zA-Z0-9_-]/g,
      "",
    );
    const id = rawId || `moment-${i + 1}`;

    const createdAt =
      sanitizeMomentText(rec.createdAt, 32) || "2026-01-01 00:00";
    const location = sanitizeMomentText(rec.location, 40);
    const tags = parseTagsInput(rec.tags);
    const images = Array.isArray(rec.images)
      ? rec.images
          .slice(0, 6)
          .map((u) => sanitizeMomentImageUrl(u, visibility))
          .filter(Boolean)
      : [];

    normalized.push({
      id,
      content,
      createdAt,
      visibility,
      ...(images.length > 0 ? { images } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(location ? { location } : {}),
    });
  }

  return normalized.sort((a, b) => {
    const cmp = b.createdAt.localeCompare(a.createdAt);
    if (cmp !== 0) return cmp;
    return b.id.localeCompare(a.id);
  });
}

/**
 * 构建一条安全合法的新浮光动态。
 */
export function buildNewMoment(input: CreateMomentInput): MomentItem {
  const content = sanitizeMomentText(input.content, 1500);
  if (!content) {
    throw new Error("浮光内容不能为空。");
  }

  const visibility: MomentVisibility =
    input.visibility === "private" ? "private" : "public";
  const createdAt =
    sanitizeMomentText(input.createdAt, 32) || formatBeijingTimestamp();
  const location = sanitizeMomentText(input.location, 40);
  const tags = parseTagsInput(input.tags);
  const images = Array.isArray(input.images)
    ? input.images
        .slice(0, 6)
        .map((u) => sanitizeMomentImageUrl(u, visibility))
        .filter(Boolean)
    : [];

  const suffix = crypto.randomBytes(3).toString("hex");
  const id = `m-${Date.now()}-${suffix}`;

  return {
    id,
    content,
    createdAt,
    visibility,
    ...(images.length > 0 ? { images } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    ...(location ? { location } : {}),
  };
}
