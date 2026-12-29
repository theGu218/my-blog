import { NextResponse } from "next/server";
import { resolveSiteOrigin } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";
import { invalidatePostsCache } from "@/lib/content/cached-read";
import { getMcpSandboxPrefix } from "@/lib/mcp/config";
import { handleMcpJsonRpc, type JsonRpcRequest } from "@/lib/mcp/server";
import {
  DEFAULT_MCP_SCOPE,
  getMcpTokenVersion,
  getOAuthSigningSecret,
  verifyAccessToken,
} from "@/lib/oauth/tokens";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, MCP-Protocol-Version, Mcp-Session-Id",
};

function buildUnauthorizedResponse(origin: string) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: null,
      error: {
        code: -32001,
        message: "需要站长 OAuth 授权后才可访问格物札记 MCP 接口。",
      },
    },
    {
      status: 401,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "private, no-store",
        "WWW-Authenticate": `Bearer realm="gewu-zhaji", resource_metadata="${origin}/.well-known/oauth-protected-resource", scope="${DEFAULT_MCP_SCOPE}"`,
      },
    },
  );
}

function authenticateMcpRequest(request: Request, origin: string) {
  const authHeader = request.headers.get("authorization") ?? "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;

  return verifyAccessToken(
    match[1].trim(),
    getOAuthSigningSecret(),
    process.env.ADMIN_GITHUB_LOGIN,
    getMcpTokenVersion(),
    origin,
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/mcp：
 * - 未授权时返回标准 401 + WWW-Authenticate，供 ChatGPT 触发 OAuth 发现流程；
 * - 已授权时返回 405（本服务端采用无状态 Streamable HTTP POST 响应，不维持长连接 SSE）。
 */
export async function GET(request: Request) {
  const origin = resolveSiteOrigin(request.url);
  const token = authenticateMcpRequest(request, origin);
  if (!token) {
    return buildUnauthorizedResponse(origin);
  }
  return new NextResponse(null, {
    status: 405,
    headers: {
      ...CORS_HEADERS,
      Allow: "POST, OPTIONS",
    },
  });
}

export async function DELETE(request: Request) {
  const origin = resolveSiteOrigin(request.url);
  const token = authenticateMcpRequest(request, origin);
  if (!token) {
    return buildUnauthorizedResponse(origin);
  }
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Streamable HTTP MCP 端点（POST /api/mcp）：
 * 强制验证站长 OAuth Bearer Token 后调用博客共用内容管理逻辑。
 */
export async function POST(request: Request) {
  const origin = resolveSiteOrigin(request.url);
  const token = authenticateMcpRequest(request, origin);
  if (!token) {
    return buildUnauthorizedResponse(origin);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "JSON 解析失败" },
      },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const sandboxPrefix = getMcpSandboxPrefix();
  const repo = getContentRepository({ pathPrefix: sandboxPrefix });

  const ctx = {
    repo,
    siteOrigin: origin,
    ownerLogin: token.sub,
    sandboxPrefix,
  };

  const maybeInvalidateCache = (req: unknown) => {
    if (sandboxPrefix || !req || typeof req !== "object") return;
    const obj = req as { method?: unknown; params?: { name?: unknown } };
    if (
      obj.method === "tools/call" &&
      typeof obj.params?.name === "string" &&
      /create|update|save|delete/i.test(obj.params.name)
    ) {
      invalidatePostsCache();
    }
  };

  // 支持单条请求与 JSON-RPC 批处理
  if (Array.isArray(body)) {
    const responses = [];
    for (const item of body) {
      const res = await handleMcpJsonRpc(item as JsonRpcRequest, ctx);
      maybeInvalidateCache(item);
      if (res !== null) responses.push(res);
    }
    if (responses.length === 0) {
      return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
    }
    return NextResponse.json(responses, {
      status: 200,
      headers: { ...CORS_HEADERS, "Cache-Control": "private, no-store" },
    });
  }

  const response = await handleMcpJsonRpc(body as JsonRpcRequest, ctx);
  maybeInvalidateCache(body);
  if (response === null) {
    return new NextResponse(null, { status: 202, headers: CORS_HEADERS });
  }

  return NextResponse.json(response, {
    status: 200,
    headers: { ...CORS_HEADERS, "Cache-Control": "private, no-store" },
  });
}
