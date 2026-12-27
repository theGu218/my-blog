import crypto from "node:crypto";
import { isExpectedOwner } from "../auth/session.ts";

export const MCP_SCOPES = ["blog:read", "blog:write_private"] as const;
export const DEFAULT_MCP_SCOPE = MCP_SCOPES.join(" ");

export const OAUTH_CODE_TTL_SECONDS = 5 * 60; // 5 分钟
export const OAUTH_ACCESS_TOKEN_TTL_SECONDS = 60 * 60; // 1 小时
export const OAUTH_REFRESH_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 天

export interface RegisteredClientPayload {
  name: string;
  redirectUris: string[];
  iat: number;
}

export interface AuthCodePayload {
  typ: "code";
  sub: string;
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  resource?: string;
  scope: string;
  ver: string;
  exp: number;
}

export interface McpTokenPayload {
  typ: "at" | "rt";
  sub: string;
  clientId: string;
  resource?: string;
  scope: string;
  ver: string;
  exp: number;
}

function hmacSign(data: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function encodeSigned<T>(prefix: string, payload: T, secret: string): string {
  if (!secret || secret.length < 16) {
    throw new Error("OAuth 签名密钥未配置或长度不足 16 位。");
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = hmacSign(`${prefix}.${encoded}`, secret);
  return `${prefix}_${encoded}.${sig}`;
}

function decodeSigned<T>(
  prefix: string,
  token: string | undefined | null,
  secret: string | undefined | null,
): T | null {
  if (!token || !secret || secret.length < 16) return null;
  const fullPrefix = `${prefix}_`;
  if (!token.startsWith(fullPrefix)) return null;

  const rest = token.slice(fullPrefix.length);
  const dotIdx = rest.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== rest.lastIndexOf(".")) return null;

  const encoded = rest.slice(0, dotIdx);
  const providedSig = rest.slice(dotIdx + 1);
  if (!encoded || !providedSig) return null;

  const expectedSig = hmacSign(`${prefix}.${encoded}`, secret);
  if (!safeEqual(providedSig, expectedSig)) return null;

  try {
    return JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as T;
  } catch {
    return null;
  }
}

/**
 * 读取 OAuth 签名密钥（优先 MCP_OAUTH_SECRET，否则复用 SESSION_SECRET）。
 */
export function getOAuthSigningSecret(): string {
  return (
    process.env.MCP_OAUTH_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    ""
  );
}

/**
 * 读取令牌版本号；在 Vercel 修改 MCP_TOKEN_VERSION 可一键吊销全部已签发令牌。
 */
export function getMcpTokenVersion(): string {
  return process.env.MCP_TOKEN_VERSION?.trim() || "1";
}

/**
 * 严格白名单校验 OAuth 回调地址：
 * 生产环境仅放行 ChatGPT / OpenAI 官方 HTTPS 域名，防止开放重定向窃取授权码。
 */
export function isAllowedOAuthRedirectUri(
  rawUri: string,
  allowLocalhost = process.env.NODE_ENV !== "production",
): boolean {
  try {
    const url = new URL(rawUri);
    const host = url.hostname.toLowerCase();

    if (
      url.protocol === "https:" &&
      (host === "chatgpt.com" ||
        host.endsWith(".chatgpt.com") ||
        host === "openai.com" ||
        host.endsWith(".openai.com"))
    ) {
      return true;
    }

    if (
      allowLocalhost &&
      url.protocol === "http:" &&
      (host === "localhost" || host === "127.0.0.1")
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * 动态客户端注册（RFC 7591）：签发无状态自包含 client_id。
 */
export function createRegisteredClientId(
  clientName: string,
  redirectUris: string[],
  secret: string,
  allowLocalhost = process.env.NODE_ENV !== "production",
  nowMs = Date.now(),
): string {
  if (!Array.isArray(redirectUris) || redirectUris.length === 0) {
    throw new Error("redirect_uris 不能为空。");
  }
  const cleanUris = redirectUris.map((u) => u.trim()).filter(Boolean);
  for (const uri of cleanUris) {
    if (!isAllowedOAuthRedirectUri(uri, allowLocalhost)) {
      throw new Error(`不允许的回调地址：${uri}`);
    }
  }
  const payload: RegisteredClientPayload = {
    name: clientName.trim().slice(0, 80) || "ChatGPT",
    redirectUris: cleanUris.slice(0, 10),
    iat: nowMs,
  };
  return encodeSigned("gw_cli", payload, secret);
}

/**
 * 校验 client_id 与 redirect_uri：
 * 1. 支持本站动态注册签发的 gw_cli_...；
 * 2. 兼容 OpenAI / ChatGPT 的 HTTPS URL 形式 Client ID（CIMD），同时仍严格校验回调白名单。
 */
export function resolveAuthorizedClient(
  clientId: string,
  redirectUri: string,
  secret: string,
  allowLocalhost = process.env.NODE_ENV !== "production",
): { clientName: string } | null {
  if (!clientId || !redirectUri) return null;
  if (!isAllowedOAuthRedirectUri(redirectUri, allowLocalhost)) return null;

  const registered = decodeSigned<RegisteredClientPayload>(
    "gw_cli",
    clientId,
    secret,
  );
  if (registered) {
    if (!registered.redirectUris.includes(redirectUri)) return null;
    return { clientName: registered.name || "ChatGPT" };
  }

  // 兼容基于 URL 的公开客户端标识（如 ChatGPT CIMD）
  if (isAllowedOAuthRedirectUri(clientId, allowLocalhost)) {
    return { clientName: "ChatGPT" };
  }

  return null;
}

/**
 * 校验 PKCE S256（OAuth 2.1 强制要求）。
 */
export function verifyPkceS256(
  codeVerifier: string | undefined | null,
  codeChallenge: string | undefined | null,
): boolean {
  if (!codeVerifier || !codeChallenge) return false;
  if (codeVerifier.length < 43 || codeVerifier.length > 128) return false;
  const computed = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return safeEqual(computed, codeChallenge);
}

export function createAuthorizationCode(
  params: Omit<AuthCodePayload, "typ" | "exp">,
  secret: string,
  ttlSeconds = OAUTH_CODE_TTL_SECONDS,
  nowMs = Date.now(),
): string {
  const payload: AuthCodePayload = {
    typ: "code",
    ...params,
    exp: nowMs + ttlSeconds * 1000,
  };
  return encodeSigned("gw_code", payload, secret);
}

export function verifyAuthorizationCode(
  code: string | undefined | null,
  secret: string | undefined | null,
  expectedOwnerLogin: string | undefined | null,
  expectedVersion: string,
  nowMs = Date.now(),
): AuthCodePayload | null {
  const payload = decodeSigned<AuthCodePayload>("gw_code", code, secret);
  if (!payload || payload.typ !== "code") return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowMs) return null;
  if (payload.ver !== expectedVersion) return null;
  if (!isExpectedOwner(payload.sub, expectedOwnerLogin)) return null;
  return payload;
}

export function createAccessToken(
  params: Omit<McpTokenPayload, "typ" | "exp">,
  secret: string,
  ttlSeconds = OAUTH_ACCESS_TOKEN_TTL_SECONDS,
  nowMs = Date.now(),
): string {
  return encodeSigned<McpTokenPayload>(
    "gw_at",
    { typ: "at", ...params, exp: nowMs + ttlSeconds * 1000 },
    secret,
  );
}

export function createRefreshToken(
  params: Omit<McpTokenPayload, "typ" | "exp">,
  secret: string,
  ttlSeconds = OAUTH_REFRESH_TOKEN_TTL_SECONDS,
  nowMs = Date.now(),
): string {
  return encodeSigned<McpTokenPayload>(
    "gw_rt",
    { typ: "rt", ...params, exp: nowMs + ttlSeconds * 1000 },
    secret,
  );
}

export function verifyAccessToken(
  token: string | undefined | null,
  secret: string | undefined | null,
  expectedOwnerLogin: string | undefined | null,
  expectedVersion: string,
  expectedOrigin?: string,
  nowMs = Date.now(),
): McpTokenPayload | null {
  const payload = decodeSigned<McpTokenPayload>("gw_at", token, secret);
  if (!payload || payload.typ !== "at") return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowMs) return null;
  if (payload.ver !== expectedVersion) return null;
  if (!isExpectedOwner(payload.sub, expectedOwnerLogin)) return null;

  if (expectedOrigin && payload.resource) {
    try {
      const tokenOrigin = new URL(payload.resource).origin;
      const serverOrigin = new URL(expectedOrigin).origin;
      if (tokenOrigin !== serverOrigin) return null;
    } catch {
      return null;
    }
  }

  return payload;
}

export function verifyRefreshToken(
  token: string | undefined | null,
  secret: string | undefined | null,
  expectedOwnerLogin: string | undefined | null,
  expectedVersion: string,
  nowMs = Date.now(),
): McpTokenPayload | null {
  const payload = decodeSigned<McpTokenPayload>("gw_rt", token, secret);
  if (!payload || payload.typ !== "rt") return null;
  if (typeof payload.exp !== "number" || payload.exp <= nowMs) return null;
  if (payload.ver !== expectedVersion) return null;
  if (!isExpectedOwner(payload.sub, expectedOwnerLogin)) return null;
  return payload;
}
