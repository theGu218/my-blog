import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSessionToken,
  getAllowedVisibilities,
  isExpectedOwner,
  sanitizeNextPath,
  verifyOAuthState,
  verifySessionToken,
} from "../session.ts";

const TEST_SECRET = "0123456789abcdef0123456789abcdef";

describe("服务端会话令牌与单人白名单校验", () => {
  it("应正确签发并校验合法站长会话", () => {
    const now = 1_700_000_000_000;
    const token = createSessionToken(
      { login: "theGu218", name: "顾梣" },
      TEST_SECRET,
      3600,
      now,
    );

    const session = verifySessionToken(token, TEST_SECRET, "theGu218", now + 1000);
    assert.ok(session);
    assert.equal(session.login, "theGu218");
    assert.equal(session.name, "顾梣");
    assert.deepEqual(getAllowedVisibilities(session), [
      "public",
      "private",
      "draft",
    ]);
  });

  it("篡改内容、错误密钥、过期令牌或非本人账号一律拒绝", () => {
    const now = 1_700_000_000_000;
    const token = createSessionToken(
      { login: "theGu218" },
      TEST_SECRET,
      60,
      now,
    );

    // 篡改签名
    const tamperedSig = `${token.slice(0, -2)}AA`;
    assert.equal(verifySessionToken(tamperedSig, TEST_SECRET, "theGu218", now), null);

    // 篡改载荷
    const [, sig] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ login: "attacker", exp: now + 99999 }),
    ).toString("base64url");
    assert.equal(
      verifySessionToken(`${forgedPayload}.${sig}`, TEST_SECRET, "attacker", now),
      null,
    );

    // 密钥不匹配
    assert.equal(
      verifySessionToken(token, "wrong-secret-0123456789abcdef", "theGu218", now),
      null,
    );

    // 令牌过期
    assert.equal(
      verifySessionToken(token, TEST_SECRET, "theGu218", now + 61_000),
      null,
    );

    // 白名单不是该用户
    assert.equal(
      verifySessionToken(token, TEST_SECRET, "otherUser", now + 1000),
      null,
    );

    // 未登录仅允许 public
    assert.deepEqual(getAllowedVisibilities(null), ["public"]);
  });

  it("站长白名单比对应忽略大小写并拒绝空值，state 校验应精准匹配", () => {
    assert.equal(isExpectedOwner("TheGu218", "thegu218"), true);
    assert.equal(isExpectedOwner("someoneElse", "theGu218"), false);
    assert.equal(isExpectedOwner("", "theGu218"), false);
    assert.equal(isExpectedOwner("theGu218", ""), false);

    assert.equal(verifyOAuthState("abc123", "abc123"), true);
    assert.equal(verifyOAuthState("abc123", "xyz789"), false);
    assert.equal(verifyOAuthState("", "abc123"), false);

    assert.equal(sanitizeNextPath("/admin/editor"), "/admin/editor");
    assert.equal(sanitizeNextPath("https://evil.example"), "/admin");
    assert.equal(sanitizeNextPath("//evil.example"), "/admin");
  });
});
