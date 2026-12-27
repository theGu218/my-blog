import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  DEFAULT_MCP_SCOPE,
  createAccessToken,
  createAuthorizationCode,
  createRefreshToken,
  createRegisteredClientId,
  isAllowedOAuthRedirectUri,
  resolveAuthorizedClient,
  verifyAccessToken,
  verifyAuthorizationCode,
  verifyPkceS256,
  verifyRefreshToken,
} from "../tokens.ts";

const SECRET = "oauth-test-secret-0123456789abcdef";

describe("无状态 OAuth 2.1 令牌、白名单与 PKCE 校验", () => {
  it("应仅放行 ChatGPT/OpenAI 官方 HTTPS 回调域并拦截任意钓鱼域名", () => {
    assert.equal(
      isAllowedOAuthRedirectUri(
        "https://chatgpt.com/connector_platform_oauth_redirect",
        false,
      ),
      true,
    );
    assert.equal(
      isAllowedOAuthRedirectUri("https://platform.openai.com/callback", false),
      true,
    );
    assert.equal(
      isAllowedOAuthRedirectUri("https://evil.example.com/steal", false),
      false,
    );
    assert.equal(
      isAllowedOAuthRedirectUri("http://chatgpt.com/insecure", false),
      false,
    );
    assert.equal(
      isAllowedOAuthRedirectUri("http://127.0.0.1:9999/cb", false),
      false,
    );
    assert.equal(
      isAllowedOAuthRedirectUri("http://127.0.0.1:9999/cb", true),
      true,
    );
  });

  it("动态客户端注册、PKCE S256、授权码与访问令牌全链路应正确校验与吊销", () => {
    const redirectUri = "https://chatgpt.com/connector_platform_oauth_redirect";
    const clientId = createRegisteredClientId(
      "ChatGPT",
      [redirectUri],
      SECRET,
      false,
    );

    assert.ok(resolveAuthorizedClient(clientId, redirectUri, SECRET, false));
    assert.equal(
      resolveAuthorizedClient(clientId, "https://chatgpt.com/other", SECRET, false),
      null,
    );

    const verifier = crypto.randomBytes(32).toString("base64url");
    const challenge = crypto
      .createHash("sha256")
      .update(verifier)
      .digest("base64url");

    assert.equal(verifyPkceS256(verifier, challenge), true);
    assert.equal(verifyPkceS256("wrong-verifier-".repeat(4), challenge), false);

    const now = 1_700_000_000_000;
    const code = createAuthorizationCode(
      {
        sub: "theGu218",
        clientId,
        redirectUri,
        codeChallenge: challenge,
        resource: "https://myblog-kappa-two.vercel.app/api/mcp",
        scope: DEFAULT_MCP_SCOPE,
        ver: "1",
      },
      SECRET,
      300,
      now,
    );

    assert.ok(verifyAuthorizationCode(code, SECRET, "theGu218", "1", now + 1000));
    assert.equal(
      verifyAuthorizationCode(code, SECRET, "theGu218", "1", now + 301_000),
      null,
    );
    assert.equal(
      verifyAuthorizationCode(code, SECRET, "otherUser", "1", now + 1000),
      null,
    );

    const at = createAccessToken(
      {
        sub: "theGu218",
        clientId,
        resource: "https://myblog-kappa-two.vercel.app/api/mcp",
        scope: DEFAULT_MCP_SCOPE,
        ver: "1",
      },
      SECRET,
      3600,
      now,
    );
    const rt = createRefreshToken(
      {
        sub: "theGu218",
        clientId,
        resource: "https://myblog-kappa-two.vercel.app/api/mcp",
        scope: DEFAULT_MCP_SCOPE,
        ver: "1",
      },
      SECRET,
      86400,
      now,
    );

    assert.ok(
      verifyAccessToken(
        at,
        SECRET,
        "theGu218",
        "1",
        "https://myblog-kappa-two.vercel.app",
        now + 1000,
      ),
    );
    // 站长升级 MCP_TOKEN_VERSION=2 后旧令牌立刻全部吊销
    assert.equal(
      verifyAccessToken(
        at,
        SECRET,
        "theGu218",
        "2",
        "https://myblog-kappa-two.vercel.app",
        now + 1000,
      ),
      null,
    );
    assert.equal(verifyRefreshToken(rt, SECRET, "theGu218", "2", now + 1000), null);
    assert.ok(verifyRefreshToken(rt, SECRET, "theGu218", "1", now + 1000));

    // 不同 origin 的 resource 令牌不可混用
    assert.equal(
      verifyAccessToken(
        at,
        SECRET,
        "theGu218",
        "1",
        "https://another-site.vercel.app",
        now + 1000,
      ),
      null,
    );
  });
});
