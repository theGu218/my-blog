import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  getAllowedVisibilities,
  verifySessionToken,
  type OwnerSession,
} from "./session.ts";
import type { PostVisibility } from "../content/types.ts";

export interface AuthConfigStatus {
  ready: boolean;
  missingKeys: string[];
}

/**
 * 检查 GitHub OAuth 与会话密钥是否已配置齐全（绝不返回任何密钥值）。
 */
export function getAuthConfigStatus(): AuthConfigStatus {
  const required = [
    "GITHUB_CLIENT_ID",
    "GITHUB_CLIENT_SECRET",
    "ADMIN_GITHUB_LOGIN",
    "SESSION_SECRET",
  ] as const;

  const missingKeys: string[] = [];
  for (const key of required) {
    const val = (process.env[key] ?? "").trim();
    if (!val || (key === "SESSION_SECRET" && val.length < 16)) {
      missingKeys.push(key);
    }
  }

  return {
    ready: missingKeys.length === 0,
    missingKeys,
  };
}

/**
 * 在服务端安全读取当前访问者的主人登录会话。
 * 未登录、密钥未配置、Cookie 被篡改或处于静态预渲染上下文时均安全返回 null。
 */
export async function getOwnerSession(): Promise<OwnerSession | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(
      rawToken,
      process.env.SESSION_SECRET,
      process.env.ADMIN_GITHUB_LOGIN,
    );
  } catch {
    return null;
  }
}

/**
 * 便捷方法：返回当前请求是否为主人，以及允许访问的文章可见范围。
 */
export async function getViewerContext(): Promise<{
  session: OwnerSession | null;
  isOwner: boolean;
  allowedVisibilities: readonly PostVisibility[];
}> {
  const session = await getOwnerSession();
  return {
    session,
    isOwner: session !== null,
    allowedVisibilities: getAllowedVisibilities(session),
  };
}

/**
 * 根据配置或当前请求推算站点基准地址（用于拼接 OAuth 回调地址）。
 */
export function resolveSiteOrigin(requestUrl: string): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return new URL(requestUrl).origin;
}
