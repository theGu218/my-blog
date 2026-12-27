import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  VIEW_MODE_COOKIE_NAME,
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
 * 返回当前页面的浏览视角：
 * - isAuthenticatedOwner：是否已登录为站长本人（决定能否切换视角/进入后台）
 * - isVisitorPreview：站长是否正在预览「游客视角」
 * - isOwner：当前前台是否按主人视角渲染（预览游客视角时为 false）
 * - allowedVisibilities：当前页面允许展示的文章范围
 */
export async function getViewerContext(): Promise<{
  session: OwnerSession | null;
  isAuthenticatedOwner: boolean;
  isVisitorPreview: boolean;
  isOwner: boolean;
  allowedVisibilities: readonly PostVisibility[];
}> {
  const session = await getOwnerSession();
  const isAuthenticatedOwner = session !== null;

  let isVisitorPreview = false;
  if (isAuthenticatedOwner) {
    try {
      const cookieStore = await cookies();
      isVisitorPreview =
        cookieStore.get(VIEW_MODE_COOKIE_NAME)?.value === "visitor";
    } catch {
      isVisitorPreview = false;
    }
  }

  const isOwner = isAuthenticatedOwner && !isVisitorPreview;

  return {
    session,
    isAuthenticatedOwner,
    isVisitorPreview,
    isOwner,
    allowedVisibilities: getAllowedVisibilities(isOwner ? session : null),
  };
}

/**
 * 根据配置或当前请求推算站点基准地址（用于拼接 OAuth 回调地址与元数据）。
 * 在 Vercel Preview 预览部署中优先使用当前请求的实际预览域名，避免串到正式域名。
 */
export function resolveSiteOrigin(requestUrl: string): string {
  const reqOrigin = new URL(requestUrl).origin;
  if (process.env.VERCEL_ENV === "preview") {
    return reqOrigin;
  }
  const configured = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return reqOrigin;
}
