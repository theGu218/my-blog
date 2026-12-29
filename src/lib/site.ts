/**
 * 站点兜底默认配置（网站名与署名优先从 content/profile.json 读取，可在后台随时修改）。
 */
export const siteConfig = {
  title: "秋水记",
  author: "顾梣",
  subtitle: "记下思考的来路，也留住此刻的微澜。",
  description: "顾梣（秋水揽星河）的个人书房、项目与思考档案馆。",
  nav: [
    { href: "/", label: "主页" },
    { href: "/study", label: "书房" },
    { href: "/moments", label: "浮光" },
    { href: "/projects", label: "项目" },
  ],
} as const;
