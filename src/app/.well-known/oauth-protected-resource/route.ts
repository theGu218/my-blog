import { NextResponse } from "next/server";
import { resolveSiteOrigin } from "@/lib/auth/server";
import { MCP_SCOPES } from "@/lib/oauth/tokens";

export const dynamic = "force-dynamic";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * RFC 9728：OAuth 受保护资源元数据（告知 ChatGPT 授权服务器位置与所需权限范围）。
 */
export async function GET(request: Request) {
  const origin = resolveSiteOrigin(request.url);
  return NextResponse.json(
    {
      resource: `${origin}/api/mcp`,
      authorization_servers: [origin],
      scopes_supported: [...MCP_SCOPES],
      bearer_methods_supported: ["header"],
    },
    {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "no-store",
      },
    },
  );
}
