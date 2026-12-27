import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getOwnerSession } from "@/lib/auth/server";
import { DEFAULT_SITE_PROFILE, getContentRepository } from "@/lib/content";
import {
  DEFAULT_MCP_SCOPE,
  getOAuthSigningSecret,
  resolveAuthorizedClient,
} from "@/lib/oauth/tokens";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "授权 ChatGPT 访问",
};

interface AuthorizePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function first(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

export default async function OAuthAuthorizePage({
  searchParams,
}: AuthorizePageProps) {
  const [session, sp] = await Promise.all([getOwnerSession(), searchParams]);

  const responseType = first(sp.response_type);
  const clientId = first(sp.client_id).trim();
  const redirectUri = first(sp.redirect_uri).trim();
  const state = first(sp.state);
  const codeChallenge = first(sp.code_challenge).trim();
  const codeChallengeMethod = first(sp.code_challenge_method).trim();
  const resource = first(sp.resource).trim();
  const scope = first(sp.scope).trim() || DEFAULT_MCP_SCOPE;

  const secret = getOAuthSigningSecret();
  const client =
    responseType === "code" && codeChallenge && codeChallengeMethod === "S256"
      ? resolveAuthorizedClient(clientId, redirectUri, secret)
      : null;

  if (!client) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="space-y-4 rounded-xl border border-border bg-surface p-7 text-center">
          <h1 className="font-serif text-xl font-semibold text-foreground">
            授权请求无效
          </h1>
          <p className="text-xs leading-6 text-muted">
            回调地址不在允许白名单内，或缺少必要的 OAuth 2.1（PKCE S256）参数。
          </p>
          <Link
            href="/"
            className="inline-block rounded-md border border-border px-4 py-2 text-xs text-foreground hover:border-accent"
          >
            返回首页
          </Link>
        </div>
      </div>
    );
  }

  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  try {
    siteTitle = (await getContentRepository().getProfile()).siteTitle || siteTitle;
  } catch {
    // 回退默认站点名
  }

  const sandboxPrefix = (
    process.env.MCP_CONTENT_PREFIX ||
    process.env.CONTENT_PATH_PREFIX ||
    ""
  ).trim();

  // 尚未登录为站长：先走现有 GitHub 一键登录并自动回到本授权页
  if (!session) {
    const returnParams = new URLSearchParams();
    returnParams.set("response_type", responseType);
    returnParams.set("client_id", clientId);
    returnParams.set("redirect_uri", redirectUri);
    if (state) returnParams.set("state", state);
    returnParams.set("code_challenge", codeChallenge);
    returnParams.set("code_challenge_method", codeChallengeMethod);
    if (resource) returnParams.set("resource", resource);
    if (scope) returnParams.set("scope", scope);

    const nextUrl = `/oauth/authorize?${returnParams.toString()}`;
    const loginHref = `/api/auth/login?next=${encodeURIComponent(nextUrl)}`;

    return (
      <div className="mx-auto max-w-md py-10">
        <div className="space-y-5 rounded-xl border border-border bg-surface p-7 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-subtle text-accent">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-serif text-xl font-semibold text-foreground">
              验证站长身份以授权「{client.clientName}」
            </h1>
            <p className="text-xs leading-6 text-muted">
              为了保护「{siteTitle}」的私人手记，请先使用你本人的 GitHub 账号验证身份。
            </p>
          </div>
          <a
            href={loginHref}
            className="flex w-full items-center justify-center rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
          >
            使用 GitHub 验证站长身份
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="space-y-6 rounded-xl border border-border bg-surface p-7">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-serif text-xl font-semibold text-foreground">
            授权「{client.clientName}」连接 {siteTitle}
          </h1>
          <p className="text-xs text-muted">
            已验证站长：<code className="font-mono text-foreground">{session.login}</code>
          </p>
        </div>

        {sandboxPrefix && (
          <div className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-2.5 text-xs text-accent">
            当前处于<strong>隔离沙盒模式</strong>（目录：<code className="font-mono">{sandboxPrefix}</code>），不会触碰你的正式手记。
          </div>
        )}

        <div className="space-y-2.5 rounded-lg border border-border bg-background/60 p-4 text-xs leading-6">
          <p className="font-medium text-foreground">本次授权允许的最小权限：</p>
          <ul className="space-y-1 text-muted">
            <li>✓ 检索与阅读你的公开、私密与草稿札记</li>
            <li>✓ 在你确认后新建草稿（draft）或私密手记（private）</li>
            <li className="text-foreground/80">
              ✕ <strong>不可</strong>公开发布、<strong>不可</strong>删除、<strong>不可</strong>覆盖已有同名文章
            </li>
          </ul>
        </div>

        <form method="post" action="/api/oauth/authorize" className="space-y-3">
          <input type="hidden" name="client_id" value={clientId} />
          <input type="hidden" name="redirect_uri" value={redirectUri} />
          <input type="hidden" name="state" value={state} />
          <input type="hidden" name="code_challenge" value={codeChallenge} />
          <input
            type="hidden"
            name="code_challenge_method"
            value={codeChallengeMethod}
          />
          <input type="hidden" name="resource" value={resource} />
          <input type="hidden" name="scope" value={scope} />

          <button
            type="submit"
            name="decision"
            value="approve"
            className="w-full rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90 cursor-pointer"
          >
            确认授权给 {client.clientName}
          </button>
          <button
            type="submit"
            name="decision"
            value="deny"
            className="w-full rounded-lg border border-border px-4 py-2 text-xs text-muted transition-colors hover:text-foreground cursor-pointer"
          >
            拒绝
          </button>
        </form>
      </div>
    </div>
  );
}
