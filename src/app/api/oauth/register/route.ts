import { NextResponse } from "next/server";
import {
  createRegisteredClientId,
  getOAuthSigningSecret,
} from "@/lib/oauth/tokens";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * RFC 7591 无状态动态客户端注册（仅允许 ChatGPT / OpenAI 官方回调域）。
 */
export async function POST(request: Request) {
  const secret = getOAuthSigningSecret();
  if (!secret || secret.length < 16) {
    return NextResponse.json(
      { error: "server_error", error_description: "服务端 OAuth 密钥未配置" },
      { status: 500, headers: CORS_HEADERS },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "invalid_client_metadata", error_description: "请求体不是合法 JSON" },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  const clientName =
    typeof body.client_name === "string" ? body.client_name.trim() : "ChatGPT";
  const redirectUris = Array.isArray(body.redirect_uris)
    ? body.redirect_uris.filter((u): u is string => typeof u === "string")
    : [];

  if (redirectUris.length === 0) {
    return NextResponse.json(
      {
        error: "invalid_redirect_uri",
        error_description: "必须提供至少一个合法的 redirect_uris",
      },
      { status: 400, headers: CORS_HEADERS },
    );
  }

  try {
    const clientId = createRegisteredClientId(clientName, redirectUris, secret);
    return NextResponse.json(
      {
        client_id: clientId,
        client_name: clientName || "ChatGPT",
        redirect_uris: redirectUris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
      {
        status: 201,
        headers: {
          ...CORS_HEADERS,
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "invalid_redirect_uri",
        error_description:
          err instanceof Error ? err.message : "回调地址不在允许白名单内",
      },
      { status: 400, headers: CORS_HEADERS },
    );
  }
}
