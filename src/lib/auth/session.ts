import crypto from "node:crypto";
import type { PostVisibility } from "../content/types.ts";

export const SESSION_COOKIE_NAME = "gewu_session";
export const OAUTH_STATE_COOKIE_NAME = "gewu_oauth_state";
export const VIEW_MODE_COOKIE_NAME = "gewu_view_mode";
export const DEFAULT_SESSION_TTL_SECONDS = 14 * 24 * 60 * 60; // 14 天

export interface OwnerSession {
  login: string;
  name?: string;
  avatarUrl?: string;
  /** 过期时间戳（毫秒） */
  exp: number;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
}

function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * 严格比对 GitHub 用户名是否为站长本人（大小写不敏感，拒绝空值）。
 */
export function isExpectedOwner(
  actualLogin: string | undefined | null,
  expectedLogin: string | undefined | null,
): boolean {
  const actual = (actualLogin ?? "").trim().toLowerCase();
  const expected = (expectedLogin ?? "").trim().toLowerCase();
  if (!actual || !expected) return false;
  return constantTimeEqual(actual, expected);
}

/**
 * 生成服务端 HMAC-SHA256 签名的会话令牌。
 */
export function createSessionToken(
  user: { login: string; name?: string; avatarUrl?: string },
  secret: string,
  ttlSeconds = DEFAULT_SESSION_TTL_SECONDS,
  nowMs = Date.now(),
): string {
  if (!secret || secret.length < 16) {
    throw new Error("SESSION_SECRET 至少需要 16 位字符。");
  }
  const payload: OwnerSession = {
    login: user.login.trim(),
    ...(user.name ? { name: user.name } : {}),
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
    exp: nowMs + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = signPayload(encoded, secret);
  return `${encoded}.${sig}`;
}

/**
 * 校验会话令牌签名、有效期与站长白名单；任何异常一律失败关闭返回 null。
 */
export function verifySessionToken(
  token: string | undefined | null,
  secret: string | undefined | null,
  expectedOwnerLogin: string | undefined | null,
  nowMs = Date.now(),
): OwnerSession | null {
  if (!token || !secret || secret.length < 16) return null;

  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex !== token.lastIndexOf(".")) return null;

  const encoded = token.slice(0, dotIndex);
  const providedSig = token.slice(dotIndex + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded, secret);
  if (!constantTimeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as Partial<OwnerSession>;

    if (
      typeof parsed.login !== "string" ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }

    if (parsed.exp <= nowMs) return null;
    if (!isExpectedOwner(parsed.login, expectedOwnerLogin)) return null;

    return {
      login: parsed.login,
      ...(typeof parsed.name === "string" ? { name: parsed.name } : {}),
      ...(typeof parsed.avatarUrl === "string"
        ? { avatarUrl: parsed.avatarUrl }
        : {}),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

/**
 * 校验 OAuth state 参数防止跨站登录伪造（CSRF）。
 */
export function verifyOAuthState(
  returnedState: string | undefined | null,
  cookieState: string | undefined | null,
): boolean {
  if (!returnedState || !cookieState) return false;
  return constantTimeEqual(returnedState, cookieState);
}

/**
 * 根据登录状态返回允许读取的文章可见范围：
 * - 未登录路人仅允许 ["public"]
 * - 已登录主人允许 ["public", "private", "draft"]
 */
export function getAllowedVisibilities(
  session: OwnerSession | null,
): readonly PostVisibility[] {
  return session ? ["public", "private", "draft"] : ["public"];
}

/**
 * 清理登录回跳路径，仅允许站内相对路径，防止开放重定向。
 */
export function sanitizeNextPath(rawNext: string | undefined | null): string {
  if (!rawNext) return "/admin";
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) return "/admin";
  return rawNext;
}
