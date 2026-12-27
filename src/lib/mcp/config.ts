import { normalizePathPrefix } from "../content/index.ts";

/**
 * WP01 隔离实测阶段的默认沙盒目录前缀：
 * 现阶段将 /api/mcp 严格锁在私有仓库的 sandbox-mcp-test/ 子目录内，
 * 绝对不触碰站长现有的正式手记；待第 4 块实测验收通过后再改为 "" 切换正式库。
 */
export const DEFAULT_MCP_SANDBOX_PREFIX = "sandbox-mcp-test";

/**
 * 返回当前 /api/mcp 生效的隔离目录前缀；返回 undefined 表示读写正式档案目录。
 */
export function getMcpSandboxPrefix(): string | undefined {
  const raw = process.env.MCP_CONTENT_PREFIX;
  if (raw !== undefined) {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "__LIVE__") return undefined;
    return normalizePathPrefix(trimmed) || undefined;
  }

  const globalPrefix = process.env.CONTENT_PATH_PREFIX?.trim();
  if (globalPrefix) {
    return normalizePathPrefix(globalPrefix) || undefined;
  }

  return normalizePathPrefix(DEFAULT_MCP_SANDBOX_PREFIX) || undefined;
}
