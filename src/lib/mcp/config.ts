import { normalizePathPrefix } from "../content/index.ts";

/**
 * 默认目录前缀为空字符串，表示 /api/mcp 直接读写正式档案库。
 * 如需再次做隔离实验，只需在环境变量设置 MCP_CONTENT_PREFIX=sandbox-mcp-test。
 */
export const DEFAULT_MCP_SANDBOX_PREFIX = "";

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
