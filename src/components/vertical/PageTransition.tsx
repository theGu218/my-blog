import { ViewTransition } from "react";

/**
 * 路由衔接容器（Next 16 + React 19.3 原生 View Transitions，无需配置）：
 * - 带 nav-forward / nav-back 类型的导航：旧页快沉、新页缓落的两段式方向滑动；
 * - 无类型揭示（Suspense loading → 正文）：默认 qs-rise 上浮落定，与 loading 的 qs-sink 让位成对；
 * - 共享标题 morph 由各列表/文章标题自己的 <ViewTransition name> 承担，互不干扰。
 * 注意：必须包在 page 内（layout 持久跨导航，enter/exit 永不触发）。
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition
      enter={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "qs-rise",
      }}
      exit={{
        "nav-forward": "nav-forward",
        "nav-back": "nav-back",
        default: "qs-sink",
      }}
    >
      {children}
    </ViewTransition>
  );
}