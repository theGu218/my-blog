import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/server";
import {
  DEFAULT_MCP_SCOPE,
  createAuthorizationCode,
  getMcpTokenVersion,
  getOAuthSigningSecret,
  resolveAuthorizedClient,
} from "@/lib/oauth/tokens";

export const dynamic = "force-dynamic";

/**
 * 处理站长在授权确认页点击「确认授权」或「拒绝」的表单提交。
 */
export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "未验证站长身份" }, { status: 401 });
  }

  const secret = getOAuthSigningSecret();
  if (!secret || secret.length < 16) {
    return NextResponse.json({ error: "OAuth 密钥未配置" }, { status: 500 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "无法解析表单数据" }, { status: 400 });
  }

  const decision = String(formData.get("decision") ?? "");
  const clientId = String(formData.get("client_id") ?? "").trim();
  const redirectUri = String(formData.get("redirect_uri") ?? "").trim();
  const state = String(formData.get("state") ?? "");
  const codeChallenge = String(formData.get("code_challenge") ?? "").trim();
  const codeChallengeMethod = String(
    formData.get("code_challenge_method") ?? "",
  ).trim();
  const resource = String(formData.get("resource") ?? "").trim() || undefined;
  const scope =
    String(formData.get("scope") ?? "").trim() || DEFAULT_MCP_SCOPE;

  const client = resolveAuthorizedClient(clientId, redirectUri, secret);
  if (!client || !codeChallenge || codeChallengeMethod !== "S256") {
    return NextResponse.json(
      { error: "授权参数无效或回调地址不受信任" },
      { status: 400 },
    );
  }

  const target = new URL(redirectUri);

  if (decision !== "approve") {
    target.searchParams.set("error", "access_denied");
    target.searchParams.set("error_description", "站长已拒绝本次授权请求");
    if (state) target.searchParams.set("state", state);
    return NextResponse.redirect(target, 303);
  }

  const code = createAuthorizationCode(
    {
      sub: session.login,
      clientId,
      redirectUri,
      codeChallenge,
      resource,
      scope,
      ver: getMcpTokenVersion(),
    },
    secret,
  );

  target.searchParams.set("code", code);
  if (state) target.searchParams.set("state", state);
  return NextResponse.redirect(target, 303);
}
